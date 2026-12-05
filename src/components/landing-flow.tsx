'use client';

import { Pause, Play } from 'lucide-react';
import { useRef, useState } from 'react';

// These shorter routes keep the riders at one-fifth of their previous travel speed.
const tracks = [
  {
    path: 'M42 151 C103 111 149 143 195 206 S282 285 385 306 C465 323 471 187 550 167 S661 132 713 156',
    duration: 102.1,
    riders: [
      { symbol: 'SOL', phase: 0.18, rest: [170, 175] },
      { symbol: 'USDC', phase: 0.62, rest: [459, 265] },
      { symbol: 'JUP', phase: 0.86, rest: [604, 153] },
    ],
  },
  {
    path: 'M38 392 C112 439 148 379 194 352 S290 283 385 306 C478 331 487 407 558 421 S662 432 711 374',
    duration: 108,
    riders: [
      { symbol: 'BONK', phase: 0.12, rest: [125, 401] },
      { symbol: 'PYTH', phase: 0.29, rest: [232, 329] },
      { symbol: 'JTO', phase: 0.82, rest: [592, 427] },
    ],
  },
  {
    path: 'M35 264 C101 291 147 309 207 265 S321 244 385 306 C446 365 481 346 539 301 S647 258 716 267',
    duration: 109.6,
    riders: [
      { symbol: 'RAY', phase: 0.12, rest: [120, 291] },
      { symbol: 'USDG', phase: 0.4, rest: [317, 254] },
      { symbol: 'WIF', phase: 0.73, rest: [526, 311] },
    ],
  },
  {
    path: 'M45 462 C115 483 158 420 194 352 S274 309 385 306 C446 304 487 214 548 227 S641 342 713 314',
    duration: 133.1,
    riders: [
      { symbol: 'HNT', phase: 0.08, rest: [107, 458] },
      { symbol: 'ORCA', phase: 0.74, rest: [538, 226] },
      { symbol: 'POPCAT', phase: 0.91, rest: [646, 303] },
    ],
  },
];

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
            <stop stopColor="var(--landing-core-light)" />
            <stop offset="1" stopColor="var(--surface-solid)" />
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
              {[-19, -11, -5, 5, 11, 19].map((offset) => (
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
          {tracks.flatMap(({ duration, riders }, index) =>
            riders.map(({ symbol, phase }) => {
              const dur = duration + 's';
              const begin = -(duration * phase) + 's';
              return (
                <g key={symbol} data-rider={symbol}>
                  <TokenMarker symbol={symbol} />
                  <animateMotion
                    dur={dur}
                    begin={begin}
                    repeatCount="indefinite"
                  >
                    <mpath href={'#landing-track-' + index} />
                  </animateMotion>
                  <animate
                    attributeName="opacity"
                    values="0;1;1;0"
                    keyTimes="0;0.055;0.945;1"
                    dur={dur}
                    begin={begin}
                    repeatCount="indefinite"
                  />
                </g>
              );
            }),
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
