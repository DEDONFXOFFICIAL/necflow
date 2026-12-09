import 'server-only';
import { getMigrationIndex, getMigrationPoolSample, getPositionTradeSample, getTokenMetadata } from './coingecko';
import { getMigrationTrace } from './migration-trace';
import { solMint } from './swap-types';

export const maxOverlapMints = 5;
const minute = 60_000;
const minWindowTrades = 10;

export async function portfolioOverlap(mints: string[]) {
  const asOf = Date.now();
  const cohorts = await Promise.all(mints.map(async mint => {
    const recent = await getPositionTradeSample(mint).catch(() => null);
    if (!recent) return null;
    const rows = recent.filter(({ time }) => time > asOf - 24 * 60 * minute && time <= asOf);
    return { mint, rows };
  }));
  const compare = (left: Set<string>, right: Set<string>) => {
    const shared = [...left].filter(address => right.has(address)).length;
    return { left: left.size, right: right.size, shared, union: left.size + right.size - shared };
  };
  const available = cohorts.flatMap(cohort => cohort?.rows.length ? [cohort] : []);
  return {
    asOf,
    unavailable: mints.filter(mint => !available.some(cohort => cohort.mint === mint)),
    samples: available.map(({ mint, rows }) => ({
      mint, trades: rows.length, first: Math.min(...rows.map(row => row.time)), last: Math.max(...rows.map(row => row.time)),
    })),
    pairs: available.flatMap((left, index) => available.slice(index + 1).flatMap(right => {
      const first = Math.max(Math.min(...left.rows.map(row => row.time)), Math.min(...right.rows.map(row => row.time)));
      const last = Math.min(Math.max(...left.rows.map(row => row.time)), Math.max(...right.rows.map(row => row.time)));
      if (first >= last) return [];
      const windowGroup = (rows: typeof left.rows, side: 'buy' | 'sell') =>
        new Set(rows.filter(row => row.side === side && row.time >= first && row.time <= last).map(row => row.address));
      return [{
        left: left.mint, right: right.mint, first, last,
        buyers: compare(windowGroup(left.rows, 'buy'), windowGroup(right.rows, 'buy')),
        sellers: compare(windowGroup(left.rows, 'sell'), windowGroup(right.rows, 'sell')),
      }];
    })),
  };
}

export async function inspectRotation(mint: string, includeEvidence: boolean) {
  const [reading, hour] = await Promise.all([getMigrationIndex(mint), getMigrationIndex(mint, 60)]);
  if (!reading || !hour || reading.coverage !== 'pool' || hour.coverage !== 'pool' || reading.asOf !== hour.asOf
    || hour.poolAddress !== reading.poolAddress || reading.basis !== 'usd' || hour.basis !== 'usd'
    || Date.now() - reading.asOf > 120_000) return { status: 'unavailable' as const };

  const earlierBuys = hour.entries - reading.entries;
  const earlierSells = hour.exits - reading.exits;
  const priorTrades = hour.sampleSize - reading.sampleSize;
  const previousTotal = earlierBuys + earlierSells;
  const currentTotal = reading.entries + reading.exits;
  if (earlierBuys < 0 || earlierSells < 0 || previousTotal <= 0 || currentTotal <= 0
    || reading.sampleSize < minWindowTrades || priorTrades < minWindowTrades) return { status: 'unavailable' as const };

  const currentSellShare = reading.exits / currentTotal * 100;
  const priorSellShare = earlierSells / previousTotal * 100;
  const pressure = {
    at: reading.asOf, pool: reading.poolAddress, poolName: reading.poolName,
    currentSellShare, priorSellShare, currentTrades: reading.sampleSize, priorTrades,
  };
  if (currentSellShare < 60 || currentSellShare - priorSellShare < 15)
    return { status: 'quiet' as const, pressure };
  if (!includeEvidence) return { status: 'pressure' as const, pressure };

  const [traceResult, sampleResult] = await Promise.allSettled([getMigrationTrace(mint), getMigrationPoolSample(mint)]);
  const trace = traceResult.status === 'fulfilled' && traceResult.value.pool?.address === pressure.pool ? traceResult.value : null;
  const sample = sampleResult.status === 'fulfilled' && sampleResult.value?.address === pressure.pool ? sampleResult.value : null;
  const sold = sample?.trades.filter(row => row.side === 'sell' && row.at <= pressure.at && row.at > pressure.at - 24 * 60 * minute) ?? [];
  const payouts = new Map<string, number>();
  for (const row of sold) {
    if (row.toMint && row.usd !== null) payouts.set(row.toMint, (payouts.get(row.toMint) ?? 0) + row.usd);
  }
  const ranked = [...payouts].sort((a, b) => b[1] - a[1]);
  const leaders = ranked.slice(0, 3);
  const labels = await getTokenMetadata(new Set(leaders.map(([asset]) => asset))).catch(() => null);
  return {
    status: 'pressure' as const, pressure,
    evidence: {
      payoutTrades: sold.filter(row => row.toMint && row.usd !== null).length,
      payoutVolume: ranked.reduce((sum, [, volume]) => sum + volume, 0),
      payouts: leaders.map(([mint, usd]) => ({
        mint, usd, label: labels?.get(mint)?.symbol ?? (mint === solMint ? 'SOL' : 'Unlisted token'),
        logo: labels?.get(mint)?.logo,
      })),
      trace: trace ? {
        sampledSellers: trace.sells.wallets, reviewed: trace.sells.matched, withHistory: trace.sells.historyWallets,
        span: trace.span, hours: trace.historyHours, sources: trace.historySources,
        buyCount: trace.laterBuys.length,
        later: trace.laterBuys.slice(0, 5).map(row => ({
          asset: row.asset, paidWith: row.paidWith, at: row.at, usd: row.observedUsd,
        })),
      } : null,
    },
  };
}
