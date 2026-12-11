import 'server-only';
import { getSolanaStablecoins } from './coingecko';
import { getMigrationTrace } from './migration-trace';
import { isMint } from './market-types';
import type { TraceAsset, TraceDepth } from './trace-types';

type Route = { payout?: TraceAsset; paidWith: TraceAsset; count: number };
type Destination = {
  mint: string; symbol: string; name: string; logo?: string;
  count: number; usd: number; paths: Route[]; hours: number[];
};

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : null;
};

export async function stableDestinations(mint: string) {
  const rows = (await getSolanaStablecoins()).filter(asset => asset.mint !== mint);
  return { rows };
}

export async function migrationDestinations(mint: string, depth: TraceDepth = 'deep') {
  // NecTrader reads the deep 30-day sample (50 sellers), each followed up to 30 days after the sale, so a destination
  // reflects several sellers rather than one.
  const [trace, stables] = await Promise.all([getMigrationTrace(mint, '30d', depth), getSolanaStablecoins()]);
  const stableMints = new Set(stables.map(asset => asset.mint));
  const destinations = new Map<string, Destination>();
  for (const row of trace.laterBuys) {
    const asset = row.asset;
    // SOL and stablecoins are parking, counted in `parked`, not a token to migrate into.
    if (!asset.mint || !isMint(asset.mint) || asset.mint === mint || asset.group === 'stablecoins' || asset.group === 'sol'
      || asset.group === 'wraps' || stableMints.has(asset.mint)) continue;
    const next = destinations.get(asset.mint) ?? {
      mint: asset.mint, symbol: asset.label, name: asset.name ?? asset.label, logo: asset.logo, count: 0, usd: 0, paths: [], hours: [],
    };
    if (row.afterHours !== undefined) next.hours.push(row.afterHours);
    const prior = next.paths.find(path => path.payout?.id === row.payoutAsset?.id && path.paidWith.id === row.paidWith.id);
    if (prior) prior.count++;
    else next.paths.push({ payout: row.payoutAsset, paidWith: row.paidWith, count: 1 });
    next.count++;
    next.usd += row.observedUsd ?? 0;
    destinations.set(asset.mint, next);
  }
  // What sellers received at the sale itself, by share of sellers: each reviewed seller counts once, split across what they took.
  const partyUsd = new Map<number, number>();
  for (const row of trace.destinations) if (row.party !== undefined) partyUsd.set(row.party, (partyUsd.get(row.party) ?? 0) + row.usd);
  const payoutTotals = new Map<string, { label: string; mint?: string; logo?: string; people: number }>();
  for (const row of trace.destinations) {
    const key = row.asset.mint ?? row.asset.label;
    const entry = payoutTotals.get(key) ?? { label: row.asset.label.replace(/ retained in window$/, ''), mint: row.asset.mint, logo: row.asset.logo, people: 0 };
    const total = row.party === undefined ? 0 : partyUsd.get(row.party) ?? 0;
    entry.people += total > 0 ? row.usd / total : 1;
    payoutTotals.set(key, entry);
  }
  const tokenUsd = [...destinations.values()].reduce((sum, row) => sum + row.usd, 0);
  const payoutPeople = [...payoutTotals.values()].reduce((sum, row) => sum + row.people, 0);
  const parked = trace.laterBuys.filter(row => row.asset.group === 'sol' || row.asset.group === 'wraps' || row.asset.group === 'stablecoins'
    || (row.asset.mint && stableMints.has(row.asset.mint))).length;
  return {
    window: trace.window ?? '24h', sampleDays: trace.sample ? Math.max(1, Math.round((trace.asOf - trace.sample.since) / 86_400_000)) : null,
    followDays: trace.followUp?.days ?? null, followed: trace.followUp?.sellers ?? null, bought: trace.followUp?.bought ?? null,
    parked, heat: trace.heat?.score ?? null,
    payouts: payoutPeople > 0 ? [...payoutTotals.values()].sort((a, b) => b.people - a.people).slice(0, 3)
      .map(({ people, ...row }) => ({ ...row, share: people / payoutPeople })) : [],
    pool: trace.pool, span: trace.span, hours: trace.historyHours,
    sellers: trace.sells.wallets, reviewed: trace.sells.matched, history: trace.sells.historyWallets,
    sampleTrades: trace.sells.trades, purchases: trace.laterBuys.length,
    sources: trace.historySources, reason: trace.reason, limit: trace.limitReason,
    // Ranked by how many sellers moved in. valueShare stays only for older app builds.
    rows: [...destinations.values()].sort((a, b) => b.count - a.count || b.usd - a.usd || a.symbol.localeCompare(b.symbol))
      .map(({ hours, ...row }) => ({ ...row, share: row.count / trace.laterBuys.length,
        valueShare: tokenUsd > 0 ? row.usd / tokenUsd : null,
        typicalDays: hours.length ? Math.round((median(hours)! / 24) * 10) / 10 : null })),
  };
}
