import { after } from 'next/server';
import {
  getDirectory,
  getGraveyard,
  getHistory,
  getHolders,
  getLandingTokens,
  getMigrationIndex,
  getPoolActivity,
  getPoolSwaps,
  getProfile,
  getRadar,
  getTokenPulse,
  getTokenSecurity,
  MarketProblem,
  searchTokens,
} from '../../../lib/coingecko';
import { graveyardCapLimits, historyRanges, isMint, isTokenRef } from '../../../lib/market-types';
import { migrationIndexMinutes, migrationRefreshSeconds } from '../../../lib/migration-index';
import { getMigrationRadar } from '../../../lib/migration-radar';
import { getHolderSnapshot, getMigrationTrace, getWalletPnlSignal } from '../../../lib/migration-trace';
import { traceCacheSeconds, traceDepths, traceRangeCacheSeconds, traceWindows, type TraceDepth, type TraceWindow } from '../../../lib/trace-types';

// The 30-day migration review follows up to 100 wallets through CoinGecko.
export const maxDuration = 60;

const radarCors = { 'Access-Control-Allow-Origin': '*' };

const read = (data: unknown, seconds = 180, headers: Record<string, string> = {}) =>
  Response.json(data, {
    headers: {
      'Cache-Control': `public, max-age=0, s-maxage=${seconds}, stale-while-revalidate=${seconds * 3}`,
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    },
  });

function pageNumber(value: string | null) {
  const number = Number(value ?? '1');
  if (!Number.isSafeInteger(number) || number < 1)
    throw new MarketProblem(400, 'Invalid page.');
  return number;
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const operation = params.get('op');
  const isRadar = operation === 'radar' || operation === 'radar-page';
  const query = (params.get('q') ?? '').trim();
  const ref = params.get('token') ?? '';
  try {
    if (query.length > 100)
      throw new MarketProblem(
        400,
        'Search terms must be 100 characters or fewer.',
      );
    if (operation === 'search')
      return read(query ? await searchTokens(query, params.get('scope') === 'discovery') : [], 300);
    if (operation === 'directory') {
      const filter = params.get('kind') ?? 'all';
      const order = params.get('sort') ?? 'cap';
      if (
        !['all', 'sol', 'tokens', 'meme', 'utility'].includes(filter) ||
        !['cap', 'volume', 'change'].includes(order)
      )
        throw new MarketProblem(400, 'Invalid market filter.');
      return read(
        await getDirectory(
          query,
          filter,
          order,
          pageNumber(params.get('page')),
        ),
        300,
      );
    }
    if (operation === 'migration-radar') {
      const { data, pending } = await getMigrationRadar();
      // Big tokens not read yet keep tracing after the response, so the next visit has them.
      if (pending.length) after(() => Promise.allSettled(pending));
      return read(data, pending.length ? 20 : 120);
    }
    if (isRadar) {
      const radar = await getRadar(pageNumber(params.get('page')));
      return read(operation === 'radar' ? radar.rows : radar, 180, radarCors);
    }
    if (operation === 'graveyard') {
      const requested = Number(params.get('cap') ?? graveyardCapLimits[0]);
      const limit = graveyardCapLimits.find((cap) => cap === requested);
      if (limit === undefined) throw new MarketProblem(400, 'Invalid market cap limit.');
      const after = params.get('after');
      if (after && !isTokenRef(after)) throw new MarketProblem(400, 'Invalid Graveyard cursor.');
      const data = await getGraveyard(query, pageNumber(params.get('page')), limit, after);
      return read(data, 300, data.pending ? { 'Cache-Control': 'no-store' } : {});
    }
    if (operation === 'landing-tokens')
      return read(await getLandingTokens(), 21_600);
    if (operation === 'migration-evidence' || operation === 'holder-balances' || operation === 'wallet-pnl-signal' || operation === 'token-security') {
      if (!isMint(ref)) throw new MarketProblem(400, 'A Solana mint address is required.');
      const window = (params.get('window') ?? '24h') as TraceWindow;
      const depth = (params.get('depth') ?? 'standard') as TraceDepth;
      if (operation === 'migration-evidence' && (!traceWindows.includes(window) || !traceDepths.includes(depth))) throw new MarketProblem(400, 'Invalid migration window.');
      const seconds = operation === 'migration-evidence' && window === '30d' ? traceRangeCacheSeconds : traceCacheSeconds;
      const data = operation === 'migration-evidence' ? await getMigrationTrace(ref, window, depth)
        : operation === 'holder-balances' ? await getHolderSnapshot(ref)
        : operation === 'wallet-pnl-signal' ? await getWalletPnlSignal(ref) : await getTokenSecurity(ref);
      return read(data, seconds, { 'Cache-Control': `public, max-age=0, s-maxage=${seconds}` });
    }
    if (operation === 'pool-activity' || operation === 'migration-index') {
      if (!isMint(ref))
        throw new MarketProblem(400, 'A Solana mint address is required.');
      if (operation === 'migration-index') {
        const hours = params.get('hours');
        // Released NecTrader clients use the one-hour reading for their exit plans.
        if (hours !== null && hours !== '1') throw new MarketProblem(400, 'The Migration Index uses a 15-minute window.');
        return read(await getMigrationIndex(ref, hours === '1' ? 60 : migrationIndexMinutes), migrationRefreshSeconds, {
          'Cache-Control': `public, max-age=0, s-maxage=${migrationRefreshSeconds / 3}`,
        });
      }
      return read(await getPoolActivity(ref), 180);
    }
    if (operation === 'pool-swaps') {
      const pool = params.get('pool') ?? '';
      if (!isMint(ref) || !isMint(pool))
        throw new MarketProblem(
          400,
          'Valid Solana token and pool addresses are required.',
        );
      return read(await getPoolSwaps(pool, ref), 60);
    }
    if (
      !['token', 'chart', 'holders', 'pulse'].includes(operation ?? '') ||
      !isTokenRef(ref)
    )
      throw new MarketProblem(400, 'Invalid market request.');
    if (operation === 'token') return read(await getProfile(ref), 240);
    if (operation === 'pulse') {
      const profile = await getProfile(ref);
      if (!profile.address || !isMint(profile.address)) throw new MarketProblem(404, 'This token has no Solana pool data.');
      return read(await getTokenPulse(profile.address, profile.price, profile.cap ?? profile.fdv ?? null), 60);
    }
    if (operation === 'holders') return read(await getHolders(ref), 900);
    const requested = Number(params.get('days') ?? 30);
    const days = historyRanges.find((range) => range === requested);
    if (days === undefined)
      throw new MarketProblem(400, 'Invalid chart range.');
    return read(await getHistory(ref, days), 120);
  } catch (error) {
    const failure =
      error instanceof MarketProblem
        ? error
        : new MarketProblem(502, 'Market data is temporarily unavailable.');
    const headers = new Headers({
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(isRadar ? radarCors : {}),
    });
    if (failure.retry) headers.set('Retry-After', String(failure.retry));
    return Response.json(
      { error: failure.message },
      { status: failure.status, headers },
    );
  }
}
