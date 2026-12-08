import Link from 'next/link';
import {
  ArrowUpRight,
  BookmarkPlus,
  ClipboardPaste,
  Route,
} from 'lucide-react';
import { defaultToken, workspaceUrl } from '../lib/market-types';
import { TokenSearch } from './token-search';
import { illustrativeTokens, TokenIcon } from './tokens';

const steps = [
  { Icon: ClipboardPaste, text: 'Paste a token.' },
  { Icon: Route, text: 'Explore where capital might flow.' },
  {
    Icon: BookmarkPlus,
    text: 'Follow the destination or add it to your watchlist.',
  },
];

const flow = [
  { id: 'bonk', label: 'Sale' },
  { id: 'solana', label: 'First destination' },
  { id: 'jupiter-exchange-solana', label: 'Later buying' },
].map(({ id, label }) => ({ token: illustrativeTokens.find((token) => token.id === id)!, label }));

export function LandingSections() {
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

      <section className="landing-section" aria-labelledby="landing-preview-title" data-landing-reveal="">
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
            <ol className="landing-preview-flow" role="list" data-landing-reveal="">
              {flow.map(({ token, label }) => (
                <li key={token.id}>
                  <TokenIcon token={token} />
                  <strong>{token.symbol}</strong>
                  <span className="landing-preview-caption">{label}</span>
                </li>
              ))}
            </ol>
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
              <TokenIcon token={flow[0].token} />
              <h3 id="landing-market-title">Market read</h3>
              <ArrowUpRight size={16} aria-hidden="true" />
            </div>
            <dl className="landing-preview-metrics">
              <div>
                <dt>Price history</dt>
                <dd>Compare recent moves</dd>
              </div>
              <div>
                <dt>Trading volume</dt>
                <dd>See how much traded</dd>
              </div>
            </dl>
            <div className="landing-preview-note">
              <p>See how BONK’s recent movement fits into its wider price trend.</p>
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
            Ask it to walk you through a Migration Timeline example, or ask a follow-up about what a figure means. Tracing real sellers requires linked wallet transactions.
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
            className="landing-graveyard"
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
