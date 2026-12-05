import 'server-only';
import { unstable_cache } from 'next/cache';
import {
  isMint,
  type Asset,
  type DirectoryPage,
  type History,
  type HolderCoverage,
  type LandingToken,
  type MarketAsset,
  type PoolSignal,
  type TokenProfile,
} from './market-types';

export class MarketProblem extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly retry?: number,
  ) {
    super(message);
  }
}

let blockedUntil = 0;
const inFlight = new Map<string, Promise<unknown>>();
const stableIds = new Set([
  'usd-coin',
  'tether',
  'global-dollar',
  'paypal-usd',
  'euro-coin',
  'dai',
  'usd1-wlfi',
  'usds',
  'first-digital-usd',
  'ethena-usde',
]);
const pro = () => process.env.COINGECKO_PLAN?.trim() === 'pro';

async function upstream<T>(path: string): Promise<T> {
  const apiKey = process.env.COINGECKO_API_KEY?.trim();
  if (!apiKey)
    throw new MarketProblem(503, 'Market data is temporarily unavailable.');
  const wait = Math.ceil((blockedUntil - Date.now()) / 1_000);
  if (wait > 0)
    throw new MarketProblem(
      429,
      'CoinGecko is rate limiting requests. Try again shortly.',
      wait,
    );
  const cached = inFlight.get(path);
  if (cached) return cached as Promise<T>;
  const host = pro() ? 'pro-api.coingecko.com' : 'api.coingecko.com';
  const header = pro() ? 'x-cg-pro-api-key' : 'x-cg-demo-api-key';
  const request = (async () => {
    let result: Response;
    try {
      result = await fetch(`https://${host}/api/v3${path}`, {
        headers: { accept: 'application/json', [header]: apiKey },
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(12_000),
      });
    } catch {
      throw new MarketProblem(
        502,
        'CoinGecko could not be reached. Try again shortly.',
      );
    }
    if (result.status === 429) {
      const retry = result.headers.get('retry-after');
      const seconds =
        retry && /^\d+$/.test(retry)
          ? Number(retry)
          : retry
            ? (Date.parse(retry) - Date.now()) / 1_000
            : 30;
      const retryAfter = Math.min(
        300,
        Math.max(5, Math.ceil(Number.isFinite(seconds) ? seconds : 30)),
      );
      blockedUntil = Date.now() + retryAfter * 1_000;
      throw new MarketProblem(
        429,
        'CoinGecko is rate limiting requests. Try again shortly.',
        retryAfter,
      );
    }
    if (result.status === 404)
      throw new MarketProblem(
        404,
        'CoinGecko has no coverage for this request.',
      );
    if ([400, 401, 403].includes(result.status))
      throw new MarketProblem(
        403,
        'This data is unavailable with the configured CoinGecko access.',
      );
    if (!result.ok)
      throw new MarketProblem(502, 'CoinGecko could not serve this request.');
    try {
      return (await result.json()) as T;
    } catch {
      throw new MarketProblem(
        502,
        'CoinGecko returned an unreadable response.',
      );
    }
  })();
  inFlight.set(path, request);
  try {
    return await request;
  } finally {
    inFlight.delete(path);
  }
}

function numeric(value: unknown): number | null {
  if ((typeof value !== 'number' && typeof value !== 'string') || value === '')
    return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function logo(value: unknown) {
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value);
    if (
      url.protocol === 'https:' &&
      [
        'coin-images.coingecko.com',
        'assets.coingecko.com',
        'assets.geckoterminal.com',
        'static.coingecko.com',
      ].includes(url.hostname)
    )
      return url.href;
  } catch {
    /* A missing or malformed logo has a ticker fallback. */
  }
  return undefined;
}

function kind(id: string, categories: string[] = []) {
  if (id === 'solana') return 'sol' as const;
  return stableIds.has(id) ||
    categories.some((category) => /stablecoin/i.test(category))
    ? ('stablecoins' as const)
    : ('tokens' as const);
}

function description(value: string | undefined) {
  return (value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1000);
}

