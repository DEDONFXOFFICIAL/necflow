import type { PoolSwap } from './market-types';

export const migrationIndexMinutes = 15;
export type MigrationWindowMinutes = typeof migrationIndexMinutes | 60;
export const minimumMigrationSwaps = 10;
/** Wallets that must have traded before the people reading is shown. */
export const minimumWalletPressure = 10;
export const migrationRefreshSeconds = 15;

export type MigrationIndexReading = {
  poolAddress: string;
  poolName: string;
  score: number | null;
  /** usd and swaps are the older readings; wallets counts the people buying and selling. */
  basis: 'usd' | 'swaps' | 'wallets';
  entries: number;
  exits: number;
  sampleSize: number;
  windowMinutes: MigrationWindowMinutes;
  windowHours?: 1;
  asOf: number;
  earliestTradeAt?: number;
  latestTradeAt?: number;
  coverage: 'pool' | 'sample';
  truncated?: boolean;
  // Pools added together in this reading, largest first.
  pools?: { name: string; entries: number; exits: number; sampleSize: number }[];
  /** Wallet readings for 5 minutes, 15 minutes and 1 hour, to show which way the crowd is moving. */
  windows?: { window: 'm5' | 'm15' | 'h1'; score: number | null; buyers: number; sellers: number }[];
  /** Average sell size against average buy size over 15 minutes. */
  sizeRatio?: number | null;
};

type Score = Pick<MigrationIndexReading, 'entries' | 'exits' | 'sampleSize' | 'score' | 'basis'>;

export function migrationScore(buys: number, sells: number, buyUsd: number | null, sellUsd: number | null): Score {
  const useUsd = buyUsd !== null && sellUsd !== null && buyUsd >= 0 && sellUsd >= 0
    && Number.isFinite(buyUsd + sellUsd) && buyUsd + sellUsd > 0;
  const entries = useUsd ? buyUsd : buys;
  const exits = useUsd ? sellUsd : sells;
  const sampleSize = buys + sells;
  return {
    entries, exits, sampleSize, basis: useUsd ? 'usd' : 'swaps',
    score: sampleSize >= minimumMigrationSwaps ? Math.round((entries / (entries + exits)) * 1_000) / 10 : null,
  };
}

export function summarizeMigrationSwaps(
  swaps: readonly PoolSwap[],
  windowMinutes: MigrationWindowMinutes,
  asOf = Date.now(),
): Omit<MigrationIndexReading, 'poolAddress' | 'poolName'> | null {
  const sample = swaps.filter(({ timestamp }) => timestamp > asOf - windowMinutes * 60_000 && timestamp <= asOf);
  if (!sample.length) return null;
  const priced = sample.every(({ volume }) => volume !== null && volume > 0 && Number.isFinite(volume));
  const buys = sample.filter(({ side }) => side === 'Buy');
  const sells = sample.filter(({ side }) => side === 'Sell');
  const volume = (rows: PoolSwap[]) => priced ? rows.reduce((sum, row) => sum + row.volume!, 0) : null;

  return {
    ...migrationScore(buys.length, sells.length, volume(buys), volume(sells)),
    windowMinutes,
    asOf,
    coverage: 'sample',
    earliestTradeAt: Math.min(...sample.map(({ timestamp }) => timestamp)),
    latestTradeAt: Math.max(...sample.map(({ timestamp }) => timestamp)),
  };
}
