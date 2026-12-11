'use client';

import { Bookmark, CircleCheck, Smartphone, X } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useId, useRef, useState } from 'react';
import { isMint } from '../lib/market-types';
import type { Token } from './tokens';

const nectraderDownload = 'https://github.com/DEDONFXOFFICIAL/nectrader/releases';

/** Watch a destination here in the browser, or scan it into NecTrader for a phone alert when the community moves somewhere new. */
export function WatchSheet({ source, destination, saved, onWatchHere, onClose }: {
  source: Token; destination: Token; saved: boolean; onWatchHere: () => boolean; onClose: () => void;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [qr, setQr] = useState('');
  const [here, setHere] = useState(saved);
  const [error, setError] = useState('');
  const link = (() => {
    const params = new URLSearchParams({ watch: '1' });
    const from = source.address ?? source.id;
    const to = destination.address ?? destination.id;
    if (isMint(from)) params.set('from', from);
    if (isMint(to)) params.set('to', to);
    return (typeof window === 'undefined' ? 'https://necflow.vercel.app' : window.location.origin) + '/follow?' + params;
  })();

  useEffect(() => {
    const panel = dialog.current;
    if (panel && !panel.open) panel.showModal();
  }, []);

  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(link, { margin: 1, width: 440, color: { dark: '#111111', light: '#ffffff' } })
      .then(url => { if (active) setQr(url); }).catch(() => { if (active) setError('The QR code could not be drawn.'); });
    return () => { active = false; };
  }, [link]);

  return (
    <dialog ref={dialog} className="follow-sheet glass-panel watch-sheet" aria-labelledby={id + '-title'} onClose={onClose}>
      <header className="follow-sheet-heading">
        <div>
          <h2 id={id + '-title'}>Watch {destination.symbol}</h2>
          <p className="follow-sheet-sub">Get told when {source.symbol}&apos;s community moves into a new token.</p>
        </div>
        <button className="icon-button" type="button" aria-label="Close" onClick={() => dialog.current?.close()}>
          <X size={17} aria-hidden="true" />
        </button>
      </header>

      <div className="follow-qr watch-qr">
        <strong className="watch-qr-title"><Smartphone size={16} aria-hidden="true" /> Phone alerts with NecTrader</strong>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {qr ? <img src={qr} alt={`QR code to watch ${source.symbol} in NecTrader`} width={220} height={220} /> : <span className="follow-qr-blank" aria-hidden="true" />}
        <p>
          Scan with the scan button in NecTrader. Your phone keeps watching {source.symbol} and notifies you the moment its
          sellers start buying a token they had not bought before.
        </p>
        <div className="follow-wallet-tools">
          <a className="subtle-button" href={link}><Smartphone size={15} aria-hidden="true" /> Open on this phone</a>
          <a className="text-link" href={nectraderDownload} target="_blank" rel="noreferrer">Get NecTrader for Android</a>
        </div>
      </div>

      <button className="follow-choice-option watch-here" type="button" aria-pressed={here}
        onClick={() => { if (onWatchHere()) setHere(true); else setError('This browser could not save the watchlist.'); }}>
        {here ? <CircleCheck size={22} aria-hidden="true" /> : <Bookmark size={22} aria-hidden="true" />}
        <span>
          <strong>{here ? 'Watching in this browser' : 'Watch in this browser instead'}</strong>
          <small>Saved in this browser&apos;s watchlist. No phone alerts.</small>
        </span>
      </button>
      {error && <p className="research-note" role="alert">{error}</p>}
    </dialog>
  );
}
