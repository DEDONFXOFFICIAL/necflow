import { getPositionTradeSample } from './coingecko';

export async function comparePosition(mint: string, owner: string) {
  const source = await getPositionTradeSample(mint);
  const now = Date.now();
  const dayAgo = now - 24 * 3_600_000;
  const rows = source.filter(({ time, side }) => side === 'buy' && time >= dayAgo && time <= now);
  const buys = new Map<string, number>();
  for (const { address, time } of rows) {
    buys.set(address, Math.min(time, buys.get(address) ?? time));
  }
  const entry = buys.get(owner) ?? null;
  buys.delete(owner);
  const peers = buys.size;
  const earlier = entry === null ? 0 : [...buys.values()].filter(time => time < entry).length;
  return {
    entry,
    percentEarlier: entry !== null && peers >= 10 ? earlier / peers * 100 : null,
    peers,
    trades: rows.length,
    first: rows.length ? Math.min(...rows.map(({ time }) => time)) : null,
    last: rows.length ? Math.max(...rows.map(({ time }) => time)) : null,
  };
}
