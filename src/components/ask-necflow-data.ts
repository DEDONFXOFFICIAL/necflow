import {
  graveyardCapLimits,
  graveyardPeakCap,
  number,
  usd,
  type GraveyardPage,
  type History,
  type HolderCoverage,
  type PoolActivity,
  type PoolSignal,
  type Section,
  type TokenProfile,
} from '../lib/market-types';
import { coverageText, type MigrationTrace } from '../lib/trace-types';
import { money, percent as sharePercent, rankRoutes } from './migration-data';
import { marketRequest } from './use-market';

export const askSuggestions: Record<Section, readonly string[]> = {
  'migration-index': ['Were there more buys or sells today?', 'How has the price moved this week?'],
  overview: ['How has the price moved this week?', 'What goes into the Health read?'],
  'migration-timeline': ['Where did the sellers go?', 'What does outflow concentration mean?'],
  'community-intelligence': ['How many wallets hold this token?', 'Were there more buys or sells today?'],
  'token-explorer': ['How do I find a specific token?', 'What does market cap tell me?'],
  'migration-radar': ['Which pool is trending?', 'Can Radar tell where the money came from?'],
  graveyard: ['How does a token end up here?', 'Which tokens are below $500?'],
};

const topics = {
  health: /\b(health|score|lifecycle)\b/i,
  flows: /\b(capital|inflows?|outflows?|concentration|proceeds|attribution|sellers? go|sellers? went|how many sellers|where .*sellers?|money (came from|went|go)|migration|later (buys?|purchases?)|buy next|bought next|same (wallets|sellers)|rotat(e|ion)|stables|stablecoins?|profitable|profit|early (entry|position))\b/i,
  search: /\b(find|search|mint)\b/i,
  graveyard: /\b(graveyard|fallen tokens|under \$|below \$|end up here|qualify)\b|\$\s*(500|1,?000|5,?000)\b/i,
  holders: /\b(holders?|wallets? hold|growth|retention|whales?|addresses with a balance)\b/i,
  trading: /\b(buys?|sells?|swaps?|trades?|trading activity)\b/i,
  radar: /\b(radar|pools?|trending|liquidity)\b/i,
  market: /\b(market cap|valuation|volume|worth)\b/i,
  price: /\b(price|trend|perform|performance|doing|up today|down today|fall|fell|dip|drop|dropped|rally|rallied)\b/i,
};

export type AskTopic = keyof typeof topics;

export function readAskQuestion(question: string, section: Section, preceding?: AskTopic) {
  const text = question.trim();
  const explicit = (Object.keys(topics) as AskTopic[]).find((topic) => topics[topic].test(text));
  const followUp = /^(why\b|how (so|come)\b|what (does (this|that|it) mean|about)\b|tell me more\b|can you explain\b|go on\b|and\b)/i.test(text);
  const continuedPrice = preceding === 'price' && /\b(24 hours?|\d+ days?|today|week|months?)\b/i.test(text);
  const destinationPrice = preceding === 'flows' && /\b(its price|that token[’']s price|what about the price|price of (that|the) token)\b/i.test(text);
  const topic = destinationPrice ? 'flows' : explicit ?? (followUp || continuedPrice ? preceding : undefined);
  return {
    topic: section === 'migration-radar' && topic === 'market' ? 'radar' as const : topic,
    followUp: Boolean(topic && (followUp || continuedPrice)),
  };
}

const date = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const percent = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });

type AskContext = {
  section: Section;
  tokenRef: string;
  token?: TokenProfile;
  question: string;
  topic?: AskTopic;
  followUp: boolean;
};

