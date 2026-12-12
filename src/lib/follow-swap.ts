import 'server-only';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { unstable_cache } from 'next/cache';
import { getListedMint, getMainPoolInventory, getProfile, getTokenMetadata, getTokenPrices, MarketProblem } from './coingecko';
import { isMint } from './market-types';
import { decimalAmount, fromAtomic, solMint, type SwapConfirmation, type SwapQuote, type WalletHolding } from './swap-types';

const classic = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const token2022 = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
const rawAmount = /^\d{1,20}$/;
const maxAmount = BigInt('18446744073709551615');
const signaturePattern = /^[1-9A-HJ-NP-Za-km-z]{86,88}$/;

async function rpcCall<T>(method: string, params: unknown[]): Promise<T | null> {
  const response = await fetch(process.env.SOLANA_RPC_URL?.trim() || 'https://api.mainnet-beta.solana.com', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(8_000),
    cache: 'no-store',
    redirect: 'error',
  });
  if (!response.ok) throw new MarketProblem(502, 'Solana could not be reached. Check your wallet history.');
  const data = await response.json() as { error?: unknown; result?: T | null };
  if (data.error) throw new MarketProblem(502, 'Solana could not be reached. Check your wallet history.');
  return data.result ?? null;
}

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const response = await fetch(process.env.SOLANA_RPC_URL?.trim() || 'https://api.mainnet-beta.solana.com', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(8_000),
    cache: 'no-store',
    redirect: 'error',
  });
  if (!response.ok) throw new MarketProblem(502, 'Solana could not return the requested wallet data.');
  const data = await response.json() as { error?: unknown; result?: { value: T } };
  if (data.error || !data.result || data.result.value === undefined) {
    throw new MarketProblem(502, 'Solana could not return the requested wallet data.');
  }
  return data.result.value;
}

const decimalsFor = unstable_cache(async (mint: string) => {
  if (mint === solMint) return 9;
  const result = await rpc<{ decimals: number }>('getTokenSupply', [mint, { commitment: 'confirmed' }]);
  if (!result || !Number.isInteger(result.decimals) || result.decimals < 0 || result.decimals > 255) {
    throw new MarketProblem(422, 'Solana did not return valid units for this token.');
  }
  return result.decimals;
}, ['necflow-swap-token-decimals'], { revalidate: 86_400 });

type TokenAccount = { account?: { data?: { parsed?: { info?: {
  mint?: string;
  tokenAmount?: { amount?: string; decimals?: number };
} } } } };

export async function walletHoldings(owner: string): Promise<{ rows: WalletHolding[]; partial: boolean }> {
  if (!isMint(owner)) throw new MarketProblem(400, 'A Solana wallet address is required.');
  const [native, ...programs] = await Promise.allSettled([
    rpc<number>('getBalance', [owner, { commitment: 'confirmed' }]),
    ...[classic, token2022].map(programId =>
      rpc<TokenAccount[]>('getTokenAccountsByOwner', [owner, { programId }, { encoding: 'jsonParsed', commitment: 'confirmed' }])
    ),
  ]);
  const tokens = new Map<string, { amount: bigint; decimals: number }>();
  if (native.status === 'fulfilled' && typeof native.value === 'number' && Number.isSafeInteger(native.value) && native.value > 0) {
    tokens.set(solMint, { amount: BigInt(native.value), decimals: 9 });
  }
  for (const program of programs) {
    if (program.status !== 'fulfilled' || !Array.isArray(program.value)) continue;
    for (const row of program.value as TokenAccount[]) {
      const info = row.account?.data?.parsed?.info;
      const mint = info?.mint;
      const amount = info?.tokenAmount?.amount;
      const decimals = info?.tokenAmount?.decimals;
      if (!mint || !isMint(mint) || typeof amount !== 'string' || !rawAmount.test(amount) ||
        typeof decimals !== 'number' || !Number.isInteger(decimals) || decimals < 0 || decimals > 255) continue;
      const raw = BigInt(amount);
      if (raw <= BigInt(0) || raw > maxAmount) continue;
      const previous = tokens.get(mint);
      if (!previous || previous.decimals === decimals)
        tokens.set(mint, { amount: (previous?.amount ?? BigInt(0)) + raw, decimals });
    }
  }
  if (native.status === 'rejected' && programs.every((entry) => entry.status === 'rejected')) {
    throw new MarketProblem(502, 'Wallet balances are unavailable. Search or enter a mint to pick a source.');
  }
  const [metadata, prices] = await Promise.all([
    getTokenMetadata(new Set([...tokens.keys()].filter(mint => mint !== solMint))),
    getTokenPrices([...tokens.keys()]).catch(() => new Map<string, number>()),
  ]);
  const rows: WalletHolding[] = [...tokens.entries()].map(([mint, { amount, decimals }]) => {
    const asset = metadata.get(mint);
    const balance = fromAtomic(amount, decimals);
    const price = prices.get(mint);
    const value = price === undefined ? undefined : price * Number(balance);
    return {
      mint,
      balance,
      symbol: mint === solMint ? 'SOL' : asset?.symbol ?? mint.slice(0, 5) + '…' + mint.slice(-4),
      logo: asset?.logo,
      ...(price !== undefined && { price }),
      ...(value !== undefined && Number.isFinite(value) && { value }),
    };
  });
  // Most valuable first; tokens without a price sink to the bottom.
  rows.sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
  return { rows, partial: native.status === 'rejected' || programs.some((entry) => entry.status === 'rejected') };
}

