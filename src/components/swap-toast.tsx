'use client';

import { CircleCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';

type SwapNote = { text: string; signature: string };
const event = 'necflow:swap-confirmed';

/** Tells the page a swap was confirmed on Solana, after the swap sheet has closed. */
export function announceSwap(note: SwapNote) {
  window.dispatchEvent(new CustomEvent<SwapNote>(event, { detail: note }));
}

export function SwapToast() {
  const [note, setNote] = useState<SwapNote>();
  useEffect(() => {
    const show = (incoming: Event) => setNote((incoming as CustomEvent<SwapNote>).detail);
    window.addEventListener(event, show);
    return () => window.removeEventListener(event, show);
  }, []);
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(undefined), 9_000);
    return () => clearTimeout(timer);
  }, [note]);
  if (!note) return null;
  return (
    <div className="swap-toast glass-panel" role="status">
      <CircleCheck size={20} aria-hidden="true" />
      <span><strong>{note.text}</strong>
        <a className="text-link" href={'https://solscan.io/tx/' + note.signature} target="_blank" rel="noreferrer">Confirmed on Solana · View on Solscan</a></span>
      <button className="icon-button" type="button" aria-label="Dismiss" onClick={() => setNote(undefined)}><X size={15} aria-hidden="true" /></button>
    </div>
  );
}
