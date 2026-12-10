import { bucketLabels, flowBucket, flowBuckets, type MigrationTrace, type TraceAsset, type TraceGroup, type TracePhase, type TraceRoute } from '../lib/trace-types';
import type { Token } from './tokens';

// The map places every route in one of four buckets, in this order from top to bottom.
export const groups = flowBuckets.map(id => ({ id, label: bucketLabels[id] }));

export type Group = TraceGroup;
export type Evidence = 'capital' | 'community' | 'transfer';
// `source` keeps the route's original group (for example an exchange deposit) after bucketing.
export type Asset = TraceAsset & { token?: Token; source?: Group };
export type Flow = { from: Asset; to: Asset; evidence: Evidence; amount: number; hour: number };
export type Migration = { focal: Asset; origins: Flow[]; destinations: Flow[]; nextWave: Flow[]; inflow: number };
export const evidenceName: Record<Evidence, string> = { capital: 'Pool legs and swaps', community: 'Priced later buy', transfer: 'Linked transfer' };
export const totalAmount = (flows: readonly Flow[]) => flows.reduce((sum, { amount }) => sum + amount, 0);

export function destinationToken(asset: TraceAsset): Token | undefined {
  if (!asset.mint || !['sol', 'stablecoins', 'tokens'].includes(asset.group)) return;
  return { id: asset.group === 'sol' ? 'solana' : asset.mint, symbol: asset.label, name: asset.name ?? asset.label, logo: asset.logo,
    kind: asset.group as Token['kind'] };
}

export function projectTrace(token: Token, data: MigrationTrace): Migration {
  const focal = { id: token.id, label: token.symbol, group: token.kind, token };
  const asset = (item: TraceAsset): Asset => ({ ...item, group: flowBucket(item.group), source: item.group, token: destinationToken(item) });
  const flow = (row: TraceRoute, before: boolean): Flow => {
    const endpoint = asset(row.asset);
    return {
      from: before ? endpoint : focal, to: before ? focal : endpoint,
      evidence: ['bridges', 'exchanges', 'wallets', 'wraps'].includes(routeGroup(row)) ? 'transfer' : 'capital',
      amount: row.usd, hour: (row.at - data.asOf) / 3_600_000,
    };
  };
  const origins = data.origins.map(row => flow(row, true));
  const destinations = data.destinations.map(row => flow(row, false));
  const nextWave = data.laterBuys.flatMap((row): Flow[] => row.matchesPayoutAsset && row.observedUsd !== null && destinations.some(item => item.to.id === row.paidWith.id) ? [{
    from: asset(row.paidWith), to: asset(row.asset), evidence: 'community', amount: row.observedUsd, hour: (row.at - data.asOf) / 3_600_000,
  }] : []);
  return { focal, origins, destinations, nextWave, inflow: totalAmount(origins) };
}

/** What the map's amounts count: dollars, or people (each reviewed trader once). */
export type Unit = 'usd' | 'wallets';
export const amountLabel = (amount: number, unit: Unit) => {
  if (unit === 'usd') return money.format(amount);
  const count = Math.max(amount > 0 ? 1 : 0, Math.round(amount));
  return `${count} ${count === 1 ? 'wallet' : 'wallets'}`;
};

/** Counts people, not dollars: each reviewed trader weighs one, split across their routes by value. */
export function peopleWeights(routes: TraceRoute[]) {
  const totals = new Map<number, number>();
  for (const row of routes) if (row.party !== undefined) totals.set(row.party, (totals.get(row.party) ?? 0) + row.usd);
  return routes.map(row => {
    const total = row.party === undefined ? 0 : totals.get(row.party) ?? 0;
    return total > 0 ? row.usd / total : 1;
  });
}

/** The same trace weighted by people: every reviewed buyer and seller counts once, and every next buy is one wallet. */
export function projectCommunity(token: Token, data: MigrationTrace): Migration {
  const focal = { id: token.id, label: token.symbol, group: token.kind, token };
  const asset = (item: TraceAsset): Asset => ({ ...item, group: flowBucket(item.group), source: item.group, token: destinationToken(item) });
  const flows = (routes: TraceRoute[], before: boolean) => {
    const weight = peopleWeights(routes);
    return routes.map((row, index): Flow => {
      const endpoint = asset(row.asset);
      return { from: before ? endpoint : focal, to: before ? focal : endpoint,
        evidence: ['bridges', 'exchanges', 'wallets', 'wraps'].includes(routeGroup(row)) ? 'transfer' : 'capital',
        amount: weight[index], hour: (row.at - data.asOf) / 3_600_000 };
    });
  };
  const origins = flows(data.origins, true);
  const destinations = flows(data.destinations, false);
  const nextWave = data.laterBuys.flatMap((row): Flow[] => {
    const from = asset(row.paidWith);
    return destinations.some(item => item.to.group === from.group)
      ? [{ from, to: asset(row.asset), evidence: 'community', amount: 1, hour: (row.at - data.asOf) / 3_600_000 }] : [];
  });
  return { focal, origins, destinations, nextWave, inflow: totalAmount(origins) };
}

