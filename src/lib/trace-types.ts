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
};
export type LaterBuy = {
  asset: TraceAsset; paidWith: TraceAsset; payoutAsset?: TraceAsset; amount: number; observedUsd: number | null; at: number;
  source: 'CoinGecko' | 'Helius';
  matchesPayoutAsset?: boolean;
};
export type TraceCoverage = {
  trades: number; wallets: number; attempted: number; matched: number;
  sampleUsd: number; matchedUsd: number; unpriced: number;
  historyWallets: number; historyUsd: number;
};
export type MigrationTrace = {
  asOf: number; windowHours: number; historyHours: number; pool: Omit<PoolSample, 'trades'> | null;
  span?: { first: number; last: number };
  buys: TraceCoverage; sells: TraceCoverage; origins: TraceRoute[]; destinations: TraceRoute[];
  laterBuys: LaterBuy[]; exits: { rank: number; usd: number; trades: number }[];
  historySources: ('CoinGecko' | 'Helius')[];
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
export const traceWindowHours = 24;
export const traceHistoryHours = 2;
export const traceCacheSeconds = 180;
export const traceTimeoutMs = 26_000;
export const traceTradeLimit = 300;

export function coverageText(data: MigrationTrace, side: 'buy' | 'sell') {
  const sample = side === 'buy' ? data.buys : data.sells;
  const share = sample.sampleUsd > 0 ? new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1 })
    .format(sample.matchedUsd / sample.sampleUsd) : null;
  const actor = side === 'buy' ? 'buyers' : 'sellers';
  return `Reviewed one trade each from ${sample.matched} of ${sample.wallets} ${actor} in this pool sample. ` +
    `${share === null ? 'USD coverage is unavailable.' : `Those trades cover ${share} of sampled ${side} volume with a USD value.`} ` +
    `${sample.trades} ${side} trades were sampled${sample.unpriced ? `, including ${sample.unpriced} without USD volume` : ''}. ` +
    `Usable wallet records covered ${sample.historyWallets} selected trades.`;
}
