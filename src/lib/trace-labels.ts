import 'server-only';
import type { TraceAsset } from './trace-types';

// Issuer mint addresses. Match mints, never tickers.
const stableMints: Record<string, string> = {
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: 'USDC',
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: 'USDT',
  '2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH': 'USDG',
  '75sq4xbQ1snnWKmwZ9sDZjzaLxgiZedPcegXwCCQ2bnp': 'USDG (OFT)',
};

export function traceAsset(mint: string): TraceAsset {
  const label = stableMints[mint];
  if (label) return { id: mint, mint, label, group: 'stablecoins' };
  if (mint === 'So11111111111111111111111111111111111111112') return { id: mint, mint, label: 'SOL', name: 'Solana', group: 'sol' };
  return { id: mint, mint, label: `${mint.slice(0, 5)}…${mint.slice(-4)}`, group: 'tokens' };
}

// Exact address matches only. These explorer-labelled deposit addresses are a limited list.
export const exchangeLabels = new Map<string, TraceAsset>([
  '8A9jAgATzJPYfdNLtpMhnvvBjU7ZKHi5hZ9BL9wKMhXx',
  'E29zE9RGamJJfGjcXpvJXr2qLvYoewWo7nWsWivZYVCg',
].map(address => [address, { id: 'binance-labelled-deposit', label: 'Binance deposit address', group: 'exchanges', sourceUrl: 'https://solscan.io/data-intelligence' }]));

const wormhole = 'wormDTUJ6AWPNvk59vGQbDvGJmqbDTdgWgAqcLBCgUb';
export const bridgeLabels = new Map<string, TraceAsset>([
  [wormhole, { id: wormhole, label: 'Wormhole bridge program', group: 'bridges', sourceUrl: 'https://wormhole.com/docs/build/reference/contract-addresses/' }],
]);

export const unresolved: TraceAsset = { id: 'unresolved', label: 'Unresolved', group: 'unresolved' };
export const retained: TraceAsset = { id: 'retained', label: 'Retained in reviewed window', group: 'retained' };
export const walletTransfer: TraceAsset = { id: 'wallet-transfer', label: 'Other address transfer', group: 'wallets' };
export const wrapSol: TraceAsset = { id: 'wrap-sol', label: 'Wrapped SOL', group: 'wraps' };
export const unwrapSol: TraceAsset = { id: 'unwrap-sol', label: 'Unwrapped SOL', group: 'wraps' };
