'use client';

import {
  CircleHelp,
  Maximize2,
  Minimize2,
  X,
} from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { sampleDays, sampleLabel, traceRangeDays, traceWindows, type MigrationTrace, type TraceWindow } from '../lib/trace-types';
import { flowTime, projectCommunity, projectTrace } from './migration-data';
import { Coverage, SampleWindow } from './migration-evidence';
import { HeatStrip, MigrationStats } from './migration-heat';
import { MigrationMap, type FlowFilter } from './migration-map';
import { CommunityRead, StoryCard } from './migration-story-view';
import { stages } from './migration-projection';
import type { Token } from './tokens';

const filters = [
  { id: 'all', label: 'All flows', short: 'All' },
  { id: 'capital', label: 'Capital', short: 'Cap.' },
  { id: 'community', label: 'Community', short: 'Comm.' },
  { id: 'transfer', label: 'Transfers', short: 'Xfers' },
] as const;

const stageDescriptions = [
  'Assets used to buy the token and sources linked before the buy.',
  'The asset at the center of the map. Choose another token to refocus.',
  'What sellers received at the pool, and any transfer linked afterward.',
  'The first buy of another asset with that payout, up to 30 days after the sale.',
];

const windowLabels: Record<TraceWindow, string> = { '30d': '30D', '24h': '24H' };

/** Switches the migration review between the 30-day sample and the latest trades. */
export function WindowToggle({ value, onChange }: { value: TraceWindow; onChange: (window: TraceWindow) => void }) {
  return (
    <div className="window-toggle" role="group" aria-label="Migration window">
      {traceWindows.map(id => (
        <button type="button" key={id} aria-pressed={value === id} onClick={() => onChange(id)}
          title={id === '30d' ? 'Trades sampled across the last 30 days, or since launch' : 'Latest trades from the main pool'}>
          {windowLabels[id]}
        </button>
      ))}
    </div>
  );
}

function windowCaption(trace: MigrationTrace) {
  const days = sampleDays(trace);
  if (days !== null) return days < traceRangeDays ? `Since launch · ${days}D` : `Last ${traceRangeDays} days`;
  return `Latest trades · ${flowTime.format(trace.asOf)} UTC`;
}

export function Timeline({
  token,
  onToken,
  trace,
  window,
  onWindow,
  onDeep,
}: {
  token: Token;
  onToken: (token: Token, keyboard: boolean) => void;
  trace: MigrationTrace;
  window: TraceWindow;
  onWindow: (window: TraceWindow) => void;
  onDeep?: () => void;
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

  // Community shows the same trace by people: every reviewed trader counts once.
  const people = filter === 'community';
  const data = people ? projectCommunity(token, trace) : projectTrace(token, trace);
  const pricedBuys = trace.laterBuys.filter(row => row.observedUsd !== null).length;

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
        asOf={trace.asOf}
        historyHours={trace.historyHours}
        sample={sampleLabel(trace)}
        data={data}
        filter={people ? 'all' : filter}
        unit={people ? 'wallets' : 'usd'}
        fullscreen={fullscreen}
        onToken={onToken}
        controls={
          <>
            <div className="history-controls snapshot-controls">
              <WindowToggle value={window} onChange={onWindow} />
              <span className="technical-label" title={trace.pool ? `Source: ${trace.pool.name} · updated ${flowTime.format(trace.asOf)} UTC` : undefined}>{windowCaption(trace)}</span>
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
          <i /> Reviewed flow
        </span>
        <span>
          <i /> {people ? 'Next buys, one per wallet' : 'Priced later buys'}
        </span>
        <span>
          <i /> Unresolved destination
        </span>
        <span>
          <i /> Linked transfers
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

      {people && <CommunityRead trace={trace} symbol={token.symbol} />}
      <HeatStrip trace={trace} />
      <MigrationStats trace={trace} />
      <StoryCard trace={trace} symbol={token.symbol} onDeep={onDeep} />
      <details className="analytics-details migration-note">
        <summary>Review coverage</summary>
        <SampleWindow trace={trace} />
        <Coverage trace={trace} side="buy" />
        <Coverage trace={trace} side="sell" />
        <p>Wallet activity covers up to {trace.historyHours} hours before or after each reviewed trade.</p>
        {trace.laterBuys.length > 0 && <p>{pricedBuys} of {trace.laterBuys.length} later buys had a USD value. The map shows {data.nextWave.length} linked by the same payment and payout asset.</p>}
        {trace.limitReason && <p>{trace.limitReason}</p>}
      </details>
      <p className="sr-only" role="status">
        Exploring sampled trades for {token.symbol}.{' '}
        {data.origins.length} incoming routes, {data.destinations.length} first
        destinations and {data.nextWave.length} subsequent routes.
      </p>
    </dialog>
  );
}
