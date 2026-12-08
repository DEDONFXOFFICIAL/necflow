import Link from 'next/link';
import {
  Activity,
  ArrowUpRight,
  BookmarkPlus,
  ClipboardPaste,
  Route,
} from 'lucide-react';
import { defaultToken, workspaceUrl } from '../lib/market-types';
import { TokenSearch } from './token-search';

const steps = [
  { Icon: ClipboardPaste, text: 'Paste a token.' },
  { Icon: Route, text: 'Explore where capital might flow.' },
  {
    Icon: BookmarkPlus,
    text: 'Follow the destination or add it to your watchlist.',
  },
];

export function LandingSections() {
  return (
    <>
      <section className="landing-section" aria-labelledby="landing-steps-title">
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

      <section className="landing-section" aria-labelledby="landing-preview-title">
        <header>
          <h2 id="landing-preview-title">See it before you open it</h2>
          <p>Demo previews of the Timeline and Market read.</p>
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
            <ol className="landing-preview-flow" role="list">
              <li>
                <strong>BONK</strong>
                <span>Sale</span>
              </li>
              <li>
                <strong>SOL</strong>
                <span>$12.4K traced</span>
              </li>
              <li>
                <strong>JUP</strong>
                <span>$4.8K later buys</span>
              </li>
            </ol>
            <div className="landing-preview-note">
              <p>Later buys show follow-on activity.</p>
            </div>
          </Link>

          <Link
            className="research-panel landing-preview"
            href={workspaceUrl('overview', defaultToken)}
            prefetch={false}
            aria-labelledby="landing-market-title"
          >
            <div className="landing-preview-heading">
              <Activity size={17} aria-hidden="true" />
              <h3 id="landing-market-title">Market read</h3>
              <ArrowUpRight size={16} aria-hidden="true" />
            </div>
            <dl className="landing-preview-metrics">
              <div>
                <dt>24h change</dt>
                <dd>+4.8%</dd>
              </div>
              <div>
                <dt>7d change</dt>
                <dd>−12.6%</dd>
              </div>
            </dl>
            <div className="landing-preview-note">
              <p>The daily bounce came within a weaker week.</p>
            </div>
          </Link>
        </div>
      </section>

      <section
        className="landing-section landing-section-split"
        aria-labelledby="landing-ask-title"
      >
        <header>
          <h2 id="landing-ask-title">Ask NecFlow</h2>
          <p>
            Start with a question about the token or research view you’re on.
          </p>
        </header>
        <div className="ask-necflow-turn">
          <p className="ask-necflow-question">Where did the sellers go?</p>
          <article className="ask-necflow-reply" aria-label="Sample NecFlow reply">
            <p className="ask-necflow-answer">The Timeline walks you through an example. To follow a real sale, I’d look for the transaction that received the proceeds.</p>
          </article>
        </div>
      </section>

      <section
        className="landing-section landing-section-split landing-closing"
        aria-labelledby="landing-close-title"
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