async function priceReply(token: TokenProfile, question: string, followUp: boolean) {
  const days = /\b(90\s?days?|3 months?)\b/i.test(question) ? 90
    : /\b(30\s?days?|month)\b/i.test(question) ? 30
    : /\b(7\s?days?|week)\b/i.test(question) ? 7
    : null;
  if (days) {
    const history = await marketRequest<History>({ op: 'chart', token: token.id, days: String(days) });
    const start = history.points[0];
    const end = history.points.at(-1);
    if (!start || !end || start === end || start[1] <= 0)
      return `I don’t have enough prices to compare ${token.symbol} over that window.`;
    const change = (end[1] / start[1] - 1) * 100;
    const move = change === 0 ? 'stayed flat' : `${change < 0 ? 'fell' : 'rose'} ${percent.format(Math.abs(change))}%`;
    return `${token.symbol} ${move} from ${usd(start[1])} on ${date.format(start[0])} to ${usd(end[1])} on ${date.format(end[0])}.`;
  }
  if (followUp && !/\b(today|now|24 hours?)\b/i.test(question)) {
    return `The price tells me how ${token.symbol} moved. To understand what drove the move, I’d compare trading activity over the same period.`;
  }
  if (token.price === null) return `I don’t have a recent price for ${token.symbol}.`;
  const change = token.change === null ? '' : token.change === 0 ? ' It was flat over 24 hours.'
    : ` It’s ${token.change < 0 ? 'down' : 'up'} ${percent.format(Math.abs(token.change))}% over 24 hours.`;
  return `The latest price I have for ${token.symbol} is ${usd(token.price)}.${change}`;
}

async function holderReply(token: TokenProfile, question: string, followUp: boolean) {
  const definition = 'A holder is a wallet address with a balance. One person can use several addresses.';
  if (followUp || /\b(measure|mean|definition)\b/i.test(question)) return definition;
  const holders = await marketRequest<HolderCoverage>({ op: 'holders', token: token.id });
  const count = holders.count ?? holders.points.at(-1)?.[1];
  if (count === undefined) return `I don’t have a recent holder count for ${token.symbol}. ${definition}`;
  const top = holders.top10 === null ? '' : ` The ten largest addresses hold ${percent.format(holders.top10)}% of the reported supply.`;
  return `About ${number.format(count)} wallet addresses hold ${token.symbol}.${top} ${definition}`;
}

async function tradingReply(token: TokenProfile, followUp: boolean) {
  if (followUp) return 'Trade counts tell you which side made more trades. Compare the dollar amounts to see which side traded more value.';
  if (!token.address) return `I don’t have pool data for ${token.symbol}.`;
  const pool = await marketRequest<PoolActivity | null>({ op: 'pool-activity', token: token.address });
  if (!pool || pool.buys24h === null || pool.sells24h === null)
    return `I don’t have enough pool data to compare buys and sells for ${token.symbol}.`;
  const { buys24h: buys, sells24h: sells } = pool;
  const comparison = buys === sells ? 'Buys and sells were even'
    : buys > sells ? 'There were more buys than sells' : 'There were more sells than buys';
  return `${comparison} in the ${pool.poolName} pool over 24 hours. It recorded ${number.format(buys)} buys and ${number.format(sells)} sells.`;
}

async function graveyardReply(question: string) {
  if (!/\b(show|which|examples?|under|below|list)\b/i.test(question))
    return `A token goes in the Graveyard if its recorded market cap reached ${usd(graveyardPeakCap, true)} and has since dropped below ${usd(graveyardCapLimits[0])}. Each record shows when it peaked and how far back the market cap data goes.`;
  const cap = /\b500\b/.test(question) ? 500 : /\b1,?000\b/.test(question) ? 1_000 : graveyardCapLimits[0];
  const { rows } = await marketRequest<GraveyardPage>({ op: 'graveyard', cap: String(cap) });
  const first = rows[0];
  if (!first) return `I couldn’t verify a former million-dollar token below ${usd(cap)} in the histories I checked.`;
  const results = rows.slice(0, 3).map((row) =>
    `${row.symbol} peaked at ${usd(row.peakCap, true)} and was last reported at ${usd(row.cap)}.`,
  );
  return `Here’s what I found below ${usd(cap)}. ${results.join(' ')}`;
}

