import type { MigrationTrace, TraceAsset, TraceGroup, TracePhase, TraceRoute } from '../lib/trace-types';
import type { Token } from './tokens';

export const groups = [
  { id: 'stablecoins', label: 'Stablecoins' }, { id: 'sol', label: 'SOL' }, { id: 'tokens', label: 'Other tokens' },
  { id: 'bridges', label: 'Bridges' }, { id: 'exchanges', label: 'Exchanges' }, { id: 'fresh', label: 'New funding' },
  { id: 'retained', label: 'Retained' }, { id: 'unresolved', label: 'Unresolved' },
] as const;

export type Group = TraceGroup;
export type Evidence = 'capital' | 'community' | 'transfer';
export type Asset = TraceAsset & { token?: Token };
export type Flow = { from: Asset; to: Asset; evidence: Evidence; amount: number; hour: number };
export type Migration = { focal: Asset; origins: Flow[]; destinations: Flow[]; nextWave: Flow[]; inflow: number };
export const evidenceTypes: Evidence[] = ['capital', 'community', 'transfer'];
export const evidenceName: Record<Evidence, string> = { capital: 'Reviewed flow', community: 'Priced later buy', transfer: 'Venue transfer' };
export const groupName = (group: Group) => groups.find(({ id }) => id === group)!.label;
export const totalAmount = (flows: readonly Flow[]) => flows.reduce((sum, { amount }) => sum + amount, 0);

export function destinationToken(asset: TraceAsset): Token | undefined {
  if (!asset.mint || !['sol', 'stablecoins', 'tokens'].includes(asset.group)) return;
  return { id: asset.group === 'sol' ? 'solana' : asset.mint, symbol: asset.label, name: asset.name ?? asset.label, logo: asset.logo,
    kind: asset.group as Token['kind'] };
}

export function projectTrace(token: Token, data: MigrationTrace): Migration {
  const focal = { id: token.id, label: token.symbol, group: token.kind, token };
  const asset = (item: TraceAsset) => ({ ...item, token: destinationToken(item) });
  const flow = (row: TraceRoute, before: boolean): Flow => ({
    from: before ? asset(row.asset) : focal, to: before ? focal : asset(row.asset),
    evidence: row.asset.group === 'bridges' || row.asset.group === 'exchanges' ? 'transfer' : 'capital',
    amount: row.usd, hour: (row.at - data.asOf) / 3_600_000,
  });
  const origins = data.origins.map(row => flow(row, true));
  const destinations = data.destinations.map(row => flow(row, false));
  const nextWave = data.laterBuys.flatMap((row): Flow[] => row.observedUsd !== null && destinations.some(item => item.to.id === row.paidWith.id) ? [{
    from: asset(row.paidWith), to: asset(row.asset), evidence: 'community', amount: row.observedUsd, hour: (row.at - data.asOf) / 3_600_000,
  }] : []);
  return { focal, origins, destinations, nextWave, inflow: totalAmount(origins) };
}

export function rankRoutes(routes: TraceRoute[]) {
  const totals = new Map<string, { asset: TraceAsset; usd: number }>();
  for (const { asset, usd } of routes) {
    const previous = totals.get(asset.id);
    totals.set(asset.id, { asset, usd: (previous?.usd ?? 0) + usd });
  }
  return [...totals.values()].sort((a, b) => b.usd - a.usd);
}

const reviewPhases = ['pool', 'history', 'retained', 'unresolved'] as const;

export function phaseLabel(phase: TracePhase, side: 'buy' | 'sell') {
  if (phase === 'pool') return side === 'buy' ? 'Pool payment only' : 'Pool payout only';
  if (phase === 'history') return side === 'buy' ? 'Earlier funding linked' : 'Later transfer linked';
  if (phase === 'retained') return 'Retained in window';
  return 'Unresolved';
}

function distribute(units: number[], total = Math.round(units.reduce((sum, unit) => sum + unit, 0))) {
  const rounded = units.map(Math.floor);
  const remainder = total - rounded.reduce((sum, unit) => sum + unit, 0);
  units.map((unit, index) => ({ index, fraction: unit - rounded[index] }))
    .sort((a, b) => b.fraction - a.fraction).slice(0, remainder).forEach(({ index }) => { rounded[index]++; });
  return rounded;
}

export function reviewRoutes(routes: TraceRoute[]) {
  const grouped = reviewPhases.map(phase => rankRoutes(routes.filter(route =>
    (route.phase ?? (route.asset.group === 'retained' || route.asset.group === 'unresolved' ? route.asset.group : 'pool')) === phase)));
  const stageCents = distribute(grouped.map(rows => rows.reduce((sum, row) => sum + row.usd * 100, 0)));
  const rows = grouped.flatMap((group, index) => {
    const cents = distribute(group.map(row => row.usd * 100), stageCents[index]);
    return group.map((row, i) => ({ ...row, phase: reviewPhases[index], displayedUsd: cents[i] / 100 }));
  });
  const shares = roundedShares(rows.map(row => row.usd));
  const evidence = rows.map((row, index) => ({ ...row, share: shares[index] }));
  return {
    rows: evidence,
    totalUsd: stageCents.reduce((sum, cents) => sum + cents, 0) / 100,
    phases: reviewPhases.map((phase, i) => ({ phase, usd: stageCents[i] / 100,
      share: evidence.filter(row => row.phase === phase).reduce((sum, row) => sum + Math.round(row.share * 1000), 0) / 1000 })),
  };
}

export function describeTrace(trace: MigrationTrace, side: 'buy' | 'sell') {
  const buying = side === 'buy';
  const review = reviewRoutes(buying ? trace.origins : trace.destinations);
  if (!review.rows.length) return trace.reason ?? 'The pool sample did not include a usable trade for this review.';
  const link = review.rows.find(row => row.phase === 'history');
  const pool = review.rows.find(row => row.phase === 'pool');
  if (link) return `${link.asset.label} was the largest ${buying ? 'earlier funding link' : 'later transfer link'}. ` +
    `It accounted for ${money.format(link.displayedUsd)} of the ${money.format(review.totalUsd)} reviewed.`;
  if (pool) return `${pool.asset.label} was the largest ${buying ? 'pool payment' : 'pool payout'}. ` +
    `Wallet records did not establish ${buying ? 'earlier funding for those payments' : 'where those proceeds moved afterward'}.`;
  return 'These reviewed trades show retained balances, unresolved activity, or both.';
}

export function roundedShares(amounts: number[]) {
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  if (!total) return amounts.map(() => 0);
  return distribute(amounts.map((amount) => amount / total * 1_000), 1_000).map((unit) => unit / 1_000);
}

export const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
export const count = new Intl.NumberFormat('en-US');
export const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 });
export const flowTime = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' });