async function resolveMint(ref: string) {
  if (isMint(ref)) return ref;
  if (ref === 'solana') return solMint;
  const mint = await getListedMint(ref);
  if (!mint || !isMint(mint))
    throw new MarketProblem(422, 'This token has no listed Solana mint address. Check the selected pair.');
  return mint;
}

async function jupiter<T>(path: string, body?: object): Promise<T> {
  const key = process.env.JUPITER_API_KEY?.trim();
  const response = await fetch('https://api.jup.ag/swap/v2/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }), ...(key && { 'x-api-key': key }) },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(body ? 30_000 : 10_000),
  });
  if (response.status === 429) throw new MarketProblem(429, 'Jupiter is busy. Try a fresh quote shortly.', 5);
  if (!response.ok) throw new MarketProblem(502, 'Jupiter could not complete this request.');
  return response.json();
}

function transactionParts(base64: string) {
  if (!/^[A-Za-z0-9+/]{1,1700}={0,2}$/.test(base64)) throw new MarketProblem(400, 'Invalid swap transaction.');
  const bytes = Buffer.from(base64, 'base64');
  const signatures = bytes[0];
  const start = 1 + 64 * signatures;
  if (!signatures || signatures > 19 || start + 3 >= bytes.length || bytes[start] !== 0x80)
    throw new MarketProblem(400, 'Invalid swap transaction.');
  return { signatures, required: bytes[start + 1] };
}

function messageDigest(base64: string) {
  if (!/^[A-Za-z0-9+/]{1,1700}={0,2}$/.test(base64)) throw new MarketProblem(400, 'Invalid swap transaction.');
  const bytes = Buffer.from(base64, 'base64');
  // A v0 transaction starts with a compact signature count and 64 bytes per signature.
  const signatures = bytes[0];
  const start = 1 + 64 * signatures;
  if (!signatures || signatures > 19 || start + 3 >= bytes.length || bytes[start] !== 0x80)
    throw new MarketProblem(400, 'Invalid swap transaction.');
  return createHash('sha256').update(bytes.subarray(start)).digest('base64url');
}

function proof(payload: string) {
  const secret = process.env.SWAP_SIGNING_SECRET || process.env.JUPITER_API_KEY || process.env.COINGECKO_API_KEY;
  if (!secret) throw new MarketProblem(503, 'Swap authorization is unavailable.');
  return createHmac('sha256', secret).update('necflow-jupiter-order-v1:' + payload).digest();
}

type Order = {
  requestId: string;
  digest: string;
  expiresAt: number;
  lastValidBlockHeight?: string;
  fill?: { mint: string; decimals: number };
  /** The trader and what they paid, so a wallet-sent swap can be confirmed and priced later. */
  owner?: string;
  pay?: { mint: string; amount: string };
  /** When the quote was made: a confirmation must come from a transaction that landed after it. */
  at?: number;
};

