import 'server-only';
import { unstable_cache } from 'next/cache';
import { getDailyMarketProfile, getDirectory, getGraveyard, getMarketProfileId } from './coingecko';

const dayMs = 86_400_000;
const samplePerGroup = 5;
type Series = Awaited<ReturnType<typeof getDailyMarketProfile>>;

function byDay(points: Series['prices']) {
  return new Map(points.filter(([at, value]) => Number.isFinite(at) && Number.isFinite(value) && value > 0)
    .map(([at, value]) => [Math.floor(at / dayMs), value]));
}

function profile(prices: Map<number, number>, volumes: Map<number, number>, day: number) {
  const current = prices.get(day);
  const earlier = prices.get(day - 7);
  if (!current || !earlier) return null;
  let recent = 0;
  let prior = 0;
  for (let i = 0; i < 7; i++) {
    const a = volumes.get(day - i);
    const b = volumes.get(day - i - 7);
    if (!a || !b) return null;
    recent += a;
    prior += b;
  }
  return { price: current, change: (current / earlier - 1) * 100, volumeRatio: recent / prior };
}

export const compareGraveyard = unstable_cache(async (mint: string) => {
  const id = await getMarketProfileId(mint);
  if (!id) return { reason: 'CoinGecko has no listed daily market history for this token.' };
  const current = await getDailyMarketProfile(id);
  const asOfDay = Math.floor(Date.now() / dayMs);
  const currentPrices = byDay(current.prices);
  const currentVolumes = byDay(current.volumes);
  // The current-day candle can be incomplete.
  const anchorDay = asOfDay - 1;
  const target = profile(currentPrices, currentVolumes, anchorDay);
  if (!target) return { reason: 'The token needs two complete weeks of daily price and volume coverage.' };
  if (target.change > -5 || target.volumeRatio >= 1)
    return { reason: 'This comparison needs a price decline of at least 5% and lower weekly volume.' };

  const [deceased, live] = await Promise.allSettled([getGraveyard('', 1, 5_000), getDirectory('', 'meme', 'cap', 2)]);
  const graveyard = deceased.status === 'fulfilled' ? deceased.value.rows : [];
  const graveyardIds = new Set(graveyard.map(row => row.id));
  const controls = live.status === 'fulfilled' ? live.value.rows : [];
  const candidates = [
    ...graveyard.filter(row => row.id !== id).slice(0, samplePerGroup)
      .map(row => ({ ...row, group: 'graveyard' as const, since: Math.ceil(Date.parse(row.peakDate) / dayMs) })),
    ...controls.filter(row => row.id !== id && !graveyardIds.has(row.id) && row.cap !== null && row.cap >= 5_000)
      .slice(0, samplePerGroup).map(row => ({ ...row, group: 'listed' as const, since: asOfDay - 165 })),
  ];
  const checked = await Promise.allSettled(candidates.map(async row => {
    const history = await getDailyMarketProfile(row.id);
    const prices = byDay(history.prices);
    const volumes = byDay(history.volumes);
    let eligible = false;
    let best: { day: number; current: NonNullable<ReturnType<typeof profile>>; next: number; distance: number } | undefined;
    for (let day = Math.max(asOfDay - 165, row.since); day < asOfDay - 14; day++) {
      const current = profile(prices, volumes, day);
      const next = prices.get(day + 14);
      if (!current || !next) continue;
      eligible = true;
      const changeGap = Math.abs(current.change - target.change);
      const volumeGap = Math.abs(Math.log2(current.volumeRatio / target.volumeRatio));
      if (current.change >= 0 || current.volumeRatio >= 1 || changeGap > 10 || volumeGap > 1) continue;
      const distance = changeGap / 10 + volumeGap;
      if (!best || distance < best.distance) best = { day, current, next, distance };
    }
    return { group: row.group, eligible, match: best ? {
      group: row.group, mint: row.address, symbol: row.symbol, logo: row.logo, at: best.day * dayMs,
      change: best.current.change, volumeChange: (best.current.volumeRatio - 1) * 100,
      after: (best.next / best.current.price - 1) * 100,
    } : null };
  }));
  const valid = checked.flatMap(result => result.status === 'fulfilled' && result.value.eligible ? [result.value] : []);
  const matches = valid.flatMap(row => row.match ? [row.match] : []);
  return {
    asOf: anchorDay * dayMs, change: target.change, volumeChange: (target.volumeRatio - 1) * 100,
    screened: {
      graveyard: candidates.filter(row => row.group === 'graveyard').length,
      listed: candidates.filter(row => row.group === 'listed').length,
    },
    covered: {
      graveyard: valid.filter(row => row.group === 'graveyard').length,
      listed: valid.filter(row => row.group === 'listed').length,
    },
    matches,
  };
}, ['nectrader-graveyard-lookalikes-v1'], { revalidate: 900 });
