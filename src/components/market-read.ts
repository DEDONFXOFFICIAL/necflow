import { changePercent, type TokenProfile } from '../lib/market-types';

/** Plain-English reads of supply and trading pace, shared by the Overview and the landing preview. */
export function technicalRead(token: TokenProfile) {
  const lines: string[] = [];
  if (token.cap && token.fdv && token.fdv > token.cap * 1.1) {
    const circulating = token.cap / token.fdv;
    lines.push(`About ${Math.round(circulating * 100)}% of the full supply is in circulation. The other ${Math.round((1 - circulating) * 100)}% can still reach the market and add selling pressure as it unlocks.`);
  }
  if (token.cap && token.volume) {
    const turnover = token.volume / token.cap;
    const pace = turnover >= 0.25 ? 'very heavy, usually a sign of short-term speculation'
      : turnover >= 0.05 ? 'active' : turnover >= 0.01 ? 'moderate' : 'thin, so larger orders can move the price';
    lines.push(`A day's trading equals ${changePercent(turnover * 100).replace(/^\+/, '')} of its market cap: ${pace}.`);
  }
  return lines;
}

/** The first sentence of a token description, for short summaries. */
export function firstSentence(text: string, max = 180) {
  const clean = text.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  const sentence = clean.match(/^.+?[.!?](?=\s|$)/)?.[0] ?? clean;
  return sentence.length > max ? `${sentence.slice(0, max - 1).trimEnd()}…` : sentence;
}
