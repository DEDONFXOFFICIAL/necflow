'use client';

import { getWallets } from '@wallet-standard/app';
import type { Wallet, WalletAccount } from '@wallet-standard/base';
import { useSyncExternalStore } from 'react';
import { isMint } from '../lib/market-types';
import { solanaMainnet } from '../lib/swap-types';
import { canSwap, walletFeatures } from './wallet-connect';

/** The wallet connected to NecFlow, shared by the top bar and every swap. */
export type Session = { wallet: Wallet; account: WalletAccount };

const savedKey = 'necflow-wallet';
// Mobile Wallet Adapter opens the wallet app on connect, so it is never reconnected without a tap.
const noSilent = 'Mobile Wallet Adapter';
let session: Session | null = null;
let stopEvents: (() => void) | undefined;
let restored = false;
const listeners = new Set<() => void>();

export const mainnetAccount = (accounts: readonly WalletAccount[]) => accounts.find((a) =>
  a.chains.includes(solanaMainnet) && isMint(a.address)
  && (a.features.includes('solana:signTransaction') || a.features.includes('solana:signAndSendTransaction')),
);

function publish(next: Session | null) {
  stopEvents?.();
  stopEvents = undefined;
  session = next;
  if (next) {
    // Switching or removing the account in the wallet updates NecFlow straight away.
    stopEvents = walletFeatures(next.wallet)['standard:events']?.on('change', ({ accounts }) => {
      if (!accounts) return;
      const account = mainnetAccount(accounts);
      publish(account ? { wallet: next.wallet, account } : null);
    });
  }
  listeners.forEach(listener => listener());
}

function remember(name: string | null) {
  try {
    if (name) localStorage.setItem(savedKey, name);
    else localStorage.removeItem(savedKey);
  } catch {
    // Private browsing: the wallet just is not remembered.
  }
}

export async function connectWallet(wallet: Wallet, silent = false) {
  const connect = walletFeatures(wallet)['standard:connect'];
  if (!connect) throw new Error('This wallet cannot connect here.');
  const result = await connect.connect(silent ? { silent: true } : undefined);
  const account = mainnetAccount(result.accounts);
  if (!account) {
    if (silent) return null;
    throw new Error('Choose a Solana mainnet account that can approve swaps.');
  }
  const next = { wallet, account };
  publish(next);
  remember(wallet.name);
  return next;
}

export async function disconnectWallet() {
  const wallet = session?.wallet;
  remember(null);
  publish(null);
  if (wallet) await walletFeatures(wallet)['standard:disconnect']?.disconnect().catch(() => undefined);
}

/** Reconnects the wallet used last time, without a prompt, when the wallet still trusts NecFlow. */
export function restoreWallet() {
  if (restored || typeof window === 'undefined') return;
  restored = true;
  let name: string | null = null;
  try { name = localStorage.getItem(savedKey); } catch { return; }
  if (!name || name === noSilent) return;
  const registry = getWallets();
  const attempt = () => {
    if (session) return true;
    const wallet = registry.get().find(item => item.name === name && canSwap(item));
    if (!wallet) return false;
    void connectWallet(wallet, true).catch(() => undefined);
    return true;
  };
  if (attempt()) return;
  // Extensions can register a moment after the page loads.
  const stop = registry.on('register', () => { if (attempt()) stop(); });
  setTimeout(stop, 4000);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export function useWalletSession() {
  return useSyncExternalStore(subscribe, () => session, () => null);
}
