import type { Section } from '../lib/market-types';
import type { Confidence, EvidenceStatus } from './signals';

export type AskReply = {
  answer: readonly [string, string];
  sources: readonly string[];
  confidence: Confidence;
  evidence: EvidenceStatus;
  actions: readonly Section[];
};

type Suggestion = AskReply & { prompt: string; match: RegExp };

export const askSectionLabels: Record<Section, string> = {
  overview: 'Overview',
  'migration-timeline': 'Migration Timeline',
  'community-intelligence': 'Community Intelligence',
  'token-explorer': 'Token Explorer',
  'migration-radar': 'Migration Radar',
  graveyard: 'Graveyard',
};

export const askSuggestions: Record<Section, readonly Suggestion[]> = {
  overview: [
    {
      prompt: 'How do I read the price trend?',
      match: /\b(price|trend|volume)\b/i,
      answer: [
        'Compare the 7-day and 30-day price trends.',
        'Check volume for activity behind the move.',
      ],
      sources: ['CoinGecko price history', 'Reported trading volume'],
      confidence: 'high',
      evidence: 'Observed',
      actions: ['overview', 'community-intelligence'],
    },
    {
      prompt: 'How does NecFlow score token health?',
      match: /\b(health|score|lifecycle)\b/i,
      answer: [
        'The score uses price, volume, holder counts, and pool trades.',
        'Data gaps lower confidence in the score.',
      ],
      sources: ['Health read rules', 'CoinGecko market data'],
      confidence: 'medium',
      evidence: 'Inferred',
      actions: ['overview'],
    },
  ],
  'migration-timeline': [
    {
      prompt: 'Where might sellers go next?',
      match: /\b(sellers?|next|destinations?|outflow)\b/i,
      answer: [
        'Expand a destination to see its routes.',
        'The paths and activity are simulated.',
      ],
      sources: ['Timeline simulation'],
      confidence: 'low',
      evidence: 'Inferred',
      actions: ['migration-timeline', 'community-intelligence'],
    },
    {
      prompt: 'What counts as attributable capital?',
      match: /\b(capital|attribution|evidence|proceeds)\b/i,
      answer: [
        'Trace sale proceeds to their destination.',
        'Later buys show follow-on activity.',
      ],
      sources: ['Migration evidence definitions'],
      confidence: 'high',
      evidence: 'Observed',
      actions: ['migration-timeline'],
    },
  ],
  'community-intelligence': [
    {
      prompt: 'What do holder counts measure?',
      match: /\b(holders?|addresses|growth|retention)\b/i,
      answer: [
        'Holder counts track addresses with a balance.',
        'One person can control several addresses.',
      ],
      sources: ['CoinGecko holder coverage'],
      confidence: 'high',
      evidence: 'Observed',
      actions: ['community-intelligence'],
    },
    {
      prompt: 'How do I compare buys and sells?',
      match: /\b(buys?|sells?|swaps?|trades?)\b/i,
      answer: [
        'Compare buys and sells in the same window.',
        'Recent swaps link to their transactions.',
      ],
      sources: ['GeckoTerminal pool activity', 'Recent swaps'],
      confidence: 'high',
      evidence: 'Observed',
      actions: ['community-intelligence', 'migration-timeline'],
    },
  ],
  'token-explorer': [
    {
      prompt: 'How do I find a specific token?',
      match: /\b(find|search|mint|address)\b/i,
      answer: [
        'Search by mint for the exact token.',
        'Open it to see its market coverage.',
      ],
      sources: ['CoinGecko Solana token search'],
      confidence: 'high',
      evidence: 'Observed',
      actions: ['token-explorer'],
    },
    {
      prompt: 'Which market metrics can I compare?',
      match: /\b(compare|metrics?|market|volume)\b/i,
      answer: [
        'Compare market cap, 24h volume, and price change.',
        'Open a token to see its price history.',
      ],
      sources: ['CoinGecko USD markets'],
      confidence: 'high',
      evidence: 'Observed',
      actions: ['token-explorer', 'overview'],
    },
  ],
  'migration-radar': [
    {
      prompt: 'Which pool figures should I compare?',
      match: /\b(pool|pools|trending|liquidity|volume)\b/i,
      answer: [
        'Compare 24h trading volume with current liquidity.',
        'Check how much liquidity supports that volume.',
      ],
      sources: ['GeckoTerminal trending pools', 'Current pool reserve'],
      confidence: 'medium',
      evidence: 'Inferred',
      actions: ['migration-radar', 'token-explorer'],
    },
    {
      prompt: 'Does Radar show capital migration?',
      match: /\b(capital|migration|origin|funds)\b/i,
      answer: [
        'Radar shows trades and current liquidity.',
        'Tracing funds requires linked transactions.',
      ],
      sources: [
        'GeckoTerminal trending pools',
        'Migration evidence definitions',
      ],
      confidence: 'high',
      evidence: 'Observed',
      actions: ['migration-timeline'],
    },
  ],
  graveyard: [
    {
      prompt: 'Why is a token in the Graveyard?',
      match: /\b(graveyard|decline|peak|why)\b/i,
      answer: [
        'CoinGecko shows the token fell from its recorded peak and declined over 30 days.',
        'Select its row for the peak price and date.',
      ],
      sources: ['CoinGecko recorded peaks', 'CoinGecko 30-day change'],
      confidence: 'high',
      evidence: 'Observed',
      actions: ['graveyard'],
    },
    {
      prompt: 'Where did the community go?',
      match: /\b(community|destination|destinations|went|where)\b/i,
      answer: [
        'The drawer shows simulated destinations.',
        'Verified routes require links between sales and later trades.',
      ],
      sources: ['Simulated Graveyard destinations'],
      confidence: 'low',
      evidence: 'Inferred',
      actions: ['graveyard', 'migration-timeline'],
    },
  ],
};

export function getAskReply(section: Section, question: string): AskReply {
  const suggestions = askSuggestions[section];
  return (
    suggestions.find(({ prompt }) => prompt === question) ??
    suggestions.find(({ match }) => match.test(question)) ?? {
      answer: [
        'NecFlow has no saved reply for this question.',
        'Try a suggested prompt for this section.',
      ],
      sources: ['Local reply catalog'],
      confidence: 'low',
      evidence: 'Inferred',
      actions: [section],
    }
  );
}