export function routeGroup(route: TraceRoute): Group {
  return route.via === 'swap' ? 'swaps' : route.asset.group;
}

export function groupedRoutes(routes: TraceRoute[]) {
  const amounts = new Map<Group, number>();
  for (const route of routes) {
    const group = flowBucket(route.asset.group);
    amounts.set(group, (amounts.get(group) ?? 0) + route.usd);
  }
  const rows = [...amounts].sort((a, b) => b[1] - a[1]);
  const shares = roundedShares(rows.map(([, usd]) => usd));
  return rows.map(([group, usd], index) => ({ group, label: bucketLabels[flowBucket(group)], usd, share: shares[index] }));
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
  if (phase === 'history') return side === 'buy' ? 'Earlier movement linked' : 'Later movement linked';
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

const sentenceList = new Intl.ListFormat('en-US');

export function describeTrace(trace: MigrationTrace, side: 'buy' | 'sell', symbol?: string) {
  const buying = side === 'buy';
  const routes = buying ? trace.origins : trace.destinations;
  const review = reviewRoutes(routes);
  if (!review.rows.length) return trace.reason ?? 'The pool sample did not include a usable trade for this review.';
  const coverage = buying ? trace.buys : trace.sells;
  const groups = sentenceList.format(groupedRoutes(routes).slice(0, 3).map(row => `${row.label} (${percent.format(row.share)})`));
  const poolOnly = review.phases.find(row => row.phase === 'pool')?.share ?? 0;
  const subject = symbol ? `${symbol} ` : '';
  const opening = `We reviewed one trade each from ${coverage.matched} of ${coverage.wallets} sampled ${buying ? 'buyer' : 'seller'} addresses.`;
  const scope = coverage.sampleUsd > 0
    ? ` Those trades covered ${percent.format(coverage.matchedUsd / coverage.sampleUsd)} of the priced ${side} volume in the sample.` : '';
  const shares = ` The largest categories of reviewed ${subject}${side} value were ${groups}.`;
  const direct = poolOnly > 0 ? ` For ${percent.format(poolOnly)}, the evidence ends at the pool ${buying ? 'payment' : 'payout'}.` : '';
  return opening + scope + shares + direct;
}

export function laterPurchases(trace: MigrationTrace) {
  const groups = new Map<string, { asset: TraceAsset; count: number; amount: number; priced: number; usd: number }>();
  const links = new Map<string, { paidWith: TraceAsset; asset: TraceAsset; count: number; matched: number }>();
  for (const row of trace.laterBuys) {
    const item = groups.get(row.asset.id) ?? { asset: row.asset, count: 0, amount: 0, priced: 0, usd: 0 };
    item.count++;
    item.amount += row.amount;
    if (row.observedUsd !== null) { item.usd += row.observedUsd; item.priced++; }
    groups.set(row.asset.id, item);
    const key = row.paidWith.id + ':' + row.asset.id;
    const link = links.get(key) ?? { paidWith: row.paidWith, asset: row.asset, count: 0, matched: 0 };
    link.count++;
    if (row.matchesPayoutAsset) link.matched++;
    links.set(key, link);
  }
  const ordered = [...groups.values()].sort((a, b) => b.count - a.count || b.usd - a.usd);
  const shares = roundedShares(ordered.map(row => row.count));
  const orderedPaths = [...links.values()].sort((a, b) => b.count - a.count);
  const pathShares = roundedShares(orderedPaths.map(row => row.count));
  return {
    rows: ordered.map((row, i) => ({ ...row, share: shares[i] })),
    paths: orderedPaths.map((row, i) => ({ ...row, share: pathShares[i] })),
  };
}

export function describeLaterPurchases(trace: MigrationTrace, symbol: string) {
  const { rows: [leading], paths: [path] } = laterPurchases(trace);
  if (!leading) return `The review found no later purchase of a different token among the sampled ${symbol} sellers.`;
  const sellers = trace.laterBuys.length;
  const overview = `Of ${trace.sells.matched} reviewed ${symbol} seller addresses, ${sellers} later bought something else: SOL, a stablecoin or another token.`;
  const destination = ` ${leading.asset.label} drew ${percent.format(leading.share)} of those addresses based on their first later purchase.`;
  const funding = path ? ` The most common route used ${path.paidWith.label} to buy ${path.asset.label}.` : '';
  return overview + destination + funding;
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
