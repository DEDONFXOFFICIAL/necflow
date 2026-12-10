export type TraceGroup = 'stablecoins' | 'sol' | 'tokens' | 'swaps' | 'bridges' | 'exchanges' | 'wraps' | 'wallets' | 'retained' | 'unresolved';
export type TraceAsset = { id: string; label: string; group: TraceGroup; mint?: string; name?: string; logo?: string; sourceUrl?: string };
export type SampleTrade = {
  signature: string; wallet: string | null; at: number; side: 'buy' | 'sell'; usd: number | null;
  fromMint: string | null; toMint: string | null; fromAmount: number | null; toAmount: number | null;
};
export type PoolSample = { address: string; name: string; trades: SampleTrade[] };
export type TracePhase = 'pool' | 'history' | 'retained' | 'unresolved';
export type TraceRoute = {
  asset: TraceAsset; usd: number; at: number;
  source: 'CoinGecko' | 'Helius';
  phase: TracePhase;
  via?: 'swap';
  // Anonymous per-trade index: routes with the same party came from one reviewed trader.
  party?: number;
};
export type LaterBuy = {
  asset: TraceAsset; paidWith: TraceAsset; payoutAsset?: TraceAsset; amount: number; observedUsd: number | null; at: number;
  source: 'CoinGecko' | 'Helius';
  matchesPayoutAsset?: boolean;
  // Hours between the reviewed sale and this first later buy.
  afterHours?: number;
};
// How far each reviewed seller was followed after the sale, and how many bought something.
export type TraceFollowUp = { sellers: number; bought: number; withinDay: number; days: number; capped: number };
// Buy and sell value of the sampled trades in one slice of the 30-day window.
export type TraceSlice = { start: number; end: number; buyUsd: number; sellUsd: number; buys: number; sells: number };
export type TraceCoverage = {
  trades: number; wallets: number; attempted: number; matched: number;
  sampleUsd: number; matchedUsd: number; unpriced: number;
  historyWallets: number; historyUsd: number;
};
// Every route lands in one of four buckets on the migration map.
export const flowBuckets = ['sol', 'stablecoins', 'tokens', 'unresolved'] as const;
export type FlowBucket = (typeof flowBuckets)[number];
export const bucketLabels: Record<FlowBucket, string> = { sol: 'SOL', stablecoins: 'Stablecoins', tokens: 'Other tokens', unresolved: 'Unresolved' };
export function flowBucket(group: TraceGroup): FlowBucket {
  if (group === 'sol' || group === 'wraps') return 'sol';
  if (group === 'stablecoins' || group === 'tokens') return group;
  return 'unresolved';
}
// Migration Heat: where reviewed sell value ended up after its pool payout.
// A seller counts toward the bucket of their first later buy paid with the payout asset,
// otherwise toward the bucket of the payout or transfer itself.
export type MigrationHeat = {
  score: number; sellers: number; reviewedUsd: number; sampleUsd: number;
  buckets: { bucket: FlowBucket; usd: number; share: number }[];
};
export type ReviewedSell = {
  usd: number;
  routes: { asset: { group: TraceGroup }; usd: number }[];
  later: { asset: { group: TraceGroup }; matchesPayoutAsset?: boolean }[];
};

export function migrationHeat(sells: ReviewedSell[], sampleUsd: number): MigrationHeat | undefined {
  const totals = new Map<FlowBucket, number>(flowBuckets.map(bucket => [bucket, 0]));
  const add = (bucket: FlowBucket, usd: number) => totals.set(bucket, totals.get(bucket)! + usd);
  for (const sell of sells) {
    const next = sell.later[0];
    if (next?.matchesPayoutAsset) add(flowBucket(next.asset.group), sell.usd);
    else for (const item of sell.routes) add(flowBucket(item.asset.group), item.usd);
  }
  const reviewedUsd = [...totals.values()].reduce((sum, usd) => sum + usd, 0);
  if (!sells.length || reviewedUsd <= 0) return undefined;
  const buckets = flowBuckets.map(bucket => ({ bucket, usd: totals.get(bucket)!, share: totals.get(bucket)! / reviewedUsd }));
  return { score: totals.get('tokens')! / reviewedUsd, sellers: sells.length, reviewedUsd, sampleUsd, buckets };
}

