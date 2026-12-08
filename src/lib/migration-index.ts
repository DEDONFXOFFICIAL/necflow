import type { PoolSwap } from './market-types';

const windowMs = 24 * 60 * 60 * 1_000;
export const minimumMigrationSwaps = 10;

export type MigrationIndexReading = {
  poolAddress: string;
  poolName: string;
  score: number | null;
  basis: 'usd' | 'swaps';
  entries: number;
  exits: number;
  sampleSize: number;
};

export function summarizeMigrationSwaps(
  swaps: readonly PoolSwap[],
  asOf = Date.now(),
): Omit<MigrationIndexReading, 'poolAddress' | 'poolName'> | null {
  const sample = swaps.filter(({ timestamp }) => timestamp > asOf - windowMs && timestamp <= asOf);
  if (!sample.length) return null;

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
    score: sample.length >= minimumMigrationSwaps ? Math.round((entries / (entries + exits)) * 100) : null,
    basis: useVolume ? 'usd' : 'swaps',
    entries,
    exits,
    sampleSize: sample.length,
  };
}
