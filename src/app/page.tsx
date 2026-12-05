import Link from 'next/link';
import { ArrowRight, ChartCandlestick, GitBranch, Radar } from 'lucide-react';
import { Attribution, ThemeToggle, Wordmark } from '../components/brand';
import { TokenSearch } from '../components/token-search';
import { illustrativeTokens, TokenIcon } from '../components/tokens';
import { defaultToken, workspaceUrl } from '../lib/market-types';

const capabilities = [
  {
    icon: ChartCandlestick,
    title: 'Read the market',
    detail:
      'Prices, volume, supply and historical charts for covered Solana tokens.',
    view: 'token-explorer',
  },
  {
    icon: GitBranch,
    title: 'Explore migration',
    detail:
      'Inspect interconnected pathways in the timeline sandbox and see where evidence is missing.',
    view: 'migration-timeline',
  },
  {
    icon: Radar,
    title: 'Find active pools',
    detail:
      'Discover on-chain pool activity, liquidity and trading signals across Solana.',
    view: 'migration-radar',
  },
] as const;

function FlowArtwork() {
  return (
    <div className="landing-art" aria-hidden="true">
      <svg viewBox="0 0 750 610" preserveAspectRatio="xMidYMid meet">
        <defs>
          <radialGradient id="landing-glow">
            <stop stopColor="var(--accent)" stopOpacity=".27" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="landing-filament">
            <stop stopColor="var(--accent)" stopOpacity="0" />
            <stop offset=".35" stopColor="var(--accent)" stopOpacity=".58" />
            <stop offset=".7" stopColor="var(--plot-tip)" stopOpacity=".83" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity=".08" />
          </linearGradient>
        </defs>
        <ellipse
          cx="382"
          cy="311"
          rx="342"
          ry="269"
          fill="url(#landing-glow)"
          opacity=".67"
        />
        <g className="landing-orbits" transform="rotate(-22 385 305)">
          {[52, 83, 119, 165, 213, 257].map((radius, index) => (
            <ellipse
              key={radius}
              cx="385"
              cy="305"
              rx={radius}
              ry={radius * (0.57 + index * 0.045)}
            />
          ))}
        </g>
        <g className="landing-filaments">
          {Array.from({ length: 23 }, (_, index) => {
            const i = index - 11;
            return (
              <path
                key={index}
                d={`M${15 + index * 3} ${307 + i * 12} C${202 + i * 4} ${115 + i * 18}, 235 ${437 - i * 14}, 382 ${311 + i * 2} S 533 ${108 - i * 10}, ${733 - index * 3} ${162 - i * 8}`}
                stroke="url(#landing-filament)"
                opacity={0.18 + (index % 5) * 0.13}
              />
            );
          })}
        </g>
        <g className="landing-routes">
          <path
            pathLength="1"
            d="M119 397 C245 484 272 363 382 309 S513 76 622 149"
          />
          <path
            pathLength="1"
            d="M149 174 C253 176 294 272 382 309 S548 484 652 405"
          />
          <path
            pathLength="1"
            d="M149 174 C255 153 294 252 382 309 S528 345 674 279"
          />
        </g>
        <g className="landing-sparks">
          {Array.from({ length: 52 }, (_, index) => (
            <circle
              key={index}
              cx={77 + ((index * 139) % 610)}
              cy={64 + ((index * 103) % 473)}
              r={index % 7 === 0 ? 2 : 0.95}
              opacity={0.16 + (index % 5) * 0.11}
            />
          ))}
        </g>
      </svg>
      <div className="landing-hub">
        <img src="/necflow-mark.webp" width={90} height={52} alt="" />
      </div>
      <span className="orbit-token orbit-token-bonk">
        <TokenIcon token={illustrativeTokens[0]} />
      </span>
      <span className="orbit-token orbit-token-sol">
        <TokenIcon token={illustrativeTokens[1]} />
      </span>
      <span className="orbit-token orbit-token-usdc">
        <TokenIcon token={illustrativeTokens[2]} />
      </span>
      <span className="orbit-token orbit-token-jup">
        <TokenIcon token={illustrativeTokens[5]} />
      </span>
    </div>
  );
}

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
          <FlowArtwork />
          <div className="landing-copy">
            <p className="technical-label landing-kicker">
              <span className="status-dot" /> Solana capital intelligence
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
              NecFlow brings token markets, holder coverage, and on-chain pool
              activity into one Solana workspace.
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
