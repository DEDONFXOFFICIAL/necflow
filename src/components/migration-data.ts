import { tokens, type Token } from './tokens';

export type Symbol = Token['symbol'];
export type Asset = Symbol | 'fresh' | 'retained' | 'unresolved';
export type Evidence = 'capital' | 'community';
export type Flow = {
  from: Asset;
  to: Asset;
  evidence: Evidence;
  amount: number;
  hour: number;
  share: number;
};

export const tokenBySymbol = new Map<Asset, Token>(
  tokens.map((token) => [token.symbol, token]),
);
const categories = {
  fresh: 'Fresh capital',
  retained: 'Retained',
  unresolved: 'Unresolved',
};

export function assetName(asset: Asset) {
  return asset in categories
    ? categories[asset as keyof typeof categories]
    : asset;
}

export const snapshots = [
  { label: 'Oct 13, 2026', day: Date.UTC(2026, 9, 13, 12), seed: 17 },
  { label: 'Nov 3, 2026', day: Date.UTC(2026, 10, 3, 12), seed: 41 },
  { label: 'Nov 24, 2026', day: Date.UTC(2026, 10, 24, 12), seed: 63 },
] as const;

const routes: Record<Symbol, readonly Symbol[]> = {
  BONK: ['SOL', 'USDC', 'USDT', 'JUP'],
  SOL: ['USDC', 'BONK', 'USDT', 'JTO'],
  USDC: ['SOL', 'JUP', 'USDT', 'BONK'],
  USDT: ['SOL', 'JTO', 'USDC', 'WIF'],
  JUP: ['SOL', 'WIF', 'USDT', 'USDC'],
  WIF: ['BONK', 'SOL', 'JUP', 'USDT'],
  JTO: ['BONK', 'WIF', 'USDC', 'SOL'],
};

const symbols = tokens.map(({ symbol }) => symbol);
type Movement = Omit<Flow, 'share'>;

function withShares(flows: Movement[]): Flow[] {
  const total = flows.reduce((sum, flow) => sum + flow.amount, 0);
  return flows.map((flow) => ({
    ...flow,
    share: total ? flow.amount / total : 0,
  }));
}

function evidenceShares(flows: Movement[]) {
  return [
    ...withShares(flows.filter(({ evidence }) => evidence === 'capital')),
    ...withShares(flows.filter(({ evidence }) => evidence === 'community')),
  ];
}

export function getMigration(focal: Symbol, snapshot: number) {
  const { seed } = snapshots[snapshot];
  const network = symbols.flatMap((from, i) =>
    routes[from].map((to, j): Movement => ({
      from,
      to,
      evidence: j === 3 ? 'community' : 'capital',
      amount:
        18_600 +
        ((i * 29 + j * 37 + seed * (i + j + 3)) % 97) * 970 +
        (3 - j) * 17_000,
      hour: 1 + ((i * 11 + j * 5 + seed) % 21),
    })),
  );
  const origins = evidenceShares([
    ...network
      .filter(({ to }) => to === focal)
      .map((flow) => ({ ...flow, hour: -flow.hour })),
    {
      from: 'fresh',
      to: focal,
      evidence: 'capital',
      amount: 29_200 + (seed + symbols.indexOf(focal) * 9) * 510,
      hour: -1,
    },
  ]);
  const tracked = network.filter(({ from }) => from === focal);
  const outgoing: Movement[] = [
    ...tracked,
    {
      from: focal,
      to: 'retained',
      evidence: 'capital',
      amount: 28_250 + seed * 740,
      hour: 24,
    },
    {
      from: focal,
      to: 'unresolved',
      evidence: 'capital',
      amount: 10_300 + seed * 390,
      hour: 24,
    },
  ];
  const shares = evidenceShares(outgoing);
  const destinations = outgoing.map(({ to }) =>
    shares.find((flow) => flow.to === to)!,
  );

  const nextWave = tracked.flatMap(({ to }, i) => {
    const candidates = network.filter(
      (flow) => flow.from === to && flow.to !== focal,
    );
    const offset = (snapshot + i) % (candidates.length - 1);
    return withShares(
      candidates.slice(offset, offset + 2).map((flow, j) => ({
        ...flow,
        evidence: 'community',
        amount: Math.round(flow.amount * (0.38 + j * 0.17)),
        hour: 25 + ((flow.hour + i * 3) % 24),
      })),
    );
  });

  const inflow = origins
    .filter(({ evidence }) => evidence === 'capital')
    .reduce((sum, { amount }) => sum + amount, 0);
  const communityBuys = origins
    .filter(({ evidence }) => evidence === 'community')
    .reduce((sum, { amount }) => sum + amount, 0);
  const allocation = destinations.filter(
    ({ evidence }) => evidence === 'capital',
  );
  const proceeds = allocation.reduce((sum, { amount }) => sum + amount, 0);
  const retained = allocation.find(({ to }) => to === 'retained')!.amount;
  const unresolved = allocation.find(({ to }) => to === 'unresolved')!.amount;
  return {
    origins,
    destinations,
    nextWave,
    inflow,
    communityBuys,
    proceeds,
    retained,
    unresolved,
  };
}

export const money = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});
export const percent = new Intl.NumberFormat('en-US', {
  style: 'percent',
  maximumFractionDigits: 1,
});
export const flowTime = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC',
});

export function flowTitle(flow: Flow) {
  if (flow.from === 'fresh') return `Fresh capital into ${flow.to}`;
  if (flow.to === 'retained')
    return `Proceeds retained after ${flow.from} sales`;
  if (flow.to === 'unresolved')
    return `Unresolved proceeds after ${flow.from} sales`;
  const movement =
    flow.evidence === 'capital' ? 'Capital movement' : 'Community migration';
  return `${movement} from ${flow.from} to ${flow.to}`;
}
