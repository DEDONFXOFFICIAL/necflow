import 'server-only';
import { unstable_cache } from 'next/cache';
import { migrationIndexMinutes, migrationRefreshSeconds, migrationScore, minimumWalletPressure, summarizeMigrationSwaps, type MigrationIndexReading, type MigrationWindowMinutes } from './migration-index';
import type { CommunityPool, CommunityRadar, CommunityWindow, PulseWindow, TokenPulse } from './market-types';
import { traceRangeSlices, traceTradeLimit, type PoolSample, type SampleTrade, type TokenSecurity } from './trace-types';
import { bundledTokenLogo, coinGeckoLogo as logo } from './token-logos';
import {
  graveyardCapLimits,
  graveyardPageSize,
  graveyardPeakCap,
  isMint,
  lifeRange,
  type Asset,
  type DirectoryPage,
  type GraveyardAsset,
  type GraveyardPage,
  type History,
  type HistoryRange,
  type HolderCoverage,
  type LandingToken,
  type MarketAsset,
  type PoolActivity,
  type PoolSwap,
  type RadarPage,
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

function kind(id: string, categories?: string[] | null) {
  if (id === 'solana') return 'sol' as const;
  return stableIds.has(id) ||
    categories?.some((category) => /stablecoin/i.test(category))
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
    fully_diluted_valuation?: { usd?: number };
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
  image?: { thumb?: string; small?: string; large?: string };
  coingecko_coin_id?: string | null;
  price_usd?: string;
  market_cap_usd?: string;
  fdv_usd?: string;
  volume_usd?: { h24?: string };
  total_supply?: string;
  description?: string;
  categories?: string[];
  holders?: { count?: number; distribution_percentage?: { top_10?: number } };
  mint_authority?: string | null;
  freeze_authority?: string | null;
  is_honeypot?: boolean | string;
  gt_verified?: boolean;
};
type PoolWindow = 'm5' | 'm15' | 'h1' | 'h24';
type Pool = {
  id: string;
  attributes: {
    name: string;
    address: string;
    base_token_price_usd?: string;
    quote_token_price_usd?: string;
    base_token_balance?: string;
    quote_token_balance?: string;
    reserve_in_usd?: string;
    volume_usd?: { h24?: string };
    buy_volume_usd?: Partial<Record<PoolWindow, string>>;
    sell_volume_usd?: Partial<Record<PoolWindow, string>>;
    price_change_percentage?: { h24?: string };
    transactions?: Partial<Record<PoolWindow, {
        buys?: number;
        sells?: number;
        buyers?: number;
        sellers?: number;
    }>>;
    pool_created_at?: string;
  };
  relationships?: {
    base_token?: { data?: { id: string } };
    quote_token?: { data?: { id: string } };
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
    name: row.name?.trim() || 'Solana token',
    symbol: row.symbol?.trim().toUpperCase() || row.address.slice(0, 6),
    kind: kind(row.coingecko_coin_id ?? row.address, row.categories),
    address: row.address,
    logo: logo(row.image?.small) ?? logo(row.image_url) ?? logo(row.image?.large),
  };
}

function missingToken() {
  return new MarketProblem(
    404,
    'CoinGecko has no coverage for this Solana mint yet.',
  );
}

function isMissing(error: unknown) {
  return error instanceof MarketProblem && error.status === 404;
}

async function findListed(ref: string) {
  try {
    return (await index()).find(
      (asset) => asset.id === ref || asset.address === ref,
    );
  } catch (error) {
    if (!isMint(ref) || !(error instanceof MarketProblem)) throw error;
    // A mint lookup can still use CoinGecko Onchain if the listing feed fails.
    return undefined;
  }
}

export async function getListedMint(id: string) {
  return (await findListed(id))?.address;
}

async function onchainToken(address: string, suffix = '') {
  const result = await upstream<{ data?: { attributes?: OnchainAsset } }>(
    `/onchain/networks/solana/tokens/${address}${suffix}`,
  );
  const asset = result.data?.attributes;
  if (asset?.address !== address) throw missingToken();
  return asset;
}

const onchainAsset = unstable_cache(
  (address: string) => onchainToken(address),
  ['solana-mint-v1'],
  { revalidate: 300 },
);

const onchainInfo = unstable_cache(
  (address: string) => onchainToken(address, '/info'),
  ['solana-mint-info-v1'],
  { revalidate: 900 },
);

async function lookupOnchain(address: string) {
  const [market, info] = await Promise.allSettled([
    onchainAsset(address),
    onchainInfo(address),
  ]);
  const prices = market.status === 'fulfilled' ? market.value : undefined;
  const details = info.status === 'fulfilled' ? info.value : undefined;
  const asset = details ?? prices;
  if (!asset) {
    if (market.status === 'rejected' && !isMissing(market.reason))
      throw market.reason;
    if (info.status === 'rejected' && !isMissing(info.reason))
      throw info.reason;
    throw missingToken();
  }
  const token = fromOnchain(asset);
  token.logo ??= logo(prices?.image_url);
  return { token, prices, details };
}

const onchainQuote = unstable_cache(async (address: string) => {
  const { data } = await upstream<{ data: { attributes: {
    token_prices?: Record<string, string | null>;
    market_cap_usd?: Record<string, string | null>;
    h24_price_change_percentage?: Record<string, string | null>;
    h24_volume_usd?: Record<string, string | null>;
  } } }>(`/onchain/simple/networks/solana/token_price/${address}?include_24hr_price_change=true&include_24hr_vol=true&include_market_cap=true&include_inactive_source=true`);
  const quality = data.attributes;
  return {
    price: numeric(quality.token_prices?.[address]),
    cap: numeric(quality.market_cap_usd?.[address]),
    change: numeric(quality.h24_price_change_percentage?.[address]),
    volume: numeric(quality.h24_volume_usd?.[address]),
  };
}, ['solana-onchain-price-change'], { revalidate: 90 });

function poolTokenSide(pool: Pool, address: string) {
  const id = 'solana_' + address;
  if (pool.relationships?.base_token?.data?.id === id) return 'base';
  if (pool.relationships?.quote_token?.data?.id === id) return 'quote';
  return null;
}

async function getOnchainProfile(address: string): Promise<TokenProfile> {
  const [{ token, prices, details }, quote] = await Promise.all([
    lookupOnchain(address),
    onchainQuote(address).catch(() => null),
  ]);
  const price = numeric(prices?.price_usd) ?? quote?.price ?? null;
  const change = quote?.change ?? null;
  const pools = price === null || change === null ? await getPricePools(address).catch(() => []) : [];
  const main = pools.find(pool => poolTokenSide(pool, address));
  const poolChange = main && poolTokenSide(main, address) === 'base'
    ? numeric(main.attributes.price_change_percentage?.h24) : null;
  const poolPrice = main && numeric(poolTokenSide(main, address) === 'base'
    ? main.attributes.base_token_price_usd : main.attributes.quote_token_price_usd);
  return {
    ...token,
    price: price ?? poolPrice ?? null,
    cap: numeric(prices?.market_cap_usd) ?? quote?.cap ?? null,
    fdv: numeric(prices?.fdv_usd),
    volume: numeric(prices?.volume_usd?.h24) ?? quote?.volume ?? null,
    change: change ?? poolChange,
    changeScope: change === null && poolChange !== null ? 'pool' : undefined,
    updated: null,
    rank: null,
    supply: null,
    description: description(details?.description ?? prices?.description),
    categories: (details?.categories ?? prices?.categories)?.filter(Boolean).slice(0, 4),
    source: 'GeckoTerminal',
    sourceUrl: `https://www.geckoterminal.com/solana/tokens/${address}`,
  };
}

async function categoryMarkets(category: string, order = 'id_asc') {
  const markets = new Map<string, MarketRow>();
  for (let page = 1; ; page++) {
    const rows = await upstream<MarketRow[]>(
      `/coins/markets?vs_currency=usd&category=${category}&order=${order}&per_page=250&page=${page}`,
    );
    const before = markets.size;
    for (const row of rows) markets.set(row.id, row);
    if (rows.length < 250 || markets.size === before) break;
  }
  return markets;
}

async function categoryIds(category: string) {
  return [...(await categoryMarkets(category)).keys()];
}

const discoveryExclusions = unstable_cache(async () => {
  const [stable, tokenized] = await Promise.all([
    categoryIds('stablecoins'),
    categoryIds('tokenized-products'),
  ]);
  return [...new Set([...stableIds, ...stable, ...tokenized])];
}, ['discovery-exclusions-v1'], { revalidate: 86_400 });

const memeCatalog = unstable_cache(
  () => categoryIds('solana-meme-coins'),
  ['solana-meme-catalog-v1'],
  { revalidate: 86_400 },
);

function isTokenizedAsset(categories?: string[]) {
  return categories?.some((category) =>
    /tokenized[- ](?:assets|products|stocks?|securit|treasur|commodit|exchange.traded|etfs?)/i.test(category),
  ) ?? false;
}

function readMarketRow(asset: Asset, row: MarketRow): MarketAsset {
  return {
    ...asset,
    logo: logo(row.image),
    price: numeric(row.current_price),
    cap: numeric(row.market_cap),
    volume: numeric(row.total_volume),
    change: numeric(row.price_change_percentage_24h),
    updated: row.last_updated ?? null,
  };
}

export const getSolanaStablecoins = unstable_cache(async () => {
  const [listing, stable] = await Promise.all([index(), categoryMarkets('stablecoins', 'market_cap_desc')]);
  const byId = new Map(listing.map(asset => [asset.id, asset]));
  const rows = new Map<string, { mint: string; symbol: string; name: string; logo?: string }>();
  for (const [id, market] of stable) {
    const asset = byId.get(id);
    if (!asset?.address || !isMint(asset.address) || rows.has(asset.address)) continue;
    rows.set(asset.address, { mint: asset.address, symbol: asset.symbol, name: asset.name, logo: logo(market.image) });
  }
  return [...rows.values()];
}, ['solana-stablecoin-picker-v1'], { revalidate: 1_800 });

const directoryPageSize = 24;

const directoryPage = unstable_cache(
  (category: string, order: string, page: number, ids: string) => {
    const params = new URLSearchParams({
      vs_currency: 'usd', category, order, page: String(page), per_page: String(directoryPageSize),
    });
    if (ids) {
      params.delete('category');
      params.set('ids', ids);
    }
    return upstream<MarketRow[]>('/coins/markets?' + params);
  },
  ['solana-market-page-v1'],
  { revalidate: 300 },
);

const listedTokenLogos = unstable_cache(async (ids: string[]) => {
  const params = new URLSearchParams({ vs_currency: 'usd', ids: ids.join(','), per_page: String(ids.length) });
  const rows = await upstream<MarketRow[]>('/coins/markets?' + params);
  return rows.map(row => ({ id: row.id, logo: logo(row.image) }));
}, ['solana-listed-token-logos'], { revalidate: 86_400 });

const onchainTokenMetadata = unstable_cache(async (mints: string[]) => {
  const { data } = await upstream<{ data: Included[] }>(
    '/onchain/networks/solana/tokens/multi/' + mints.join(','),
  );
  const requested = new Set(mints);
  return data.flatMap(({ id, type, attributes }) =>
    type === 'token' && requested.has(attributes.address) && id === 'solana_' + attributes.address
      ? [fromOnchain(attributes)] : [],
  );
}, ['solana-onchain-token-metadata'], { revalidate: 21_600 });

async function withListedLogos(rows: Asset[]) {
  const ids = rows.filter(row => !row.logo && !isMint(row.id) && !bundledTokenLogo(row)).map(row => row.id).sort();
  if (!ids.length) return rows;
  const images = await listedTokenLogos(ids).catch(() => []);
  const byId = new Map(images.map(row => [row.id, row.logo]));
  return rows.map(row => ({ ...row, logo: row.logo ?? byId.get(row.id) }));
}

async function withOnchainLogos(rows: Asset[]) {
  const mints = [...new Set(rows.flatMap(row => !row.logo && !bundledTokenLogo(row) && row.address
    ? [row.address] : []))].sort();
  if (!mints.length) return rows;
  const metadata = await onchainTokenMetadata(mints).catch(() => []);
  const byMint = new Map(metadata.map(row => [row.address, row.logo]));
  return rows.map(row => ({ ...row, logo: row.logo ?? byMint.get(row.address) }));
}

type OnchainSearchAsset = Asset & { coinId?: string | null; tokenized?: boolean };

const searchOnchain = unstable_cache(
  async (query: string): Promise<OnchainSearchAsset[]> => {
    const params = new URLSearchParams({
      query,
      network: 'solana',
      include: 'base_token,quote_token',
    });
    const result = await upstream<{ included?: Included[] }>(
      '/onchain/search/pools?' + params,
    );
    return (result.included ?? []).flatMap(({ id, type, attributes }) =>
      type === 'token' &&
      id === 'solana_' + attributes.address &&
      isMint(attributes.address)
        ? [{
            ...fromOnchain(attributes),
            coinId: attributes.coingecko_coin_id,
            tokenized: isTokenizedAsset(attributes.categories),
          }]
        : [],
    );
  },
  ['solana-onchain-search-v3'],
  { revalidate: 300 },
);

function searchText(value: string) {
  return value.trim().replace(/^\$/, '').replace(/\s+/g, ' ').toLowerCase();
}

export async function searchTokens(query: string, discovery = false): Promise<Asset[]> {
  const excludedIds = new Set(discovery ? await discoveryExclusions() : []);
  const excluded = (asset: Asset, coinId = asset.id, tokenized = false) =>
    discovery && (asset.kind === 'stablecoins' || tokenized || excludedIds.has(coinId));
  if (isMint(query)) {
    const known = await findListed(query);
    if (known) return excluded(known) ? [] : withOnchainLogos(await withListedLogos([known]));
    try {
      const { token, prices, details } = await lookupOnchain(query);
      const id = details?.coingecko_coin_id ?? prices?.coingecko_coin_id;
      return excluded(token, id ?? token.id, isTokenizedAsset(details?.categories ?? prices?.categories)) ? [] : [token];
    } catch (error) {
      if (isMissing(error)) return [];
      throw error;
    }
  }
  const term = searchText(query);
  if (!term) return [];
  const [listed, onchain] = await Promise.allSettled<OnchainSearchAsset[]>([
    index(),
    searchOnchain(term),
  ]);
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
  function score(row: Asset) {
    const symbol = searchText(row.symbol);
    const name = searchText(row.name);
    if (symbol === term) return 0;
    if (name === term || (row.id !== row.address && row.id === term)) return 1;
    if (name.startsWith(term) || symbol.startsWith(term)) return 2;
    if (
      name.includes(term) ||
      symbol.includes(term) ||
      (row.id !== row.address && row.id.includes(term))
    )
      return 3;
    return Infinity;
  }

  const matches = new Map<string, Asset>();
  const excludedMints = new Set<string>();
  for (const feed of [listed, onchain]) {
    if (feed.status !== 'fulfilled') continue;
    for (const { coinId, tokenized, ...asset } of feed.value) {
      if (!Number.isFinite(score(asset))) continue;
      const key = asset.address ?? asset.id;
      if (excluded(asset, coinId ?? asset.id, tokenized)) {
        excludedMints.add(key);
        matches.delete(key);
        continue;
      }
      if (excludedMints.has(key)) continue;
      const existing = matches.get(key);
      matches.set(
        key,
        existing ? { ...existing, logo: existing.logo ?? asset.logo } : asset,
      );
    }
  }
  if (!matches.size && !excludedMints.size) {
    if (onchain.status === 'rejected') throw onchain.reason;
    if (listed.status === 'rejected') throw listed.reason;
  }
  const rank = (id: string) => {
    const position = preferred.indexOf(id);
    return position < 0 ? preferred.length : position;
  };
  const results = [...matches.values()]
    .sort(
      (a, b) =>
        score(a) - score(b) ||
        rank(a.id) - rank(b.id) ||
        Number(a.id === a.address) - Number(b.id === b.address),
    )
    .slice(0, 10);
  return withOnchainLogos(await withListedLogos(results));
}

export const getProfile = unstable_cache(
  async (ref: string): Promise<TokenProfile> => {
    const listed = await findListed(ref);
    if (!listed) {
      if (!isMint(ref))
        throw new MarketProblem(404, 'No covered Solana token was found.');
      return getOnchainProfile(ref);
    }
    let row: Coin;
    try {
      row = await upstream<Coin>(
        `/coins/${encodeURIComponent(listed.id)}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false`,
      );
    } catch (error) {
      if (listed.address && isMissing(error))
        return getOnchainProfile(listed.address);
      throw error;
    }
    const data = row.market_data;
    const listedChange = numeric(data?.price_change_percentage_24h);
    const listedCap = numeric(data?.market_cap?.usd);
    const listedPrice = numeric(data?.current_price?.usd);
    const fallback = listed.address && (listedChange === null || listedCap === null || listedPrice === null)
      ? await getOnchainProfile(listed.address).catch(() => null) : null;
    // Some listings have no CoinGecko description; GeckoTerminal's token info often does.
    const about = description(row.description?.en) || fallback?.description
      || (listed.address ? description((await onchainInfo(listed.address).catch(() => undefined))?.description) : '');
    return {
      ...listed,
      kind: kind(listed.id, row.categories),
      logo: logo(row.image?.small) ?? logo(row.image?.large),
      description: about,
      categories: row.categories?.filter(Boolean).slice(0, 4),
      price: listedPrice ?? fallback?.price ?? null,
      cap: listedCap ?? fallback?.cap ?? null,
      fdv: numeric(data?.fully_diluted_valuation?.usd) ?? fallback?.fdv,
      volume: numeric(data?.total_volume?.usd),
      change: listedChange ?? fallback?.change ?? null,
      changeScope: listedChange === null ? fallback?.changeScope : undefined,
      updated: data?.last_updated ?? null,
      rank: numeric(row.market_cap_rank),
      supply: numeric(data?.circulating_supply),
      source: 'CoinGecko',
      sourceUrl: `https://www.coingecko.com/en/coins/${encodeURIComponent(listed.id)}`,
    };
  },
  ['solana-profile-v4'],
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

const dayMs = 86_400_000;
const intervals = [
  { unit: 'day', aggregate: 1, ms: dayMs, label: 'Daily' },
  { unit: 'hour', aggregate: 4, ms: 14_400_000, label: '4-hour' },
  { unit: 'hour', aggregate: 1, ms: 3_600_000, label: 'Hourly' },
  { unit: 'minute', aggregate: 5, ms: 300_000, label: '5-minute' },
  { unit: 'minute', aggregate: 1, ms: 60_000, label: '1-minute' },
  { unit: 'second', aggregate: 15, ms: 15_000, label: '15-second' },
] as const;
type CandleInterval = (typeof intervals)[number];

const getPricePools = unstable_cache(
  async (address: string) => {
    const pools = await upstream<{ data: Pool[] }>(
      `/onchain/networks/solana/tokens/${address}/pools?include_inactive_source=true`,
    );
    return pools.data
      .filter(({ attributes }) => isMint(attributes.address))
      .slice(0, 3);
  },
  ['solana-price-pools-v1'],
  { revalidate: 300 },
);

const poolComposition = unstable_cache(async (address: string) => {
  const { data } = await upstream<{ data: Pool }>(
    `/onchain/networks/solana/pools/${address}?include_composition=true`,
  );
  return data;
}, ['solana-pool-inventory'], { revalidate: 60 });

export async function getMainPoolInventory(mint: string) {
  const [pool] = await getPricePools(mint);
  if (!pool) return null;
  const composition = await poolComposition(pool.attributes.address);
  const side = poolTokenSide(composition, mint);
  if (!side) return null;
  const balance = numeric(side === 'base' ? composition.attributes.base_token_balance : composition.attributes.quote_token_balance);
  return balance !== null && balance > 0 ? { name: composition.attributes.name, balance } : null;
}

export async function getPoolActivity(
  address: string,
): Promise<PoolActivity | null> {
  const pools = await getPricePools(address).catch((error: unknown) => {
    if (isMissing(error)) return [];
    throw error;
  });
  for (const { attributes } of pools) {
    // The token-scoped endpoint already reports activity from the requested token's side.
    const activity = attributes.transactions?.h24;
    const buyers24h = numeric(activity?.buyers);
    const sellers24h = numeric(activity?.sellers);
    const buys24h = numeric(activity?.buys);
    const sells24h = numeric(activity?.sells);
    const buyVolume24h = numeric(attributes.buy_volume_usd?.h24);
    const sellVolume24h = numeric(attributes.sell_volume_usd?.h24);
    if (
      [
        buyers24h,
        sellers24h,
        buys24h,
        sells24h,
        buyVolume24h,
        sellVolume24h,
      ].some((value) => value !== null)
    ) {
      return {
        poolAddress: attributes.address,
        poolName: attributes.name,
        buyers24h,
        sellers24h,
        buys24h,
        sells24h,
        buyVolume24h,
        sellVolume24h,
      };
    }
  }
  return null;
}

const getPoolSwapPage = unstable_cache(
  async (pool: string, token: string, cursor = '') => {
    const params = new URLSearchParams({ token });
    if (cursor) params.set('cursor', cursor);
    const result = await upstream<{
      meta?: { next_cursor?: string | null };
      data: {
        id: string;
        attributes: {
          tx_hash: string;
          block_timestamp: string;
          from_token_address?: string;
          to_token_address?: string;
          from_token_amount?: string;
          to_token_amount?: string;
          volume_in_usd?: string;
        };
      }[];
    }>(`/onchain/networks/solana/pools/${pool}/trades?${params}`);
    const swaps: PoolSwap[] = [];
    const seen = new Set<string>();
    for (const { id, attributes } of result.data) {
      const timestamp = Date.parse(attributes.block_timestamp);
      if (seen.has(id) || !Number.isFinite(timestamp) || !attributes.tx_hash)
        continue;
      const sold = attributes.from_token_address === token;
      const bought = attributes.to_token_address === token;
      if (sold === bought) continue;
      seen.add(id);
      swaps.push({
        id,
        signature: attributes.tx_hash,
        timestamp,
        side: sold ? 'Sell' : 'Buy',
        tokenAmount: numeric(
          sold ? attributes.from_token_amount : attributes.to_token_amount,
        ),
        volume: numeric(attributes.volume_in_usd),
      });
    }
    return { swaps: swaps.sort((a, b) => b.timestamp - a.timestamp),
      cursor: result.meta?.next_cursor,
      mayHaveMore: Boolean(result.meta?.next_cursor || (result.meta?.next_cursor === undefined && result.data.length >= 300)),
    };
  },
  ['solana-recent-pool-swap-page'],
  { revalidate: pro() ? migrationRefreshSeconds : 60 },
);

export async function getPoolSwaps(pool: string, address: string) {
  return (await getPoolSwapPage(pool, address)).swaps.slice(0, 8);
}

export const getMigrationPoolSample = unstable_cache(async (mint: string): Promise<PoolSample | null> => {
  const [pool] = await getPricePools(mint).catch((error: unknown) => {
    if (isMissing(error)) return [];
    throw error;
  });
  if (!pool) return null;
  const { address, name } = pool.attributes;
  const result = await upstream<{ data: { id: string; attributes: {
    tx_hash: string; tx_from_address?: string; block_timestamp: string;
    from_token_address?: string; to_token_address?: string; volume_in_usd?: string;
    from_token_amount?: string; to_token_amount?: string;
  } }[] }>(`/onchain/networks/solana/pools/${address}/trades?token=${mint}`);
  const seen = new Set<string>();
  const trades: SampleTrade[] = [];
  for (const { id, attributes } of result.data.slice(0, traceTradeLimit)) {
    const at = Date.parse(attributes.block_timestamp);
    const sell = attributes.from_token_address === mint;
    const buy = attributes.to_token_address === mint;
    if (seen.has(id) || !Number.isFinite(at) || sell === buy || !/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(attributes.tx_hash)) continue;
    seen.add(id);
    const wallet = attributes.tx_from_address;
    const volume = numeric(attributes.volume_in_usd);
    const { from_token_address: from, to_token_address: to } = attributes;
    trades.push({ signature: attributes.tx_hash, at, side: sell ? 'sell' : 'buy', wallet: wallet && isMint(wallet) ? wallet : null,
      usd: volume !== null && volume > 0 ? volume : null, fromMint: from && isMint(from) ? from : null, toMint: to && isMint(to) ? to : null,
      fromAmount: numeric(attributes.from_token_amount), toAmount: numeric(attributes.to_token_amount) });
  }
  return { address, name, trades };
}, ['solana-trace-main-pool-v1'], { revalidate: 180 });

export type RangeSample = PoolSample & { since: number; slices: number; minUsd: number };

// Spreads paid range requests across the token's last 30 days (or its life, if younger),
// so the review sees buyers and sellers from every part of the window.
export const getMigrationRangeSample = unstable_cache(async (mint: string, days: number): Promise<RangeSample | null> => {
  if (!pro()) return null;
  const pools = await getPricePools(mint).catch((error: unknown) => {
    if (isMissing(error)) return [];
    throw error;
  });
  if (!pools.length) return null;
  const now = Date.now() - 60_000;
  const created = pools.map(pool => Date.parse(pool.attributes.pool_created_at ?? '')).filter(Number.isFinite);
  const since = Math.max(now - days * 86_400_000, created.length ? Math.min(...created) : 0);
  const span = now - since;
  const slices = Math.max(1, Math.min(traceRangeSlices, Math.ceil(span / 21_600_000)));
  const volume = pools.reduce((sum, pool) => sum + (numeric(pool.attributes.volume_usd?.h24) ?? 0), 0);
  // Busy tokens would fill each page with dust trades; the floor keeps pages on trades that move capital.
  const minUsd = Math.round(Math.min(1_000, Math.max(10, volume / 5_000)));
  const pages = await Promise.allSettled(Array.from({ length: slices }, (_, index) => {
    const from = Math.floor((since + (span * index) / slices) / 1000);
    const to = Math.floor((since + (span * (index + 1)) / slices) / 1000);
    const params = new URLSearchParams({ from: String(from), to: String(to), per_page: '300', trade_volume_in_usd_greater_than: String(minUsd) });
    return paidTrace<{ data: { id: string; attributes: OnchainTrade }[] }>(
      `/onchain/networks/solana/tokens/${mint}/trades/range?${params}`, 'token-trade-range');
  }));
  const loaded = pages.flatMap(page => page.status === 'fulfilled' && page.value ? [page.value] : []);
  if (!loaded.length) {
    const failed = pages.find(page => page.status === 'rejected');
    if (failed) throw failed.reason;
    return null;
  }
  const seen = new Set<string>();
  const trades: SampleTrade[] = [];
  for (const { id, attributes } of loaded.flatMap(page => page.data)) {
    const at = Date.parse(attributes.block_timestamp);
    const sell = attributes.from_token_address === mint;
    const buy = attributes.to_token_address === mint;
    if (seen.has(id) || !Number.isFinite(at) || sell === buy || !/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(attributes.tx_hash)) continue;
    seen.add(id);
    const volume = numeric(attributes.volume_in_usd);
    const { from_token_address: from, to_token_address: to, tx_from_address: wallet } = attributes;
    trades.push({ signature: attributes.tx_hash, at, side: sell ? 'sell' : 'buy', wallet: wallet && isMint(wallet) ? wallet : null,
      usd: volume !== null && volume > 0 ? volume : null, fromMint: from && isMint(from) ? from : null, toMint: to && isMint(to) ? to : null,
      fromAmount: numeric(attributes.from_token_amount), toAmount: numeric(attributes.to_token_amount) });
  }
  return { address: pools[0].attributes.address, name: 'All Solana pools', trades, since, slices, minUsd };
}, ['solana-trace-range-v1'], { revalidate: 600 });

const unsupportedTrace = new Map<string, number>();
// Spaces paid lookups to about 7 a second (420 a minute) so a deep migration read stays under
// the plan's per-minute limit and leaves room for the rest of the app.
const paidGapMs = 1000 / 7;
let nextPaidSlot = 0;
async function paidSlot() {
  const now = Date.now();
  const at = Math.max(now, nextPaidSlot);
  nextPaidSlot = at + paidGapMs;
  if (at > now) await new Promise(resolve => setTimeout(resolve, at - now));
}

async function paidTrace<T>(endpoint: string, slug: string): Promise<T | null> {
  if (!pro() || (unsupportedTrace.get(slug) ?? 0) > Date.now()) return null;
  await paidSlot();
  try { return await upstream<T>(endpoint); }
  catch (error) {
    if (error instanceof MarketProblem && error.status === 403) { unsupportedTrace.set(slug, Date.now() + 300_000); return null; }
    if (isMissing(error)) return null;
    throw error;
  }
}

type OnchainTrade = { pool_address: string; tx_hash: string; tx_from_address: string; block_timestamp: string;
  from_token_address: string; to_token_address: string; from_token_amount: string; to_token_amount: string; volume_in_usd: string };
type OnchainTransfer = { tx_hash: string; token_address: string; amount: string | null; amount_raw: string; decimals: number;
  block_timestamp: string; from_address: string; to_address: string };

export const getPositionTradeSample = unstable_cache(async (mint: string) => {
  const { data } = await upstream<{ data: { id: string; attributes: OnchainTrade }[] }>(
    `/onchain/networks/solana/tokens/${mint}/trades`,
  );
  const seen = new Set<string>();
  return data.slice(0, 300).flatMap(({ id, attributes }) => {
    const time = Date.parse(attributes.block_timestamp);
    const buy = attributes.to_token_address === mint;
    const sell = attributes.from_token_address === mint;
    if (seen.has(id) || buy === sell
      || !isMint(attributes.tx_from_address) || !Number.isFinite(time)) return [];
    seen.add(id);
    return [{ address: attributes.tx_from_address, time, side: buy ? 'buy' as const : 'sell' as const }];
  });
}, ['solana-position-trades'], { revalidate: 180 });

export async function getTraceWalletActivity(wallet: string, from: number, to: number, paymentMint: string, perPage = 50) {
  const params = new URLSearchParams({ from: String(Math.floor(from / 1000)), to: String(Math.floor(to / 1000)), per_page: String(perPage) });
  const root = `/onchain/networks/solana/wallets/${wallet}`;
  const [trades, transfers] = await Promise.allSettled([
    paidTrace<{ data: { id: string; attributes: OnchainTrade }[]; meta: { next_cursor: string | null } }>(`${root}/trades?${params}`, 'wallet-trades'),
    paidTrace<{ data: { id: string; attributes: OnchainTransfer }[]; meta: { next_cursor: string | null } }>(`${root}/transfers?${params}`, 'wallet-transfers'),
  ]);
  const tradePage = trades.status === 'fulfilled' ? trades.value : null;
  const transferPage = transfers.status === 'fulfilled' ? transfers.value : null;
  if (!tradePage && !transferPage) return null;
  return {
    trades: tradePage?.data.map(({ id, attributes }) => ({ ...attributes, id })) ?? [],
    transfers: transferPage?.data.map(({ id, attributes }) => ({ ...attributes, id })) ?? [],
    complete: Boolean(tradePage?.meta?.next_cursor === null && transferPage?.meta?.next_cursor === null &&
      paymentMint !== 'So11111111111111111111111111111111111111112'),
    capped: Boolean(tradePage?.meta?.next_cursor || transferPage?.meta?.next_cursor),
  };
}

// One page of a wallet's swaps between two times, used to find a seller's next buy days later.
export async function getTraceWalletTrades(wallet: string, from: number, to: number) {
  const params = new URLSearchParams({ from: String(Math.floor(from / 1000)), to: String(Math.floor(to / 1000)), per_page: '300' });
  const page = await paidTrace<{ data: { id: string; attributes: OnchainTrade }[]; meta: { next_cursor: string | null } }>(
    `/onchain/networks/solana/wallets/${wallet}/trades?${params}`, 'wallet-trades');
  if (!page) return null;
  return { trades: page.data.map(({ id, attributes }) => ({ ...attributes, id })), capped: Boolean(page.meta?.next_cursor) };
}

export async function getTraceTopHolders(mint: string) {
  const response = await paidTrace<{ data: { attributes: { last_updated_at?: string; holders: {
    address: string; amount: string; label: string | null;
  }[] } } }>(`/onchain/networks/solana/tokens/${mint}/top_holders?holders=40`, 'top-holders');
  return response?.data.attributes ?? null;
}

export async function getTraceWalletPnl(wallet: string, mint: string) {
  const response = await paidTrace<{ data: { attributes: { wallet_address: string; token_stats: {
    network: string; address: string; realized_pnl_usd?: string; total_buy_count?: number; total_sell_count?: number;
  }[] } } }>(`/onchain/wallets/${wallet}/pnl?networks=solana&per_page=50`, 'wallet-pnl');
  if (response?.data.attributes.wallet_address !== wallet) return null;
  const stats = response.data.attributes.token_stats.find(row => row.network === 'solana' && row.address === mint);
  return stats && (stats.total_sell_count ?? 0) > 0 && (stats.total_buy_count ?? 0) > 0 ? numeric(stats.realized_pnl_usd) : null;
}

export async function getTokenSecurity(mint: string): Promise<TokenSecurity> {
  const detail = await onchainInfo(mint);
  const enabled = (authority?: string | null) => authority === 'yes' ? true : authority === 'no' ? false : null;
  return {
    mintAuthority: enabled(detail.mint_authority),
    freezeAuthority: enabled(detail.freeze_authority),
    honeypot: typeof detail.is_honeypot === 'boolean' ? detail.is_honeypot : null,
    verified: typeof detail.gt_verified === 'boolean' ? detail.gt_verified : null,
  };
}

export async function getTokenMetadata(mints: ReadonlySet<string>) {
  const result = new Map<string, Asset>();
  if (!mints.size) return result;
  const [listed, onchain] = await Promise.all([
    index().catch(() => []),
    // The multi-token endpoint takes up to 30 addresses per request.
    Promise.all(Array.from({ length: Math.min(3, Math.ceil(mints.size / 30)) }, (_, index) =>
      onchainTokenMetadata([...mints].sort().slice(index * 30, index * 30 + 30)).catch(() => []))).then(pages => pages.flat()),
  ]);
  for (const asset of onchain) {
    if (asset.address) result.set(asset.address, asset);
  }
  for (const asset of listed) {
    if (asset.address && mints.has(asset.address))
      result.set(asset.address, { ...asset, logo: result.get(asset.address)?.logo });
  }
  return result;
}

export const getTracePurchasePrices = unstable_cache(async (mint: string) => {
  const { data } = await upstream<{ data: { id: string; attributes: {
    tx_hash: string; tx_from_address: string; to_token_address: string; to_token_amount: string; volume_in_usd: string;
  } }[] }>(`/onchain/networks/solana/tokens/${mint}/trades`);
  const seen = new Set<string>();
  const buys: { signature: string; wallet: string; amount: number; usd: number }[] = [];
  for (const { id, attributes } of data.slice(0, 300)) {
    if (seen.has(id) || attributes.to_token_address !== mint) continue;
    seen.add(id);
    const amount = numeric(attributes.to_token_amount);
    const usd = numeric(attributes.volume_in_usd);
    if (amount !== null && amount > 0 && usd !== null && usd > 0) buys.push({ signature: attributes.tx_hash,
      wallet: attributes.tx_from_address, amount, usd });
  }
  return buys;
}, ['solana-trace-purchase-prices-v1'], { revalidate: 180 });

const pressurePool = unstable_cache(async (address: string) => {
  const { data } = await upstream<{ data: Pool }>(
    `/onchain/networks/solana/pools/${address}?include_volume_breakdown=true`,
  );
  return { pool: data, asOf: Date.now() };
}, ['solana-pressure-pool'], { revalidate: pro() ? 30 : 60 });

function reportedPoolWindow(snapshot: Awaited<ReturnType<typeof pressurePool>> | null, mint: string, minutes: MigrationWindowMinutes) {
  const counts = reportedPoolCounts(snapshot, mint, minutes);
  return counts && migrationScore(counts.buys, counts.sells, counts.buyUsd, counts.sellUsd);
}

function reportedPoolCounts(snapshot: Awaited<ReturnType<typeof pressurePool>> | null, mint: string, minutes: MigrationWindowMinutes) {
  const stats = snapshot?.pool;
  const side = stats && poolTokenSide(stats, mint);
  const window = minutes === migrationIndexMinutes ? 'm15' : 'h1';
  const counts = stats?.attributes.transactions?.[window];
  if (!snapshot || !stats || !side || !counts || !Number.isSafeInteger(counts.buys)
    || !Number.isSafeInteger(counts.sells) || counts.buys! < 0 || counts.sells! < 0) return null;
  let buys = counts.buys!;
  let sells = counts.sells!;
  let buyUsd = numeric(stats.attributes.buy_volume_usd?.[window]);
  let sellUsd = numeric(stats.attributes.sell_volume_usd?.[window]);
  if (side === 'quote') {
    [buys, sells] = [sells, buys];
    [buyUsd, sellUsd] = [sellUsd, buyUsd];
  }
  return { buys, sells, buyUsd, sellUsd };
}

export async function getTraderPoolWindows(mint: string) {
  const pools = await getPricePools(mint).catch(error => {
    if (isMissing(error)) return [];
    throw error;
  });
  const pool = pools[0]?.attributes;
  if (!pool) return null;
  const snapshot = await pressurePool(pool.address);
  const recent = reportedPoolWindow(snapshot, mint, migrationIndexMinutes);
  const hour = reportedPoolWindow(snapshot, mint, 60);
  return recent && hour ? { recent, hour, poolAddress: pool.address, poolName: pool.name, asOf: snapshot.asOf } : null;
}

/** Flow Pressure by people: the share of wallets trading in each window that bought, across the token's main pools. */
export async function getWalletPressure(address: string): Promise<MigrationIndexReading | null> {
  const pools = await getPricePools(address).catch((error: unknown) => {
    if (isMissing(error)) return [];
    throw error;
  });
  const main = pools[0]?.attributes;
  if (!main) return null;
  const snapshots = await Promise.all(pools.map(entry => pressurePool(entry.attributes.address).catch(() => null)));
  const windows = (['m5', 'm15', 'h1'] as const);
  const rows = snapshots.flatMap((snap, index) => {
    const stats = snap?.pool;
    const side = stats && poolTokenSide(stats, address);
    if (!snap || !stats || !side) return [];
    const dex = pools[index].relationships?.dex?.data?.id?.replace(/[-_]+/g, ' ');
    const read = (window: PoolWindow) => {
      const counts = stats.attributes.transactions?.[window];
      let buyers = numeric(counts?.buyers) ?? 0;
      let sellers = numeric(counts?.sellers) ?? 0;
      let buys = numeric(counts?.buys) ?? 0;
      let sells = numeric(counts?.sells) ?? 0;
      let buyUsd = numeric(stats.attributes.buy_volume_usd?.[window]);
      let sellUsd = numeric(stats.attributes.sell_volume_usd?.[window]);
      if (side === 'quote') {
        [buyers, sellers] = [sellers, buyers];
        [buys, sells] = [sells, buys];
        [buyUsd, sellUsd] = [sellUsd, buyUsd];
      }
      return { buyers, sellers, buys, sells, buyUsd, sellUsd };
    };
    return [{ name: dex ? `${pools[index].attributes.name} · ${dex}` : pools[index].attributes.name, asOf: snap.asOf,
      windows: Object.fromEntries(windows.map(window => [window, read(window)])) as Record<(typeof windows)[number], ReturnType<typeof read>> }];
  });
  if (!rows.length) return getMigrationIndex(address);
  const total = (window: (typeof windows)[number]) => rows.reduce((sum, row) => {
    const w = row.windows[window];
    return { buyers: sum.buyers + w.buyers, sellers: sum.sellers + w.sellers, buys: sum.buys + w.buys, sells: sum.sells + w.sells,
      buyUsd: sum.buyUsd + (w.buyUsd ?? 0), sellUsd: sum.sellUsd + (w.sellUsd ?? 0) };
  }, { buyers: 0, sellers: 0, buys: 0, sells: 0, buyUsd: 0, sellUsd: 0 });
  const score = (buyers: number, sellers: number) => buyers + sellers >= minimumWalletPressure
    ? Math.round((buyers / (buyers + sellers)) * 1_000) / 10 : null;
  const now = total('m15');
  // How much bigger a typical sell is than a typical buy: a crowd can buy while a few large holders sell.
  const sizeRatio = now.buys && now.sells && now.buyUsd > 0 && now.sellUsd > 0 ? (now.sellUsd / now.sells) / (now.buyUsd / now.buys) : null;
  return {
    poolAddress: main.address,
    poolName: rows.length > 1 ? `${rows.length} main pools` : main.name,
    score: score(now.buyers, now.sellers),
    basis: 'wallets',
    entries: now.buyers,
    exits: now.sellers,
    sampleSize: now.buyers + now.sellers,
    windowMinutes: migrationIndexMinutes,
    asOf: Math.min(...rows.map(row => row.asOf)),
    coverage: 'pool',
    sizeRatio,
    windows: windows.map(window => {
      const t = total(window);
      return { window, score: score(t.buyers, t.sellers), buyers: t.buyers, sellers: t.sellers };
    }),
    pools: rows.map(row => ({ name: row.name, entries: row.windows.m15.buyers, exits: row.windows.m15.sellers,
      sampleSize: row.windows.m15.buyers + row.windows.m15.sellers })),
  };
}

export async function getMigrationIndex(address: string, windowMinutes: MigrationWindowMinutes = migrationIndexMinutes): Promise<MigrationIndexReading | null> {
  const pools = await getPricePools(address).catch((error: unknown) => {
    if (isMissing(error)) return [];
    throw error;
  });
  const pool = pools[0]?.attributes;
  if (!pool) return null;
  const poolRef = { poolAddress: pool.address, poolName: pool.name, windowHours: windowMinutes === 60 ? 1 as const : undefined };
  // Add up the reported window of the token's main pools, so one quiet pool does not stand in for the market.
  const snapshots = await Promise.all(pools.map(entry => pressurePool(entry.attributes.address).catch(() => null)));
  const reportedPools = snapshots.flatMap((snap, index) => {
    const counts = reportedPoolCounts(snap, address, windowMinutes);
    const dex = pools[index].relationships?.dex?.data?.id?.replace(/[-_]+/g, ' ');
    return snap && counts ? [{ name: dex ? `${pools[index].attributes.name} · ${dex}` : pools[index].attributes.name, asOf: snap.asOf, ...counts }] : [];
  });
  if (snapshots[0] && reportedPools.length) {
    const sum = (pick: (row: typeof reportedPools[number]) => number | null) => {
      const values = reportedPools.map(pick);
      return values.every(value => value !== null) ? values.reduce<number>((total, value) => total + value!, 0) : null;
    };
    const reported = migrationScore(sum(row => row.buys)!, sum(row => row.sells)!, sum(row => row.buyUsd), sum(row => row.sellUsd));
    const usdBasis = reported.basis === 'usd';
    return { ...poolRef, ...reported, windowMinutes, coverage: 'pool', asOf: Math.min(...reportedPools.map(row => row.asOf)),
      poolName: reportedPools.length > 1 ? `${reportedPools.length} main pools` : pool.name,
      pools: reportedPools.map(row => ({ name: row.name, sampleSize: row.buys + row.sells,
        entries: usdBasis ? row.buyUsd ?? 0 : row.buys, exits: usdBasis ? row.sellUsd ?? 0 : row.sells })) };
  }
  const first = await getPoolSwapPage(pool.address, address).catch((error: unknown) => {
    if (isMissing(error)) return null;
    throw error;
  });
  if (!first) return null;
  const asOf = Date.now();
  const boundary = asOf - windowMinutes * 60_000;
  const swaps = new Map(first.swaps.map(swap => [swap.id, swap]));
  const coversBoundary = () => [...swaps.values()].some(swap => swap.timestamp <= boundary);
  let last = first;
  const visited = new Set<string>();
  const deadline = Date.now() + 8_000;
  for (let page = 1; page < 3 && pro() && Date.now() < deadline; page++) {
    const cursor = last.cursor;
    if (!cursor || visited.has(cursor) || coversBoundary()) break;
    visited.add(cursor);
    const next = await getPoolSwapPage(pool.address, address, cursor).catch(() => null);
    if (!next) break;
    for (const swap of next.swaps) swaps.set(swap.id, swap);
    last = next;
  }
  const reading = summarizeMigrationSwaps([...swaps.values()], windowMinutes, asOf);
  return reading ? { ...reading, ...poolRef, truncated: last.mayHaveMore && !coversBoundary() } : null;
}

const getPoolCloses = unstable_cache(
  async (
    pool: string,
    address: string,
    interval: CandleInterval,
    limit: number,
  ) => {
    const params = new URLSearchParams({
      aggregate: String(interval.aggregate),
      limit: String(limit),
      currency: 'usd',
      token: address,
      include_empty_intervals: 'false',
    });
    const response = await upstream<{
      data: {
        attributes: {
          ohlcv_list?: [number, number, number, number, number, number][];
        };
      };
    }>(
      `/onchain/networks/solana/pools/${pool}/ohlcv/${interval.unit}?${params}`,
    );
    return sortedPoints(
      (response.data.attributes.ohlcv_list ?? []).map(([time, , , , close]) => [
        time * 1_000,
        close,
      ]),
    ).filter(([, price]) => price > 0);
  },
  ['solana-pool-closes-v1'],
  { revalidate: 120 },
);

async function getOnchainHistory(
  address: string,
  days: HistoryRange,
): Promise<History> {
  const pools = await getPricePools(address).catch((error: unknown) => {
    if (isMissing(error)) return [];
    throw error;
  });
  const now = Date.now();
  const window = (days === lifeRange ? 1_000 : days) * dayMs;
  let best: History = { points: [], source: 'GeckoTerminal' };
  let attempts = 0;

  for (const { attributes: pool } of pools) {
    const age = now - Date.parse(pool.pool_created_at ?? '');
    const span = age > 0 ? Math.min(window, age) : window;
    const start =
      span <= dayMs ? 3 : span <= 7 * dayMs ? 2 : span <= 30 * dayMs ? 1 : 0;
    for (const interval of intervals.slice(start)) {
      if (++attempts > 7) return best;
      const limit = Math.min(1000, Math.ceil(window / interval.ms) + 1);
      const closes = await getPoolCloses(
        pool.address,
        address,
        interval,
        limit,
      ).catch((error: unknown) => {
        if (isMissing(error)) return [];
        throw error;
      });
      const points = closes.filter(
        ([time]) => time <= now && time + interval.ms > now - window,
      );
      if (!points.length) break;
      const history = {
        points,
        source: `GeckoTerminal · ${pool.name} · ${interval.label} closes`,
        intervalMs: interval.ms,
      };
      if (points.length >= 2) return history;
      best = history;
    }
  }
  return best;
}

export const getHistory = unstable_cache(
  async (ref: string, days: HistoryRange): Promise<History> => {
    const asset = await findListed(ref);
    let listedHistory: History | undefined;
    if (asset) {
      try {
        const chart = (span: string) => upstream<{ prices?: [number, number][] }>(
          `/coins/${encodeURIComponent(asset.id)}/market_chart?vs_currency=usd&days=${span}`,
        );
        // Demo access refuses days=max, so the Life range falls back to 365 days.
        const data = days === lifeRange
          ? await chart('max').catch((error: unknown) => {
            if (error instanceof MarketProblem && error.status === 403) return chart('365');
            throw error;
          })
          : await chart(String(days));
        listedHistory = {
          points: sortedPoints(data.prices ?? []),
          source: 'CoinGecko USD aggregate',
        };
        if (listedHistory.points.length >= 2 || !asset.address)
          return listedHistory;
      } catch (error) {
        if (!asset.address || !isMissing(error)) throw error;
      }
    }
    const address = asset?.address ?? ref;
    if (!isMint(address))
      throw new MarketProblem(404, 'No covered Solana token was found.');
    const history = await getOnchainHistory(address, days);
    return !history.points.length && listedHistory ? listedHistory : history;
  },
  ['solana-price-history-v3'],
  { revalidate: 120 },
);

export const getHolders = unstable_cache(
  async (ref: string): Promise<HolderCoverage> => {
    const asset = await findListed(ref);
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
      holders = (await onchainInfo(address)).holders;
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
  const category = filter === 'meme' ? 'solana-meme-coins' : 'solana-ecosystem';
  const sourceOrder = order === 'volume' ? 'volume_desc' : 'market_cap_desc';
  const filtered = Boolean(query) || filter === 'sol';
  const needsMemeCatalog = filter === 'all' || filter === 'utility' || (filter === 'meme' && filtered);
  const [listed, exclusions, memeIds, market] = await Promise.all([
    index(),
    discoveryExclusions(),
    needsMemeCatalog ? memeCatalog() : [],
    filtered ? null : directoryPage(category, sourceOrder, page, ''),
  ]);
  const excluded = new Set(exclusions);
  const memes = new Set(memeIds);
  const match = query.toLowerCase();
  const assets = new Map(listed.filter((asset) =>
    !excluded.has(asset.id) &&
    (filter === 'utility' ? !memes.has(asset.id)
      : filter === 'sol' || filter === 'tokens' ? asset.kind === filter
      : filter !== 'meme' || !match || memes.has(asset.id)) &&
    (!match || `${asset.name} ${asset.symbol} ${asset.address ?? ''}`.toLowerCase().includes(match)),
  ).map((asset) => [asset.id, asset]));
  const ids = market ? '' : [...assets.keys()].slice((page - 1) * directoryPageSize, page * directoryPageSize).join(',');
  const fetched = market ?? (ids ? await directoryPage(category, sourceOrder, 1, ids) : []);
  const rows = fetched.flatMap((row) => {
    const asset = assets.get(row.id);
    return asset ? [{ ...readMarketRow(asset, row), meme: filter === 'meme' || memes.has(row.id) }] : [];
  });
  if (order === 'change') rows.sort((a, b) => (b.change ?? -Infinity) - (a.change ?? -Infinity));
  return { rows, page, hasNext: filtered ? assets.size > page * directoryPageSize : fetched.length === directoryPageSize };
}

export const getDailyMarketProfile = unstable_cache(async (id: string) => {
  const data = await upstream<{ prices?: [number, number][]; total_volumes?: [number, number][] }>(
    `/coins/${encodeURIComponent(id)}/market_chart?vs_currency=usd&interval=daily&days=180`,
  );
  return { prices: sortedPoints(data.prices ?? []), volumes: sortedPoints(data.total_volumes ?? []) };
}, ['solana-market-profile-daily'], { revalidate: 21_600 });

export async function getMarketProfileId(mint: string) {
  return (await findListed(mint))?.id ?? null;
}

const graveyardCandidates = unstable_cache(async () => {
  const [listed, excluded] = await Promise.all([index(), discoveryExclusions()]);
  const excludedIds = new Set(excluded);
  const eligible = new Map(listed.filter(({ id, kind }) => kind === 'tokens' && !excludedIds.has(id)).map((asset) => [asset.id, asset]));
  const candidates = new Map<string, MarketAsset & { cap: number }>();
  const seen = new Set<string>();
  for (let page = 1; ; page++) {
    const rows = await upstream<MarketRow[]>(
      `/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_asc&per_page=250&page=${page}`,
    );
    let reachedLimit = false;
    const before = seen.size;
    for (const row of rows) {
      seen.add(row.id);
      const cap = numeric(row.market_cap);
      if (cap === null || cap <= 0) continue;
      if (cap >= graveyardCapLimits[0]) {
        reachedLimit = true;
        continue;
      }
      const asset = eligible.get(row.id);
      if (!asset) continue;
      const market = readMarketRow(asset, row);
      candidates.set(row.id, { ...market, cap });
    }
    if (reachedLimit || rows.length < 250 || seen.size === before) break;
  }
  return [...candidates.values()].sort((a, b) => a.cap - b.cap || a.id.localeCompare(b.id));
}, ['solana-low-cap-candidates-v4'], { revalidate: 3_600 });

const graveyardHistory = unstable_cache(async (id: string, full: boolean) => {
  const path = `/coins/${encodeURIComponent(id)}/market_chart?vs_currency=usd&interval=daily&days=`;
  const get = (days: string) => upstream<{ market_caps?: [number, number][] }>(path + days);
  let history: Awaited<ReturnType<typeof get>> | undefined;
  for (const days of full ? ['max', '730', '365'] : ['365']) {
    try {
      history = await get(days);
      break;
    } catch (error) {
      if (isMissing(error)) return null;
      if (days === '365' || !(error instanceof MarketProblem) || error.status !== 403) throw error;
    }
  }
  let start = Infinity;
  let end = 0;
  let peakCap = 0;
  let peakTime = 0;
  for (const [time, cap] of history?.market_caps ?? []) {
    if (!Number.isFinite(time) || time <= 0 || time > Date.now() || !Number.isFinite(cap) || cap <= 0) continue;
    start = Math.min(start, time);
    end = Math.max(end, time);
    if (cap > peakCap || (cap === peakCap && time < peakTime)) {
      peakCap = cap;
      peakTime = time;
    }
  }
  if (!peakTime) return null;
  return {
    peakCap,
    peakDate: new Date(peakTime).toISOString(),
    historyStart: new Date(start).toISOString(),
    historyEnd: new Date(end).toISOString(),
  };
}, ['solana-recorded-market-cap-peak-v2'], { revalidate: 86_400 });

const graveyardBatchSize = 8;
const graveyardScanMs = 12_000;

const graveyardHistoryBatch = unstable_cache(async (ids: string[], full: boolean) => {
  const checks = await Promise.allSettled(ids.map(id => graveyardHistory(id, full)));
  for (const check of checks) {
    if (check.status === 'rejected') throw check.reason;
  }
  return checks.map(check => check.status === 'fulfilled' ? check.value : null);
}, ['solana-graveyard-history-batch'], { revalidate: 86_400 });

export async function getGraveyard(
  query: string,
  page: number,
  capLimit: number,
  after?: string | null,
): Promise<GraveyardPage> {
  const catalog = await graveyardCandidates();
  const search = query.toLowerCase();
  const candidates = catalog.filter((row) =>
    row.cap < capLimit && `${row.name} ${row.symbol} ${row.address ?? ''}`.toLowerCase().includes(search),
  );
  const previous = page > 1 && after ? candidates.findIndex(row => row.id === after) : -1;
  const start = previous >= 0 ? 0 : (page - 1) * graveyardPageSize;
  const end = start + graveyardPageSize;
  const matches: GraveyardAsset[] = [];
  const deadline = Date.now() + graveyardScanMs;
  let offset = previous + 1;
  let warning: string | undefined;
  let retryAfter: number | undefined;
  if (start < candidates.length) {
    while (offset < candidates.length && matches.length <= end && Date.now() < deadline) {
      const batch = candidates.slice(offset, offset + graveyardBatchSize);
      let histories: Awaited<ReturnType<typeof graveyardHistoryBatch>>;
      try {
        histories = await graveyardHistoryBatch(batch.map(row => row.id), pro());
      } catch (error) {
        if (error instanceof MarketProblem && error.status === 429) {
          warning = 'CoinGecko is limiting historical lookups. Checking resumes shortly.';
          retryAfter = error.retry ?? 30;
        } else {
          warning = 'Some CoinGecko histories could not load. Retry to finish checking this page.';
        }
        break;
      }
      histories.forEach((history, i) => {
        if (!history || history.peakCap < graveyardPeakCap) return;
        const row = batch[i];
        matches.push({ ...row, ...history, fromPeak: ((row.cap - history.peakCap) / history.peakCap) * 100 });
      });
      offset += batch.length;
    }
  } else {
    return { rows: [], page, hasNext: false, pending: false };
  }
  const hasNext = matches.length > end;
  const rows = matches.slice(start, end);
  return {
    rows,
    page,
    hasNext,
    nextCursor: hasNext ? rows.at(-1)?.id : undefined,
    pending: !hasNext && offset < candidates.length,
    retryAfter,
    warning,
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
  async (page: number): Promise<RadarPage> => {
    const result = await upstream<{ data: Pool[]; included?: Included[] }>(
      `/onchain/networks/solana/trending_pools?include=base_token,dex&page=${page}`,
    );
    const included = new Map(
      result.included?.map((entry) => [entry.id, entry.attributes]),
    );
    const rows = result.data.flatMap(({ id, attributes: pool, relationships }) => {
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
    const tokens = await withOnchainLogos(rows.map(row => row.token));
    return { rows: rows.map((row, i) => ({ ...row, token: tokens[i] })), page, hasNext: result.data.length === 20 };
  },
  ['solana-trending-pools-v3'],
  { revalidate: 240 },
);

const pulseWindows: PulseWindow[] = ['m5', 'h1', 'h6', 'h24'];
type PulsePool = Pool & { attributes: Pool['attributes'] & {
  volume_usd?: Partial<Record<PulseWindow, string>>;
  transactions?: Partial<Record<PulseWindow, { buys?: number; sells?: number; buyers?: number; sellers?: number }>>;
} };


// Candle size by pool age: small enough to catch a short spike, large enough to cover the whole life in one page.
const highInterval = (age: number) => age <= 3 * dayMs ? { unit: 'minute', aggregate: 5 }
  : age <= 10 * dayMs ? { unit: 'minute', aggregate: 15 } : age <= 40 * dayMs ? { unit: 'hour', aggregate: 1 }
    : { unit: 'day', aggregate: 1 };

const poolHigh = unstable_cache(async (pool: string, address: string, age: number) => {
  const interval = highInterval(age);
  const params = new URLSearchParams({ aggregate: String(interval.aggregate), limit: '1000', currency: 'usd', token: address });
  const response = await upstream<{ data: { attributes: { ohlcv_list?: [number, number, number, number, number, number][] } } }>(
    `/onchain/networks/solana/pools/${pool}/ohlcv/${interval.unit}?${params}`);
  let best: { price: number; at: number } | null = null;
  for (const [time, , high] of response.data.attributes.ohlcv_list ?? []) {
    if (high > 0 && (!best || high > best.price)) best = { price: high, at: time * 1_000 };
  }
  return best;
}, ['solana-pool-high-v1'], { revalidate: 300 });

/** Live trading across the token's pools, and its all-time high, from CoinGecko on-chain data. */
export async function getTokenPulse(address: string, price: number | null, cap: number | null): Promise<TokenPulse> {
  const pools = (await getPricePools(address).catch(() => [])) as PulsePool[];
  const own = pools.filter(pool => poolTokenSide(pool, address));
  const sum = (values: (number | null)[]) => values.some(value => value !== null) ? values.reduce<number>((total, value) => total + (value ?? 0), 0) : null;
  const windows = pulseWindows.map(window => ({
    window,
    volume: sum(own.map(pool => numeric(pool.attributes.volume_usd?.[window]))),
    buys: sum(own.map(pool => pool.attributes.transactions?.[window]?.buys ?? null)),
    sells: sum(own.map(pool => pool.attributes.transactions?.[window]?.sells ?? null)),
    buyers: sum(own.map(pool => pool.attributes.transactions?.[window]?.buyers ?? null)),
    sellers: sum(own.map(pool => pool.attributes.transactions?.[window]?.sellers ?? null)),
  }));
  const launches = own.map(pool => Date.parse(pool.attributes.pool_created_at ?? '')).filter(Number.isFinite);
  const launched = launches.length ? Math.min(...launches) : null;
  const main = own[0];
  const raw = main ? await poolHigh(main.attributes.address, address, launched ? Date.now() - launched : 365 * dayMs).catch(() => null) : null;
  // Market cap at the high scales today's cap by the price move; supply barely changes for a launched token.
  const high = raw ? { ...raw, cap: price && cap ? raw.price * (cap / price) : null } : null;
  return { windows, high, launched, pools: own.length };
}


// Community radar: tokens more wallets are joining than leaving, steadily, in real pools, without bot-like trading.
const radarWindows: CommunityWindow[] = ['h1', 'h6', 'h24'];
const radarPegged = new Set(['SOL', 'WSOL', 'USDC', 'USDT', 'USD1', 'USDS', 'USDG', 'PYUSD', 'USDE', 'EURC', 'CASH', 'FDUSD',
  'DAI', 'USDH', 'UXD', 'WETH', 'ETH', 'WBTC', 'BTC', 'CBBTC', 'ZBTC', 'TBTC', 'JITOSOL', 'MSOL', 'BSOL', 'JUPSOL', 'INF',
  'JLP', 'HSOL', 'BNSOL', 'STSOL', 'VSOL', 'DSOL', 'BBSOL', 'XAUT', 'PAXG']);
export const radarRules = {
  liquidity: 20_000, volume: 25_000, buyers: 100, rolled24: -35, rolled6: -25, spike24: 100, freshDays: 3,
  // At least 51% of the day's traders buying: a near tie is not growth.
  buyerShare: 0.51,
  // Bot-like: almost no sellers, a pool churned far beyond its depth, or a swarm of dust-sized trades.
  sellerFloor: 0.1, turnover: 40, averageTrade: 5,
};
type RadarListPool = Pool & { attributes: Pool['attributes'] & {
  volume_usd?: Partial<Record<CommunityWindow, string>>;
  price_change_percentage?: Partial<Record<CommunityWindow, string>>;
  transactions?: Partial<Record<CommunityWindow, { buys?: number; sells?: number; buyers?: number; sellers?: number }>>;
} };

export const getCommunityRadar = unstable_cache(async (): Promise<CommunityRadar> => {
  const sources = [
    '/onchain/networks/solana/trending_pools?include=base_token,dex&page=1',
    '/onchain/networks/solana/trending_pools?include=base_token,dex&page=2',
    '/onchain/networks/solana/trending_pools?include=base_token,dex&duration=6h&page=1',
    '/onchain/networks/solana/pools?include=base_token,dex&sort=h24_volume_usd_desc&page=1',
    '/onchain/networks/solana/pools?include=base_token,dex&sort=h24_volume_usd_desc&page=2',
    '/onchain/networks/solana/pools?include=base_token,dex&sort=h24_volume_usd_desc&page=3',
    '/onchain/networks/solana/pools?include=base_token,dex&page=1',
    '/onchain/networks/solana/pools?include=base_token,dex&page=2',
  ];
  const [lists, excludedIds] = await Promise.all([
    Promise.allSettled(sources.map(path => upstream<{ data: RadarListPool[]; included?: Included[] }>(path))),
    discoveryExclusions().catch(() => [] as string[]),
  ]);
  const read = lists.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
  if (!read.length) throw (lists[0] as PromiseRejectedResult).reason;
  const excluded = new Set(excludedIds);
  const included = new Map(read.flatMap(list => list.included ?? []).map(entry => [entry.id, entry.attributes]));
  const left = { pegged: 0, small: 0, rolled: 0, leaving: 0, bots: 0 };
  // One pool per token: its deepest.
  const best = new Map<string, { pool: RadarListPool; info: OnchainAsset; dex: string }>();
  const seen = new Set<string>();
  for (const pool of read.flatMap(list => list.data)) {
    const info = included.get(pool.relationships?.base_token?.data?.id ?? '');
    const address = info?.address ?? pool.relationships?.base_token?.data?.id.split('_').at(-1);
    if (!info || !address || !isMint(address)) continue;
    const symbol = (info.symbol ?? '').trim().toUpperCase();
    if (radarPegged.has(symbol) || (info.coingecko_coin_id && excluded.has(info.coingecko_coin_id))) {
      if (!seen.has(address)) left.pegged++;
      seen.add(address);
      continue;
    }
    seen.add(address);
    const current = best.get(address);
    if (current && (numeric(current.pool.attributes.reserve_in_usd) ?? 0) >= (numeric(pool.attributes.reserve_in_usd) ?? 0)) continue;
    const dex = included.get(pool.relationships?.dex?.data?.id ?? '') as { name?: string } | undefined;
    best.set(address, { pool, info: { ...info, address }, dex: dex?.name ?? pool.relationships?.dex?.data?.id ?? 'DEX' });
  }
  const now = Date.now();
  const steady: CommunityPool[] = [];
  const fresh: CommunityPool[] = [];
  for (const { pool, info, dex } of best.values()) {
    const a = pool.attributes;
    const liquidity = numeric(a.reserve_in_usd) ?? 0;
    const volume = numeric(a.volume_usd?.h24) ?? 0;
    const people = Object.fromEntries(radarWindows.map(window => [window, {
      buyers: numeric(a.transactions?.[window]?.buyers), sellers: numeric(a.transactions?.[window]?.sellers),
    }])) as Record<CommunityWindow, { buyers: number | null; sellers: number | null }>;
    const { buyers, sellers } = people.h24;
    if (liquidity < radarRules.liquidity || volume < radarRules.volume || (buyers ?? 0) < radarRules.buyers) { left.small++; continue; }
    const change = numeric(a.price_change_percentage?.h24);
    const change6 = numeric(a.price_change_percentage?.h6);
    if ((change ?? 0) < radarRules.rolled24 || (change6 ?? 0) < radarRules.rolled6) { left.rolled++; continue; }
    const trades = (numeric(a.transactions?.h24?.buys) ?? 0) + (numeric(a.transactions?.h24?.sells) ?? 0);
    if ((buyers !== null && sellers !== null && sellers < buyers * radarRules.sellerFloor)
      || volume / liquidity > radarRules.turnover || (trades > 0 && volume / trades < radarRules.averageTrade)) { left.bots++; continue; }
    const net = Object.fromEntries(radarWindows.map(window => {
      const { buyers: joined, sellers: gone } = people[window];
      return [window, joined === null || gone === null ? null : joined - gone];
    })) as Record<CommunityWindow, number | null>;
    const total = (buyers ?? 0) + (sellers ?? 0);
    if (!(net.h24 && net.h24 > 0) || !(net.h6 && net.h6 > 0) || (total > 0 && (buyers ?? 0) / total < radarRules.buyerShare)) { left.leaving++; continue; }
    const createdAt = Date.parse(a.pool_created_at ?? '');
    const ageDays = Number.isNaN(createdAt) ? null : (now - createdAt) / dayMs;
    const row: CommunityPool = {
      id: pool.id, name: a.name, token: fromOnchain(info), dex, liquidity, change, net, buyers, sellers, ageDays,
      buyerShare: buyers !== null && sellers !== null && buyers + sellers > 0 ? buyers / (buyers + sellers) : 0,
    };
    if ((ageDays !== null && ageDays < radarRules.freshDays) || (change ?? 0) > radarRules.spike24) fresh.push(row);
    else steady.push(row);
  }
  // Rank by how lopsided the crowd is toward joining, so a small community growing fast ranks with a big one.
  const rank = (rows: CommunityPool[], limit: number) => rows.sort((x, y) => y.buyerShare - x.buyerShare || (y.net.h24 ?? 0) - (x.net.h24 ?? 0)).slice(0, limit);
  const kept = rank(steady, 24);
  const keptFresh = rank(fresh, 8);
  const tokens = await withOnchainLogos([...kept, ...keptFresh].map(row => row.token));
  return {
    steady: kept.map((row, i) => ({ ...row, token: tokens[i] })),
    fresh: keptFresh.map((row, i) => ({ ...row, token: tokens[kept.length + i] })),
    left,
    reviewed: seen.size,
    at: now,
  };
}, ['solana-community-radar-v2'], { revalidate: 300 });
