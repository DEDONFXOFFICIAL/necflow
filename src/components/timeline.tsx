'use client';

import {
  CircleHelp,
  Maximize2,
  Minimize2,
  X,
} from 'lucide-react';
import { useId, useRef, useState } from 'react';
import type { MigrationTrace } from '../lib/trace-types';
import { flowTime, money, percent, phaseLabel, projectTrace, reviewRoutes } from './migration-data';
import { Coverage, SampleWindow, TraceCredit } from './migration-evidence';
import { MigrationMap, type FlowFilter } from './migration-map';
import { stages } from './migration-projection';
import { EvidenceTag } from './signals';
import type { Token } from './tokens';

const filters = [
  { id: 'all', label: 'All flows', short: 'All' },
  { id: 'capital', label: 'Capital', short: 'Cap.' },
  { id: 'community', label: 'Community', short: 'Comm.' },
  { id: 'transfer', label: 'Transfers', short: 'Xfers' },
] as const;

const stageDescriptions = [
  'Funding evidence before matched buys.',
  'The asset at the center of the map. Choose another token to refocus.',
  'Assets received or identifiable transfers after matched sells.',
  'Later buys with a GeckoTerminal USD value and a payment asset shown on this map.',
];

export function Timeline({
  token,
  onToken,
  trace,
}: {
  token: Token;
  onToken: (token: Token, keyboard: boolean) => void;
  trace: MigrationTrace;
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

  const data = projectTrace(token, trace);
  const inflow = reviewRoutes(trace.origins);
  const outflow = reviewRoutes(trace.destinations);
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
        data={data}
        filter={filter}
        fullscreen={fullscreen}
        onToken={onToken}
        controls={
          <>
            <div className="history-controls snapshot-controls"><span className="technical-label">Sample as of {flowTime.format(trace.asOf)} UTC</span></div>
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
          <i /> Community activity
        </span>
        <span>
          <i /> Unresolved destination
        </span>
        <span>
          <i /> Venue transfers
        </span>
        <EvidenceTag status="Derived" />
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
        aria-label={`Sampled migration for ${token.symbol}`}
      >
        <div className="migration-figures">
          <dl className="migration-metrics">
            <div>
              <dt>Reviewed buy volume</dt>
              <dd>{trace.buys.matched ? money.format(inflow.totalUsd) : 'Unavailable'}</dd>
            </div>
            <div>
              <dt>Later buys found</dt>
              <dd>{trace.laterBuys.length || 'Unavailable'}</dd>
            </div>
            <div>
              <dt>Reviewed sell volume</dt>
              <dd>{trace.sells.matched ? money.format(outflow.totalUsd) : 'Unavailable'}</dd>
            </div>
          </dl>
        </div>
        {outflow.totalUsd > 0 && <div className="migration-allocation">
          <p>Allocation of reviewed sell volume</p>
          <div className="allocation-bar" aria-hidden="true">
            {outflow.phases.map(row => (
              <i key={row.phase} style={{ flexGrow: row.usd }} />
            ))}
          </div>
          <ul>
            {outflow.phases.map(row => (
              <li key={row.phase} title={money.format(row.usd)}>
                <i />
                {phaseLabel(row.phase, 'sell')}{' '}
                <strong>{percent.format(row.share)}</strong>
              </li>
            ))}
          </ul>
        </div>}
      </div>
      <div className="migration-note">
        <strong>Wallet coverage</strong>
        <SampleWindow trace={trace} />
        <Coverage trace={trace} side="buy" />
        <Coverage trace={trace} side="sell" />
        <TraceCredit trace={trace} />
        <p>Wallet histories cover up to {trace.historyHours} hours before or after each reviewed trade. Same-wallet links show a possible flow of funds.</p>
        {trace.laterBuys.length > 0 && <p>{pricedBuys} of {trace.laterBuys.length} later buys have an observed USD value. The map draws {data.nextWave.length} with payment assets already shown as payouts. Later buys have their own trade values.</p>}
        {trace.limitReason && <p>{trace.limitReason}</p>}
      </div>
      <p className="sr-only" role="status">
        Exploring sampled trades for {token.symbol}.{' '}
        {data.origins.length} incoming routes, {data.destinations.length} first
        destinations and {data.nextWave.length} subsequent routes.
      </p>
    </dialog>
  );
}
