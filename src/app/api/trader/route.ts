import { MarketProblem } from '../../../lib/coingecko';
import { isMint } from '../../../lib/market-types';
import { comparePosition } from '../../../lib/trader-position';

const respond = (data: unknown, status = 200) => Response.json(data, {
  status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
});

export async function POST(request: Request) {
  try {
    const text = await request.text();
    if (text.length > 512) return respond({ error: 'Position request is too large.' }, 413);
    const data = JSON.parse(text) as { mint?: unknown; owner?: unknown } | null;
    if (typeof data?.mint !== 'string' || typeof data.owner !== 'string' || !isMint(data.mint) || !isMint(data.owner))
      return respond({ error: 'Choose a Solana holding to compare.' }, 400);
    return respond(await comparePosition(data.mint, data.owner));
  } catch (error) {
    if (error instanceof SyntaxError) return respond({ error: 'Invalid position request.' }, 400);
    if (error instanceof MarketProblem) return respond({ error: error.status === 404 ? 'No recent buy sample is available for this token.' : error.message }, error.status);
    return respond({ error: 'The position comparison is temporarily unavailable.' }, 502);
  }
}
