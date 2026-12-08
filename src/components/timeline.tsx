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
import { stages } from './migration-projection';
import type { Token } from './tokens';

const filters = [
  { id: 'all', label: 'All flows', short: 'All' },
  { id: 'capital', label: 'Capital', short: 'Cap.' },
  { id: 'community', label: 'Community', short: 'Comm.' },
  { id: 'transfer', label: 'Transfers', short: 'Xfers' },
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
              {filters.map(({ id, label, short }) => (
                <button
                  type="button"
                  key={id}
                  aria-label={label}
                  aria-pressed={filter === id}
                  onClick={() => setFilter(id)}
                >
                  <span className="flow-filter-label">{label}</span>
                  <span className="flow-filter-short" aria-hidden="true">
                    {short}
                  </span>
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
            Select a group to expand · Zoom to pan
          </span>
          <span className="touch-map-help">
            Tap a group to expand · Zoom to pan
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
      <div className="migration-note">
        <strong>What happened in this example</strong>
        <p>{money.format(data.inflow)} of attributable funding entered {token.symbol} before the modeled sale. The sale produced {money.format(data.proceeds)}.</p>
        <p>{money.format(assigned)} went to named destinations. Sellers kept {money.format(data.retained)} in their balances. The model has no destination for the remaining {money.format(data.unresolved)}.</p>
        <p>The model records another {money.format(data.communityBuys)} in later buys. Linking those buys to the first sale would require matching transactions.</p>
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
