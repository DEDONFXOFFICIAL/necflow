import { confirmSwap, executeSwap, quoteSwap, sendSignedSwap, walletHoldings } from '../../../lib/follow-swap';
import { getTokenPrices, MarketProblem } from '../../../lib/coingecko';
import { isMint, isTokenRef } from '../../../lib/market-types';

const response = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

function failure(error: unknown) {
  return error instanceof MarketProblem
    ? response({ error: error.message }, error.status)
    : response({ error: 'The swap service is temporarily unavailable.' }, 502);
}

// Each visitor gets a few requests per minute per kind, so a public page cannot drain the CoinGecko, Jupiter or RPC quota.
// Live quotes refresh while typing and confirmations poll every two seconds, so those allow more.
const limits = { prices: 20, holdings: 30, quote: 60, execute: 20, send: 20, confirm: 90 } as const;
const seen = new Map<string, number[]>();
function allowed(request: Request, kind: keyof typeof limits) {
  const visitor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const key = kind + ':' + visitor;
  const now = Date.now();
  const recent = (seen.get(key) ?? []).filter(time => now - time < 60_000);
  if (recent.length >= limits[kind]) return false;
  recent.push(now);
  seen.set(key, recent);
  if (seen.size > 10_000) seen.delete(seen.keys().next().value!);
  return true;
}
const busy = () => response({ error: 'Too many requests. Try again in a minute.' }, 429);

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const owner = params.get('owner') ?? '';
  // Current USD prices for exit-plan checks: up to 30 mints at a time.
  const wanted = params.get('prices');
  if (wanted !== null) {
    const mints = [...new Set(wanted.split(',').filter(isMint))].slice(0, 30);
    if (!mints.length) return response({ error: 'Give one or more Solana mints.' }, 400);
    if (!allowed(request, 'prices')) return busy();
    try {
      return response({ prices: Object.fromEntries(await getTokenPrices(mints)), asOf: Date.now() });
    } catch (error) {
      return failure(error);
    }
  }
  if (!allowed(request, 'holdings')) return busy();
  try {
    return response(await walletHoldings(owner));
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin)
    return response({ error: 'Swaps must start in NecFlow.' }, 403);
  let input: unknown;
  try {
    const text = await request.text();
    if (text.length > 4096) return response({ error: 'Swap request is too large.' }, 413);
    input = JSON.parse(text);
  } catch {
    return response({ error: 'Invalid swap request.' }, 400);
  }
  if (!input || typeof input !== 'object') return response({ error: 'Invalid swap request.' }, 400);
  const data = input as Record<string, unknown>;
  if ((data.action === 'quote' || data.action === 'execute' || data.action === 'send' || data.action === 'confirm') && !allowed(request, data.action)) return busy();
  try {
    if (
      data.action === 'quote' &&
      typeof data.source === 'string' && isTokenRef(data.source) &&
      typeof data.destination === 'string' && isTokenRef(data.destination) &&
      typeof data.amount === 'string' &&
      (data.owner === undefined || typeof data.owner === 'string')
    ) return response(await quoteSwap(data.source, data.destination, data.amount, data.owner, data.includeExitCost === true));
    if (data.action === 'execute' && typeof data.transaction === 'string' && typeof data.order === 'string') {
      try {
        return response(await executeSwap(data.transaction, data.order));
      } catch (error) {
        if (error instanceof MarketProblem && error.status < 500 && error.status !== 429) return failure(error);
        return response({ error: 'The swap status could not be confirmed. Check your wallet history before retrying.' }, 502);
      }
    }
    if (data.action === 'send' && typeof data.transaction === 'string' && typeof data.order === 'string') {
      try {
        return response(await sendSignedSwap(data.transaction, data.order));
      } catch (error) {
        if (error instanceof MarketProblem && error.status < 500 && error.status !== 429) return failure(error);
        return response({ error: 'The swap status could not be confirmed. Check your wallet history before retrying.' }, 502);
      }
    }
    if (data.action === 'confirm' && typeof data.signature === 'string' && typeof data.order === 'string')
      return response(await confirmSwap(data.signature, data.order));
    return response({ error: 'Invalid swap request.' }, 400);
  } catch (error) {
    return failure(error);
  }
}
