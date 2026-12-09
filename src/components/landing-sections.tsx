'use client';

import Link from 'next/link';
import {
  ArrowUpRight,
  BookmarkPlus,
  ClipboardPaste,
  Route,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { defaultToken, usd, workspaceUrl, type TokenProfile } from '../lib/market-types';
import type { MigrationTrace } from '../lib/trace-types';
import { DataCredit } from './data-credit';
import { destinationToken, rankRoutes } from './migration-data';
import { Coverage, EvidenceState } from './migration-evidence';
import { EvidenceTag } from './signals';
import { TokenSearch } from './token-search';
import { TokenIcon } from './tokens';
import { useMarket } from './use-market';

const steps = [
  { Icon: ClipboardPaste, text: 'Paste a token.' },
  { Icon: Route, text: 'Explore where capital might flow.' },
  {
    Icon: BookmarkPlus,
    text: 'Follow the destination or add it to your watchlist.',
  },
];

export function LandingSections() {
  const preview = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!preview.current || typeof IntersectionObserver !== 'function') { setVisible(true); return; }
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      setVisible(true);
      observer.disconnect();
    }, { rootMargin: '200px' });
    observer.observe(preview.current);
    return () => observer.disconnect();
  }, []);
  const profile = useMarket<TokenProfile>(visible ? { op: 'token', token: defaultToken } : null);
  const token = profile.data;
  const traceState = useMarket<MigrationTrace>(token?.address ? { op: 'migration-evidence', token: token.address } : null);
  const trace = traceState.data;
  const destinations = rankRoutes(trace?.destinations ?? []).flatMap(({ asset }) => {
    const item = destinationToken(asset);
    return item ? [item] : [];
  }).slice(0, 3);
  return (
    <>
      <section className="landing-section" aria-labelledby="landing-steps-title" data-landing-reveal="">
        <header>
          <h2 id="landing-steps-title">How it works</h2>
          <p>
            Start with a Solana mint address and explore what happened after the
            sale.
          </p>
        </header>
        <ol className="landing-steps" role="list">
          {steps.map(({ Icon, text }) => (
            <li className="landing-step" key={text}>
              <span className="panel-icon">
                <Icon size={18} aria-hidden="true" />
              </span>
              <span>{text}</span>
            </li>
          ))}
        </ol>
      </section>

      <section ref={preview} className="landing-section" aria-labelledby="landing-preview-title" data-landing-reveal="">
        <header>
          <h2 id="landing-preview-title">See it before you open it</h2>
          <p>Preview of the Timeline and Market read.</p>
        </header>
        <div className="landing-previews">
          <Link
            className="research-panel landing-preview"
            href={workspaceUrl('migration-timeline', defaultToken)}
            prefetch={false}
            aria-labelledby="landing-timeline-title"
          >
            <div className="landing-preview-heading">
              <Route size={17} aria-hidden="true" />
              <h3 id="landing-timeline-title">Migration Timeline</h3>
              <ArrowUpRight size={16} aria-hidden="true" />
            </div>
            {destinations.length ? <><EvidenceTag status="Derived" />
              <ol className="landing-preview-flow" role="list" data-landing-reveal="">{destinations.map(item => <li key={item.id}>
                <TokenIcon token={item} /><strong>{item.symbol}</strong><span className="landing-preview-caption">Matched destination</span>
              </li>)}</ol>
            </> : <EvidenceState loading={!visible || profile.loading || traceState.loading}
              reason={profile.error ?? traceState.error ?? trace?.reason ?? 'The sampled sells returned no token destinations.'} />}
            {trace?.pool && <Coverage trace={trace} side="sell" />}
            <div className="landing-preview-note">
              <p>Follow sale proceeds and compare what traders bought later.</p>
            </div>
          </Link>

          <Link
            className="research-panel landing-preview"
            href={workspaceUrl('overview', defaultToken)}
            prefetch={false}
            aria-labelledby="landing-market-title"
          >
            <div className="landing-preview-heading">
              {token && <TokenIcon token={token} />}
              <h3 id="landing-market-title">Market read</h3>
              <ArrowUpRight size={16} aria-hidden="true" />
            </div>
            {token && (token.price !== null || token.volume !== null) ? <><EvidenceTag status="Observed" /><dl className="landing-preview-metrics">
              <div>
                <dt>{token.symbol} price</dt>
                <dd>{token.price === null ? 'Unavailable' : usd(token.price)}</dd>
              </div>
              <div>
                <dt>24-hour trading volume</dt>
                <dd>{token.volume === null ? 'Unavailable' : usd(token.volume, true)}</dd>
              </div>
            </dl><p className="research-note">{token.source}</p></> : <EvidenceState loading={!visible || profile.loading} reason={profile.error ?? 'The market feed returned no price or volume.'} />}
            <div className="landing-preview-note">
              <p>Open the token’s market read to compare its price and trading activity.</p>
            </div>
          </Link>
        </div>
        <p className="research-note"><DataCredit onchain />{' · '}<DataCredit />
          {trace?.historySources.includes('Helius') && ' · Helius fills coverage gaps in wallet history.'}</p>
      </section>

      <section
        className="landing-section landing-section-split landing-ask"
        aria-labelledby="landing-ask-title"
        data-landing-reveal=""
      >
        <header>
          <h2 id="landing-ask-title">Nec AI</h2>
        </header>
        <div className="landing-ask-copy">
          <p>
            Nec AI is a research assistant for Solana tokens. It analyzes
            price moves, pool trades, and changes in holder counts.
          </p>
          <p>
            Ask it where sampled sellers traded next, how much volume the trace covers, or what a figure means.
          </p>
        </div>
      </section>

      <section
        className="landing-section landing-section-split landing-closing"
        aria-labelledby="landing-close-title"
        data-landing-reveal=""
      >
        <header>
          <h2 id="landing-close-title">Follow the flow</h2>
          <p id="landing-close-hint">
            Paste a Solana mint address or browse tokens in the Graveyard.
          </p>
        </header>
        <div className="landing-closing-actions">
          <TokenSearch
            prominent
            mintOnly
            descriptionId="landing-close-hint"
            landmarkLabel="Closing token search"
            keyboardShortcut={false}
          />
          <Link
            className="landing-action"
            href={workspaceUrl('graveyard', defaultToken)}
            prefetch={false}
          >
            Graveyard
          </Link>
        </div>
      </section>
    </>
  );
}