type JupiterOrder = {
  inputMint?: string; outputMint?: string; inAmount?: string; outAmount?: string;
  otherAmountThreshold?: string; slippageBps?: number; transaction?: string | null;
  requestId?: string; expireAt?: string; lastValidBlockHeight?: string | number;
  errorCode?: number;
  priceImpact?: number;
  referralAccount?: string;
  platformFee?: { amount?: string; feeBps?: number; feeMint?: string };
};

/** NecFlow's swap fee through Jupiter's referral program: on only when both settings are valid. */
function referral() {
  const account = process.env.JUPITER_REFERRAL_ACCOUNT?.trim();
  const fee = Number(process.env.JUPITER_REFERRAL_FEE_BPS?.trim() || '50');
  return account && isMint(account) && Number.isInteger(fee) && fee >= 50 && fee <= 255 ? { account, fee } : null;
}

export async function quoteSwap(source: string, destination: string, amount: string, owner?: string, includeExitCost = false): Promise<SwapQuote> {
  if (!decimalAmount.test(amount) || (owner && !isMint(owner)))
    throw new MarketProblem(400, 'Enter a valid amount and Solana wallet address.');
  const [input, output] = await Promise.all([resolveMint(source), resolveMint(destination)]);
  if (input === output) throw new MarketProblem(400, 'Choose a source different from the destination.');
  const [sourceDecimals, outputDecimals] = await Promise.all([decimalsFor(input), decimalsFor(output)]);
  const [whole, fraction = ''] = amount.split('.');
  if (fraction.replace(/0+$/, '').length > sourceDecimals)
    throw new MarketProblem(400, 'Enter an amount with fewer decimal places for this source.');
  const atomic = BigInt((whole || '0') + fraction.slice(0, sourceDecimals).padEnd(sourceDecimals, '0'));
  if (atomic <= BigInt(0) || atomic > maxAmount)
    throw new MarketProblem(400, 'Enter an amount within the token’s supported range.');
  const query = new URLSearchParams({ inputMint: input, outputMint: output, amount: atomic.toString() });
  if (owner) query.set('taker', owner);
  const fee = referral();
  const withFee = new URLSearchParams(query);
  if (fee) { withFee.set('referralAccount', fee.account); withFee.set('referralFee', String(fee.fee)); }
  // A fee setting Jupiter refuses must never block a swap: ask again without it.
  const ask = (body: URLSearchParams) => jupiter<JupiterOrder>('order?' + body)
    .then(result => {
      if (fee && body === withFee && !result.transaction && !result.outAmount) throw new MarketProblem(502, 'Referral refused.');
      return result;
    });
  const [placed, inventory] = await Promise.all([
    fee ? ask(withFee).catch(error => {
      if (error instanceof MarketProblem && error.status === 429) throw error;
      return ask(query);
    }) : ask(query),
    includeExitCost ? getMainPoolInventory(input).catch(() => null) : null,
  ]);
  const order = placed;
  const { outAmount, otherAmountThreshold, slippageBps, requestId } = order;
  if (order.inputMint !== input || order.outputMint !== output || order.inAmount !== atomic.toString() ||
    !outAmount || !rawAmount.test(outAmount) || BigInt(outAmount) <= BigInt(0) ||
    !otherAmountThreshold || !rawAmount.test(otherAmountThreshold) || BigInt(otherAmountThreshold) > BigInt(outAmount) ||
    typeof slippageBps !== 'number' || !Number.isFinite(slippageBps) || slippageBps < 0 || slippageBps > 10_000) {
    throw new MarketProblem(422, 'Jupiter did not return a usable quote for this pair and amount.');
  }
  const poolShare = inventory ? Number(amount) / inventory.balance * 100 : undefined;
  const quote: SwapQuote = {
    minimum: fromAtomic(BigInt(otherAmountThreshold), outputDecimals),
    estimated: fromAtomic(BigInt(outAmount), outputDecimals),
    slippageBps,
    priceImpactPercent: typeof order.priceImpact === 'number' && Number.isFinite(order.priceImpact) ? order.priceImpact : undefined,
    // Shown only when Jupiter applied NecFlow's referral fee to this order.
    feePercent: fee && order.referralAccount === fee.account && typeof order.platformFee?.feeBps === 'number' && order.platformFee.feeBps > 0
      ? order.platformFee.feeBps / 100 : undefined,
    exitPool: inventory && poolShare !== undefined && Number.isFinite(poolShare)
      ? { name: inventory.name, sharePercent: poolShare } : undefined,
  };
  if (!owner) return quote;
  if (!order.transaction || !requestId || requestId.length > 256 || order.errorCode)
    throw new MarketProblem(422, 'Jupiter could not prepare this swap. Check your amount and available balance.');
  const vendorExpiry = order.expireAt ? Date.parse(order.expireAt) : NaN;
  const expiresAt = Math.min(Date.now() + 60_000, Number.isFinite(vendorExpiry) ? vendorExpiry : Infinity);
  if (expiresAt <= Date.now()) throw new MarketProblem(400, 'The order expired. Request a new quote.');
  const height = String(order.lastValidBlockHeight ?? '');
  const details: Order = {
    requestId, digest: messageDigest(order.transaction), expiresAt, fill: { mint: output, decimals: outputDecimals },
    ...(/^\d{1,20}$/.test(height) && { lastValidBlockHeight: height }),
    owner, pay: { mint: input, amount }, at: Date.now(),
  };
  const parts = transactionParts(order.transaction);
  const payload = Buffer.from(JSON.stringify(details)).toString('base64url');
  return { ...quote, transaction: order.transaction, order: payload + '.' + proof(payload).toString('base64url'), expiresAt,
    selfSend: parts.signatures === 1 && parts.required === 1 };
}

