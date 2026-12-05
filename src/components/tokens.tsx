export const tokens = [
  { symbol: 'BONK', name: 'Bonk' },
  { symbol: 'SOL', name: 'Solana' },
  { symbol: 'USDC', name: 'USD Coin' },
  { symbol: 'USDT', name: 'Tether' },
  { symbol: 'JUP', name: 'Jupiter' },
  { symbol: 'WIF', name: 'dogwifhat' },
  { symbol: 'JTO', name: 'Jito' },
] as const;

export type Token = (typeof tokens)[number];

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
  return (
    <img
      className="token-icon"
      src={`/tokens/${token.symbol.toLowerCase()}.webp`}
      width="27"
      height="27"
      alt=""
    />
  );
}
