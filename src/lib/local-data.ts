import { isTokenRef } from './market-types';

type LocalData<T> = {
  key: string;
  legacyKey: string;
  decode: (raw: string) => T | undefined;
  encode: (value: T) => string;
};

export type WatchRoute = {
  from: string;
  fromSymbol: string;
  to: string;
  toSymbol: string;
  exampleDate: string;
};

function versioned<T>(
  legacyKey: string,
  decode: LocalData<T>['decode'],
  encode: LocalData<T>['encode'],
): LocalData<T> {
  return { key: `${legacyKey}:v1`, legacyKey, decode, encode };
}

function decodeTheme(raw: string) {
  return raw === 'dark' || raw === 'light' ? raw : undefined;
}

export const themeData = versioned('necflow-theme', decodeTheme, String);

export const sidebarData = versioned(
  'necflow-sidebar',
  (raw) => (raw === 'collapsed' || raw === 'expanded' ? raw : undefined),
  String,
);

function isWatchRoute(value: unknown): value is WatchRoute {
  if (!value || typeof value !== 'object') return false;
  const route = value as Partial<Record<keyof WatchRoute, unknown>>;
  return (
    typeof route.from === 'string' &&
    isTokenRef(route.from) &&
    typeof route.to === 'string' &&
    isTokenRef(route.to) &&
    typeof route.fromSymbol === 'string' &&
    !!route.fromSymbol.trim() &&
    typeof route.toSymbol === 'string' &&
    !!route.toSymbol.trim() &&
    typeof route.exampleDate === 'string' &&
    !!route.exampleDate.trim()
  );
}

export const watchlistData = versioned(
  'necflow-demo-route-watchlist',
  (raw): WatchRoute[] | undefined => {
    try {
      const value: unknown = JSON.parse(raw);
      if (!Array.isArray(value)) return undefined;
      const routes = value.filter(isWatchRoute);
      return value.length === 0 || routes.length > 0 ? routes : undefined;
    } catch {
      return undefined;
    }
  },
  JSON.stringify,
);

export type PriceWatchRule = {
  token: string;
  symbol: string;
  direction: 'below' | 'above';
  price: number;
};

export const priceWatchData = versioned(
  'necflow-price-rule',
  (raw): PriceWatchRule | null | undefined => {
    try {
      const value: unknown = JSON.parse(raw);
      if (value === null) return null;
      if (!value || typeof value !== 'object') return undefined;
      const { token, symbol, direction, price } = value as Partial<PriceWatchRule>;
      if (
        typeof token === 'string' && isTokenRef(token) &&
        typeof symbol === 'string' && symbol.trim() && symbol.length <= 40 &&
        (direction === 'below' || direction === 'above') &&
        typeof price === 'number' && Number.isFinite(price) && price > 0
      ) return { token, symbol, direction, price };
      return undefined;
    } catch {
      return undefined;
    }
  },
  JSON.stringify,
);

// Keep this reader self-contained so the layout can also use it before first paint.
function readVersionedValue<T>(
  key: string,
  legacyKey: string,
  decode: LocalData<T>['decode'],
  encode: LocalData<T>['encode'],
): T | undefined {
  try {
    const storage = window.localStorage;
    for (const source of [key, legacyKey]) {
      const raw = storage.getItem(source);
      if (raw === null) continue;
      const decoded = decode(raw);
      try {
        if (decoded === undefined) {
          storage.removeItem(source);
        } else {
          const normalized = encode(decoded);
          if (source !== key || normalized !== raw) {
            storage.setItem(key, normalized);
          }
          if (source !== key) storage.removeItem(source);
        }
      } catch {
        // A valid value can still be used when storage is read-only or full.
      }
      if (decoded !== undefined) return decoded;
    }
  } catch {
    return undefined;
  }
}

export function readLocalData<T>(data: LocalData<T>) {
  return readVersionedValue(data.key, data.legacyKey, data.decode, data.encode);
}

function removeLocalKey(key: string) {
  try {
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function writeLocalData<T>(data: LocalData<T>, value: T) {
  try {
    const validated = data.decode(data.encode(value));
    if (validated === undefined) return false;
    window.localStorage.setItem(data.key, data.encode(validated));
  } catch {
    return false;
  }
  removeLocalKey(data.legacyKey);
  return true;
}

export function resetLocalData() {
  const keys = [themeData, sidebarData, watchlistData, priceWatchData].flatMap(
    ({ key, legacyKey }) => [key, legacyKey],
  );
  return keys.map(removeLocalKey).every(Boolean);
}

export function getThemeRestoreScript() {
  return `(() => {
    const theme = (${readVersionedValue.toString()})(${JSON.stringify(themeData.key)}, ${JSON.stringify(themeData.legacyKey)}, (${decodeTheme.toString()}), String);
    if (theme) document.documentElement.dataset.theme = theme;
  })();`;
}
