import Image from 'next/image';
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
  const radar = workspaceUrl('migration-radar', defaultToken);

  return (
    <div className="app landing">
      <header className="landing-header frame">
        <Wordmark />
        <div>
          <Link
            className="landing-entry"
            href={radar}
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
              <span>Solana</span> Community Migration Intelligence
            </p>
            <h1 id="landing-title" className="landing-title-question">
              When a community leaves a Solana token, <em>where do they go next?</em>
            </h1>
            <p className="landing-description">
              NecFlow follows the holders who sell a token to the next community
              they join, using CoinGecko’s on-chain trades and wallet activity.
              Every result shows how many people and how much of the sample it covers.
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
              <p>See which Solana pools are drawing traders’ attention.</p>
              <Link className="landing-action" href={radar}>
                Migration Radar
              </Link>
            </div>
          </div>
          <LandingFlow />
        </section>
        <figure className="landing-flow-shot frame" data-landing-reveal="">
          {/* One capture per theme; CSS shows the one matching the active theme. */}
          <Image
            className="landing-shot-dark"
            src="/landing/migration-flow-dark.png"
            alt="NecFlow Migration Timeline for PENGU over the last 30 days: buyers paid mostly with stablecoins, sellers were paid mostly in stablecoins and SOL, and their next buys went 73% into other tokens and 26.9% into SOL."
            width={1414}
            height={609}
            sizes="(max-width: 1100px) 100vw, 1100px"
          />
          <Image
            className="landing-shot-light"
            src="/landing/migration-flow-light.png"
            alt="NecFlow Migration Timeline for PENGU over the last 30 days: buyers paid mostly with stablecoins, sellers were paid mostly in stablecoins and SOL, and their next buys went 73% into other tokens and 26.9% into SOL."
            width={1414}
            height={609}
            sizes="(max-width: 1100px) 100vw, 1100px"
          />
          <figcaption>
            PENGU on December 10, 2026, across the last 30 days of CoinGecko trades. Each seller is followed up to 30 days
            after the sale to their next buy, grouped into SOL, Stablecoins, Other tokens and Unresolved.
          </figcaption>
        </figure>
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
