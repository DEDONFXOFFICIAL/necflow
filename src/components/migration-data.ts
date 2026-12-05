import type { Token } from './tokens';

export const groups = [
  { id: 'stablecoins', label: 'Stablecoins' },
  { id: 'sol', label: 'SOL' },
  { id: 'tokens', label: 'Other Tokens' },
  { id: 'bridges', label: 'Bridges' },
  { id: 'exchanges', label: 'Exchanges' },
  { id: 'fresh', label: 'Fresh Capital' },
  { id: 'retained', label: 'Retained' },
  { id: 'unresolved', label: 'Unresolved' },
] as const;

export type Group = (typeof groups)[number]['id'];
export type Evidence = 'capital' | 'community' | 'transfer';
export type Asset = { id: string; label: string; group: Group; token?: Token };
export type Flow = {
  from: Asset;
  to: Asset;
  evidence: Evidence;
  amount: number;
  hour: number;
};

export const evidenceTypes: Evidence[] = ['capital', 'community', 'transfer'];
export const evidenceName: Record<Evidence, string> = {
  capital: 'Attributable capital',
  community: 'Community activity',
  transfer: 'Venue transfers',
};

export const snapshots = [
  { label: 'Oct 13, 2026', day: Date.UTC(2026, 9, 13, 12), seed: 17 },
  { label: 'Nov 3, 2026', day: Date.UTC(2026, 10, 3, 12), seed: 41 },
  { label: 'Nov 24, 2026', day: Date.UTC(2026, 10, 24, 12), seed: 63 },
] as const;

const bridges: Asset[] = [
  { id: 'bridge-wormhole', label: 'Wormhole', group: 'bridges' },
  { id: 'bridge-debridge', label: 'deBridge', group: 'bridges' },
];
const exchanges: Asset[] = [
  { id: 'exchange-coinbase', label: 'Coinbase', group: 'exchanges' },
  { id: 'exchange-kraken', label: 'Kraken', group: 'exchanges' },
  { id: 'exchange-binance', label: 'Binance', group: 'exchanges' },
];
const fresh: Asset = {
  id: 'source-fresh',
  label: 'Hypothetical external funding',
  group: 'fresh',
};
const retained: Asset = {
  id: 'destination-retained',
  label: 'Retained balance',
  group: 'retained',
};
const unresolved: Asset = {
  id: 'destination-unresolved',
  label: 'Unknown destination',
  group: 'unresolved',
};

export const groupName = (group: Group) =>
  groups.find(({ id }) => id === group)!.label;
export const totalAmount = (flows: readonly Flow[]) =>
  flows.reduce((sum, { amount }) => sum + amount, 0);

function hash(key: string) {
  let value = 2166136261;
  for (const char of key)
    value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return value >>> 0;
}

export function buildScenario(catalog: readonly Token[], snapshot: number) {
  const { seed, day } = snapshots[snapshot];
  const assets: Asset[] = catalog.map((token) => ({
    id: token.id,
    label: token.symbol,
    group: token.kind,
    token,
  }));
  const byId = new Map(assets.map((asset) => [asset.id, asset]));
  const other = assets.filter(({ group }) => group === 'tokens');
  const liquid = assets.filter(({ group }) => group !== 'tokens');
  const featured = other.filter(({ token }) => !token?.synthetic);
  const indexes = new Map(other.map(({ id }, index) => [id, index]));
  const fromIndex = new Map<string, Flow[]>();
  const toIndex = new Map<string, Flow[]>();

  for (const from of assets) {
    const offset = indexes.get(from.id);
    const targets = new Set<Asset>(liquid);
    if (offset !== undefined) targets.add(other[(offset + 1) % other.length]);
    if (!from.token?.synthetic)
      featured.slice(0, 3).forEach((asset) => targets.add(asset));
    for (let pick = 0; pick < Math.min(11, other.length); pick++) {
      targets.add(other[hash(`${from.id}:${seed}:${pick}`) % other.length]);
    }
    targets.delete(from);
    const flows = [...targets].map((to, index): Flow => {
      const signal = hash(`${from.id}:${to.id}:${seed}`);
      const scale = from.token?.synthetic ? 1 : 3;
      return {
        from,
        to,
        evidence:
          index % 3 === 2 && to.group === 'tokens' ? 'community' : 'capital',
        amount: scale * (1_450 + (signal % 29_600)),
        hour: 1 + (signal % 21),
      };
    });
    fromIndex.set(from.id, flows);
    for (const flow of flows) {
      const incoming = toIndex.get(flow.to.id);
      if (incoming) incoming.push(flow);
      else toIndex.set(flow.to.id, [flow]);
    }
  }
  return { byId, fromIndex, toIndex, seed, day };
}

export type Scenario = ReturnType<typeof buildScenario>;

