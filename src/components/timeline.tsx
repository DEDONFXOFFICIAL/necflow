'use client';

import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Maximize2,
  Minimize2,
  Route,
  X,
} from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { money, percent, snapshots, type Migration } from './migration-data';
import { MigrationMap, type FlowFilter } from './migration-map';
import { stages } from './migration-projection';
import type { Token } from './tokens';

const filters = [
  { id: 'all', label: 'All flows' },
  { id: 'capital', label: 'Capital' },
  { id: 'community', label: 'Community' },
  { id: 'transfer', label: 'Transfers' },
] as const;

const stageDescriptions = [
  'Possible sources of funds before the selected token was bought.',
  'The asset at the center of the map. Choose another token to refocus.',
  'Possible destinations such as SOL, stablecoins, venues or retained balances.',
  'What the community might buy next. A later buy alone cannot trace sale proceeds.',
];

export function Timeline({
  token,
  snapshot,
  setSnapshot,
  trail,
  trailIndex,
  setTrailIndex,
  onToken,
  data,
}: {
  token: Token;
  snapshot: number;
  setSnapshot: (index: number) => void;
  trail: Token[];
  trailIndex: number;
  setTrailIndex: (index: number) => void;
  onToken: (token: Token) => void;
  data: Migration;
}) {
  const [filter, setFilter] = useState<FlowFilter>('all');
  const [fullscreen, setFullscreen] = useState(false);
  const guideId = useId();
  const shell = useRef<HTMLDialogElement>(null);
  const fullscreenButton = useRef<HTMLButtonElement>(null);

  function setExplorationMode(expanded: boolean) {
    const panel = shell.current;
    if (!panel) return;
    panel.close();
    if (expanded) panel.showModal();
    else panel.show();
    setFullscreen(expanded);
    fullscreenButton.current?.focus({ preventScroll: true });
  }

  const assigned = data.attributed;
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
    <dialog
      open
      ref={shell}
      className="timeline glass-panel timeline-shell"
      aria-labelledby="timeline-title"
      onCancel={(event) => {
        event.preventDefault();
        setExplorationMode(false);
      }}
    >
      <header className="timeline-header migration-header">
        <div className="timeline-title">
          <span className="panel-icon">
            <Route size={19} aria-hidden="true" />
          </span>
          <div>
            <h2 id="timeline-title">
              <span className="migration-title-full">
                Illustrative migration timeline
              </span>
              <span className="migration-title-compact">
                Simulated pathways
              </span>
            </h2>
            <p>Simulated pathways for {token.symbol}</p>
          </div>
        </div>
        <div className="migration-header-actions">
          <button
            className="map-fullscreen map-guide-trigger"
            type="button"
            popoverTarget={guideId}
            aria-label="How to read the timeline"
          >
            <CircleHelp size={17} aria-hidden="true" />
          </button>
          <div
            className="map-guide"
            id={guideId}
            popover="auto"
            role="dialog"
            aria-labelledby={`${guideId}-title`}
          >
            <div className="map-guide-heading">
              <h3 id={`${guideId}-title`}>How to read the timeline</h3>
              <button
                className="map-fullscreen"
                type="button"
                popoverTarget={guideId}
                popoverTargetAction="hide"
                aria-label="Close timeline guide"
              >
                <X size={17} aria-hidden="true" />
              </button>
            </div>
            <dl>
              {stages.map((stage, index) => (
                <div key={stage}>
                  <dt>{stage}</dt>
                  <dd>{stageDescriptions[index]}</dd>
                </div>
              ))}
            </dl>
            <p>The map shows simulated pathways and amounts.</p>
          </div>
          <button
            ref={fullscreenButton}
            className="map-fullscreen"
            type="button"
            aria-label={
              fullscreen
                ? 'Exit fullscreen exploration'
                : 'Fullscreen exploration'
            }
            aria-pressed={fullscreen}
            onClick={() => setExplorationMode(!fullscreen)}
          >
            {fullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            <span>{fullscreen ? 'Exit fullscreen' : 'Fullscreen'}</span>
          </button>
        </div>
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
              <option key={`${index}-${item.id}`} value={index}>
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
        fullscreen={fullscreen}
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
        <span>
          <i /> Venue transfers
        </span>
        <span className="map-help">
          <span className="desktop-map-help">
            Select a group to expand · Zoom to pan
          </span>
          <span className="touch-map-help">
            Tap a group to expand · Zoom to pan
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
        Amounts and pathways are simulated. Subsequent purchases and venue
        transfers have an unverified funding source.
      </p>
      <p className="sr-only" role="status">
        Exploring {token.symbol} on {snapshots[snapshot].label}.{' '}
        {data.origins.length} incoming routes, {data.destinations.length} first
        destinations and {data.nextWave.length} subsequent routes.
      </p>
    </dialog>
  );
}
