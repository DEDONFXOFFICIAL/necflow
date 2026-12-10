import { bucketLabels, flowBucket, sampleDays, traceRangeDays, type FlowBucket, type MigrationTrace, type TraceAsset, type TraceRoute } from '../lib/trace-types';
import { peopleWeights, percent } from './migration-data';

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
const plural = (count: number, one: string, many = one + 's') => `${count} ${count === 1 ? one : many}`;

function people(routes: TraceRoute[]) {
  const weights = peopleWeights(routes);
  const sums = new Map<FlowBucket, number>();
  const tokens = new Map<string, number>();
  routes.forEach((row, index) => {
    const bucket = flowBucket(row.asset.group);
    sums.set(bucket, (sums.get(bucket) ?? 0) + weights[index]);
    if (bucket === 'tokens') tokens.set(row.asset.label, (tokens.get(row.asset.label) ?? 0) + weights[index]);
  });
  const total = Math.round(weights.reduce((sum, weight) => sum + weight, 0));
  const ranked = [...sums.entries()].map(([bucket, count]) => ({ bucket, count: Math.max(1, Math.round(count)) }))
    .sort((a, b) => b.count - a.count);
  const named = [...tokens.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([label, count]) => ({ label, count: Math.max(1, Math.round(count)) }));
  return { total, ranked, named };
}

/** Large buys and sells in the sample: the crowd arriving and leaving. */
export function crowd(trace: MigrationTrace) {
  const slices = trace.trend ?? [];
  const buyers = slices.length ? slices.reduce((sum, row) => sum + row.buys, 0) : trace.buys.trades;
  const sellers = slices.length ? slices.reduce((sum, row) => sum + row.sells, 0) : trace.sells.trades;
  return buyers + sellers > 0 ? { buyers, sellers } : null;
}

function inflow(trace: MigrationTrace, symbol: string, window: string) {
  const crowdIn = people(trace.origins);
  const money = buckets(trace.origins);
  const known = crowdIn.ranked.filter(row => row.bucket !== 'unresolved');
  if (!known.length) return null;
  const [lead, next] = known;
  const value = money.ranked.find(row => row.bucket === lead.bucket)?.share;
  let text = `Most new holders ${window} arrived with ${bucketName(lead.bucket)}: ${lead.count} of the ${plural(crowdIn.total, 'buyer')} we reviewed${value ? ` (${pct(value)} of the money)` : ''}`;
  text += next ? `, then ${bucketName(next.bucket)} (${next.count}).` : '.';
  if (crowdIn.named.length) text += ` Some came over from other communities first: ${list.format(crowdIn.named.map(row => `${row.label} (${row.count})`))}.`;
  const untraced = crowdIn.ranked.find(row => row.bucket === 'unresolved')?.count ?? 0;
  if (untraced && untraced / Math.max(1, crowdIn.total) >= 0.15) text += ` Where ${plural(untraced, 'buyer')} came from could not be traced.`;
  return text;
}

function payout(trace: MigrationTrace) {
  const crowdOut = people(trace.destinations);
  const known = crowdOut.ranked.filter(row => row.bucket !== 'unresolved').slice(0, 2);
  if (!known.length) return null;
  return `Sellers took their exit mostly in ${list.format(known.map(row => `${bucketName(row.bucket)} (${row.count} of ${crowdOut.total})`))}.`;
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
  const people = crowd(trace);
  const rotated = trace.laterBuys.filter(row => flowBucket(row.asset.group) === 'tokens');
  const names = [...new Set(rotated.map(row => row.asset.label))].slice(0, 2);
  const into = names.length ? `, mainly ${list.format(names)}` : '';
  const moneyIn = flow ? pct(share(flow.buy, flow.buy + flow.sell)) : '';
  const moneyOut = flow ? pct(share(flow.sell, flow.buy + flow.sell)) : '';
  const counts = people ? `${plural(people.buyers, 'buy')} against ${plural(people.sellers, 'sell')}` : '';
  const moreIn = people ? people.buyers >= people.sellers : true;
  switch (verdict) {
    case 'accumulating': return moreIn
      ? `More holders are arriving in ${symbol} than leaving: ${counts}, bringing ${moneyIn} of the money.`
      : `Fewer people are buying ${symbol} than selling (${counts}), but the buyers bring more money: ${moneyIn} of the value.`;
    case 'rotating': {
      const followed = trace.followUp?.sellers ?? trace.sells.matched;
      const lead = !people || Math.abs(people.buyers - people.sellers) <= 0.1 * (people.buyers + people.sellers)
        ? `About as many holders are arriving in ${symbol} as leaving, but`
        : moreIn ? `More holders are arriving in ${symbol} than leaving, but` : `More holders are leaving ${symbol} than arriving, and`;
      return `${lead} ${rotated.length} of the ${plural(followed, 'seller')} we followed joined other communities${into}.`;
    }
    case 'exiting': return moreIn
      ? `More people are buying ${symbol} than selling (${counts}), but the sellers move more money: ${moneyOut} of the value left.`
      : `More holders are leaving ${symbol} than arriving: ${counts}. Most sellers we followed parked in SOL or stablecoins rather than joining a new community.`;
    case 'balanced': return people
      ? `About as many people are arriving in ${symbol} as leaving (${counts}), and the money is balanced too.`
      : `Money is moving into and out of ${symbol} at about the same rate.`;
    default: return `There is not enough reviewed trading to read ${symbol}'s community yet.`;
  }
}

/** Another token can share this one's ticker; name it in full so a reader never sees "BONK came from BONK". */
function distinctNames(trace: MigrationTrace, symbol: string): MigrationTrace {
  const ticker = symbol.toLowerCase();
  const rename = <T extends { asset: TraceAsset }>(row: T): T =>
    row.asset.label.toLowerCase() === ticker && row.asset.name ? { ...row, asset: { ...row.asset, label: row.asset.name } } : row;
  return { ...trace, origins: trace.origins.map(rename), destinations: trace.destinations.map(rename), laterBuys: trace.laterBuys.map(rename) };
}

export function migrationStory(source: MigrationTrace, symbol: string): Story {
  const trace = distinctNames(source, symbol);
  const window = windowPhrase(trace);
  const verdict = migrationVerdict(trace);
  const parts = { inflow: inflow(trace, symbol, window), payout: payout(trace), next: nextMoves(trace), trend: trendLine(trace) };
  const lines = Object.values(parts).filter(Boolean) as string[];
  const covered = trace.sells.sampleUsd > 0 ? ` (${pct(share(trace.sells.matchedUsd, trace.sells.sampleUsd))} of sampled sell value)` : '';
  const basis = `Based on the largest trades of ${trace.sells.matched} of ${trace.sells.wallets} sellers${covered} and ${trace.buys.matched} of ${trace.buys.wallets} buyers ${window}. Addresses are a sample, not every holder.`;
  return { verdict, headline: headline(trace, symbol, verdict), lines, basis, parts };
}
