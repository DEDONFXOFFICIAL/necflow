'use client';

import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Fingerprint,
  GitFork,
  Route,
  ScanLine,
} from 'lucide-react';
import { useState } from 'react';
import { TokenIcon, tokens, type Token } from './tokens';

const lanes = [
  { y: 60, kind: 'proceeds', path: 'M220 190 C352 190 375 60 561 60 H770' },
  { y: 146, kind: 'proceeds', path: 'M220 190 C353 190 410 146 546 146 H770' },
  { y: 234, kind: 'wallet', path: 'M220 190 C353 190 410 234 546 234 H770' },
  { y: 320, kind: 'wallet', path: 'M220 190 C352 190 375 320 561 320 H770' },
] as const;

const filters = [
  { id: 'all', label: 'All flows' },
  { id: 'proceeds', label: 'Proceeds' },
  { id: 'wallet', label: 'Wallet activity' },
] as const;

type Filter = (typeof filters)[number]['id'];

function FlowArtwork({ active, filter }: { active: number; filter: Filter }) {
  return (
    <svg
      className="flow-art"
      viewBox="0 0 1000 380"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="hub-light" cx="50%" cy="50%" r="50%">
          <stop className="glow-stop" offset="0" stopOpacity=".28" />
          <stop className="glow-stop" offset="1" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="filament-light">
          <stop className="glow-stop" offset="0" stopOpacity="0" />
          <stop className="glow-stop" offset=".34" stopOpacity=".6" />
          <stop className="glow-stop" offset=".64" stopOpacity=".26" />
          <stop className="glow-stop" offset="1" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="proceeds-light">
          <stop className="glow-stop" offset="0" stopOpacity=".5" />
          <stop className="glow-stop" offset=".5" />
          <stop className="path-tip" offset="1" />
        </linearGradient>
      </defs>
      <ellipse cx="391" cy="190" rx="350" ry="181" fill="url(#hub-light)" />
      <g className="plot-rulers">
        {[220, 397, 574, 770].map((x) => (
          <path key={x} d={`M${x} 0 V380`} />
        ))}
        <path d="M0 190 H1000" />
      </g>
      <g className="filaments">
        {Array.from({ length: 23 }, (_, index) => {
          const offset = index - 11;
          return (
            <path
              key={index}
              opacity={0.22 + (index % 4) * 0.11}
              d={`M ${14 + index * 3} ${190 + offset * 10} C ${200 + offset * 4} ${190 + offset * 16}, 246 ${190 - offset * 14}, 380 ${190 - offset * 5} S 569 ${190 + offset * 15}, 666 ${190 + offset * 11} S 834 ${190 + offset * 5}, ${941 - index * 3} ${190 + offset * 3}`}
            />
          );
        })}
        {Array.from({ length: 12 }, (_, index) => (
          <ellipse
            key={index}
            cx="340"
            cy="190"
            rx={17 + index * 13}
            ry={13 + index * 6}
            transform={`rotate(${index * 7 - 38} 340 190)`}
            opacity={0.1 + (11 - index) * 0.039}
          />
        ))}
      </g>
      <g className="flow-points">
        {Array.from({ length: 40 }, (_, index) => (
          <circle
            key={index}
            cx={92 + ((index * 137) % 773)}
            cy={33 + ((index * 89) % 316)}
            r={index % 5 === 0 ? 1.8 : 0.95}
            opacity={0.13 + (index % 5) * 0.115}
          />
        ))}
      </g>
      {lanes.map((lane, index) => (
        <g
          key={lane.y}
          className="flow-lane"
          data-kind={lane.kind}
          data-selected={index === active}
          data-filtered={filter !== 'all' && filter !== lane.kind}
        >
          <path className="lane-halo" d={lane.path} />
          <path className="lane-line" d={lane.path} />
          <circle className="lane-terminal" cx="770" cy={lane.y} r="4" />
        </g>
      ))}
      <circle className="origin-ring" cx="220" cy="190" r="11" />
      <circle className="origin-point" cx="220" cy="190" r="4" />
    </svg>
  );
}