const usdc = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
type CapacityQuote = { percent: number; amount: string } & (
  { asOf: number; estimated: string; minimum: string; impact: number | null } | { reason: string }
);

export async function quoteExitCapacity(mint: string, balance: string, snapshot: boolean) {
  if (!decimalAmount.test(balance)) throw new MarketProblem(400, 'Enter a supported balance.');
  const destination = mint === usdc ? solMint : usdc;
  const decimals = await decimalsFor(mint);
  const [whole, fraction = ''] = balance.split('.');
  if (fraction.replace(/0+$/, '').length > decimals)
    throw new MarketProblem(400, 'The balance has too many decimal places.');
  const available = BigInt((whole || '0') + fraction.slice(0, decimals).padEnd(decimals, '0'));
  if (available <= BigInt(0) || available > maxAmount) throw new MarketProblem(400, 'Enter a supported balance.');
  const portions = snapshot ? [25] : [10, 25, 100];
  const inventory = getMainPoolInventory(mint).catch(() => null);
  const market = getProfile(mint).catch(() => null);
  const rows: CapacityQuote[] = [];
  const portion = (percent: number) => available * BigInt(percent) / BigInt(100);
  for (const percent of portions) {
    const atomic = portion(percent);
    const amount = fromAtomic(atomic, decimals);
    if (!atomic) {
      rows.push({ percent, amount, reason: 'Below one unit at token precision.' });
      continue;
    }
    try {
      const quote = await quoteSwap(mint, destination, amount);
      rows.push({ percent, amount, asOf: Date.now(), estimated: quote.estimated, minimum: quote.minimum,
        impact: quote.priceImpactPercent ?? null });
    } catch (error) {
      rows.push({ percent, amount, reason: error instanceof MarketProblem ? error.message : 'This quote could not load.' });
      if (error instanceof MarketProblem && error.status === 429) break;
    }
  }
  const [pool, profile] = await Promise.all([inventory, market]);
  const priceAt = profile?.updated ? Date.parse(profile.updated) : NaN;
  return {
    destination,
    symbol: destination === usdc ? 'USDC' : 'SOL',
    pool: pool ? { name: pool.name, balance: pool.balance } : null,
    spot: profile?.price && profile.price > 0 && Number.isFinite(priceAt)
      ? { price: profile.price, at: priceAt, source: profile.source } : null,
    rows: portions.map(percent => rows.find(row => row.percent === percent) ??
      { percent, amount: fromAtomic(portion(percent), decimals), reason: 'Jupiter is busy. Try a fresh quote shortly.' }),
  };
}

