import type { Metadata } from 'next';
import { Smartphone } from 'lucide-react';
import { Attribution, Wordmark } from '../../components/brand';
import { isMint } from '../../lib/market-types';
import { OpenInApp } from './open-in-app';
import { nectraderPage } from '../../lib/nectrader';

export const metadata: Metadata = { title: 'Follow in NecTrader · NecFlow' };


/** Where a NecFlow QR code lands: opens NecTrader on the token, ready to follow into the destination. */
export default async function FollowPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const query = await searchParams;
  const params = new URLSearchParams();
  for (const key of ['from', 'to']) {
    const value = query[key];
    if (typeof value === 'string' && isMint(value)) params.set(key, value);
  }
  const watching = query.watch === '1';
  if (watching) params.set('watch', '1');
  const path = 'follow?' + params;
  // Android opens the app through an intent, and falls back to the download page when NecTrader is not installed.
  const fallback = `https://www.necflow.xyz${nectraderPage}`;
  const intent = `intent://${path}#Intent;scheme=nektrader;package=com.necflow.nektrader;S.browser_fallback_url=${encodeURIComponent(fallback)};end`;
  return (
    <main className="follow-link-page frame">
      <Wordmark />
      <section className="glass-panel follow-link-card">
        <h1>{watching ? 'Watch in NecTrader' : 'Follow in NecTrader'}</h1>
        <p>Opening NecTrader on this phone…</p>
        <OpenInApp intent={intent} scheme={'nektrader://' + path} />
        <a className="follow-primary" href={intent}><Smartphone size={16} aria-hidden="true" /> Open NecTrader</a>
        <a className="text-link" href={nectraderPage}>Get NecTrader for Android</a>
      </section>
      <Attribution showSource={false} />
    </main>
  );
}
