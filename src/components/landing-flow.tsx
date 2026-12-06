'use client';

import { Pause, Play } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import type { Kind, LandingToken } from '../lib/market-types';
import { TokenIcon, type Token } from './tokens';
import { useLandingRiders, type LandingRider } from './use-landing-riders';

const localTokens = {
  SOL: ['solana', 'sol'],
  USDC: ['usd-coin', 'stablecoins'],
  USDG: ['global-dollar', 'stablecoins'],
  JUP: ['jupiter-exchange-solana', 'tokens'],
  BONK: ['bonk', 'tokens'],
  PYTH: ['pyth-network', 'tokens'],
  JTO: ['jito-governance-token', 'tokens'],
  RAY: ['raydium', 'tokens'],
  WIF: ['dogwifcoin', 'tokens'],
  HNT: ['helium', 'tokens'],
  ORCA: ['orca', 'tokens'],
  POPCAT: ['popcat', 'tokens'],
} satisfies Record<string, [string, Kind]>;

function localToken(symbol: keyof typeof localTokens): LandingToken {
  const [id, kind] = localTokens[symbol];
  return {
    id,
    symbol,
    kind,
    logo: '/tokens/' + symbol.toLowerCase() + '.webp',
  };
}

const fallback = (Object.keys(localTokens) as (keyof typeof localTokens)[]).map(
  localToken,
);

// Hub windows cover each path within 75 SVG units of the center, including the token halo.
const tracks = [
  {
    path: 'M42 151 C103 111 149 143 195 206 S282 285 385 306 C465 323 471 187 550 167 S661 132 713 156',
    duration: 102.1,
    hubWindow: [42.1, 62],
    seed: { symbol: 'JUP', entersHubAt: -19.3, rest: [604, 153] },
  },
  {
    path: 'M38 392 C112 439 148 379 194 352 S290 283 385 306 C478 331 487 407 558 421 S662 432 711 374',
    duration: 108,
    hubWindow: [43.1, 64.5],
    seed: { symbol: 'BONK', entersHubAt: 24.5, rest: [125, 401] },
  },
  {
    path: 'M35 264 C101 291 147 309 207 265 S321 244 385 306 C446 365 481 346 539 301 S647 258 716 267',
    duration: 109.6,
    hubWindow: [45.4, 67.7],
    seed: { symbol: 'USDG', entersHubAt: 1.4, rest: [285, 246] },
  },
  {
    path: 'M45 462 C115 483 158 420 194 352 S274 309 385 306 C446 304 487 214 548 227 S641 342 713 314',
    duration: 133.1,
    hubWindow: [56.5, 81.9],
    seed: { symbol: 'POPCAT', entersHubAt: -70.5, rest: [646, 303] },
  },
  {
    path: 'M43 203 C125 225 164 176 231 212 S289 275 385 306 C473 337 502 204 548 167 S641 104 710 118',
    duration: 112,
    hubWindow: [42.7, 64.9],
    seed: { symbol: 'SOL', entersHubAt: 46.7, rest: [148, 205] },
  },
  {
    path: 'M40 321 C131 282 166 350 231 328 S302 282 385 306 C478 333 471 390 536 413 S655 475 710 426',
    duration: 112,
    hubWindow: [43.1, 66.3],
    seed: { symbol: 'JTO', entersHubAt: -44.3, rest: [630, 440] },
  },
  {
    path: 'M41 427 C109 435 147 335 213 346 S298 366 385 306 C470 247 486 292 553 264 S645 199 712 207',
    duration: 114,
    hubWindow: [47.7, 71.3],
    seed: { symbol: 'WIF', entersHubAt: 69.8, rest: [593, 249] },
  },
] as const;

const initialRiders: LandingRider[] = tracks.map(
  ({ duration, hubWindow, seed }, track) => ({
    token: localToken(seed.symbol),
    track,
    duration,
    hubWindow,
    startsAt: seed.entersHubAt - hubWindow[0],
  }),
);

const branches = [
  'M66 192 C128 180 166 254 207 265',
  'M195 206 C251 201 238 143 303 126 S428 130 455 119',
  'M194 352 C257 347 246 417 310 425 S421 393 446 347',
  'M550 167 C611 158 624 212 687 197',
  'M548 227 C611 231 620 174 720 190',
  'M539 301 C604 277 620 360 704 357',
  'M558 421 C607 433 654 484 716 459',
];

const junctions = [
  [195, 206],
  [207, 265],
  [194, 352],
  [550, 167],
  [548, 227],
  [539, 301],
  [558, 421],
];

function TokenMarker({ token }: { token: LandingToken }) {
  const { symbol, logo } = token;
  return (
    <>
      <circle className="landing-token-halo" r="26" />
      <circle className="landing-token-ring" r="21" />
      {symbol === 'JTO' && <circle r="15" fill="#dedce6" />}
      <image
        href={logo}
        x="-15"
        y="-15"
        width="30"
        height="30"
        clipPath="url(#landing-token-crop)"
      />
      <text className="landing-token-label" x="0" y="39">
        {symbol.length > 10 ? symbol.slice(0, 9) + '…' : symbol}
      </text>
    </>
  );
}

