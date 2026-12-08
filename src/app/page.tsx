import Link from 'next/link';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { Attribution, ThemeToggle, Wordmark } from '../components/brand';
import { LandingFlow } from '../components/landing-flow';
import { LandingLiveProof } from '../components/landing-live-proof';
import { LandingMain } from '../components/landing-main';
import { LandingSections } from '../components/landing-sections';
import { TokenSearch } from '../components/token-search';
import { defaultToken, workspaceUrl } from '../lib/market-types';

export default function Home() {
  return (
    <div className="app landing">
      <header className="landing-header frame">
        <Wordmark />
        <div>
          <Link
            className="landing-entry"
            href={workspaceUrl('token-explorer', defaultToken)}
          >
            Open workspace <ArrowRight size={16} />
          </Link>
          <ThemeToggle />
        </div>
      </header>
      <LandingMain>
        <section className="landing-hero" aria-labelledby="landing-title">
          <div className="landing-copy">
            <p className="landing-kicker">
              <span>Solana</span> Capital Intelligence
            </p>
            <h1 id="landing-title">
              Tokens die.
              <br />
              <em>Capital moves.</em>
            </h1>
            <p className="landing-question">
              When a token dies, where does its community go next?
            </p>
            <p className="landing-description">
              Explore Solana token markets, holder coverage, and on-chain pool
              activity in NecFlow.
            </p>
            <TokenSearch
              prominent
              mintOnly
              descriptionId="landing-mint-hint"
              landmarkLabel="Hero token search"
            />
            <p className="landing-mint-hint" id="landing-mint-hint">
              Paste a Solana contract or mint address to open the workspace.
            </p>
            <div className="landing-discovery">
              <p>Browse tokens and explore their flows.</p>
              <Link
                className="landing-graveyard"
                href={workspaceUrl('graveyard', defaultToken)}
              >
                Graveyard
              </Link>
            </div>
          </div>
          <LandingFlow />
        </section>
        <div className="landing-scroll-strip">
          <a
            className="landing-scroll-cue"
            href="#live-proof"
            aria-label="Scroll to Live proof"
          >
            <ChevronDown size={18} aria-hidden="true" />
          </a>
        </div>
        <LandingLiveProof />
        <LandingSections />
      </LandingMain>
      <div className="frame">
        <Attribution showSource={false} />
      </div>
    </div>
  );
}
