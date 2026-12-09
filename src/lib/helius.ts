import 'server-only';
import { isMint } from './market-types';

const origin = 'https://mainnet.helius-rpc.com';
const requestLimit = 4;
const historyLimit = 50;
const waiters: (() => void)[] = [];
let active = 0;
let pausedUntil = 0;

export class HeliusProblem extends Error {}
export const hasHeliusKey = () => Boolean(process.env.HELIUS_API_KEY?.trim());
export const missingHelius = 'Helius is not configured for this deployment.';

export function heliusReason(error: unknown) {
  return error instanceof HeliusProblem ? error.message : 'Helius could not return this evidence.';
}

async function request<T>(path: string, budget: AbortSignal, body?: object): Promise<T> {
  const apiKey = process.env.HELIUS_API_KEY?.trim();
  if (!apiKey) throw new HeliusProblem(missingHelius);
  if (active < requestLimit) active++;
  else if (waiters.length >= 32) throw new HeliusProblem('The on-chain lookup queue is busy.');
  else await new Promise<void>(resolve => waiters.push(resolve));
  try {
    if (budget.aborted) throw new HeliusProblem('The on-chain lookup reached its time limit.');
    if (Date.now() < pausedUntil) throw new HeliusProblem('Helius is rate limiting lookups.');
    const url = new URL(path, origin);
    url.searchParams.set('api-key', apiKey);
    const response = await fetch(url, {
      method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
      headers: { Accept: 'application/json', ...(body && { 'Content-Type': 'application/json' }) },
      cache: 'no-store', redirect: 'error', signal: AbortSignal.any([budget, AbortSignal.timeout(4_500)]),
    });
    if (response.status === 429) {
      const retry = response.headers.get('retry-after');
      const seconds = retry && /^\d+$/.test(retry) ? Number(retry) : 30;
      pausedUntil = Date.now() + Math.min(120, Math.max(5, seconds)) * 1_000;
      throw new HeliusProblem('Helius is rate limiting lookups.');
    }
    if (response.status === 401 || response.status === 403)
      throw new HeliusProblem('The configured Helius key cannot access this data.');
    if (!response.ok) throw new HeliusProblem('Helius could not serve this lookup.');
    // DAS balances are u64 integers. Preserve the source digits of large JSON numbers.
    return JSON.parse(await response.text(), (key, value: unknown, context?: { source?: string }) =>
      key === 'amount' && typeof value === 'number' && !Number.isSafeInteger(value) && /^\d+$/.test(context?.source ?? '')
        ? context!.source : value) as T;
  } catch (error) {
    if (error instanceof HeliusProblem) throw error;
    throw new HeliusProblem(budget.aborted || (error instanceof Error && error.name === 'TimeoutError')
      ? 'The on-chain lookup reached its time limit.' : 'Helius could not be reached.');
  } finally {
    const next = waiters.shift();
    if (next) next();
    else active--;
  }
}

export async function heliusRpc<T>(method: string, params: object, signal: AbortSignal) {
  const data = await request<{ result?: T; error?: { code?: number } }>('/', signal, { jsonrpc: '2.0', id: 'necflow', method, params });
  if (data?.error?.code === -32029) {
    pausedUntil = Date.now() + 30_000;
    throw new HeliusProblem('Helius is rate limiting lookups.');
  }
  if (data?.error?.code === -32001 || data?.error?.code === -32003)
    throw new HeliusProblem('The configured Helius key cannot access this data.');
  if (data?.result === undefined) throw new HeliusProblem('Helius returned no usable result.');
  return data.result;
}

type TokenTransfer = { mint?: string; fromUserAccount?: string; toUserAccount?: string; tokenAmount?: number };
type NativeTransfer = { fromUserAccount?: string; toUserAccount?: string; amount?: number | string };
type SwapLeg = { mint?: string; userAccount?: string; rawTokenAmount?: { tokenAmount?: string; decimals?: number } };
export type EnhancedTransaction = {
  signature: string; timestamp: number; type?: string; transactionError?: unknown;
  provider?: 'CoinGecko';
  pricedLegs?: { from: string; to: string; amount: number; usd: number }[];
  solConversion?: { type: 'wrap' | 'unwrap'; amount: number };
  tokenTransfers?: TokenTransfer[]; nativeTransfers?: NativeTransfer[];
  instructions?: { programId?: string; innerInstructions?: { programId?: string }[] }[];
  events?: { swap?: { tokenInputs?: SwapLeg[]; tokenOutputs?: SwapLeg[];
    nativeInput?: { account?: string; amount?: string } | null;
    nativeOutput?: { account?: string; amount?: string } | null } };
};

