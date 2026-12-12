export type Kind = 'stablecoins' | 'sol' | 'tokens';
export type Asset = {
  id: string;
  symbol: string;
  name: string;
  kind: Kind;
  logo?: string;
  address: string | null;
};

export type LandingToken = Pick<Asset, 'id' | 'symbol' | 'kind' | 'logo'>;

export type MarketAsset = Asset & {
  price: number | null;
  cap: number | null;
  volume: number | null;
  change: number | null;
  updated: string | null;
};

export type TokenProfile = MarketAsset & {
  fdv?: number | null;
  changeScope?: 'pool';
  description: string;
  categories?: string[];
  rank: number | null;
  supply: number | null;
  source: 'CoinGecko' | 'GeckoTerminal';
  sourceUrl: string;
};

export type PulseWindow = 'm5' | 'h1' | 'h6' | 'h24';
/** Live trading across a token's pools, and its all-time high from candle highs. */
export type TokenPulse = {
  windows: { window: PulseWindow; volume: number | null; buys: number | null; sells: number | null; buyers: number | null; sellers: number | null }[];
  // Highest candle high since the main pool opened, so a spike that dumped inside one candle still counts.
  high: { price: number; at: number; cap: number | null } | null;
  launched: number | null;
  pools: number;
};

export type History = {
  points: [number, number][];
  source: string;
  intervalMs?: number;
};

export type PoolActivity = {
  poolAddress: string;
  poolName: string;
  buyers24h: number | null;
  sellers24h: number | null;
  buys24h: number | null;
  sells24h: number | null;
  buyVolume24h: number | null;
  sellVolume24h: number | null;
};

export type PoolSwap = {
  id: string;
  signature: string;
  timestamp: number;
  side: 'Buy' | 'Sell';
  tokenAmount: number | null;
  volume: number | null;
};

// 365 is the "Life" range: the longest history the configured plan returns
// (all of it on paid plans, up to 365 days on Demo, up to 1,000 daily pool candles on-chain).
export const lifeRange = 365;
export const historyRanges = [1, 7, 30, 90, lifeRange] as const;
export type HistoryRange = (typeof historyRanges)[number];
export const rangeLabel = (days: HistoryRange) => days === lifeRange ? 'Life' : days === 1 ? '24H' : `${days}D`;

export type HolderCoverage = {
  count: number | null;
  points: [number, number][];
  top10: number | null;
  detail: string;
};

export type PoolSignal = {
  id: string;
  name: string;
  token: Asset;
  dex: string;
  liquidity: number | null;
  volume: number | null;
  change: number | null;
  buys: number | null;
  sells: number | null;
  created: string | null;
};

export type RadarPage = {
  rows: PoolSignal[];
  page: number;
  hasNext: boolean;
};

/** A big Solana token whose sellers the Migration Radar follows. */
export type RadarSource = { mint: string; symbol: string; name: string; logo?: string; cap: number | null;
  status: 'read' | 'reading'; followed: number; moved: number };
/** A young, small token that sellers of big tokens moved into. */
export type RadarDestination = {
  token: Asset; cap: number | null; ageDays: number; sellers: number;
  from: { mint: string; symbol: string; logo?: string; count: number }[];
  firstAt: number; buyers: number | null; sellers24: number | null; change: number | null;
  status: 'growing' | 'cooling' | 'falling';
};
export type MigrationRadarData = {
  sources: RadarSource[];
  rows: RadarDestination[];
  left: { old: number; big: number; quiet: number; unknown: number };
  rules: { maxAgeDays: number; maxCap: number; minSourceCap: number };
  asOf: number;
};

export type DirectoryPage = {
  rows: (MarketAsset & { meme: boolean })[];
  page: number;
  hasNext: boolean;
};

export const graveyardPeakCap = 800_000;
export const graveyardPageSize = 10;
export const graveyardCapLimits = [5_000, 1_000, 500] as const;

export type GraveyardAsset = MarketAsset & {
  cap: number;
  peakCap: number;
  peakDate: string;
  fromPeak: number;
  historyStart: string;
  historyEnd: string;
};

export type GraveyardPage = Omit<DirectoryPage, 'rows'> & {
  rows: GraveyardAsset[];
  nextCursor?: string;
  pending: boolean;
  retryAfter?: number;
  warning?: string;
};

export function graveyardScanDelay(data: GraveyardPage) {
  if (!data.pending) return undefined;
  if (data.retryAfter) return data.retryAfter * 1_000;
  return data.warning ? undefined : 1_500;
}

export const defaultToken = 'bonk';
/** Well-known Solana tokens the workspace opens on when no token is chosen: a different one on each visit. */
export const featuredTokens = [
  'bonk', 'dogwifcoin', 'popcat', 'book-of-meme', 'cat-in-a-dogs-world', 'pudgy-penguins', 'official-trump',
  'peanut-the-squirrel', 'fartcoin', 'comedian', 'jupiter-exchange-solana', 'gigachad-2', 'moo-deng', 'jito-governance-token', 'raydium',
] as const;
export const pickFeaturedToken = () => featuredTokens[Math.floor(Math.random() * featuredTokens.length)];
const base58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

export function isMint(value: string) {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)) return false;
  const zero = BigInt(0);
  const radix = BigInt(58);
  let address = zero;
  for (const digit of value)
    address = address * radix + BigInt(base58.indexOf(digit));
  const leadingZeroes = value.match(/^1*/)?.[0].length ?? 0;
  const bytes =
    address === zero ? 0 : Math.ceil(address.toString(16).length / 2);
  return leadingZeroes + bytes === 32;
}
export const isTokenRef = (value: string) =>
  isMint(value) || /^[a-z0-9][a-z0-9_-]{0,99}$/.test(value);

export const sections = [
  'migration-index',
  'migration-timeline',
  'community-intelligence',
  'overview',
  'migration-radar',
  'nec-ai',
  'token-explorer',
  'graveyard',
] as const;
export type Section = (typeof sections)[number];
/** A workspace view; without a token the workspace opens on a featured token. */
export const workspaceUrl = (view: Section, token?: string) =>
  token ? `/app/${view}?token=${encodeURIComponent(token)}` : `/app/${view}`;

const dollars = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 2,
});
const compactUsd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 2,
});
const precise = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumSignificantDigits: 4,
});
export const number = new Intl.NumberFormat('en-US');
const signed = new Intl.NumberFormat('en-US', {
  style: 'percent',
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero',
});

export function usd(value: number | null, compact = false) {
  if (value === null) return '—';
  if (value !== 0 && Math.abs(value) < 1e-8)
    return (value < 0 ? '-$' : '$') + Math.abs(value).toExponential(3);
  if (compact && Math.abs(value) >= 1_000) return compactUsd.format(value);
  return value !== 0 && Math.abs(value) < 1
    ? precise.format(value)
    : dollars.format(value);
}

export const changePercent = (value: number | null) =>
  value === null ? '—' : signed.format(value / 100);
