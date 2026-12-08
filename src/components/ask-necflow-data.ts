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
import { getTimelineExample, money, percent as sharePercent } from './migration-data';
import { readMigrationDestinations } from './migration-insights';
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
  example?: ReturnType<typeof getTimelineExample>;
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
  const examples = rows.slice(0, 3).map((row) =>
    `${row.symbol} peaked at ${usd(row.peakCap, true)} and was last reported at ${usd(row.cap)}.`,
  );
  return `Here’s what I found below ${usd(cap)}. ${examples.join(' ')}`;
}

async function migrationReply({ section, tokenRef, token, example, question, followUp }: AskContext) {
  const wantsPrice = /\b(price|early|entry|cheap)\b/i.test(question);
  if (/\b(profit|profitable|return on)\b/i.test(question) && !wantsPrice) {
    return 'A shift in buying can tell us what traders are interested in. It can’t tell us whether they got in early or whether a trade will make money.';
  }
  if (section === 'migration-radar') return 'Radar shows which pools are active. I’d need linked wallet transactions to tell where the money came from.';
  if (/\b(inflow|concentration)\b/i.test(question)) {
    return 'Concentration tells you how much of the money is tied to one source or destination. Inflow looks at who funded the token. Outflow looks at where the proceeds went in the example.';
  }
  if (!example && !token && section !== 'migration-timeline') {
    return 'Open a token’s Migration Timeline and I can walk you through its example. I’d need linked wallet transactions to trace real sellers.';
  }
  const { date, migration } = example ?? getTimelineExample(token ?? await marketRequest<TokenProfile>({ op: 'token', token: tokenRef }));
  const { largestDestination, laterLeader, laterFromStablecoins, stableAmount } = readMigrationDestinations(migration);

  const asksLater = /\b(later|next|afterward)\b/i.test(question);
  if (/\b(how many|percentage of) (the )?sellers\b/i.test(question)) {
    return 'The Timeline measures the money from the sale. I’d need wallet-level records to count how many sellers chose each destination.';
  }
  if (/\bsame (wallets|sellers)\b/i.test(question) || (followUp && /^(why|how (so|come)|what does|tell me more)\b/i.test(question) && !wantsPrice)) {
    return 'Stablecoins can be a place to hold sale proceeds between trades. Later buying could point to a shift in interest. I’d need matching wallet transactions to tell whether the original sellers made those buys.';
  }

  const first = `In the ${date} Timeline example for ${migration.focal.label}`;
  const proceeds = migration.proceeds;
  const stableShare = proceeds > 0 && stableAmount > 0 ? sharePercent.format(stableAmount / proceeds) : '';
  const destination = stableShare
    ? `${first}, ${stableShare} of sale proceeds went to stablecoins (${money.format(stableAmount)}).`
    : largestDestination && proceeds > 0
      ? `${first}, ${largestDestination.label} received the largest named share at ${sharePercent.format(largestDestination.amount / proceeds)}.`
      : `${first}, there’s too little information to name a main destination.`;

  if (!laterLeader) return `${destination}\n\nThe example shows no later token buys to compare. Real seller paths need linked wallet transactions.`;

  const next = laterFromStablecoins
    ? `Later in the example, ${laterLeader.label} led purchases funded by those stablecoins (${money.format(laterLeader.amount)}).`
    : `${laterLeader.label} was the biggest later purchase by dollar amount in the example (${money.format(laterLeader.amount)}).`;
  const interpretation = 'That’s a pattern I’d look for when checking whether community interest is shifting.';
  const limits = 'I’d need matching wallet transactions to tell if the same sellers made those buys. The pattern can’t show who got in early or predict a profit.';

  if (wantsPrice) {
    const latest = await marketRequest<TokenProfile>({ op: 'token', token: laterLeader.id }).catch(() => undefined);
    const quote = latest?.price != null
      ? `The latest reported price for ${laterLeader.label} is ${usd(latest.price)}. That price alone can’t tell us when sellers got in or what they might earn.`
      : `I don’t have a current price for ${laterLeader.label}. A current price alone wouldn’t show when sellers got in or predict a profit.`;
    return `${destination}\n\n${next} ${quote}\n\nI’d need matching wallet transactions to tell if the same sellers made those buys.`;
  }

  const summary = followUp && asksLater ? '' : destination + '\n\n';
  return `${summary}${next} ${interpretation}\n\n${limits}`;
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
