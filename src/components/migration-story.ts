import { bucketLabels, flowBucket, sampleDays, traceRangeDays, type FlowBucket, type MigrationTrace, type TraceRoute } from '../lib/trace-types';
import { percent } from './migration-data';

// Plain-English reading of a migration trace. Every sentence comes from rules over the
// trace's own numbers, so it never states more than the sample shows.

export type Verdict = 'accumulating' | 'exiting' | 'rotating' | 'balanced' | 'unclear';
export const verdictLabels: Record<Verdict, string> = {
  accumulating: 'Accumulating', exiting: 'Exiting', rotating: 'Rotating out', balanced: 'Balanced', unclear: 'Not enough data',
};
type Part = string | null;
export type Story = { verdict: Verdict; headline: string; lines: string[]; basis: string;
  parts: { inflow: Part; payout: Part; next: Part; trend: Part } };

const share = (part: number, whole: number) => whole > 0 ? part / whole : 0;
const pct = (value: number) => percent.format(value);
const list = new Intl.ListFormat('en-US');

export function windowPhrase(trace: MigrationTrace) {
  const days = sampleDays(trace);
  if (days === null) return 'in the latest trades';
  return days < traceRangeDays ? `since launch ${days === 1 ? 'a day' : `${days} days`} ago` : `over the last ${traceRangeDays} days`;
}

function buckets(routes: TraceRoute[]) {
  const total = routes.reduce((sum, row) => sum + row.usd, 0);
  const sums = new Map<FlowBucket, number>();
  const tokens = new Map<string, number>();
  for (const row of routes) {
    const bucket = flowBucket(row.asset.group);
    sums.set(bucket, (sums.get(bucket) ?? 0) + row.usd);
    if (bucket === 'tokens') tokens.set(row.asset.label, (tokens.get(row.asset.label) ?? 0) + row.usd);
  }
  const ranked = [...sums.entries()].filter(([, usd]) => usd > 0).sort((a, b) => b[1] - a[1])
    .map(([bucket, usd]) => ({ bucket, share: share(usd, total) }));
  const named = [...tokens.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([label, usd]) => ({ label, share: share(usd, total) }));
  return { total, ranked, named };
}

const bucketName = (bucket: FlowBucket) => bucket === 'tokens' ? 'other tokens' : bucket === 'unresolved' ? 'untraced sources' : bucketLabels[bucket].replace('Stablecoins', 'stablecoins');

function inflow(trace: MigrationTrace, symbol: string, window: string) {
  const { ranked, named } = buckets(trace.origins);
  const known = ranked.filter(row => row.bucket !== 'unresolved');
  if (!known.length) return null;
  const [lead, next] = known;
  let text = `Most money coming into ${symbol} ${window} came from ${bucketName(lead.bucket)} (${pct(lead.share)})`;
  text += next ? `, then ${bucketName(next.bucket)} (${pct(next.share)}).` : '.';
  if (named.length) text += ` Some buyers came from other tokens first: ${list.format(named.map(row => `${row.label} (${pct(row.share)})`))}.`;
  const untraced = ranked.find(row => row.bucket === 'unresolved')?.share ?? 0;
  if (untraced >= 0.15) text += ` The source of ${pct(untraced)} could not be traced.`;
  return text;
}

function payout(trace: MigrationTrace) {
  const { ranked } = buckets(trace.destinations);
  const known = ranked.filter(row => row.bucket !== 'unresolved').slice(0, 2);
  if (!known.length) return null;
  return `Sellers were paid mostly in ${list.format(known.map(row => `${bucketName(row.bucket)} (${pct(row.share)})`))}.`;
}

function nextMoves(trace: MigrationTrace) {
  const follow = trace.followUp;
  const buys = trace.laterBuys;
  if (!follow?.sellers && !buys.length) return null;
  const rotated = buys.filter(row => flowBucket(row.asset.group) === 'tokens');
  const parked = buys.length - rotated.length;
  const names = [...new Set(rotated.map(row => row.asset.label))].slice(0, 3);
  const followed = follow?.sellers ?? buys.length;
  const waiting = follow ? Math.max(0, follow.sellers - follow.bought) : 0;
  const parts = [
    rotated.length ? `${rotated.length} moved into other tokens (${list.format(names)})` : null,
    parked ? `${parked} bought SOL or stablecoins` : null,
    waiting ? `${waiting} ${waiting === 1 ? 'has' : 'have'} not bought anything since (still holding the payout, or moved it elsewhere)` : null,
  ].filter(Boolean) as string[];
  let text = `We followed ${followed} sellers from their sale until today (up to ${follow?.days ?? traceRangeDays} days): ${list.format(parts)}.`;
  const later = buys.map(row => row.afterHours).filter((hours): hours is number => hours !== undefined);
  const slow = later.filter(hours => hours > 24);
  if (slow.length) {
    const longest = Math.max(...slow) / 24;
    text += ` ${slow.length} of those buys came more than a day later, up to ${longest < 1.5 ? '1 day' : `${Math.round(longest)} days`} after the sale.`;
  }
  return text;
}