type Listed = {
  id: string;
  symbol: string;
  name: string;
  platforms?: Record<string, string | null>;
};
type MarketRow = Listed & {
  image?: string;
  current_price?: number;
  market_cap?: number;
  total_volume?: number;
  price_change_percentage_24h?: number;
  last_updated?: string;
};
type Coin = Listed & {
  categories?: string[];
  image?: { large?: string; small?: string };
  description?: { en?: string };
  market_cap_rank?: number;
  market_data?: {
    current_price?: { usd?: number };
    market_cap?: { usd?: number };
    total_volume?: { usd?: number };
    price_change_percentage_24h?: number;
    circulating_supply?: number;
    last_updated?: string;
  };
};
type OnchainAsset = {
  address: string;
  name: string;
  symbol: string;
  image_url?: string;
  coingecko_coin_id?: string | null;
  price_usd?: string;
  market_cap_usd?: string;
  volume_usd?: { h24?: string };
  total_supply?: string;
  description?: string;
  holders?: { count?: number; distribution_percentage?: { top_10?: number } };
};
type Pool = {
  id: string;
  attributes: {
    name: string;
    address: string;
    reserve_in_usd?: string;
    volume_usd?: { h24?: string };
    price_change_percentage?: { h24?: string };
    transactions?: { h24?: { buys?: number; sells?: number } };
    pool_created_at?: string;
  };
  relationships?: {
    base_token?: { data?: { id: string } };
    dex?: { data?: { id: string } };
  };
};
type Included = { id: string; type: string; attributes: OnchainAsset };

const index = unstable_cache(
  async (): Promise<Asset[]> => {
    const rows = await upstream<Listed[]>('/coins/list?include_platform=true');
    return rows
      .filter((row) => row.id === 'solana' || !!row.platforms?.solana)
      .map((row) => ({
        id: row.id,
        name: row.name,
        symbol: row.symbol.toUpperCase(),
        kind: kind(row.id),
        address: row.platforms?.solana ?? null,
      }));
  },
  ['solana-index-v1'],
  { revalidate: 18_000 },
);

function fromOnchain(row: OnchainAsset): Asset {
  return {
    id: row.address,
    name: row.name,
    symbol: row.symbol.toUpperCase(),
    kind: kind(row.coingecko_coin_id ?? row.address),
    address: row.address,
    logo: logo(row.image_url),
  };
}

const onchainAsset = unstable_cache(
  async (address: string) => {
    const result = await upstream<{ data: { attributes: OnchainAsset } }>(
      `/onchain/networks/solana/tokens/${address}`,
    );
    return result.data.attributes;
  },
  ['solana-mint-v1'],
  { revalidate: 300 },
);

const directory = unstable_cache(
  async () => {
    const assets = new Map((await index()).map((asset) => [asset.id, asset]));
    const rows = new Map<string, MarketAsset>();
    for (let page = 1; page <= 5 && rows.size < 500; page++) {
      const fetched = await upstream<MarketRow[]>(
        `/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=250&page=${page}`,
      );
      for (const row of fetched) {
        const asset = assets.get(row.id);
        if (!asset || rows.has(row.id)) continue;
        rows.set(row.id, {
          ...asset,
          logo: logo(row.image),
          price: numeric(row.current_price),
          cap: numeric(row.market_cap),
          volume: numeric(row.total_volume),
          change: numeric(row.price_change_percentage_24h),
          updated: row.last_updated ?? null,
        });
        if (rows.size === 500) break;
      }
      if (fetched.length < 250) break;
    }
    return [...rows.values()];
  },
  ['solana-market-directory-v1'],
  { revalidate: 900 },
);

export async function searchTokens(query: string): Promise<Asset[]> {
  const assets = await index();
  if (isMint(query)) {
    const known = assets.find((asset) => asset.address === query);
    if (known) return [known];
    try {
      return [fromOnchain(await onchainAsset(query))];
    } catch (error) {
      if (error instanceof MarketProblem && error.status === 404) return [];
      throw error;
    }
  }
  const term = query.toLowerCase();
  const preferred = [
    'solana',
    'bonk',
    'usd-coin',
    'tether',
    'global-dollar',
    'jupiter-exchange-solana',
    'jito-governance-token',
    'dogwifcoin',
  ];
  const score = (row: Asset) =>
    row.symbol.toLowerCase() === term
      ? 0
      : row.name.toLowerCase() === term || row.id === term
        ? 1
        : row.name.toLowerCase().startsWith(term) ||
            row.symbol.toLowerCase().startsWith(term)
          ? 2
          : 3;
  const rank = (id: string) =>
    preferred.includes(id) ? preferred.indexOf(id) : preferred.length;
  return assets
    .filter((row) =>
      `${row.name} ${row.symbol} ${row.id}`.toLowerCase().includes(term),
    )
    .sort(
      (a, b) =>
        score(a) - score(b) ||
        rank(a.id) - rank(b.id) ||
        a.name.localeCompare(b.name),
    )
    .slice(0, 10);
}

