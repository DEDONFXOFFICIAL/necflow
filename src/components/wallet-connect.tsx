'use client';

import { getWallets } from '@wallet-standard/app';
import type { Wallet } from '@wallet-standard/base';
import type { StandardConnectFeature, StandardDisconnectFeature, StandardEventsFeature } from '@wallet-standard/features';
import type { SolanaSignAndSendTransactionFeature, SolanaSignTransactionFeature } from '@solana/wallet-standard-features';
import { ExternalLink, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { solanaMainnet } from '../lib/swap-types';

export type WalletFeatures = Partial<StandardConnectFeature & StandardDisconnectFeature & StandardEventsFeature
  & SolanaSignTransactionFeature & SolanaSignAndSendTransactionFeature>;
export const walletFeatures = (wallet: Wallet) => wallet.features as WalletFeatures;

/** A wallet can trade here when it can connect and either sign, or sign and send, a versioned transaction. */
export function canSwap(wallet: Wallet) {
  const features = walletFeatures(wallet);
  return wallet.chains.includes(solanaMainnet) && Boolean(features['standard:connect'])
    && Boolean(features['solana:signTransaction']?.supportedTransactionVersions.includes(0)
      || features['solana:signAndSendTransaction']?.supportedTransactionVersions.includes(0));
}

let mobileRegistered = false;

/** Registers Solana Mobile Wallet Adapter once, so Android browsers can reach installed wallet apps. */
async function registerMobileWallet() {
  if (mobileRegistered || typeof window === 'undefined' || !/android/i.test(navigator.userAgent)) return;
  mobileRegistered = true;
  const mwa = await import('@solana-mobile/wallet-standard-mobile');
  mwa.registerMwa({
    appIdentity: { name: 'NecFlow', uri: window.location.origin, icon: '/necflow-icon.png' },
    authorizationCache: mwa.createDefaultAuthorizationCache(),
    chains: [solanaMainnet],
    chainSelector: mwa.createDefaultChainSelector(),
    onWalletNotFound: mwa.createDefaultWalletNotFoundHandler(),
  });
}

/** Every Solana wallet the browser exposes through Wallet Standard, live as wallets register. */
export function useSolanaWallets() {
  const [wallets, setWallets] = useState<readonly Wallet[]>([]);
  useEffect(() => {
    const registry = getWallets();
    const refresh = () => setWallets(registry.get().filter(canSwap));
    refresh();
    const stopRegister = registry.on('register', refresh);
    const stopUnregister = registry.on('unregister', refresh);
    void registerMobileWallet().catch(() => undefined);
    return () => { stopRegister(); stopUnregister(); };
  }, []);
  return wallets;
}

// Official marks from each wallet's Solana wallet-adapter package; used only when the wallet is not detected.
const known = [
  { name: 'Phantom', logo: '/wallets/phantom.svg', site: 'https://phantom.app/download',
    browse: (url: string, ref: string) => `https://phantom.app/ul/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(ref)}` },
  { name: 'Solflare', logo: '/wallets/solflare.svg', site: 'https://solflare.com/download',
    browse: (url: string, ref: string) => `https://solflare.com/ul/v1/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(ref)}` },
  { name: 'Backpack', logo: '/wallets/backpack.png', site: 'https://backpack.app/downloads',
    browse: (url: string, ref: string) => `https://backpack.app/ul/v1/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(ref)}` },
];

export function WalletChooser({ wallets, busy, onConnect }: {
  wallets: readonly Wallet[];
  busy: boolean;
  onConnect: (wallet: Wallet) => void;
}) {
  const [mobile, setMobile] = useState(false);
  const [here, setHere] = useState({ url: '', origin: '' });
  useEffect(() => {
    setMobile(/android|iphone|ipad|ipod/i.test(navigator.userAgent));
    setHere({ url: window.location.href, origin: window.location.origin });
  }, []);
  const detected = new Set(wallets.map(wallet => wallet.name.toLowerCase()));
  const missing = known.filter(item => !detected.has(item.name.toLowerCase()));
  return (
    <div className="wallet-chooser">
      <p className="wallet-chooser-title">Connect a Solana wallet</p>
      {wallets.length > 0 && <ul className="wallet-list" role="list">
        {wallets.map((wallet, index) => (
          <li key={wallet.name + index}>
            <button type="button" className="wallet-option" disabled={busy} onClick={() => onConnect(wallet)}>
              {/* The icon comes from the wallet itself through Wallet Standard. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={wallet.icon} alt="" width={32} height={32} />
              <span className="wallet-option-name">{wallet.name}</span>
              <span className="wallet-option-state">{wallet.name === 'Mobile Wallet Adapter' ? 'Wallet apps on this phone' : 'Detected'}</span>
            </button>
          </li>
        ))}
      </ul>}
      {missing.length > 0 && <>
        <p className="wallet-chooser-hint">
          {wallets.length ? 'Other wallets' : mobile
            ? 'Open NecFlow inside your wallet app to connect:'
            : 'No Solana wallet extension was found in this browser. Install one, then reload:'}
        </p>
        <ul className="wallet-list" role="list">
          {missing.map(item => (
            <li key={item.name}>
              <a className="wallet-option" href={mobile && here.url ? item.browse(here.url, here.origin) : item.site}
                target={mobile ? undefined : '_blank'} rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.logo} alt="" width={32} height={32} />
                <span className="wallet-option-name">{item.name}</span>
                <span className="wallet-option-state">{mobile ? 'Open in app' : 'Install'} <ExternalLink size={12} aria-hidden="true" /></span>
              </a>
            </li>
          ))}
        </ul>
      </>}
      <p className="wallet-chooser-note"><ShieldCheck size={14} aria-hidden="true" /> You approve every swap in your wallet. NecFlow never sees your keys or recovery phrase.</p>
    </div>
  );
}