export function StaticFlowPreview({ token }: { token: Token }) {
  const trail = useId().replace(/[^\w-]/g, '');
  return (
    <figure className="overview-flow">
      <div className="overview-flow-art">
        <svg
          viewBox="0 96 750 415"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <linearGradient id={trail}>
              <stop stopColor="var(--plot-gold)" stopOpacity="0.15" />
              <stop offset=".52" stopColor="var(--plot-gold)" />
              <stop
                offset="1"
                stopColor="var(--plot-gold)"
                stopOpacity="0.19"
              />
            </linearGradient>
          </defs>
          <g fill="none" stroke={`url(#${trail})`}>
            {branches.map((path) => (
              <path key={path} d={path} strokeDasharray="3 6" opacity=".43" />
            ))}
            {tracks.map(({ path }) => (
              <g key={path}>
                <path d={path} strokeWidth="2" opacity=".78" />
                <path d={path} transform="translate(0 -8)" opacity=".25" />
                <path d={path} transform="translate(0 8)" opacity=".25" />
              </g>
            ))}
          </g>
          <g fill="var(--plot-gold)">
            {junctions.map(([x, y]) => (
              <circle key={x} cx={x} cy={y} r="3.5" />
            ))}
          </g>
        </svg>
        <div className="overview-flow-hub">
          <TokenIcon token={token} />
          <strong title={token.symbol}>{token.symbol}</strong>
        </div>
      </div>
      <figcaption>
        <span>Possible origins</span>
        <span>Possible destinations</span>
      </figcaption>
    </figure>
  );
}

export function LandingFlow() {
  const artwork = useRef<SVGSVGElement>(null);
  const [paused, setPaused] = useState(false);
  const riders = useLandingRiders(artwork, initialRiders, fallback, paused);

  function toggleMotion() {
    if (paused) artwork.current?.unpauseAnimations();
    else artwork.current?.pauseAnimations();
    setPaused(!paused);
  }

  return (
    <div className="landing-art" data-paused={paused}>
      <svg
        ref={artwork}
        viewBox="0 96 750 415"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <radialGradient id="landing-glow">
            <stop stopColor="var(--accent)" stopOpacity=".29" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="landing-core">
            <stop stopColor="var(--landing-core-light)" />
            <stop offset="1" stopColor="var(--landing-core-surface)" />
          </radialGradient>
          <linearGradient id="landing-trail">
            <stop stopColor="var(--accent)" stopOpacity="0" />
            <stop offset=".18" stopColor="var(--accent)" stopOpacity=".64" />
            <stop offset=".52" stopColor="var(--plot-tip)" stopOpacity=".90" />
            <stop offset=".82" stopColor="var(--accent)" stopOpacity=".64" />
            <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
          </linearGradient>
          <clipPath id="landing-token-crop">
            <circle r="15" />
          </clipPath>
          {tracks.map(({ path }, index) => (
            <path
              key={path}
              id={'landing-track-' + index}
              pathLength="1"
              d={path}
            />
          ))}
        </defs>
        <ellipse
          cx="389"
          cy="306"
          rx="346"
          ry="208"
          fill="url(#landing-glow)"
        />
        <g className="landing-filaments">
          {tracks.map(({ path }, index) => (
            <g key={path}>
              {[-13, -5, 5, 13].map((offset) => (
                <use
                  key={offset}
                  href={'#landing-track-' + index}
                  transform={'translate(0 ' + offset + ')'}
                  opacity={0.64 - Math.abs(offset) * 0.019}
                />
              ))}
            </g>
          ))}
        </g>
        <g className="landing-branches">
          {branches.map((path) => (
            <path key={path} d={path} />
          ))}
        </g>
        {tracks.map(({ path }, index) => (
          <g key={path} className="landing-route">
            <use href={'#landing-track-' + index} />
            <use
              className="landing-route-current"
              href={'#landing-track-' + index}
            />
          </g>
        ))}
        <g className="landing-junctions">
          {junctions.map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="2.5" />
          ))}
        </g>
        <g className="landing-sparks">
          {Array.from({ length: 44 }, (_, index) => (
            <circle
              key={index}
              cx={51 + ((index * 139) % 653)}
              cy={117 + ((index * 103) % 369)}
              r={index % 7 === 0 ? 1.9 : 0.85}
              opacity={0.16 + (index % 5) * 0.11}
            />
          ))}
        </g>
        <g className="landing-token-motion">
          {riders.map(({ token, track, duration, startsAt }, slot) => {
            const dur = duration + 's';
            const begin = startsAt + 's';
            return (
              <g
                key={slot + ':' + startsAt}
                data-rider={token.symbol}
                data-token={token.id}
                opacity="0"
              >
                <TokenMarker token={token} />
                <animateMotion dur={dur} begin={begin}>
                  <mpath href={'#landing-track-' + track} />
                </animateMotion>
                <animate
                  attributeName="opacity"
                  values="0;1;1;0"
                  keyTimes="0;0.055;0.945;1"
                  dur={dur}
                  begin={begin}
                />
              </g>
            );
          })}
        </g>
        <g className="landing-token-still">
          {tracks.map(
            ({
              seed: {
                symbol,
                rest: [x, y],
              },
            }) => (
              <g key={symbol} transform={'translate(' + x + ' ' + y + ')'}>
                <TokenMarker token={localToken(symbol)} />
              </g>
            ),
          )}
        </g>
        <g className="landing-core" transform="translate(385 306)">
          <circle className="landing-core-bezel" r="61" />
          <circle className="landing-core-disc" r="51" />
          <circle className="landing-core-rim" r="45" />
          <image
            href="/necflow-mark.webp"
            x="-34"
            y="-20"
            width="68"
            height="40"
          />
        </g>
      </svg>
      <button
        type="button"
        className="landing-motion-toggle"
        aria-label={paused ? 'Play wave animation' : 'Pause wave animation'}
        title={paused ? 'Play wave animation' : 'Pause wave animation'}
        onClick={toggleMotion}
      >
        {paused ? <Play size={14} /> : <Pause size={14} />}
      </button>
    </div>
  );
}
