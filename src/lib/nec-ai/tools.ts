import 'server-only';
import { after } from 'next/server';
import { people, migrationStory, verdictLabels } from '../../components/migration-story';
import { getGraveyard, getProfile, getRadar, searchTokens } from '../coingecko';
import { isMint, type Asset } from '../market-types';
import { getMigrationRadar } from '../migration-radar';
import { getMigrationTrace } from '../migration-trace';
import { bucketLabels, sampleDays } from '../trace-types';
import { migrationDestinations } from '../trader-destinations';

// Nec AI's tools. Each one wraps a NecFlow function the website already uses, so every number the model
// sees comes from the same CoinGecko-backed data as the pages. Results are compact JSON for the model, plus
// an optional card the chat draws for the reader.

export type BriefCard = {
  kind: 'brief';
  token: { id: string; symbol: string; name: string; logo?: string; mint: string };
  verdict: string; headline: string; window: string;
  buys: number; sells: number;
  followed: number; joined: number; parked: number;
  heat: number | null;
  destinations: { symbol: string; mint: string; logo?: string; sellers: number; share: number }[];
  arrived: { label: string; buyers: number }[];
  coverage: { sellers: number; sellersSeen: number; buyers: number; buyersSeen: number };
};
export type RadarCard = {
  kind: 'radar';
  rows: { symbol: string; name: string; mint: string; logo?: string; ageDays: number; cap: number | null; sellers: number; from: string[]; status: string; change: number | null }[];
};
export type Card = BriefCard | RadarCard;
export type ToolOutput = { result: unknown; card?: Card; status?: string };

const pct = (value: number) => Math.round(value * 1000) / 10;
const wait = <T>(work: Promise<T>, ms: number) =>
  Promise.race([work.then(value => ({ value })), new Promise<null>(resolve => setTimeout(() => resolve(null), ms))]);

/** A token from a ticker, name, CoinGecko id or Solana mint. */
async function resolveToken(query: string): Promise<Asset | null> {
  const text = query.trim();
  if (!text) return null;
  const rows = await searchTokens(text).catch(() => []);
  const exact = rows.find(row => row.address && (row.address === text || row.symbol.toLowerCase() === text.toLowerCase().replace(/^\$/, '')));
  return exact ?? rows.find(row => row.address) ?? (isMint(text) ? { id: text, symbol: text.slice(0, 4), name: text, kind: 'tokens', address: text } : null);
}

