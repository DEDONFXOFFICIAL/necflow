// Images downloaded from CoinGecko. Keys are CoinGecko IDs, never tickers.
const bundledLogos = [
  { id: 'tether', mint: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', file: 'usdt',
    source: 'https://coin-images.coingecko.com/coins/images/325/large/Tether.png?1696501661' },
  { id: 'usd-coin', mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', file: 'usdc',
    source: 'https://coin-images.coingecko.com/coins/images/6319/large/USDC.png?1769615602' },
  { id: 'solana', mint: null, file: 'sol',
    source: 'https://coin-images.coingecko.com/coins/images/4128/large/solana.png?1718769756' },
  { id: 'global-dollar', mint: '2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH', file: 'usdg',
    source: 'https://coin-images.coingecko.com/coins/images/51281/large/GDN_USDG_Token_200x200.png?1730484111' },
  { id: 'jupiter-exchange-solana', mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', file: 'jup',
    source: 'https://coin-images.coingecko.com/coins/images/34188/large/jup.png?1704266489' },
  { id: 'pyth-network', mint: 'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3', file: 'pyth',
    source: 'https://coin-images.coingecko.com/coins/images/31924/large/pyth.png?1701245725' },
  { id: 'raydium', mint: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R', file: 'ray',
    source: 'https://coin-images.coingecko.com/coins/images/13928/large/PSigc4ie_400x400.jpg?1696513668' },
  { id: 'bonk', mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', file: 'bonk',
    source: 'https://coin-images.coingecko.com/coins/images/28600/large/bonk.jpg?1696527587' },
  { id: 'dogwifcoin', mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm', file: 'wif',
    source: 'https://coin-images.coingecko.com/coins/images/33566/large/dogwifhat.jpg?1702499428' },
  { id: 'jito-governance-token', mint: 'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL', file: 'jto',
    source: 'https://coin-images.coingecko.com/coins/images/33228/large/jto.png?1701137022' },
  { id: 'orca', mint: 'orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE', file: 'orca',
    source: 'https://coin-images.coingecko.com/coins/images/17547/large/Orca_Logo.png?1696517083' },
  { id: 'helium', mint: 'hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux', file: 'hnt',
    source: 'https://coin-images.coingecko.com/coins/images/4284/large/helium_logo_use.png?1748092589' },
  { id: 'popcat', mint: '7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr', file: 'popcat',
    source: 'https://coin-images.coingecko.com/coins/images/33760/large/image.jpg?1702964227' },
  { id: 'wrapped-solana', mint: 'So11111111111111111111111111111111111111112', file: 'wsol',
    source: 'https://coin-images.coingecko.com/coins/images/21629/large/solana.jpg?1696520989' },
] as const;

export const tokenLogoRemotePatterns = [
  { protocol: 'https', hostname: 'coin-images.coingecko.com', port: '', pathname: '/coins/images/**' },
  { protocol: 'https', hostname: 'assets.coingecko.com', port: '', pathname: '/coins/images/**' },
  { protocol: 'https', hostname: 'assets.geckoterminal.com', port: '', pathname: '/*' },
] as const;

export function coinGeckoLogo(value: unknown) {
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.port || url.username || url.password || url.hash)
      return undefined;
    if (url.hostname === 'assets.geckoterminal.com') {
      return /^\/[a-z0-9]{20,40}$/i.test(url.pathname) ? url.href : undefined;
    }
    if (tokenLogoRemotePatterns.some(pattern => pattern.hostname === url.hostname)
      && /^\/coins\/images\/\d+\/(thumb|small|large)\/[^/]+$/.test(url.pathname)
      && !/\b(?:missing|placeholder|default)[._-]/i.test(url.pathname)) {
      return url.href;
    }
  } catch {
    return undefined;
  }
}

type LogoIdentity = { id: string; address?: string | null };

export function bundledTokenLogo({ id, address }: LogoIdentity) {
  const asset = address
    ? bundledLogos.find(entry => entry.mint === address)
    : bundledLogos.find(entry => entry.id === id || entry.mint === id);
  return asset ? '/tokens/' + asset.file + '.webp' + new URL(asset.source).search : undefined;
}
