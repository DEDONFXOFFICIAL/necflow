export type Token = {
  id: string;
  symbol: string;
  name: string;
  kind: 'stablecoins' | 'sol' | 'tokens';
  logo?: string;
};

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
