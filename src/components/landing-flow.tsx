'use client';

import { Pause, Play } from 'lucide-react';
import { useRef, useState } from 'react';

const tracks = [
  {
    path: 'M82 271 C123 160 236 123 348 154 S527 237 604 181 C656 144 703 176 688 223 S557 361 427 362 S231 270 149 324 C101 357 58 334 82 271 Z',
    duration: 37,
    riders: [
      { symbol: 'SOL', phase: 0.16, rest: [233, 139] },
      { symbol: 'USDC', phase: 0.47, rest: [681, 188] },
      { symbol: 'JUP', phase: 0.79, rest: [442, 362] },
    ],
  },
  {
    path: 'M59 353 C116 417 211 390 301 341 S493 152 584 135 C674 118 718 165 684 218 S505 397 399 436 S177 468 88 416 C53 396 43 375 59 353 Z',
    duration: 44,
    riders: [
      { symbol: 'BONK', phase: 0.13, rest: [175, 391] },
      { symbol: 'PYTH', phase: 0.44, rest: [562, 141] },
      { symbol: 'JTO', phase: 0.75, rest: [429, 425] },
    ],
  },
  {
    path: 'M118 218 C155 165 233 193 300 236 S439 355 527 404 C615 452 715 420 706 374 S610 317 537 295 C368 245 242 265 150 273 C117 276 94 249 118 218 Z',
    duration: 40,
    riders: [
      { symbol: 'RAY', phase: 0.02, rest: [120, 215] },
      { symbol: 'USDG', phase: 0.36, rest: [525, 403] },
      { symbol: 'WIF', phase: 0.69, rest: [624, 319] },
    ],
  },
  {
    path: 'M99 458 C188 492 291 448 368 387 S480 243 567 237 C641 232 700 264 711 302 S650 349 586 346 C475 341 385 315 277 371 C193 415 145 432 99 458 Z',
    duration: 46,
    riders: [
      { symbol: 'HNT', phase: 0.08, rest: [188, 461] },
      { symbol: 'ORCA', phase: 0.41, rest: [566, 237] },
      { symbol: 'USDT', phase: 0.68, rest: [545, 342] },
    ],
  },
];

function TokenMarker({ symbol }: { symbol: string }) {
  return (
    <>
      <circle className="landing-token-halo" r="26" />
      <circle className="landing-token-ring" r="21" />
      {symbol === 'JTO' && <circle r="15" fill="#dedce6" />}
      <image
        href={'/tokens/' + symbol.toLowerCase() + '.webp'}
        x="-15"
        y="-15"
        width="30"
        height="30"
        clipPath="url(#landing-token-crop)"
      />
      <text className="landing-token-label" x="0" y="39">
        {symbol}
      </text>
    </>
  );
}

export function LandingFlow() {
  const artwork = useRef<SVGSVGElement>(null);
  const [paused, setPaused] = useState(false);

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
            <stop stopColor="var(--positive-bg)" />
            <stop offset="1" stopColor="var(--surface-solid)" />
          </radialGradient>
          <linearGradient id="landing-filament">
            <stop stopColor="var(--accent)" stopOpacity="0" />
            <stop offset=".32" stopColor="var(--accent)" stopOpacity=".64" />
            <stop offset=".68" stopColor="var(--plot-tip)" stopOpacity=".90" />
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
        <g className="landing-orbits" transform="rotate(-19 385 306)">
          {[55, 83, 119, 165, 213, 257].map((radius, index) => (
            <ellipse
              key={radius}
              cx="385"
              cy="306"
              rx={radius}
              ry={radius * (0.49 + index * 0.025)}
            />
          ))}
        </g>
        <g className="landing-filaments">
          {Array.from({ length: 25 }, (_, index) => {
            const offset = index - 12;
            return (
              <path
                key={index}
                d={`M15 ${318 + offset * 8} C170 ${178 + offset * 13}, 235 ${417 - offset * 11}, 382 ${307 + offset * 2} S548 ${169 - offset * 11}, 739 ${244 - offset * 8}`}
                stroke="url(#landing-filament)"
                opacity={0.23 + (index % 5) * 0.12}
              />
            );
          })}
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
        <g className="landing-core" transform="translate(385 306)">
          <circle className="landing-core-bezel" r="57" />
          <circle className="landing-core-disc" r="48" />
          <image
            href="/necflow-mark.webp"
            x="-31"
            y="-18"
            width="62"
            height="36"
          />
        </g>
        <g className="landing-token-motion">
          {tracks.flatMap(({ duration, riders }, index) =>
            riders.map(({ symbol, phase }) => (
              <g key={symbol} data-rider={symbol}>
                <TokenMarker symbol={symbol} />
                <animateMotion
                  dur={duration + 's'}
                  begin={-(duration * phase) + 's'}
                  repeatCount="indefinite"
                >
                  <mpath href={'#landing-track-' + index} />
                </animateMotion>
              </g>
            )),
          )}
        </g>
        <g className="landing-token-still">
          {tracks.flatMap(({ riders }) =>
            riders.map(({ symbol, rest: [x, y] }) => (
              <g key={symbol} transform={'translate(' + x + ' ' + y + ')'}>
                <TokenMarker symbol={symbol} />
              </g>
            )),
          )}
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
