import Link from 'next/link';
import { ArrowDown, ArrowRight } from 'lucide-react';
import { Attribution, ThemeToggle, Wordmark } from '../components/brand';
import { LandingFlow } from '../components/landing-flow';
import { LandingLedgerCards } from '../components/landing-ledger-cards';
import { LandingLedgerStory } from '../components/landing-ledger-story';
import { LandingLiveProof } from '../components/landing-live-proof';
import { LandingSections } from '../components/landing-sections';
import { buildScenario, getMigration, money, snapshots } from '../components/migration-data';
import { TokenSearch } from '../components/token-search';
import { illustrativeTokens } from '../components/tokens';
import { defaultToken, workspaceUrl } from '../lib/market-types';

const bonk = illustrativeTokens.find(({ id }) => id === defaultToken)!;
const demo = getMigration(bonk, buildScenario(illustrativeTokens, snapshots.length - 1));
const destinations = demo.destinations
  .filter(({ evidence, to }) => evidence === 'capital' && to.token)
  .sort((a, b) => b.amount - a.amount)
  .slice(0, 3)
  .map(({ to, amount }) => ({
    symbol: to.label,
    amount: money.format(amount),
    weight: amount / demo.proceeds,
  }));

export default function Home() {
  return (
    <div className="app landing ledger-landing">
      <header className="ledger-header frame">
        <Wordmark />
        <nav aria-label="Main navigation">
          <Link href={workspaceUrl('graveyard', defaultToken)} data-particle-decay="">
            Graveyard
          </Link>
          <Link href={workspaceUrl('token-explorer', defaultToken)} className="ledger-header-entry">
            Workspace <ArrowRight size={16} aria-hidden="true" />
          </Link>
          <ThemeToggle />
        </nav>
      </header>
      <main className="frame">
        <section className="ledger-hero" aria-labelledby="landing-title">
          <div className="ledger-copy">
            <p className="ledger-kicker"><span aria-hidden="true" /> Solana migration research</p>
            <h1 id="landing-title">Tokens die.<br />Capital moves.</h1>
            <p className="ledger-intro">
              Compare modeled flows after Solana token sales with observed market activity.
            </p>
            <TokenSearch
              prominent
              mintOnly
              descriptionId="landing-mint-hint"
              landmarkLabel="Search by mint address"
            />
            <p id="landing-mint-hint" className="ledger-hint">Use a Solana mint address.</p>
            <a href="#ledger-story" className="ledger-scroll-link">
              <ArrowDown size={15} aria-hidden="true" /> Follow the flow
            </a>
          </div>
          <LandingFlow sale={money.format(demo.proceeds)} destinations={destinations} />
        </section>
        <LandingLedgerStory />
        <LandingLedgerCards destinations={destinations} />
        <LandingLiveProof />
        <LandingSections />
      </main>
      <div className="frame"><Attribution /></div>
    </div>
  );
}
