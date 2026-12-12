export const solMint = 'So11111111111111111111111111111111111111112';
export const solanaMainnet = 'solana:mainnet';
export const decimalAmount = /^(?:\d{1,20}(?:\.\d{0,255})?|\.\d{1,255})$/;

export type WalletHolding = { mint: string; balance: string; symbol: string; logo?: string; price?: number; value?: number };

export type SwapQuote = {
  minimum: string;
  estimated: string;
  slippageBps: number;
  priceImpactPercent?: number;
  /** NecFlow's fee on this swap, in percent, when a Jupiter referral account is set. */
  feePercent?: number;
  exitPool?: { name: string; sharePercent: number };
  transaction?: string;
  order?: string;
  expiresAt?: number;
  /** True when only the trader signs: the wallet may sign and send it itself, then NecFlow confirms it on chain. */
  selfSend?: boolean;
};

export type SwapConfirmation =
  | { status: 'pending' }
  | { status: 'confirmed'; signature: string; fill?: { mint: string; amount: string }; entryPrice?: number }
  | { status: 'failed'; signature: string; reason?: string };

export function fromAtomic(amount: bigint, decimals: number) {
  const digits = amount.toString().padStart(decimals + 1, '0');
  const split = digits.length - decimals;
  const fraction = digits.slice(split).replace(/0+$/, '');
  return digits.slice(0, split) + (fraction ? '.' + fraction : '');
}

export function shareAmount(input: string, percent: number) {
  if (!decimalAmount.test(input)) return '';
  const [whole, fraction = ''] = input.split('.');
  const amount = BigInt((whole || '0') + fraction);
  return fromAtomic(amount * BigInt(percent), fraction.length + 2);
}
