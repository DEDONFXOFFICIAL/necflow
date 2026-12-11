import 'server-only';
import { unstable_cache } from 'next/cache';
import { getDirectory, getYoungTokenStats } from './coingecko';
import { isMint, type MigrationRadarData, type RadarDestination, type RadarSource } from './market-types';
import { getMigrationTrace } from './migration-trace';
import { flowBucket } from './trace-types';

// Migration Radar: follow the sellers of the biggest Solana meme tokens to the next token they bought,
// and keep the young, small tokens they moved into. Nothing is hard-coded: the big tokens and the
// destinations both come from live CoinGecko data and the 30-day seller trace.
export const radarRules = { sources: 10, minSourceCap: 20_000_000, maxAgeDays: 30, maxCap: 5_000_000, minVolume: 1_000, minTraders: 10 };
const dayMs = 86_400_000;

// A seller trace takes 40-55 seconds, so only two run at once in an instance; the rest wait their turn.
let running = 0;
const waiting: (() => void)[] = [];
async function turn<T>(work: () => Promise<T>) {
  if (running >= 2) await new Promise<void>(resolve => waiting.push(resolve));
  running++;
  try {
    return await work();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

/** Where one big token's sellers went next, kept for three hours. */
const sourceMoves = unstable_cache(async (mint: string) => turn(async () => {
  const trace = await getMigrationTrace(mint, '30d');
  const moves = trace.laterBuys
    .filter(row => flowBucket(row.asset.group) === 'tokens' && row.asset.mint && isMint(row.asset.mint) && row.asset.mint !== mint)
    .map(row => ({ mint: row.asset.mint!, symbol: row.asset.label, logo: row.asset.logo, at: row.at }));
  return { followed: trace.followUp?.sellers ?? trace.sells.matched, moves };
}), ['radar-big-community-moves-v1'], { revalidate: 10_800 });

const bigCommunities = unstable_cache(async () => {
  const page = await getDirectory('', 'meme', 'volume', 1);
  return page.rows
    .filter(row => row.address && isMint(row.address) && (row.cap ?? 0) >= radarRules.minSourceCap)
    .slice(0, radarRules.sources)
    .map(row => ({ mint: row.address!, symbol: row.symbol, name: row.name, logo: row.logo, cap: row.cap }));
}, ['radar-big-communities-v1'], { revalidate: 3_600 });

const pause = (ms: number) => new Promise<null>(resolve => setTimeout(() => resolve(null), ms));

/** The radar from every big token read so far, plus the reads still running (to finish after the response). */
export async function getMigrationRadar(): Promise<{ data: MigrationRadarData; pending: Promise<unknown>[] }> {
  const big = await bigCommunities();
  const pending: Promise<unknown>[] = [];
  const reads = await Promise.all(big.map(async source => {
    const work = sourceMoves(source.mint);
    const result = await Promise.race([work.catch(() => null), pause(2_500)]);
    if (!result) pending.push(work.catch(() => null));
    return { source, result };
  }));
  const sourceMints = new Set(big.map(source => source.mint));
  const found = new Map<string, { mint: string; firstAt: number; sellers: number; from: Map<string, { mint: string; symbol: string; logo?: string; count: number }> }>();
  for (const { source, result } of reads) {
    for (const move of result?.moves ?? []) {
      if (sourceMints.has(move.mint)) continue;
      const row = found.get(move.mint) ?? { mint: move.mint, firstAt: move.at, sellers: 0, from: new Map() };
      row.sellers++;
      row.firstAt = Math.min(row.firstAt, move.at);
      const from = row.from.get(source.mint) ?? { mint: source.mint, symbol: source.symbol, logo: source.logo, count: 0 };
      from.count++;
      row.from.set(source.mint, from);
      found.set(move.mint, row);
    }
  }
  const stats = found.size ? await getYoungTokenStats([...found.keys()].sort()).catch(() => []) : [];
  const byMint = new Map(stats.map(row => [row.token.address, row]));
  const now = Date.now();
  const left = { old: 0, big: 0, quiet: 0, unknown: 0 };
  const rows: RadarDestination[] = [];
  for (const row of found.values()) {
    const info = byMint.get(row.mint);
    if (!info || info.launched === null) { left.unknown++; continue; }
    const ageDays = (now - info.launched) / dayMs;
    if (ageDays > radarRules.maxAgeDays) { left.old++; continue; }
    if (info.cap !== null && info.cap > radarRules.maxCap) { left.big++; continue; }
    const traders = (info.buyers ?? 0) + (info.sellers ?? 0);
    if ((info.volume ?? 0) < radarRules.minVolume || traders < radarRules.minTraders) { left.quiet++; continue; }
    const share = traders ? (info.buyers ?? 0) / traders : 0;
    rows.push({
      token: info.token, cap: info.cap, ageDays, sellers: row.sellers, firstAt: row.firstAt,
      from: [...row.from.values()].sort((a, b) => b.count - a.count),
      buyers: info.buyers, sellers24: info.sellers, change: info.change,
      status: (info.change ?? 0) <= -50 ? 'falling' : share >= 0.5 ? 'growing' : 'cooling',
    });
  }
  const order = { growing: 0, cooling: 1, falling: 2 };
  rows.sort((a, b) => b.from.length - a.from.length || b.sellers - a.sellers || order[a.status] - order[b.status] || a.ageDays - b.ageDays);
  const sources: RadarSource[] = reads.map(({ source, result }) => ({
    ...source, status: result ? 'read' : 'reading', followed: result?.followed ?? 0, moved: result?.moves.length ?? 0,
  }));
  return {
    data: { sources, rows: rows.slice(0, 30), left, rules: { maxAgeDays: radarRules.maxAgeDays, maxCap: radarRules.maxCap, minSourceCap: radarRules.minSourceCap }, asOf: now },
    pending,
  };
}