export function getMigration(token: Token, scenario: Scenario) {
  const { byId, fromIndex, toIndex, seed } = scenario;
  const focal = byId.get(token.id)!;
  const seedKey = hash(`${token.id}:${seed}`);
  const amount = (key: string) => 4_300 + (hash(`${seedKey}:${key}`) % 42_600);
  const tracked = fromIndex.get(token.id) ?? [];
  const venues = [...bridges, ...exchanges];
  const origins: Flow[] = [
    ...(toIndex.get(token.id) ?? []).map((flow) => ({
      ...flow,
      hour: -flow.hour,
    })),
    {
      from: fresh,
      to: focal,
      evidence: 'capital',
      amount: amount('fresh'),
      hour: -1,
    },
    ...venues.slice(0, 4).map((from, index): Flow => ({
      from,
      to: focal,
      evidence: 'transfer',
      amount: amount(`${from.id}-in`),
      hour: -5 - index * 3,
    })),
  ];
  const destinations: Flow[] = [
    ...tracked,
    ...venues.map((to, index): Flow => ({
      from: focal,
      to,
      evidence: 'transfer',
      amount: amount(to.id),
      hour: 6 + index * 3,
    })),
    {
      from: focal,
      to: retained,
      evidence: 'capital',
      amount: amount('retained'),
      hour: 24,
    },
    {
      from: focal,
      to: unresolved,
      evidence: 'capital',
      amount: amount('unresolved'),
      hour: 24,
    },
  ];
  const nextWave = tracked.flatMap(({ to }, index) => {
    const next = (fromIndex.get(to.id) ?? []).filter(
      (flow) => flow.to.id !== token.id,
    );
    if (!next.length) return [];
    const start = (seedKey + index * 7) % next.length;
    return [next[start], next[(start + 1) % next.length]]
      .filter((flow, i) => i === 0 || flow !== next[start])
      .map((flow): Flow => ({
        ...flow,
        evidence: 'community',
        amount: Math.round(flow.amount * 0.48),
        hour: 25 + ((flow.hour + index) % 24),
      }));
  });
  const allocation = destinations.filter(
    ({ evidence }) => evidence === 'capital',
  );
  const proceeds = totalAmount(allocation);
  const attributed = totalAmount(allocation.filter(({ to }) => !!to.token));
  return {
    focal,
    origins,
    destinations,
    nextWave,
    proceeds,
    attributed,
    inflow: totalAmount(
      origins.filter(({ evidence }) => evidence === 'capital'),
    ),
    communityBuys: totalAmount(
      origins.filter(({ evidence }) => evidence === 'community'),
    ),
    retained: destinations.find(({ to }) => to === retained)!.amount,
    unresolved: destinations.find(({ to }) => to === unresolved)!.amount,
  };
}

export type Migration = ReturnType<typeof getMigration>;

export function roundedShares(amounts: number[]) {
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  if (!total) return amounts.map(() => 0);
  const units = amounts.map((amount) => (amount / total) * 1_000);
  const rounded = units.map(Math.floor);
  const remainder = 1_000 - rounded.reduce((sum, unit) => sum + unit, 0);
  units
    .map((unit, index) => ({ index, fraction: unit - rounded[index] }))
    .sort((a, b) => b.fraction - a.fraction)
    .slice(0, remainder)
    .forEach(({ index }) => {
      rounded[index]++;
    });
  return rounded.map((unit) => unit / 1_000);
}

export function allocationByGroup(flows: Flow[], evidence: Evidence) {
  const matching = flows.filter((flow) => flow.evidence === evidence);
  const breakdown = groups
    .map(({ id, label }) => {
      const amount = totalAmount(matching.filter(({ to }) => to.group === id));
      return { id, label, amount };
    })
    .filter(({ amount }) => amount > 0)
    .sort((a, b) => b.amount - a.amount);
  const shares = roundedShares(breakdown.map(({ amount }) => amount));
  return breakdown.map((row, index) => ({ ...row, share: shares[index] }));
}

export const dayMs = 86_400_000;
export const count = new Intl.NumberFormat('en-US');
export const compact = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
});
export const money = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});
export const percent = new Intl.NumberFormat('en-US', {
  style: 'percent',
  maximumFractionDigits: 1,
});
export const signedPercent = new Intl.NumberFormat('en-US', {
  style: 'percent',
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
});
export const flowTime = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC',
});
export const shortDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

export function holderHistory(token: Token, through: number) {
  const key = hash(token.id);
  const base = (token.synthetic ? 1 : 4) * (2_100 + (key % 42_000));
  const trend = ((key % 121) - 57) / 15_000;
  const days = Array.from({ length: 90 }, (_, index) => {
    const date = through - (89 - index) * dayMs;
    const t = Math.floor((date - Date.UTC(2026, 6, 1)) / dayMs);
    const wobble =
      0.09 * Math.sin(t / 8 + (key % 37)) +
      0.055 * Math.cos(t / 23 + (key % 17));
    const noise = ((hash(`${token.id}:${t}`) % 1_500) - 750) / 100_000;
    return {
      date,
      value: Math.round(base * Math.max(0.2, 1 + t * trend + wobble + noise)),
    };
  });
  const current = days.at(-1)!.value;
  const peak = days.reduce((highest, point) =>
    point.value > highest.value ? point : highest,
  );
  const change = current / days[days.length - 31].value - 1;
  return { days, current, peak, change };
}