export const getProfile = unstable_cache(
  async (ref: string): Promise<TokenProfile> => {
    const assets = await index();
    const listed = assets.find(
      (asset) => asset.id === ref || asset.address === ref,
    );
    if (!listed) {
      if (!isMint(ref))
        throw new MarketProblem(404, 'No covered Solana token was found.');
      const row = await onchainAsset(ref);
      return {
        ...fromOnchain(row),
        price: numeric(row.price_usd),
        cap: numeric(row.market_cap_usd),
        volume: numeric(row.volume_usd?.h24),
        change: null,
        updated: null,
        rank: null,
        supply: null,
        description: description(row.description),
        source: 'GeckoTerminal',
        sourceUrl: `https://www.geckoterminal.com/solana/tokens/${ref}`,
      };
    }
    const row = await upstream<Coin>(
      `/coins/${encodeURIComponent(listed.id)}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false`,
    );
    const data = row.market_data;
    return {
      ...listed,
      kind: kind(listed.id, row.categories),
      logo: logo(row.image?.large ?? row.image?.small),
      description: description(row.description?.en),
      price: numeric(data?.current_price?.usd),
      cap: numeric(data?.market_cap?.usd),
      volume: numeric(data?.total_volume?.usd),
      change: numeric(data?.price_change_percentage_24h),
      updated: data?.last_updated ?? null,
      rank: numeric(row.market_cap_rank),
      supply: numeric(data?.circulating_supply),
      source: 'CoinGecko',
      sourceUrl: `https://www.coingecko.com/en/coins/${encodeURIComponent(listed.id)}`,
    };
  },
  ['solana-profile-v1'],
  { revalidate: 300 },
);

function sortedPoints(rows: [number, number][]) {
  return [
    ...new Map(
      rows.filter(
        ([date, value]) =>
          Number.isFinite(date) && Number.isFinite(value) && value >= 0,
      ),
    ).entries(),
  ].sort((a, b) => a[0] - b[0]);
}

export const getHistory = unstable_cache(
  async (ref: string, days: number): Promise<History> => {
    const asset = (await index()).find(
      (entry) => entry.id === ref || entry.address === ref,
    );
    if (asset) {
      const data = await upstream<{ prices?: [number, number][] }>(
        `/coins/${encodeURIComponent(asset.id)}/market_chart?vs_currency=usd&days=${days}`,
      );
      return {
        points: sortedPoints(data.prices ?? []),
        source: 'CoinGecko USD aggregate',
      };
    }
    if (!isMint(ref))
      throw new MarketProblem(404, 'No covered Solana token was found.');
    const pools = await upstream<{ data: Pool[] }>(
      `/onchain/networks/solana/tokens/${ref}/pools?page=1`,
    );
    const pool = pools.data[0];
    if (!pool || !isMint(pool.attributes.address))
      return { points: [], source: 'GeckoTerminal' };
    const data = await upstream<{
      data: {
        attributes: {
          ohlcv_list?: [number, number, number, number, number, number][];
        };
      };
    }>(
      `/onchain/networks/solana/pools/${pool.attributes.address}/ohlcv/day?limit=${days}&currency=usd&token=${ref}`,
    );
    return {
      points: sortedPoints(
        (data.data.attributes.ohlcv_list ?? []).map(([time, , , , close]) => [
          time * 1_000,
          close,
        ]),
      ),
      source: `GeckoTerminal · ${pool.attributes.name} daily closes`,
    };
  },
  ['solana-price-history-v1'],
  { revalidate: 1_200 },
);

export const getHolders = unstable_cache(
  async (ref: string): Promise<HolderCoverage> => {
    const asset = (await index()).find(
      (entry) => entry.id === ref || entry.address === ref,
    );
    const address = asset?.address ?? (isMint(ref) ? ref : null);
    if (!address)
      return {
        count: null,
        points: [],
        top10: null,
        detail: 'A token mint is required for the on-chain holder feed.',
      };
    let holders: OnchainAsset['holders'];
    try {
      const info = await upstream<{ data: { attributes: OnchainAsset } }>(
        `/onchain/networks/solana/tokens/${address}/info`,
      );
      holders = info.data.attributes.holders;
    } catch (error) {
      if (!(
        error instanceof MarketProblem && [403, 404].includes(error.status)
      ))
        throw error;
    }
    let points: [number, number][] = [];
    let detail =
      'Historical holder charts require CoinGecko Analyst access or higher.';
    if (pro()) {
      try {
        const result = await upstream<{
          data: { attributes: { token_holders_list?: [string, number][] } };
        }>(`/onchain/networks/solana/tokens/${address}/holders_chart?days=30`);
        points = sortedPoints(
          (result.data.attributes.token_holders_list ?? []).map(
            ([date, value]) => [Date.parse(date), value],
          ),
        );
        detail = points.length
          ? 'Historical holding addresses from CoinGecko Onchain.'
          : 'CoinGecko has no historical holder points for this mint.';
      } catch (error) {
        if (!(
          error instanceof MarketProblem && [403, 404].includes(error.status)
        ))
          throw error;
      }
    }
    return {
      count: numeric(holders?.count),
      points,
      top10: numeric(holders?.distribution_percentage?.top_10),
      detail,
    };
  },
  ['solana-holders-v1'],
  { revalidate: 3_600 },
);