async function brief(query: string, budgetMs: number): Promise<ToolOutput> {
  const token = await resolveToken(query);
  if (!token?.address) return { result: { error: `No Solana token matched "${query}".` } };
  const mint = token.address;
  const work = Promise.all([getMigrationTrace(mint, '30d'), migrationDestinations(mint, 'standard')]);
  const done = await wait(work, budgetMs);
  if (!done) {
    // Keep reading after the answer, so asking again in a minute finds it ready.
    after(() => work.catch(() => null));
    return { result: { token: token.symbol, status: 'still_reading', note: `NecFlow is still reading ${token.symbol}'s 30-day trades. Ask again in about a minute.` } };
  }
  const [trace, moves] = done.value;
  if (!trace.buys.matched && !trace.sells.matched)
    return { result: { token: token.symbol, error: trace.reason ?? 'No reviewed trades were found for this token.' } };
  const story = migrationStory(trace, token.symbol);
  const arrivedRaw = people(trace.origins);
  const arrived = arrivedRaw.ranked.filter(row => row.bucket !== 'unresolved').slice(0, 3)
    .map(row => ({ label: bucketLabels[row.bucket], buyers: row.count }));
  const named = arrivedRaw.named.map(row => ({ label: row.label, buyers: row.count }));
  const followed = moves.followed ?? trace.sells.matched;
  const joined = moves.rows.reduce((sum, row) => sum + row.count, 0);
  const totalBuys = moves.purchases || 1;
  const destinations = moves.rows.slice(0, 6).map(row => ({ symbol: row.symbol, mint: row.mint, logo: row.logo, sellers: row.count, share: row.count / totalBuys }));
  const buys = (trace.trend ?? []).reduce((sum, row) => sum + row.buys, 0) || trace.buys.trades;
  const sells = (trace.trend ?? []).reduce((sum, row) => sum + row.sells, 0) || trace.sells.trades;
  const days = sampleDays(trace);
  const window = trace.window === '30d' ? (days && days < 30 ? `since launch (${days} days)` : 'last 30 days') : 'latest trades in the main pool';
  const card: BriefCard = {
    kind: 'brief', token: { id: token.id, symbol: token.symbol, name: token.name, logo: token.logo, mint },
    verdict: verdictLabels[story.verdict], headline: story.headline, window, buys, sells,
    followed, joined, parked: moves.parked, heat: trace.heat?.score ?? null, destinations, arrived,
    coverage: { sellers: trace.sells.matched, sellersSeen: trace.sells.wallets, buyers: trace.buys.matched, buyersSeen: trace.buys.wallets },
  };
  return {
    card,
    result: {
      token: { symbol: token.symbol, name: token.name, mint },
      window,
      verdict: card.verdict,
      headline: story.headline,
      sampled_trades: { buys, sells },
      sellers_followed_after_sale: followed,
      followed_sellers_who_bought_another_token: joined,
      followed_sellers_who_parked_in_sol_or_stables: moves.parked,
      migration_heat_percent: card.heat === null ? null : pct(card.heat),
      next_tokens_bought_by_sellers: destinations.map(row => ({ symbol: row.symbol, mint: row.mint, sellers: row.sellers, percent_of_followed_next_buys: pct(row.share) })),
      new_holders_arrived_with: arrived,
      new_holders_came_from_other_communities: named,
      coverage: {
        sellers_reviewed: card.coverage.sellers, sellers_in_sample: card.coverage.sellersSeen,
        sellers_reviewed_percent: card.coverage.sellersSeen ? pct(card.coverage.sellers / card.coverage.sellersSeen) : null,
        buyers_reviewed: card.coverage.buyers, buyers_in_sample: card.coverage.buyersSeen,
        buyers_reviewed_percent: card.coverage.buyersSeen ? pct(card.coverage.buyers / card.coverage.buyersSeen) : null,
      },
      notes: [trace.limitReason, moves.reason].filter(Boolean),
    },
  };
}

export const toolSpecs = [
  {
    name: 'find_token',
    description: 'Find Solana tokens by ticker, name or mint address. Use it when a name is ambiguous or before a brief on an unfamiliar token.',
    parameters: { type: 'object', properties: { query: { type: 'string', description: 'Ticker, name or mint' } }, required: ['query'], additionalProperties: false },
  },
  {
    name: 'migration_brief',
    description: "A token's 30-day community migration: verdict, sampled buys and sells, where followed sellers went next (by number of sellers), what new holders arrived with, Migration Heat and sample coverage. Takes up to a minute for a token not read recently.",
    parameters: { type: 'object', properties: { token: { type: 'string', description: 'Ticker, name, CoinGecko id or mint' } }, required: ['token'], additionalProperties: false },
  },
  {
    name: 'compare_tokens',
    description: 'Migration briefs for 2 to 4 tokens side by side, for comparisons such as which community is rotating out more, or which has higher Migration Heat. Also returns the tokens their sellers both moved into.',
    parameters: { type: 'object', properties: { tokens: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 4 } }, required: ['tokens'], additionalProperties: false },
  },
  {
    name: 'migration_radar',
    description: "Young tokens (under 30 days old, under $5M market cap) that sellers of today's biggest Solana meme tokens moved into, with how many sellers and from which big tokens, plus today's top trending Solana tokens.",
    parameters: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'token_market',
    description: 'Live market data for one token: price, market cap, FDV, 24h volume and change, rank, categories and a short description.',
    parameters: { type: 'object', properties: { token: { type: 'string' } }, required: ['token'], additionalProperties: false },
  },
  {
    name: 'graveyard',
    description: 'Solana tokens that fell below a market cap after peaking at $800K or more, with their peak and the drop from it.',
    parameters: { type: 'object', properties: { below: { type: 'number', enum: [500, 1000, 5000], description: 'Current market cap ceiling in USD' } }, additionalProperties: false },
  },
] as const;

export type ToolName = (typeof toolSpecs)[number]['name'];