export async function walletHistory(wallet: string, from: number, to: number, forward: boolean, signal: AbortSignal) {
  const params = new URLSearchParams({ 'gte-time': String(Math.floor(from / 1000)), 'lte-time': String(Math.floor(to / 1000)),
    'sort-order': forward ? 'asc' : 'desc', 'token-accounts': 'balanceChanged', limit: String(historyLimit) });
  const rows = await request<EnhancedTransaction[]>(`/v0/addresses/${wallet}/transactions?${params}`, signal);
  if (!Array.isArray(rows)) throw new HeliusProblem('Helius returned no usable wallet history.');
  const transactions = rows.filter(tx => tx && typeof tx.signature === 'string' && Number.isFinite(tx.timestamp) && !tx.transactionError);
  return { transactions, capped: rows.length >= historyLimit };
}

const wrappedSol = 'So11111111111111111111111111111111111111112';
const nativeSol = 'So11111111111111111111111111111111111111111';

export async function walletSolConversions(wallet: string, from: number, to: number, forward: boolean, signal: AbortSignal) {
  const page = await heliusRpc<{ data: { signature: string; blockTime: number; type: string; mint: string; uiAmount: string }[] }>(
    'getTransfersByAddress',
    [wallet, { solMode: 'separate', sortOrder: forward ? 'asc' : 'desc', limit: 50,
      filters: { blockTime: { gte: Math.floor(from / 1000), lte: Math.floor(to / 1000) } } }],
    signal,
  );
  return page.data.flatMap((row): EnhancedTransaction[] => {
    const amount = Number(row.uiAmount);
    if ((row.type !== 'wrap' && row.type !== 'unwrap') || (row.mint !== nativeSol && row.mint !== wrappedSol)
      || !row.signature || !Number.isFinite(row.blockTime) || !Number.isFinite(amount) || amount <= 0) return [];
    return [{ signature: row.signature, timestamp: row.blockTime, solConversion: { type: row.type, amount } }];
  });
}
export type Movement = { mint: string; amount: number; from: string; to: string };

export function transfers(tx: EnhancedTransaction, wallet: string): Movement[] {
  const movements: Movement[] = [];
  function add(mint: string | undefined, amount: number, from?: string, to?: string) {
    if (!mint || !isMint(mint) || !from || !to || from === to || (from !== wallet && to !== wallet) || !Number.isFinite(amount) || amount <= 0) return;
    movements.push({ mint, amount, from, to });
  }
  for (const entry of tx.tokenTransfers ?? []) add(entry.mint, Number(entry.tokenAmount), entry.fromUserAccount, entry.toUserAccount);
  for (const entry of tx.nativeTransfers ?? []) add(wrappedSol, Number(entry.amount) / 1e9, entry.fromUserAccount, entry.toUserAccount);
  return movements;
}

export function swapLegs(tx: EnhancedTransaction, wallet: string, poolMatch = false) {
  const event = tx.events?.swap;
  if (!event && tx.type !== 'SWAP' && !poolMatch) return null;
  const net = new Map<string, number>();
  function add(mint: string | undefined, amount: number) {
    if (mint && isMint(mint) && Number.isFinite(amount) && amount) net.set(mint, (net.get(mint) ?? 0) + amount);
  }
  function parsed(legs: SwapLeg[] | undefined, direction: number) {
    for (const leg of legs ?? []) {
      const raw = leg.rawTokenAmount;
      if (leg.userAccount !== wallet || !raw || !Number.isInteger(raw.decimals) || raw.decimals! < 0 || raw.decimals! > 255) continue;
      add(leg.mint, direction * Number(raw.tokenAmount) / 10 ** raw.decimals!);
    }
  }
  parsed(event?.tokenInputs, -1);
  parsed(event?.tokenOutputs, 1);
  if (event?.nativeInput?.account === wallet) add(wrappedSol, -Number(event.nativeInput.amount) / 1e9);
  if (event?.nativeOutput?.account === wallet) add(wrappedSol, Number(event.nativeOutput.amount) / 1e9);
  if (!net.size || ![...net.values()].some(value => value < 0) || ![...net.values()].some(value => value > 0)) {
    net.clear();
    const moves = transfers(tx, wallet);
    // An unparsed wrap/unwrap can otherwise count both a SOL and an SPL leg.
    if (tx.nativeTransfers?.some(move => move.fromUserAccount === wallet || move.toUserAccount === wallet) &&
        tx.tokenTransfers?.some(move => move.mint === wrappedSol && (move.fromUserAccount === wallet || move.toUserAccount === wallet))) return null;
    for (const move of moves) add(move.mint, move.from === wallet ? -move.amount : move.amount);
  }
  const inputs = [...net].filter(([, amount]) => amount < 0);
  const outputs = [...net].filter(([, amount]) => amount > 0);
  if (inputs.length !== 1 || outputs.length !== 1) return null;
  return { input: { mint: inputs[0][0], amount: -inputs[0][1] }, output: { mint: outputs[0][0], amount: outputs[0][1] } };
}