export async function getDirectory(
  query: string,
  filter: string,
  order: string,
  page: number,
): Promise<DirectoryPage> {
  const catalog = await directory();
  const rows = catalog.filter(
    (row) =>
      (filter === 'all' || row.kind === filter) &&
      (!query ||
        `${row.name} ${row.symbol} ${row.address ?? ''}`
          .toLowerCase()
          .includes(query.toLowerCase())),
  );
  if (order === 'volume')
    rows.sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1));
  if (order === 'change')
    rows.sort((a, b) => (b.change ?? -Infinity) - (a.change ?? -Infinity));
  const limit = 24;
  const pages = Math.max(1, Math.ceil(rows.length / limit));
  const current = Math.min(page, pages);
  return {
    rows: rows.slice((current - 1) * limit, current * limit),
    page: current,
    pages,
    total: rows.length,
    universe: catalog.length,
  };
}

export const getLandingTokens = unstable_cache(
  async (): Promise<LandingToken[]> => {
    const featured = [
      'solana',
      'usd-coin',
      'global-dollar',
      'jupiter-exchange-solana',
      'raydium',
      'jito-governance-token',
      'pyth-network',
      'orca',
    ];
    const [listed, memes, coreTokens] = await Promise.all([
      index(),
      upstream<MarketRow[]>(
        '/coins/markets?vs_currency=usd&category=solana-meme-coins&order=market_cap_desc&per_page=100',
      ),
      upstream<MarketRow[]>(
        '/coins/markets?vs_currency=usd&ids=' + featured.join(','),
      ),
    ]);
    const solana = new Map(listed.map((asset) => [asset.id, asset]));
    const eligibleMemes = memes.filter(
      (row) => solana.get(row.id)?.kind === 'tokens',
    );
    const symbols = new Map<string, LandingToken>();
    for (const row of [...coreTokens, ...eligibleMemes]) {
      const asset = solana.get(row.id);
      const image = logo(row.image);
      if (!asset || !image || symbols.has(asset.symbol)) continue;
      symbols.set(asset.symbol, {
        id: asset.id,
        symbol: asset.symbol,
        kind: asset.kind,
        logo: image,
      });
      if (symbols.size === 50) break;
    }
    return [...symbols.values()];
  },
  ['solana-landing-tokens-v1'],
  { revalidate: 21_600 },
);

export const getRadar = unstable_cache(
  async (page: number): Promise<PoolSignal[]> => {
    const result = await upstream<{ data: Pool[]; included?: Included[] }>(
      `/onchain/networks/solana/trending_pools?include=base_token,dex&page=${page}`,
    );
    const included = new Map(
      result.included?.map((entry) => [entry.id, entry.attributes]),
    );
    return result.data.flatMap(({ id, attributes: pool, relationships }) => {
      const info = included.get(relationships?.base_token?.data?.id ?? '');
      const address =
        info?.address ?? relationships?.base_token?.data?.id.split('_').at(-1);
      if (!info || !address || !isMint(address)) return [];
      const trx = pool.transactions?.h24;
      return [
        {
          id,
          name: pool.name,
          token: fromOnchain({ ...info, address }),
          dex:
            included.get(relationships?.dex?.data?.id ?? '')?.name ??
            relationships?.dex?.data?.id ??
            'DEX',
          liquidity: numeric(pool.reserve_in_usd),
          volume: numeric(pool.volume_usd?.h24),
          change: numeric(pool.price_change_percentage?.h24),
          buys: numeric(trx?.buys),
          sells: numeric(trx?.sells),
          created: pool.pool_created_at ?? null,
        },
      ];
    });
  },
  ['solana-trending-pools-v1'],
  { revalidate: 240 },
);
