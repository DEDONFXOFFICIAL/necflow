'use client';

import { getImageProps } from 'next/image';
import { useState } from 'react';
import type { Asset } from '../lib/market-types';
import { bundledTokenLogo, coinGeckoLogo } from '../lib/token-logos';

export type Token = Pick<Asset, 'id' | 'symbol' | 'name' | 'kind' | 'logo'> &
  Partial<Pick<Asset, 'address'>>;

export const nativeSol: Token = { id: 'solana', symbol: 'SOL', name: 'Solana', kind: 'sol' };

export function hasTokenLogo(token: Pick<Token, 'id' | 'logo' | 'address'>) {
  return Boolean(coinGeckoLogo(token.logo) || bundledTokenLogo(token));
}

function useTokenLogo(token: Pick<Token, 'id' | 'logo' | 'address'>) {
  const [failed, setFailed] = useState<string[]>([]);
  const remote = coinGeckoLogo(token.logo);
  const bundled = bundledTokenLogo(token);
  const source = [remote, bundled].find(url => url && !failed.includes(url));
  const src = source && source === remote
    ? getImageProps({ src: source, width: 48, height: 48, alt: '' }).props.src
    : source;
  return src && source ? { src, onError: () => setFailed(previous => [...previous, source]) } : null;
}

export function TokenIcon({ token }: { token: Token }) {
  const image = useTokenLogo(token);
  return image ? (
    <img {...image} className="token-icon" width="27" height="27" alt="" decoding="async" />
  ) : (
    <span className="token-icon token-icon-unavailable" aria-hidden="true" />
  );
}

export function TokenArtwork({ token }: { token: Pick<Token, 'id' | 'logo'> }) {
  const image = useTokenLogo(token);
  return image ? (
    <image href={image.src} onError={image.onError} x="-15" y="-15" width="30" height="30"
      clipPath="url(#landing-token-crop)" />
  ) : null;
}
