import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Attribution, ThemeToggle, Wordmark } from '../components/brand';
import { LandingFlow } from '../components/landing-flow';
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
      <main className="frame">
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
            <TokenSearch prominent mintOnly />
          </div>
          <LandingFlow />
        </section>
        <p className="landing-prompt">
          Paste a <strong>Solana mint address</strong> to open the token’s
          workspace.
        </p>
      </main>
      <div className="frame">
        <Attribution />
      </div>
    </div>
  );
}
