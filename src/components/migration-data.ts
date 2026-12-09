import type { MigrationTrace, TraceAsset, TraceGroup, TraceRoute } from '../lib/trace-types';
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
export const evidenceName: Record<Evidence, string> = { capital: 'Matched flow', community: 'Later buying', transfer: 'Venue transfer' };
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
  const nextWave = data.laterBuys.flatMap((row): Flow[] => row.saleEquivalentUsd && destinations.some(item => item.to.id === row.paidWith.id) ? [{
    from: asset(row.paidWith), to: asset(row.asset), evidence: 'community', amount: row.saleEquivalentUsd, hour: (row.at - data.asOf) / 3_600_000,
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

export function roundedShares(amounts: number[]) {
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  if (!total) return amounts.map(() => 0);
  const units = amounts.map((amount) => amount / total * 1_000);
  const rounded = units.map(Math.floor);
  const remainder = 1_000 - rounded.reduce((sum, unit) => sum + unit, 0);
  units.map((unit, index) => ({ index, fraction: unit - rounded[index] }))
    .sort((a, b) => b.fraction - a.fraction).slice(0, remainder).forEach(({ index }) => { rounded[index]++; });
  return rounded.map((unit) => unit / 1_000);
}

export const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
export const count = new Intl.NumberFormat('en-US');
export const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 });
export const flowTime = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' });
