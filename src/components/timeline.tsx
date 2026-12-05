'use client';

import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Route,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { getMigration, money, percent, snapshots } from './migration-data';
import { MigrationMap, type FlowFilter } from './migration-map';
import type { Token } from './tokens';

const filters = [
  { id: 'all', label: 'All flows' },
  { id: 'capital', label: 'Capital' },
  { id: 'community', label: 'Community' },
] as const;

export function Timeline({
  token,
  snapshot,
  setSnapshot,
  trail,
  trailIndex,
  setTrailIndex,
  onToken,
}: {
  token: Token;
  snapshot: number;
  setSnapshot: (index: number) => void;
  trail: Token[];
  trailIndex: number;
  setTrailIndex: (index: number) => void;
  onToken: (token: Token) => void;
}) {
  const [filter, setFilter] = useState<FlowFilter>('all');
  const data = useMemo(
    () => getMigration(token.symbol, snapshot),
    [token.symbol, snapshot],
  );
  const assigned = data.proceeds - data.retained - data.unresolved;
  const portions = [
    { label: 'Attributed', amount: assigned },
    { label: 'Retained', amount: data.retained },
    { label: 'Unresolved', amount: data.unresolved },
  ];
  const attributedPercent = Math.round((assigned / data.proceeds) * 100);
  const retainedPercent = Math.round((data.retained / data.proceeds) * 100);
  const portionLabels = [
    attributedPercent,
    retainedPercent,
    100 - attributedPercent - retainedPercent,
  ];

  return (
    <section className="timeline glass-panel" aria-labelledby="timeline-title">
      <header className="timeline-header migration-header">
        <div className="timeline-title">
          <span className="panel-icon">
            <Route size={19} aria-hidden="true" />
          </span>
          <div>
            <h2 id="timeline-title">Migration timeline</h2>
            <p>Follow the communities and capital around {token.symbol}.</p>
          </div>
        </div>
        <span className="simulation-label">
          <span className="status-dot" /> Illustrative
        </span>
      </header>

      <div className="migration-controls">
        <div
          className="history-controls"
          role="group"
          aria-label="Token exploration history"
        >
          <button
            type="button"
            aria-label="Previous explored token"
            disabled={trailIndex === 0}
            onClick={() => setTrailIndex(trailIndex - 1)}
          >
            <ArrowLeft size={15} />
          </button>
          <select
            aria-label="Explored tokens"
            value={trailIndex}
            onChange={(event) => setTrailIndex(Number(event.target.value))}
          >
            {trail.map((item, index) => (
              <option key={`${index}-${item.symbol}`} value={index}>
                {item.symbol}
                {trail.length > 1 ? ` · ${index + 1}` : ''}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-label="Next explored token"
            disabled={trailIndex === trail.length - 1}
            onClick={() => setTrailIndex(trailIndex + 1)}
          >
            <ArrowRight size={15} />
          </button>
        </div>
        <div
          className="history-controls snapshot-controls"
          role="group"
          aria-label="Illustrative historical snapshots"
        >
          <button
            type="button"
            aria-label="Older snapshot"
            disabled={snapshot === 0}
            onClick={() => setSnapshot(snapshot - 1)}
          >
            <ChevronLeft size={17} />
          </button>
          <span>
            <CalendarDays size={14} aria-hidden="true" />
            <select
              aria-label="Historical snapshot"
              value={snapshot}
              onChange={(event) => setSnapshot(Number(event.target.value))}
            >
              {snapshots.map(({ label }, index) => (
                <option value={index} key={label}>
                  {label}
                </option>
              ))}
            </select>
          </span>
          <button
            type="button"
            aria-label="Newer snapshot"
            disabled={snapshot === snapshots.length - 1}
            onClick={() => setSnapshot(snapshot + 1)}
          >
            <ChevronRight size={17} />
          </button>
        </div>
        <div
          className="flow-filters"
          role="group"
          aria-label="Filter migration evidence"
          data-component="flow-filters"
        >
          {filters.map(({ id, label }) => (
            <button
              type="button"
              key={id}
              aria-pressed={filter === id}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <MigrationMap
        token={token}
        snapshot={snapshot}
        data={data}
        filter={filter}
        onToken={onToken}
      />

      <div className="map-legend">
        <span>
          <i /> Attributable capital
        </span>
        <span>
          <i /> Community activity
        </span>
        <span>
          <i /> Unresolved destination
        </span>
        <span className="map-help">
          <span className="desktop-map-help">
            Drag to pan · Select a token to refocus
          </span>
          <span className="touch-map-help">
            Swipe to pan · Tap a token to refocus
          </span>
        </span>
      </div>

      <div
        className="migration-summary"
        aria-label={`Illustrative activity for ${token.symbol}`}
      >
        <dl className="migration-metrics">
          <div>
            <dt>Attributed inflow</dt>
            <dd>{money.format(data.inflow)}</dd>
          </div>
          <div>
            <dt>Community buys</dt>
            <dd>{money.format(data.communityBuys)}</dd>
          </div>
          <div>
            <dt>Sale proceeds</dt>
            <dd>{money.format(data.proceeds)}</dd>
          </div>
        </dl>
        <div className="migration-allocation">
          <p>Illustrative proceeds allocation</p>
          <div className="allocation-bar" aria-hidden="true">
            {portions.map(({ label, amount }) => (
              <i key={label} style={{ flexGrow: amount }} />
            ))}
          </div>
          <ul>
            {portions.map(({ label, amount }, index) => (
              <li key={label} title={money.format(amount)}>
                <i />
                {label}{' '}
                <strong>{percent.format(portionLabels[index] / 100)}</strong>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className="migration-note">
        Amounts and relationships are simulated. Dashed routes describe
        community activity. The origin of the funds used for those purchases is
        unconfirmed.
      </p>
      <p className="sr-only" role="status">
        Exploring {token.symbol} on {snapshots[snapshot].label}.{' '}
        {data.origins.length} incoming routes, {data.destinations.length} first
        destinations and {data.nextWave.length} subsequent routes.
      </p>
    </section>
  );
}
