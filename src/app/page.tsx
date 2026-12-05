import Link from 'next/link';
import { ArrowRight, ChartCandlestick, GitBranch, Radar } from 'lucide-react';
import { Attribution, ThemeToggle, Wordmark } from '../components/brand';
import { LandingFlow } from '../components/landing-flow';
import { TokenSearch } from '../components/token-search';
import { illustrativeTokens, TokenIcon } from '../components/tokens';
import { defaultToken, workspaceUrl } from '../lib/market-types';

const capabilities = [
  {
    icon: ChartCandlestick,
    title: 'Market data',
    detail: 'Prices, volume, supply and charts.',
    view: 'token-explorer',
  },
  {
    icon: GitBranch,
    title: 'Migration',
    detail: 'Explore illustrative migration pathways.',
    view: 'migration-timeline',
  },
  {
    icon: Radar,
    title: 'Active pools',
    detail: 'On-chain liquidity and trading activity.',
    view: 'migration-radar',
  },
] as const;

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
            <TokenSearch prominent />
            <div className="landing-examples">
              <span>Explore</span>
              {[
                illustrativeTokens[0],
                illustrativeTokens[1],
                illustrativeTokens[5],
              ].map((asset) => (
                <Link key={asset.id} href={workspaceUrl('overview', asset.id)}>
                  <TokenIcon token={asset} />
                  {asset.symbol}
                </Link>
              ))}
            </div>
          </div>
          <LandingFlow />
        </section>
        <section
          className="landing-capabilities"
          aria-label="Explore the platform"
        >
          {capabilities.map(({ icon: Icon, title, detail, view }) => (
            <Link key={view} href={workspaceUrl(view, defaultToken)}>
              <Icon size={23} aria-hidden="true" />
              <div>
                <h2>{title}</h2>
                <p>{detail}</p>
              </div>
              <ArrowRight size={17} aria-hidden="true" />
            </Link>
          ))}
        </section>
      </main>
      <div className="frame">
        <Attribution />
      </div>
    </div>
  );
}
