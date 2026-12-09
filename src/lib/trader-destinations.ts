import 'server-only';
import { getSolanaStablecoins } from './coingecko';
import { getMigrationTrace } from './migration-trace';
import { isMint } from './market-types';
import type { TraceAsset } from './trace-types';

type Route = { payout?: TraceAsset; paidWith: TraceAsset; count: number };
type Destination = {
  mint: string; symbol: string; name: string; logo?: string;
  count: number; paths: Route[];
};

export async function stableDestinations(mint: string) {
  const rows = (await getSolanaStablecoins()).filter(asset => asset.mint !== mint);
  return { rows };
}

export async function migrationDestinations(mint: string) {
  const [trace, stables] = await Promise.all([getMigrationTrace(mint), getSolanaStablecoins()]);
  const stableMints = new Set(stables.map(asset => asset.mint));
  const destinations = new Map<string, Destination>();
  for (const row of trace.laterBuys) {
    const asset = row.asset;
    if (!asset.mint || !isMint(asset.mint) || asset.mint === mint || asset.group === 'stablecoins' || stableMints.has(asset.mint)) continue;
    const next = destinations.get(asset.mint) ?? {
      mint: asset.mint, symbol: asset.label, name: asset.name ?? asset.label, logo: asset.logo, count: 0, paths: [],
    };
    const prior = next.paths.find(path => path.payout?.id === row.payoutAsset?.id && path.paidWith.id === row.paidWith.id);
    if (prior) prior.count++;
    else next.paths.push({ payout: row.payoutAsset, paidWith: row.paidWith, count: 1 });
    next.count++;
    destinations.set(asset.mint, next);
  }
  return {
    pool: trace.pool, span: trace.span, hours: trace.historyHours,
    sellers: trace.sells.wallets, reviewed: trace.sells.matched, history: trace.sells.historyWallets,
    sampleTrades: trace.sells.trades, purchases: trace.laterBuys.length,
    sources: trace.historySources, reason: trace.reason, limit: trace.limitReason,
    rows: [...destinations.values()].sort((a, b) => b.count - a.count || a.symbol.localeCompare(b.symbol))
      .map(row => ({ ...row, share: row.count / trace.laterBuys.length })),
  };
}