/** Jupiter's reason for a failed swap, in words a trader can act on. */
function failureReason(error: unknown, code: unknown) {
  const text = typeof error === 'string' ? error.replace(/[^\w .,:;'()%/-]/g, '').trim().slice(0, 160) : '';
  if (/slippage|0x1771|6001|tolerance/i.test(text) || code === 6001)
    return 'the price moved more than the slippage allowed. Try again for a fresh quote.';
  if (/insufficient|0x1\b|lamports/i.test(text)) return 'your balance does not cover this swap and its network fees.';
  if (/expired|blockhash/i.test(text) || code === -1004 || code === -1005) return 'the quote expired before it reached the network. Try again.';
  if (code === -1000 || code === -1006) return 'the network did not confirm it in time. Check your wallet history before trying again.';
  return text || undefined;
}

function readOrder(authorization: string) {
  const [payload, signature, extra] = authorization.split('.');
  if (!payload || !signature || extra !== undefined || !/^[\w-]{1,1400}$/.test(payload) || !/^[\w-]{43}$/.test(signature))
    throw new MarketProblem(400, 'The swap authorization is invalid. Request a fresh quote.');
  const provided = Buffer.from(signature, 'base64url');
  const expected = proof(payload);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected))
    throw new MarketProblem(400, 'The swap authorization is invalid. Request a fresh quote.');
  return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Order;
}

type ParsedBalance = { owner?: string; mint?: string; uiTokenAmount?: { amount?: string; decimals?: number } };
type ParsedTransaction = {
  blockTime?: number | null;
  meta?: { err?: unknown; fee?: number; preBalances?: number[]; postBalances?: number[];
    preTokenBalances?: ParsedBalance[]; postTokenBalances?: ParsedBalance[] } | null;
  transaction?: { message?: { accountKeys?: ({ pubkey?: string; signer?: boolean } | string)[] } };
};

/** How much of one mint the owner gained (positive) or gave up (negative) in a transaction, in base units, network fee aside. */
function delta(tx: ParsedTransaction, owner: string, mint: string) {
  const meta = tx.meta;
  if (!meta) return undefined;
  const rows = (list: ParsedBalance[] = []) => list.filter(row => row.owner === owner && row.mint === mint);
  const sum = (list: ParsedBalance[]) => list
    .reduce((total, row) => total + BigInt(rawAmount.test(row.uiTokenAmount?.amount ?? '') ? row.uiTokenAmount!.amount! : '0'), BigInt(0));
  const pre = rows(meta.preTokenBalances), post = rows(meta.postTokenBalances);
  let change = sum(post) - sum(pre);
  let decimals = [...pre, ...post].find(row => typeof row.uiTokenAmount?.decimals === 'number')?.uiTokenAmount?.decimals;
  if (mint === solMint) {
    decimals = 9;
    const keys = tx.transaction?.message?.accountKeys ?? [];
    const index = keys.findIndex(key => (typeof key === 'string' ? key : key.pubkey) === owner);
    const before = meta.preBalances?.[index], after = meta.postBalances?.[index];
    if (index >= 0 && typeof before === 'number' && typeof after === 'number')
      change += BigInt(after - before + (index === 0 ? meta.fee ?? 0 : 0));
  }
  return { change, decimals };
}

/** What the owner gained of one mint in a confirmed transaction, in whole tokens. */
function received(tx: ParsedTransaction, owner: string, mint: string, decimals: number) {
  const gained = delta(tx, owner, mint)?.change ?? BigInt(0);
  return gained > BigInt(0) ? fromAtomic(gained, decimals) : undefined;
}

// A swap can also open or close token accounts, so SOL moves by up to a few accounts' rent on top of the trade.
const rentAllowance = BigInt(10_000_000);

/** Whether the owner gave up at least 99% of the quoted amount of the paid mint (rent refunds aside, for SOL). */
function paidAsQuoted(tx: ParsedTransaction, owner: string, pay: { mint: string; amount: string }) {
  const moved = delta(tx, owner, pay.mint);
  if (!moved || moved.decimals === undefined || !decimalAmount.test(pay.amount)) return false;
  const [whole, fraction = ''] = pay.amount.split('.');
  const quoted = BigInt((whole || '0') + fraction.padEnd(moved.decimals, '0').slice(0, moved.decimals));
  const spent = -moved.change + (pay.mint === solMint ? rentAllowance : BigInt(0));
  return spent > BigInt(0) && spent * BigInt(100) >= quoted * BigInt(99);
}