function trendLine(trace: MigrationTrace) {
  const slices = trace.trend?.filter(row => row.buyUsd + row.sellUsd > 0) ?? [];
  if (slices.length < 4) return null;
  const net = (rows: typeof slices) => {
    const buy = rows.reduce((sum, row) => sum + row.buyUsd, 0);
    const sell = rows.reduce((sum, row) => sum + row.sellUsd, 0);
    return share(buy - sell, buy + sell);
  };
  const selling = slices.filter(row => row.sellUsd > row.buyUsd).length;
  const third = Math.max(1, Math.floor(slices.length / 3));
  const early = net(slices.slice(0, third));
  const recent = net(slices.slice(-third));
  const shift = recent - early;
  const direction = shift > 0.15 ? 'Buying has picked up recently compared with the start of the window.'
    : shift < -0.15 ? 'Selling has grown recently compared with the start of the window.'
    : 'The balance has been fairly steady across the window.';
  return `Large sellers outweighed buyers in ${selling} of ${slices.length} periods. ${direction}`;
}

export function netFlow(trace: MigrationTrace) {
  const slices = trace.trend ?? [];
  const buy = slices.length ? slices.reduce((sum, row) => sum + row.buyUsd, 0) : trace.buys.sampleUsd;
  const sell = slices.length ? slices.reduce((sum, row) => sum + row.sellUsd, 0) : trace.sells.sampleUsd;
  return buy + sell > 0 ? { buy, sell, net: (buy - sell) / (buy + sell) } : null;
}

export function migrationVerdict(trace: MigrationTrace): Verdict {
  const flow = netFlow(trace);
  if (!flow || (!trace.buys.matched && !trace.sells.matched)) return 'unclear';
  const heat = trace.heat?.score ?? 0;
  if (heat >= 0.4) return 'rotating';
  if (flow.net >= 0.1) return 'accumulating';
  if (flow.net <= -0.1) return heat >= 0.15 ? 'rotating' : 'exiting';
  return 'balanced';
}

function headline(trace: MigrationTrace, symbol: string, verdict: Verdict) {
  const flow = netFlow(trace);
  const rotated = [...new Set(trace.laterBuys.filter(row => flowBucket(row.asset.group) === 'tokens').map(row => row.asset.label))].slice(0, 2);
  const into = rotated.length ? `, mainly into ${list.format(rotated)}` : '';
  const sold = flow ? pct(share(flow.sell, flow.buy + flow.sell)) : '';
  switch (verdict) {
    case 'accumulating': return `More money is coming into ${symbol} than leaving it. Buyers made up ${flow ? pct(share(flow.buy, flow.buy + flow.sell)) : 'most'} of the large trades.`;
    case 'rotating': {
      const lead = !flow || Math.abs(flow.net) < 0.1 ? `Buying and selling of ${symbol} are roughly balanced, but`
        : flow.net > 0 ? `More money is coming into ${symbol} than leaving, but` : `More money is leaving ${symbol} than coming in, and`;
      return `${lead} ${pct(trace.heat?.score ?? 0)} of the reviewed sell value moved into other tokens${into}.`;
    }
    case 'exiting': return `More money is leaving ${symbol} than coming in (${sold} of large trades were sells). So far, the sellers we followed mostly stayed in SOL or stablecoins rather than buying a new coin.`;
    case 'balanced': return `Money is moving into and out of ${symbol} at about the same rate.`;
    default: return `There is not enough reviewed trading to read ${symbol}'s flows yet.`;
  }
}

export function migrationStory(trace: MigrationTrace, symbol: string): Story {
  const window = windowPhrase(trace);
  const verdict = migrationVerdict(trace);
  const parts = { inflow: inflow(trace, symbol, window), payout: payout(trace), next: nextMoves(trace), trend: trendLine(trace) };
  const lines = Object.values(parts).filter(Boolean) as string[];
  const covered = trace.sells.sampleUsd > 0 ? ` (${pct(share(trace.sells.matchedUsd, trace.sells.sampleUsd))} of sampled sell value)` : '';
  const basis = `Based on the largest trades of ${trace.sells.matched} of ${trace.sells.wallets} sellers${covered} and ${trace.buys.matched} of ${trace.buys.wallets} buyers ${window}. Addresses are a sample, not every holder.`;
  return { verdict, headline: headline(trace, symbol, verdict), lines, basis, parts };
}