export type MigrationTrace = {
  asOf: number; windowHours: number; historyHours: number; pool: Omit<PoolSample, 'trades'> | null;
  span?: { first: number; last: number };
  buys: TraceCoverage; sells: TraceCoverage; origins: TraceRoute[]; destinations: TraceRoute[];
  laterBuys: LaterBuy[]; exits: { rank: number; usd: number; trades: number }[];
  historySources: ('CoinGecko' | 'Helius')[];
  heat?: MigrationHeat;
  // '30d' samples every pool across the window; '24h' reads the main pool's latest trades.
  window?: TraceWindow;
  sample?: { since: number; slices: number; minUsd: number; walletsPerSide?: number; depth?: TraceDepth };
  followUp?: TraceFollowUp;
  trend?: TraceSlice[];
  limitReason?: string; reason?: string;
};
export type HolderSplit = {
  accounts: number; excluded: number; unchecked: number; owners: number; whales: number;
  whaleShare: number; capped: boolean; slot: number | null;
  source: 'CoinGecko' | 'Helius'; updatedAt?: string;
};
export type HolderSnapshot = { split?: HolderSplit; reason?: string; limitReason?: string };
export type TokenSecurity = { mintAuthority: boolean | null; freezeAuthority: boolean | null; honeypot: boolean | null; verified: boolean | null };
export type WalletPnlSignal = { checked: number; usable: number; positive: number; bought: number; sold: number; wallets: number };
export const traceWindows = ['30d', '24h'] as const;
export type TraceWindow = (typeof traceWindows)[number];
// The 30-day read reviews 25 buyers and 25 sellers; a deep read, on request, reviews 50 of each.
export const traceDepths = ['standard', 'deep'] as const;
export type TraceDepth = (typeof traceDepths)[number];
export const traceWalletsPerSide: Record<TraceDepth, number> = { standard: 25, deep: 50 };
export const traceDeepTimeoutMs = 62_000;
export const traceRangeDays = 30;
export const traceRangeSlices = 10;
export const traceRangeHistoryHours = 24;
export const traceRangeCacheSeconds = 900;
export const traceRangeTimeoutMs = 50_000;
export const traceFollowDays = 30;
export const traceWindowHours = 24;
export const traceHistoryHours = 2;
export const traceCacheSeconds = 180;
export const traceTimeoutMs = 26_000;
export const traceTradeLimit = 300;

/** How long the 30-day sample actually covers: tokens younger than 30 days are read since launch. */
export function sampleDays(trace: MigrationTrace) {
  return trace.window === '30d' && trace.sample ? Math.max(1, Math.round((trace.asOf - trace.sample.since) / 86_400_000)) : null;
}
export function sampleLabel(trace: MigrationTrace) {
  const days = sampleDays(trace);
  return days === null ? null : days < traceRangeDays ? `since launch (${days}D)` : `${traceRangeDays}-day sample`;
}

export function coverageText(data: MigrationTrace, side: 'buy' | 'sell') {
  const sample = side === 'buy' ? data.buys : data.sells;
  const share = sample.sampleUsd > 0 ? new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 })
    .format(sample.matchedUsd / sample.sampleUsd) : null;
  const actor = side === 'buy' ? 'buyers' : 'sellers';
  const scope = data.window === '30d' ? `across the ${sampleLabel(data)}` : 'in this pool sample';
  return `Reviewed one trade each from ${sample.matched} of ${sample.wallets} ${actor} ${scope}. ` +
    `${share === null ? 'USD coverage is unavailable.' : `Those trades cover ${share} of sampled ${side} volume with a USD value.`} ` +
    `${sample.trades} ${side} trades were sampled${sample.unpriced ? `, including ${sample.unpriced} without USD volume` : ''}. ` +
    `Usable wallet records covered ${sample.historyWallets} selected trades.`;
}