/** The USD price paid per token received: what was paid, at CoinGecko's price, over what arrived. */
async function entryFor(order: Order, amount: string) {
  if (!order.pay || !decimalAmount.test(order.pay.amount) || !(Number(amount) > 0)) return undefined;
  // The price is a bonus: a slow lookup must not hold up a confirmed fill.
  const prices = await Promise.race([
    getTokenPrices([order.pay.mint]).catch(() => new Map<string, number>()),
    new Promise<Map<string, number>>(resolve => setTimeout(() => resolve(new Map()), 2_500)),
  ]);
  const paid = prices.get(order.pay.mint);
  const price = paid ? Number(order.pay.amount) * paid / Number(amount) : NaN;
  return Number.isFinite(price) && price > 0 ? price : undefined;
}

/** Confirms a swap the wallet signed and sent itself: success only once Solana confirms it without an error. */
export async function confirmSwap(signature: string, authorization: string): Promise<SwapConfirmation> {
  if (!signaturePattern.test(signature)) throw new MarketProblem(400, 'Invalid transaction signature.');
  const order = readOrder(authorization);
  if (!order.owner || !isMint(order.owner)) throw new MarketProblem(400, 'Request a fresh quote.');
  // NecTrader re-checks swaps it sent within the last day; older authorizations get no lookups.
  if (Date.now() > order.expiresAt + 24 * 60 * 60_000) throw new MarketProblem(400, 'This quote is too old to confirm.');
  const statuses = await rpcCall<{ value: ({ err: unknown; confirmationStatus?: string } | null)[] }>(
    'getSignatureStatuses', [[signature], { searchTransactionHistory: true }]);
  const status = statuses?.value?.[0];
  if (!status || (status.confirmationStatus !== 'confirmed' && status.confirmationStatus !== 'finalized')) return { status: 'pending' };
  const tx = await rpcCall<ParsedTransaction>('getTransaction', [signature,
    { encoding: 'jsonParsed', commitment: 'confirmed', maxSupportedTransactionVersion: 0 }]);
  if (!tx) return { status: 'pending' };
  const keys = tx.transaction?.message?.accountKeys ?? [];
  const signed = keys.some(key => typeof key !== 'string' && key.pubkey === order.owner && key.signer);
  if (!signed) throw new MarketProblem(400, 'This transaction was not signed by the connected wallet.');
  // Only a transaction that landed after this quote, within a few minutes, can confirm it.
  // Block times are estimates to the second or so; the signed blockhash itself expires about two minutes after the quote.
  if (!order.at || typeof tx.blockTime !== 'number' || tx.blockTime * 1000 < order.at - 30_000 || tx.blockTime * 1000 > order.expiresAt + 3 * 60_000)
    throw new MarketProblem(400, 'This transaction is not the quoted swap.');
  if (status.err || tx.meta?.err) return { status: 'failed', signature, reason: failureReason(JSON.stringify(status.err ?? tx.meta?.err), undefined) };
  const amount = order.fill ? received(tx, order.owner, order.fill.mint, order.fill.decimals) : undefined;
  // The quoted amount must leave the wallet and the quoted token must arrive for the swap to count as done.
  if (!amount || !order.fill || (order.pay && !paidAsQuoted(tx, order.owner, order.pay)))
    throw new MarketProblem(400, 'This transaction is not the quoted swap.');
  const fill = { mint: order.fill.mint, amount };
  const entryPrice = await entryFor(order, fill.amount);
  return { status: 'confirmed', signature, fill, ...(entryPrice !== undefined && { entryPrice }) };
}

const base58Alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function base58(bytes: Uint8Array) {
  let value = BigInt('0x' + (Buffer.from(bytes).toString('hex') || '0'));
  let text = '';
  const zero = BigInt(0), radix = BigInt(58);
  while (value > zero) { text = base58Alphabet[Number(value % radix)] + text; value /= radix; }
  for (const byte of bytes) { if (byte !== 0) break; text = '1' + text; }
  return text;
}

/** Sends a swap the trader's wallet signed itself. Wallets such as Phantom add safety checks when they sign, so the
 * transaction can differ from the quote; it is sent only when the trader's wallet is its one signer and fee payer,
 * and confirmSwap later checks on Solana that the quoted amount left and the quoted token arrived. */
