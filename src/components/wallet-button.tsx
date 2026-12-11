'use client';

import { Check, ChevronDown, Copy, ExternalLink, LogOut, Wallet as WalletIcon, X } from 'lucide-react';
import type { Wallet } from '@wallet-standard/base';
import { useEffect, useId, useRef, useState } from 'react';
import { useSolanaWallets, WalletChooser } from './wallet-connect';
import { connectWallet, disconnectWallet, restoreWallet, useWalletSession } from './wallet-session';

const short = (address: string) => address.slice(0, 4) + '…' + address.slice(-4);

/** The connected wallet in the top bar, like any Solana app: connect, copy, view on Solscan, disconnect. */
export function WalletButton() {
  const id = useId();
  const session = useWalletSession();
  const wallets = useSolanaWallets();
  const [menu, setMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const chooser = useRef<HTMLDialogElement>(null);
  const address = session?.account.address;

  useEffect(() => { restoreWallet(); }, []);

  useEffect(() => {
    if (!menu) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !root.current?.contains(event.target as Node)) setMenu(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [menu]);

  async function connect(wallet: Wallet) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await connectWallet(wallet);
      chooser.current?.close();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The wallet did not connect.');
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  }

  if (!session || !address) return (
    <>
      <button className="wallet-button" type="button" aria-haspopup="dialog" onClick={() => { setError(''); chooser.current?.showModal(); }}>
        <WalletIcon size={16} aria-hidden="true" /><span className="wallet-button-label">Connect wallet</span>
      </button>
      <dialog ref={chooser} className="follow-sheet glass-panel wallet-dialog" aria-labelledby={id + '-title'}>
        <header className="follow-sheet-heading">
          <h2 id={id + '-title'}>Connect wallet</h2>
          <button className="icon-button" type="button" aria-label="Close" onClick={() => chooser.current?.close()}><X size={17} aria-hidden="true" /></button>
        </header>
        <WalletChooser wallets={wallets} busy={busy} onConnect={(wallet) => void connect(wallet)} />
        {error && <p className="research-note" role="alert">{error}</p>}
      </dialog>
    </>
  );

  return (
    <div className="wallet-account" ref={root}>
      <button className="wallet-button connected" type="button" aria-haspopup="menu" aria-expanded={menu} aria-controls={id + '-menu'}
        aria-label={`${session.wallet.name} wallet ${short(address)}`} onClick={() => setMenu(open => !open)}>
        {/* The icon comes from the wallet itself through Wallet Standard. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={session.wallet.icon} alt="" width={20} height={20} />
        <span className="wallet-button-label">{short(address)}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {menu && <div className="wallet-menu glass-panel" id={id + '-menu'} role="menu">
        <p className="wallet-menu-who">{session.wallet.name}<span>{short(address)}</span></p>
        <button type="button" role="menuitem" onClick={() => void copy()}>
          {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}{copied ? 'Copied' : 'Copy address'}
        </button>
        <a role="menuitem" href={'https://solscan.io/account/' + address} target="_blank" rel="noreferrer" onClick={() => setMenu(false)}>
          <ExternalLink size={15} aria-hidden="true" />View on Solscan
        </a>
        <button type="button" role="menuitem" onClick={() => { setMenu(false); void disconnectWallet(); }}>
          <LogOut size={15} aria-hidden="true" />Disconnect
        </button>
      </div>}
    </div>
  );
}