export function Timeline({ token }: { token: Token }) {
  const destinations = tokens
    .filter((item) => item.symbol !== token.symbol)
    .slice(0, lanes.length);
  const [filter, setFilter] = useState<Filter>('all');
  const [active, setActive] = useState(0);
  const selected = destinations[active];
  const isProceeds = lanes[active].kind === 'proceeds';

  function chooseFilter(next: Filter) {
    setFilter(next);
    if (next !== 'all' && lanes[active].kind !== next)
      setActive(lanes.findIndex((lane) => lane.kind === next));
  }

  return (
    <section className="timeline glass-panel" aria-labelledby="timeline-title">
      <header className="timeline-header">
        <div className="timeline-title">
          <span className="panel-icon">
            <Route size={19} aria-hidden="true" />
          </span>
          <div>
            <h2 id="timeline-title">Migration timeline</h2>
            <p>From a token sale to its next destinations</p>
          </div>
        </div>
        <div
          className="flow-filters"
          role="group"
          aria-label="Filter by flow evidence"
          data-component="flow-filters"
        >
          {filters.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => chooseFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </header>
      <div className="timeline-body">
        <div
          className="plot"
          aria-label={`Illustrative migration paths from ${token.symbol}`}
        >
          <div className="plot-top technical-label">
            <span>
              <ScanLine size={14} /> Flow map
            </span>
            <span>
              <i /> Illustrative data
            </span>
          </div>
          <div className="plot-figure">
            <FlowArtwork active={active} filter={filter} />
            <div
              className="plot-origin"
              aria-label={`Token sold: ${token.symbol}`}
            >
              <TokenIcon token={token} />
              <span>
                <strong>{token.symbol}</strong>
                <small>Sale</small>
              </span>
            </div>
            {destinations.map((destination, index) => (
              <button
                className="plot-destination"
                style={{ top: `${lanes[index].y / 3.8}%` }}
                key={destination.symbol}
                type="button"
                aria-pressed={active === index}
                aria-label={`Inspect ${destination.symbol}, ${lanes[index].kind === 'proceeds' ? 'traceable proceeds' : 'wallet activity'}`}
                hidden={filter !== 'all' && filter !== lanes[index].kind}
                onClick={() => setActive(index)}
              >
                <TokenIcon token={destination} />
                <strong>{destination.symbol}</strong>
                <ArrowUpRight
                  className="destination-arrow"
                  size={13}
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
          <div
            className="plot-axis technical-label"
            aria-label="Hours since sale"
          >
            <span>Sale</span>
            <span>+1h</span>
            <span>+6h</span>
            <span>+24h</span>
          </div>
        </div>
        <aside className="inspector" aria-label="Flow inspector">
          <p className="technical-label inspector-label">
            <GitFork size={14} aria-hidden="true" /> Flow inspector
          </p>
          <div
            key={selected.symbol}
            className="inspection-detail fade-in"
            aria-live="polite"
          >
            <div className="inspection-route">
              <TokenIcon token={token} />
              <ArrowRight size={17} aria-hidden="true" />
              <TokenIcon token={selected} />
            </div>
            <h3>
              {token.symbol} <span>→</span> {selected.symbol}
            </h3>
            <p>
              {isProceeds
                ? 'Sale proceeds can be followed on-chain into this destination in the example.'
                : 'The same wallet later bought this token. The example leaves the funding source unconfirmed.'}
            </p>
            <span className="evidence-tag" data-kind={lanes[active].kind}>
              {isProceeds ? <Route size={13} /> : <Fingerprint size={13} />}
              {isProceeds ? 'Traceable proceeds' : 'Wallet activity'}
            </span>
          </div>
          <div className="plot-key">
            <p className="technical-label">Evidence key</p>
            <div>
              <i /> <span>Traceable proceeds</span>
            </div>
            <div>
              <i /> <span>Subsequent wallet activity</span>
            </div>
          </div>
        </aside>
      </div>
      <footer className="timeline-footer">
        <span>
          <span className="status-dot" /> Origin{' '}
          <strong>
            {token.name} ({token.symbol})
          </strong>
        </span>
        <span>
          Time since sale <ArrowDownRight size={15} aria-hidden="true" />
        </span>
      </footer>
    </section>
  );
}
