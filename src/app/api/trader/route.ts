import { MarketProblem } from '../../../lib/coingecko';
import { isMint } from '../../../lib/market-types';
import { comparePosition } from '../../../lib/trader-position';
import { inspectRotation, maxOverlapMints, portfolioOverlap } from '../../../lib/trader-insights';
import { compareGraveyard } from '../../../lib/trader-comparisons';
import { migrationDestinations, stableDestinations } from '../../../lib/trader-destinations';
import { quoteExitCapacity } from '../../../lib/follow-swap';

// Migrate reads the 30-day migration sample, which can take up to about 45 seconds when not cached.
export const maxDuration = 60;

const respond = (data: unknown, status = 200) => Response.json(data, {
  status, headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
});

export async function POST(request: Request) {
  try {
    const text = await request.text();
    if (text.length > 512) return respond({ error: 'Position request is too large.' }, 413);
    const data = JSON.parse(text) as { action?: unknown; mint?: unknown; owner?: unknown;
      mints?: unknown; evidence?: unknown; balance?: unknown; snapshot?: unknown } | null;
    if (data?.action === 'overlap') {
      if (!Array.isArray(data.mints) || data.mints.length < 2 || data.mints.length > maxOverlapMints
        || data.mints.some(mint => typeof mint !== 'string' || !isMint(mint)) || new Set(data.mints).size !== data.mints.length)
        return respond({ error: 'Choose two to five different Solana holdings.' }, 400);
      return respond(await portfolioOverlap(data.mints));
    }
    if (data?.action === 'rotation' || data?.action === 'lookalikes' || data?.action === 'capacity'
      || data?.action === 'stables' || data?.action === 'migrate') {
      if (typeof data.mint !== 'string' || !isMint(data.mint))
        return respond({ error: 'Choose a Solana holding.' }, 400);
      if (data.action === 'rotation') return respond(await inspectRotation(data.mint, data.evidence === true));
      if (data.action === 'lookalikes') return respond(await compareGraveyard(data.mint));
      if (data.action === 'stables') return respond(await stableDestinations(data.mint));
      if (data.action === 'migrate') return respond(await migrationDestinations(data.mint));
      if (typeof data.balance !== 'string') return respond({ error: 'Enter a supported balance.' }, 400);
      return respond(await quoteExitCapacity(data.mint, data.balance, data.snapshot === true));
    }
    if (data?.action !== undefined) return respond({ error: 'Invalid trader request.' }, 400);
    if (typeof data?.mint !== 'string' || typeof data.owner !== 'string' || !isMint(data.mint) || !isMint(data.owner))
      return respond({ error: 'Choose a Solana holding to compare.' }, 400);
    return respond(await comparePosition(data.mint, data.owner));
  } catch (error) {
    if (error instanceof SyntaxError) return respond({ error: 'Invalid position request.' }, 400);
    if (error instanceof MarketProblem) return respond({ error: error.message }, error.status);
    return respond({ error: 'The requested research is temporarily unavailable.' }, 502);
  }
}
