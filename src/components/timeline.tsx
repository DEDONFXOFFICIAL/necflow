'use client';

import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Maximize2,
  Minimize2,
  X,
} from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { money, percent, snapshots, type Migration } from './migration-data';
import { MigrationMap, type FlowFilter } from './migration-map';
import { WorkbenchNumber } from './workbench-number';
import { stages } from './migration-projection';
import type { Token } from './tokens';

const filters = [
  { id: 'all', label: 'All' },
  { id: 'capital', label: 'Capital' },
  { id: 'community', label: 'Community' },
  { id: 'transfer', label: 'Transfers' },
] as const;

const stageDescriptions = [
  'These are possible funding sources before buyers acquired the token.',
  'The selected token sits at the center. Choose another token to see its routes.',
  'Funds may move to SOL, stablecoins, or trading venues. Some funds stay in place.',
  'Later buys show what holders might buy next. Tracing sale proceeds requires linked transactions.',
];

export function Timeline({
  token,
  snapshot,
  setSnapshot,
  onToken,
  data,
}: {
  token: Token;
  snapshot: number;
  setSnapshot: (index: number) => void;
  onToken: (token: Token, keyboard: boolean) => void;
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
      aria-label="Migration timeline"
      onCancel={(event) => {
        event.preventDefault();
        setExplorationMode(false);
      }}
    >
      <MigrationMap
        token={token}
        snapshot={snapshot}
        data={data}
        filter={filter}
        fullscreen={fullscreen}
        onToken={onToken}
        controls={
          <>
            <div
              className="history-controls snapshot-controls"
              role="group"
              aria-label="Simulation snapshots"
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
              aria-label="Filter migration pathways"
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
          </>
        }
        actions={
          <div className="map-actions">
            <button
              className="map-fullscreen"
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
              <p>
                Select a token to open its workspace. Groups expand to show
                their tokens.
              </p>
              <p>The pathways and amounts in this timeline are simulated.</p>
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
            </button>
          </div>
        }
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
        <span className="map-example">Simulated data</span>
        <span className="map-help">
          <span className="desktop-map-help">
            Drag destinations or use arrow keys. Select a group to expand.
          </span>
          <span className="touch-map-help">
            Drag destinations to move them. Tap a group to expand.
          </span>
        </span>
      </div>

      <div
        className="migration-summary"
        aria-label={`Simulated migration for ${token.symbol}`}
      >
        <div className="migration-figures">
          <p className="map-example">Simulated data</p>
          <dl className="migration-metrics">
            <div>
              <dt>Attributed inflow</dt>
              <dd><WorkbenchNumber value={data.inflow} format={money.format} /></dd>
            </div>
            <div>
              <dt>Community buys</dt>
              <dd><WorkbenchNumber value={data.communityBuys} format={money.format} /></dd>
            </div>
            <div>
              <dt>Sale proceeds</dt>
              <dd><WorkbenchNumber value={data.proceeds} format={money.format} /></dd>
            </div>
          </dl>
        </div>
        <div className="migration-allocation">
          <p>Simulated proceeds allocation</p>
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
        The model supplies these amounts and routes.
          The source of funds for later purchases and venue transfers remains unverified.
      </p>
      <p className="sr-only" role="status">
        Exploring {token.symbol} on {snapshots[snapshot].label}.{' '}
        {data.origins.length} incoming routes, {data.destinations.length} first
        destinations and {data.nextWave.length} subsequent routes.
      </p>
    </dialog>
  );
}
