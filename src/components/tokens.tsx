export type Token = {
  id: string;
  symbol: string;
  name: string;
  kind: 'stablecoins' | 'sol' | 'tokens';
  logo?: string;
};

const examples: Token[] = [
  {
    id: 'bonk',
    symbol: 'BONK',
    name: 'Bonk',
    kind: 'tokens',
    logo: '/tokens/bonk.webp',
  },
  {
    id: 'solana',
    symbol: 'SOL',
    name: 'Solana',
    kind: 'sol',
    logo: '/tokens/sol.webp',
  },
  {
    id: 'usd-coin',
    symbol: 'USDC',
    name: 'USD Coin',
    kind: 'stablecoins',
    logo: '/tokens/usdc.webp',
  },
  {
    id: 'tether',
    symbol: 'USDT',
    name: 'Tether',
    kind: 'stablecoins',
    logo: '/tokens/usdt.webp',
  },
  {
    id: 'global-dollar',
    symbol: 'USDG',
    name: 'Global Dollar',
    kind: 'stablecoins',
    logo: '/tokens/usdg.webp',
  },
  {
    id: 'jupiter-exchange-solana',
    symbol: 'JUP',
    name: 'Jupiter',
    kind: 'tokens',
    logo: '/tokens/jup.webp',
  },
  {
    id: 'dogwifcoin',
    symbol: 'WIF',
    name: 'dogwifhat',
    kind: 'tokens',
    logo: '/tokens/wif.webp',
  },
  {
    id: 'jito-governance-token',
    symbol: 'JTO',
    name: 'Jito',
    kind: 'tokens',
    logo: '/tokens/jto.webp',
  },
];

export const illustrativeTokens: readonly Token[] = examples;

export function SolanaMark() {
  return (
    <svg width="16" height="15" viewBox="0 0 18 16" aria-hidden="true">
      <path
        fill="currentColor"
        d="m3.4 0-3 3.3h14.2L17.6 0H3.4ZM.4 6.3l3 3.3h14.2l-3-3.3H.4Zm3 6.4-3 3.3h14.2l3-3.3H3.4Z"
      />
    </svg>
  );
}

export function TokenIcon({ token }: { token: Token }) {
  if (!token.logo) {
    return (
      <span className="token-icon token-monogram" aria-hidden="true">
        {token.symbol.slice(0, 2)}
      </span>
    );
  }
  return (
    <img
      className="token-icon"
      src={token.logo}
      width="27"
      height="27"
      alt=""
    />
  );
}