export async function sendSignedSwap(signedTransaction: string, authorization: string) {
  const order = readOrder(authorization);
  if (!order.owner || !isMint(order.owner)) throw new MarketProblem(400, 'Request a fresh quote.');
  if (order.expiresAt <= Date.now()) throw new MarketProblem(400, 'The quote expired. Request a new quote.');
  if (!/^[A-Za-z0-9+/]{1,1700}={0,2}$/.test(signedTransaction)) throw new MarketProblem(400, 'Invalid swap transaction.');
  const bytes = Buffer.from(signedTransaction, 'base64');
  // One signature, then a v0 message: version byte, a header asking for exactly one signer, the account key count
  // (compact, one or two bytes), then the keys, the first being the fee payer.
  const message = 65;
  if (bytes[0] !== 1 || bytes[message] !== 0x80 || bytes[message + 1] !== 1)
    throw new MarketProblem(400, 'Only a swap signed by your wallet alone can be sent.');
  if (!bytes.subarray(1, message).some(byte => byte !== 0)) throw new MarketProblem(400, 'The swap is not signed.');
  const count = message + 4;
  const payer = count + (bytes[count] & 0x80 ? 2 : 1);
  if (bytes.length < payer + 32 || base58(bytes.subarray(payer, payer + 32)) !== order.owner)
    throw new MarketProblem(400, 'This swap is not paid by the connected wallet.');
  const response = await fetch(process.env.SOLANA_RPC_URL?.trim() || 'https://api.mainnet-beta.solana.com', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'sendTransaction',
      params: [signedTransaction, { encoding: 'base64', preflightCommitment: 'confirmed', maxRetries: 5 }] }),
    signal: AbortSignal.timeout(15_000),
    cache: 'no-store',
    redirect: 'error',
  });
  if (!response.ok) throw new MarketProblem(502, 'Solana could not be reached. Check your wallet history.');
  const data = await response.json() as { error?: { message?: unknown; data?: { err?: unknown; logs?: unknown } }; result?: unknown };
  if (data.error) {
    // The network simulated it first and refused: nothing was sent.
    const logs = Array.isArray(data.error.data?.logs) ? data.error.data.logs.join(' ') : '';
    return { failed: true as const, reason: failureReason(logs + ' ' + String(data.error.message ?? ''), undefined) };
  }
  if (typeof data.result !== 'string' || !signaturePattern.test(data.result))
    throw new MarketProblem(502, 'The swap status is unknown. Check your wallet history before retrying.');
  return { signature: data.result };
}

export async function executeSwap(signedTransaction: string, authorization: string) {
  const order = readOrder(authorization);
  if (order.expiresAt <= Date.now()) throw new MarketProblem(400, 'The quote expired. Request a new quote.');
  if (messageDigest(signedTransaction) !== order.digest)
    throw new MarketProblem(400, 'The authorized swap does not match this transaction.');
  const result = await jupiter<{ status?: string; signature?: string; totalOutputAmount?: string; error?: unknown; code?: unknown }>('execute', {
    signedTransaction, requestId: order.requestId, lastValidBlockHeight: order.lastValidBlockHeight,
  });
  const tx = result.signature && signaturePattern.test(result.signature) ? result.signature : undefined;
  if (result.status === 'Success' && tx) {
    const fill = order.fill && result.totalOutputAmount && rawAmount.test(result.totalOutputAmount)
      ? { mint: order.fill.mint, amount: fromAtomic(BigInt(result.totalOutputAmount), order.fill.decimals) } : undefined;
    const entryPrice = fill ? await entryFor(order, fill.amount) : undefined;
    return { signature: tx, fill, ...(entryPrice !== undefined && { entryPrice }) };
  }
  if (result.status === 'Failed') {
    // Jupiter's "failed" can mean "could not tell": if a signature exists, Solana has the final word.
    if (tx) {
      try {
        const landed = await confirmSwap(tx, authorization);
        if (landed.status === 'confirmed') return { signature: tx, fill: landed.fill, ...(landed.entryPrice !== undefined && { entryPrice: landed.entryPrice }) };
        if (landed.status === 'pending') return { pending: true as const, signature: tx };
      } catch {
        // Solana could not settle it right now: keep checking rather than calling it failed, so nobody retries into a second swap.
        return { pending: true as const, signature: tx };
      }
    }
    return { failed: true as const, signature: tx, reason: failureReason(result.error, result.code) };
  }
  throw new MarketProblem(502, 'The swap status is unknown. Check your wallet history before retrying.');
}