/** Runs one tool. Errors come back as a result the model can explain, never as a thrown error. */
export async function runTool(name: string, input: Record<string, unknown>): Promise<ToolOutput> {
  try {
    switch (name) {
      case 'find_token': {
        const rows = await searchTokens(String(input.query ?? ''));
        return { result: rows.slice(0, 6).map(row => ({ symbol: row.symbol, name: row.name, id: row.id, mint: row.address })) };
      }
      case 'migration_brief':
        return await brief(String(input.token ?? ''), 50_000);
      case 'compare_tokens': {
        const tokens = (Array.isArray(input.tokens) ? input.tokens : []).map(String).slice(0, 4);
        if (tokens.length < 2) return { result: { error: 'Give at least two tokens to compare.' } };
        const briefs = await Promise.all(tokens.map(token => brief(token, 55_000)));
        const sets = briefs.map(entry => new Set(entry.card?.kind === 'brief' ? entry.card.destinations.map(row => row.mint) : []));
        const first = briefs.find(entry => entry.card?.kind === 'brief')?.card as BriefCard | undefined;
        const shared = first ? first.destinations.filter(row => sets.filter(set => set.has(row.mint)).length >= 2).map(row => row.symbol) : [];
        return { result: { briefs: briefs.map(entry => entry.result), shared_next_tokens: shared } };
      }
      case 'migration_radar': {
        const [{ data }, trending] = await Promise.all([getMigrationRadar(), getRadar(1).catch(() => null)]);
        const rows = data.rows.slice(0, 12).map(row => ({
          symbol: row.token.symbol, name: row.token.name, mint: row.token.address ?? row.token.id, logo: row.token.logo,
          ageDays: Math.round(row.ageDays * 10) / 10, cap: row.cap, sellers: row.sellers, from: row.from.map(from => from.symbol),
          status: row.status, change: row.change,
        }));
        const reading = data.sources.filter(source => source.status === 'reading').length;
        return {
          card: rows.length ? { kind: 'radar', rows } : undefined,
          result: {
            young_destinations: rows.map(({ logo: _logo, ...row }) => ({ ...row, buyers_24h: data.rows.find(item => item.token.symbol === row.symbol)?.buyers ?? null, sellers_24h: data.rows.find(item => item.token.symbol === row.symbol)?.sellers24 ?? null })),
            big_communities_followed: data.sources.filter(source => source.status === 'read').map(source => source.symbol),
            big_communities_still_reading: reading,
            trending_now: (trending?.rows ?? []).slice(0, 10).map(pool => ({ symbol: pool.token.symbol, change_24h: pool.change, buys: pool.buys, sells: pool.sells })),
          },
        };
      }
      case 'token_market': {
        const token = await resolveToken(String(input.token ?? ''));
        if (!token) return { result: { error: 'No Solana token matched.' } };
        const profile = await getProfile(token.id);
        return { result: {
          symbol: profile.symbol, name: profile.name, mint: profile.address, price_usd: profile.price, market_cap_usd: profile.cap,
          fdv_usd: profile.fdv ?? null, volume_24h_usd: profile.volume, change_24h_percent: profile.change, rank: profile.rank,
          categories: profile.categories?.slice(0, 6), description: profile.description.slice(0, 400),
        } };
      }
      case 'graveyard': {
        const below = [500, 1000, 5000].includes(Number(input.below)) ? Number(input.below) : 5000;
        const page = await getGraveyard('', 1, below);
        return { result: page.rows.slice(0, 15).map(row => ({
          symbol: row.symbol, name: row.name, mint: row.address, market_cap_usd: row.cap, peak_cap_usd: row.peakCap, peak_date: row.peakDate,
          down_from_peak_percent: Math.round(row.fromPeak * 10) / 10,
        })) };
      }
      default:
        return { result: { error: `Unknown tool ${name}.` } };
    }
  } catch (error) {
    return { result: { error: error instanceof Error ? error.message : 'The data source did not answer.' } };
  }
}

export const toolStatus: Record<string, (input: Record<string, unknown>) => string> = {
  find_token: input => `Looking up ${String(input.query ?? 'the token')}`,
  migration_brief: input => `Reading ${String(input.token ?? 'the token')}'s 30-day community moves`,
  compare_tokens: input => `Comparing ${(Array.isArray(input.tokens) ? input.tokens : []).map(String).join(', ')}`,
  migration_radar: () => 'Checking where big communities are moving',
  token_market: input => `Getting ${String(input.token ?? 'the token')}'s market data`,
  graveyard: () => 'Opening the Graveyard',
};
