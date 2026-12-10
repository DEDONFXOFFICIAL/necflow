'use client';

import Link from 'next/link';
import {
  ArrowUpRight,
  BookmarkPlus,
  ClipboardPaste,
  Route,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { changePercent, defaultToken, usd, workspaceUrl, type TokenProfile } from '../lib/market-types';
import { flowBucket, type MigrationTrace, type TraceAsset } from '../lib/trace-types';
import { destinationToken, percent } from './migration-data';
import { firstSentence, technicalRead } from './market-read';
import { migrationStory, windowPhrase } from './migration-story';
import { VerdictPill } from './migration-story-view';
import { Coverage, EvidenceState } from './migration-evidence';
import { TokenSearch } from './token-search';
import { TokenIcon } from './tokens';
import { useMarket } from './use-market';

/** Sellers' next buys, most common first, with each token's share of all next buys. */
function nextBuys(trace: MigrationTrace) {
  const counts = new Map<string, { asset: TraceAsset; count: number }>();
  for (const row of trace.laterBuys) {
    const entry = counts.get(row.asset.id) ?? { asset: row.asset, count: 0 };
    entry.count++;
    counts.set(row.asset.id, entry);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count).flatMap(({ asset, count }) => {
    const token = destinationToken(asset);
    return token ? [{ token, share: count / trace.laterBuys.length }] : [];
  }).slice(0, 3);
}

/** One short line on the 30-day follow-up: how many sellers were followed and what they did. */
function followLine(trace: MigrationTrace) {
  const follow = trace.followUp;
  if (!follow?.sellers) return null;
  const rotated = trace.laterBuys.filter(row => flowBucket(row.asset.group) === 'tokens').length;
  const parked = trace.laterBuys.length - rotated;
  const waiting = Math.max(0, follow.sellers - follow.bought);
  const parts = [
    rotated ? `${rotated} moved into other tokens` : null,
    parked ? `${parked} bought SOL or stablecoins` : null,
    waiting ? `${waiting} ${waiting === 1 ? 'has' : 'have'} not bought yet` : null,
  ].filter(Boolean);
  return parts.length ? `We followed ${follow.sellers} sellers for up to ${follow.days} days: ${parts.join(', ')}.` : null;
}

// Chain and portfolio tags say little about what a token is.
const usefulCategory = (name: string) => !/ecosystem|portfolio|binance|alleged|launchpad/i.test(name);

const steps = [
  { Icon: ClipboardPaste, text: 'Paste a token.' },
  { Icon: Route, text: 'See where sellers’ capital went next: SOL, stablecoins or other tokens.' },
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
  const traceState = useMarket<MigrationTrace>(token?.address ? { op: 'migration-evidence', token: token.address, window: '30d' } : null);
  const trace = traceState.data;
  const story = trace && token ? migrationStory(trace, token.symbol) : null;
  const next = trace ? nextBuys(trace) : [];
  const window = trace ? windowPhrase(trace) : '';
  const reads = token ? technicalRead(token) : [];
  const about = token?.description ? firstSentence(token.description) : '';
  const follow = trace ? followLine(trace) : null;
  const tags = token?.categories?.filter(usefulCategory).slice(0, 3) ?? [];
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
          <p>A live read of {token?.symbol ?? 'BONK'} from the Migration Timeline and Market read.</p>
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
            {story && trace ? <div className="landing-preview-body">
              <div className="landing-preview-verdict">
                <VerdictPill verdict={story.verdict} />
                <span>{window.charAt(0).toUpperCase() + window.slice(1)}</span>
              </div>
              <p className="landing-preview-headline">{story.headline}</p>
              {next.length > 0 && <>
                <span className="landing-preview-label">Where sellers went next</span>
                <ol className="landing-preview-next" role="list">{next.map(({ token: item, share }) => <li key={item.id}>
                  <TokenIcon token={item} /><strong>{item.symbol}</strong><span>{percent.format(share)} of next buys</span>
                </li>)}</ol>
              </>}
              {follow && <p className="landing-preview-line">{follow}</p>}
              {story.parts.payout && <p className="landing-preview-line">{story.parts.payout}</p>}
              {story.parts.trend && <p className="landing-preview-line">{story.parts.trend}</p>}
            </div>
            : <EvidenceState loading={!visible || profile.loading || traceState.loading}
              reason={profile.error ?? traceState.error ?? trace?.reason ?? 'The sampled sells returned no token destinations.'} />}
            {trace?.pool && <Coverage trace={trace} side="sell" />}
            <div className="landing-preview-note">
              <p>Open the timeline to follow each seller, the 30-day trend and who is coming in.</p>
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
            {token && (token.price !== null || token.volume !== null) ? <div className="landing-preview-body">
              {about && <p className="landing-preview-line">{about}</p>}
              <dl className="landing-preview-metrics">
                <div>
                  <dt>Price</dt>
                  <dd>{token.price === null ? 'Unavailable' : usd(token.price)}
                    {token.change !== null && <span className="landing-preview-change">{changePercent(token.change)} 24h</span>}</dd>
                </div>
                <div>
                  <dt>24-hour volume</dt>
                  <dd>{token.volume === null ? 'Unavailable' : usd(token.volume, true)}</dd>
                </div>
                <div>
                  <dt>Market cap</dt>
                  <dd>{token.cap ? usd(token.cap, true) : 'Unavailable'}</dd>
                </div>
                <div>
                  <dt>Fully diluted value</dt>
                  <dd>{token.fdv ? usd(token.fdv, true) : 'Unavailable'}</dd>
                </div>
              </dl>
              {reads.map(line => <p key={line} className="landing-preview-line">{line}</p>)}
              {tags.length ? <ul className="landing-preview-tags" role="list" aria-label="Categories">
                {tags.map(item => <li key={item}>{item}</li>)}
              </ul> : null}
            </div> : <EvidenceState loading={!visible || profile.loading} reason={profile.error ?? 'The market feed returned no price or volume.'} />}
            <div className="landing-preview-note">
              <p>Open the Overview for the price history, holders and the token’s full life story.</p>
            </div>
          </Link>
        </div>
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