async function migrationReply({ section, tokenRef, token, question }: AskContext) {
  if (section === 'migration-radar') return 'Radar shows which pools are active. Open a token?s Timeline to inspect matched wallet trades for its main pool.';
  const profile = token ?? await marketRequest<TokenProfile>({ op: 'token', token: tokenRef });
  if (!profile.address) return 'I couldn?t find a Solana mint address to trace for this token.';
  const trace = await marketRequest<MigrationTrace>({ op: 'migration-evidence', token: profile.address });
  const buying = /\b(inflow|funding|buyers?)\b/i.test(question);
  const side = buying ? 'buy' : 'sell';
  const details = coverageText(trace, side);
  const coverage = buying ? trace.buys : trace.sells;
  if (!coverage.matched) return [trace.reason ?? 'I couldn?t match the sampled trades to usable wallet histories.',
    trace.pool ? details : ''].filter(Boolean).join(' ');
  const routes = rankRoutes(buying ? trace.origins : trace.destinations);
  const leading = routes.find(({ asset }) => asset.group !== 'unresolved' && asset.group !== 'retained');
  const definition = /concentration/i.test(question)
    ? 'Concentration measures how much of the matched volume went through the same route. ' : '';
  const lead = leading
    ? `For ${profile.symbol}, the biggest named ${buying ? 'funding source' : 'destination'} was ${leading.asset.label}. It made up ${sharePercent.format(leading.usd / coverage.matchedUsd)} of the matched volume.`
    : `The matched trades for ${profile.symbol} did not establish a named route for this side.`;
  if (buying) return `${definition}${lead} ${details}`;
  const later = [...trace.laterBuys].sort((a, b) => (b.observedUsd ?? 0) - (a.observedUsd ?? 0))[0];
  const next = later
    ? `I also found ${number.format(trace.laterBuys.length)} of the matched sellers buying a different token later. One bought ${later.asset.label} using ${later.paidWith.label}.${later.observedUsd === null ? '' : ` The matching trade was worth ${money.format(later.observedUsd)}.`}`
    : 'The reviewed sell histories returned no later purchase of a different token.';
  return `${definition}${lead} ${details}\n\n${next} The activity shows where these wallets traded. Profit depends on execution prices and costs.`;
}

export async function getAskReply(context: AskContext) {
  const { section, tokenRef, token, question, topic, followUp } = context;
  switch (topic) {
    case 'health':
      return 'The Health read gives you a quick way to compare price, holder, and trading signals. It scores the signals it can measure out of 100. When some figures are missing, I’d treat the result as a partial view.';
    case 'flows':
      return migrationReply(context);
    case 'search':
      return 'If you know the mint address, paste it into Explorer to get the exact token. If you only have a name or ticker, check the mint before opening a result. Several tokens can share a ticker.';
    case 'graveyard':
      return graveyardReply(question);
    case 'radar': {
      const [pool] = await marketRequest<PoolSignal[]>({ op: 'radar' });
      if (!pool) return 'I don’t see a trending pool in the current feed.';
      const volume = pool.volume === null ? '' : ` It traded ${usd(pool.volume, true)} over 24 hours.`;
      const liquidity = pool.liquidity === null ? '' : ` It has ${usd(pool.liquidity, true)} in reported liquidity.`;
      return `${pool.name} is at the top of the Radar feed right now.${volume}${liquidity}`;
    }
    case 'market':
      if (followUp || /\b(what is market cap|what does .* tell|how .*calculated|mean)\b/i.test(question))
        return 'Market cap estimates the dollar value of all tokens in circulation. Trading volume tells you how much changed hands over a period. A small token can still have a busy trading day.';
      break;
    case undefined:
      if (/^(hi|hey|hello|good (morning|afternoon|evening))[!. ]*$/i.test(question)) return 'Hi! What are you looking into?';
      if (/^(thanks|thank you|cheers)[!. ]*$/i.test(question)) return 'You’re welcome.';
      return 'Could you narrow that down a little? I can help with price moves, holder activity, or what the Timeline shows.';
  }

  const profile = token ?? await marketRequest<TokenProfile>({ op: 'token', token: tokenRef });
  if (topic === 'holders') return holderReply(profile, question, followUp);
  if (topic === 'trading') return tradingReply(profile, followUp);
  if (topic === 'price') return priceReply(profile, question, followUp);
  const { cap, volume, symbol } = profile;
  if (cap === null && volume === null) return `I don’t have recent market figures for ${symbol}.`;
  const figures = [
    cap === null ? '' : `${usd(cap, true)} in market cap`,
    volume === null ? '' : `${usd(volume, true)} in 24-hour trading volume`,
  ].filter(Boolean);
  return `The latest figures I have for ${symbol} show ${figures.join(' and ')}.`;
}
