import type { PoolSwap } from './market-types';

const minuteMs = 60_000;
const fastWindowMinutes = 15;
const quietWindowMinutes = 60;
export const minimumMigrationSwaps = 10;
export const migrationRefreshSeconds = 15;

export type MigrationIndexReading = {
  poolAddress: string;
  poolName: string;
  score: number | null;
  basis: 'usd' | 'swaps';
  entries: number;
  exits: number;
  sampleSize: number;
  windowMinutes: number;
  latestTradeAt: number;
};

export function summarizeMigrationSwaps(
  swaps: readonly PoolSwap[],
  asOf = Date.now(),
): Omit<MigrationIndexReading, 'poolAddress' | 'poolName'> | null {
  const recent = swaps.filter(({ timestamp }) => timestamp > asOf - quietWindowMinutes * minuteMs && timestamp <= asOf);
  if (!recent.length) return null;

  const fastSample = recent.filter(({ timestamp }) => timestamp > asOf - fastWindowMinutes * minuteMs);
  const useFastWindow = fastSample.length >= minimumMigrationSwaps;
  const sample = useFastWindow ? fastSample : recent;

  const volumes = sample.map(({ volume }) => volume ?? 0);
  const useVolume = volumes.every((amount) => Number.isFinite(amount) && amount > 0)
    && Number.isFinite(volumes.reduce((sum, amount) => sum + amount, 0));
  let entries = 0;
  let exits = 0;
  for (const [index, { side }] of sample.entries()) {
    const amount = useVolume ? volumes[index] : 1;
    if (side === 'Buy') entries += amount;
    else exits += amount;
  }

  return {
    score: sample.length >= minimumMigrationSwaps ? Math.round((entries / (entries + exits)) * 1_000) / 10 : null,
    basis: useVolume ? 'usd' : 'swaps',
    entries,
    exits,
    sampleSize: sample.length,
    windowMinutes: useFastWindow ? fastWindowMinutes : quietWindowMinutes,
    latestTradeAt: Math.max(...sample.map(({ timestamp }) => timestamp)),
  };
}
