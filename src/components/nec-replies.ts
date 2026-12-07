import { usd, type Section, type TokenProfile } from '../lib/market-types';
import { getAskReply, type AskReply } from './ask-necflow-data';
import { marketRequest } from './use-market';

export const quotePrompt = 'What is the current token price?';
const quoteQuestion = /\b(current|latest|live)\b.{0,25}\bprice\b|\bprice\s+(?:now|today)\b/i;

export type NecReply = AskReply & { origin: 'market' | 'preset' };

export function unavailableReply(section: Section): NecReply {
  return {
    answer: ['The selected token’s price is unavailable.', 'See the latest reported price in Overview.'],
    sources: ['Market data request'],
    confidence: 'low',
    evidence: 'Inferred',
    actions: section === 'overview' ? [section] : ['overview'],
    origin: 'market',
  };
}

const timestamp = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});

export async function resolveNecReply(section: Section, tokenRef: string, question: string, signal: AbortSignal): Promise<NecReply> {
  if (!quoteQuestion.test(question)) return { ...getAskReply(section, question), origin: 'preset' };

  const token = await marketRequest<TokenProfile>({ op: 'token', token: tokenRef }, signal);
  if (typeof token.price !== 'number' || !Number.isFinite(token.price) || token.price <= 0)
    return unavailableReply(section);
  const updated = token.updated ? Date.parse(token.updated) : NaN;
  return {
    answer: [
      token.source + ' reports ' + usd(token.price) + ' USD for ' + token.symbol + '.',
      Number.isFinite(updated)
        ? 'Quote updated ' + timestamp.format(updated) + ' UTC.'
        : 'The provider supplied no quote timestamp.',
    ],
    confidence: 'high',
    sources: [token.source + ' USD price'],
    evidence: 'Observed',
    actions: ['overview'],
    origin: 'market',
  };
}
