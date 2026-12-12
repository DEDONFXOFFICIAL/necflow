import { confirmSwap, executeSwap, quoteSwap, walletHoldings } from '../../../lib/follow-swap';
import { MarketProblem } from '../../../lib/coingecko';
import { isTokenRef } from '../../../lib/market-types';

const response = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });

function failure(error: unknown) {
  return error instanceof MarketProblem
    ? response({ error: error.message }, error.status)
    : response({ error: 'The swap service is temporarily unavailable.' }, 502);
}

export async function GET(request: Request) {
  const owner = new URL(request.url).searchParams.get('owner') ?? '';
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
    if (data.action === 'confirm' && typeof data.signature === 'string' && typeof data.order === 'string')
      return response(await confirmSwap(data.signature, data.order));
    return response({ error: 'Invalid swap request.' }, 400);
  } catch (error) {
    return failure(error);
  }
}
