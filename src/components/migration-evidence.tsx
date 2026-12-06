'use client';

import { ArrowRight, Bookmark, GitBranch } from 'lucide-react';
import { useId, useState, useSyncExternalStore } from 'react';
import {
  FollowTradeSheet,
  type FollowTradeSheetProps,
} from './follow-trade-sheet';
import {
  flowTime,
  money,
  percent,
  roundedShares,
  snapshots,
  totalAmount,
  type Flow,
  type Migration,
} from './migration-data';
import { computeMigrationInsights } from './migration-insights';
import { TokenIcon, type Token } from './tokens';
import { DemoBadge, InsightCard } from './signals';
import { WorkspaceLink } from './workspace-link';

const watchKey = 'necflow-demo-route-watchlist';
const watchEvent = 'necflow-watchlist-update';
type WatchRoute = {
  from: string;
  fromSymbol: string;
  to: string;
  toSymbol: string;
  exampleDate: string;
};

function getWatchSnapshot() {
  try {
    return localStorage.getItem(watchKey) ?? '[]';
  } catch {
    return '[]';
  }
}

function subscribeWatch(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(watchEvent, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(watchEvent, callback);
  };
}

function readRoutes(snapshot: string): WatchRoute[] {
  try {
    const value: unknown = JSON.parse(snapshot);
    if (!Array.isArray(value)) return [];
    return value.filter(
      (route): route is WatchRoute =>
        route &&
        typeof route.from === 'string' &&
        typeof route.fromSymbol === 'string' &&
        typeof route.to === 'string' &&
        typeof route.toSymbol === 'string' &&
        typeof route.exampleDate === 'string',
    );
  } catch {
    return [];
  }
}

function FollowFlows({
  token,
  outflow,
  exampleDate,
}: {
  token: Token;
  outflow: Flow[];
  exampleDate: string;
}) {
  const snapshot = useSyncExternalStore(
    subscribeWatch,
    getWatchSnapshot,
    () => '[]',
  );
  const routes = readRoutes(snapshot);
  const [message, setMessage] = useState('');
  const [trade, setTrade] = useState<{
    destination: Token;
    modeledRoute: FollowTradeSheetProps['modeledRoute'];
    watchRoute: WatchRoute;
  } | null>(null);
  const total = totalAmount(outflow);
  const destinations = outflow.filter(({ to }) => to.token).slice(0, 3);

  function updateWatchlist(route: WatchRoute, keep?: boolean) {
    const current = readRoutes(getWatchSnapshot());
    const matches = (item: WatchRoute) =>
      item.from === route.from && item.to === route.to;
    const saved = current.some(matches);
    const shouldSave = keep ?? !saved;
    if (shouldSave === saved) return true;
    const next = shouldSave
      ? [...current, route]
      : current.filter((item) => !matches(item));
    try {
      localStorage.setItem(watchKey, JSON.stringify(next));
      window.dispatchEvent(new Event(watchEvent));
      setMessage(
        shouldSave
          ? `${route.toSymbol} route saved to this browser.`
          : `${route.toSymbol} route removed.`,
      );
      return true;
    } catch {
      setMessage('This browser could not save the watchlist.');
      return false;
    }
  }

  return (
    <section className="research-panel">
      <div className="research-heading">
        <span className="panel-icon">
          <Bookmark size={18} aria-hidden="true" />
        </span>
        <div>
          <h2>Follow the flow</h2>
          <p>Demo data · share of simulated sale proceeds</p>
        </div>
      </div>
      {destinations.length ? (
        <ul className="flow-destinations">
          {destinations.map(({ to, amount, hour }) => {
            const destination = to.token!;
            const share = amount / total;
            const route = {
              from: token.id,
              fromSymbol: token.symbol,
              to: destination.id,
              toSymbol: destination.symbol,
              exampleDate,
            };
            const saved = routes.some(
              (item) => item.from === route.from && item.to === route.to,
            );
            return (
              <li key={destination.id}>
                <WorkspaceLink
                  className="flow-destination"
                  view="overview"
                  token={destination.id}
                >
                  <TokenIcon token={destination} />
                  <strong>{destination.symbol}</strong>
                  <span title="Share of simulated sale proceeds">
                    {percent.format(share)}
                  </span>
                </WorkspaceLink>
                <meter
                  aria-label={`${destination.symbol} share of simulated sale proceeds`}
                  min={0}
                  max={1}
                  value={share}
                />
                <div className="follow-actions">
                  <button
                    className="follow-primary"
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() =>
                      setTrade({
                        destination,
                        modeledRoute: {
                          proceedsShare: share,
                          hoursAfterSale: hour,
                        },
                        watchRoute: route,
                      })
                    }
                  >
                    Follow to {destination.symbol}
                  </button>
                  <button
                    className="subtle-button"
                    type="button"
                    aria-label={`Watch ${destination.symbol} destination`}
                    aria-pressed={saved}
                    onClick={() => updateWatchlist(route)}
                  >
                    {saved ? 'Watching' : 'Watch destination'}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="research-note">
          This example has no token destinations to watch.
        </p>
      )}
      <p className="research-note">
        Saved routes are stored on this browser. Open a destination to review
        its live market data.
      </p>
      <p className="sr-only" role="status">
        {message}
      </p>
      <details className="analytics-details">
        <summary>Watchlist ({routes.length})</summary>
        {routes.length ? (
          <ul className="watch-routes">
            {routes.map((route) => (
              <li key={`${route.from}:${route.to}`}>
                <WorkspaceLink
                  className="analytics-link"
                  view="overview"
                  token={route.to}
                >
                  {route.fromSymbol} <ArrowRight size={13} aria-hidden="true" />{' '}
                  {route.toSymbol}
                </WorkspaceLink>
                <span>Demo data · {route.exampleDate}</span>
                <button
                  type="button"
                  className="subtle-button"
                  aria-label={`Remove ${route.fromSymbol} to ${route.toSymbol} from watchlist`}
                  onClick={() => updateWatchlist(route, false)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="research-note">Save a destination to keep it here.</p>
        )}
      </details>
      {trade && (
        <FollowTradeSheet
          source={token}
          destination={trade.destination}
          modeledRoute={trade.modeledRoute}
          onWatch={() => updateWatchlist(trade.watchRoute, true)}
          onClose={() => setTrade(null)}
        />
      )}
    </section>
  );
}

const views = [
  { label: 'Inflow', scope: 'Share of example attributable inflow' },
  {
    label: 'Outflow',
    scope:
      'Share of example sale proceeds, including retained and unresolved amounts',
  },
  {
    label: 'Later buys',
    scope:
      'Where sellers traded next in the example. Share of later purchase activity',
  },
] as const;

function MigrationReadBlock({
  title,
  description,
  block,
  eventTime,
}: {
  title: string;
  description: string;
  block: ReturnType<typeof computeMigrationInsights>['inflow'];
  eventTime: number;
}) {
  const id = useId();
  const formatHour = (hour: number) =>
    flowTime.format(eventTime + hour * 3_600_000);
  return (
    <div className="migration-read-block">
      <div className="migration-read-block-heading">
        <h3 id={id}>{title}</h3>
        <strong>{block.total > 0 ? money.format(block.total) : '—'}</strong>
      </div>
      <p className="research-note">{description}</p>
      {block.routes.length ? (
        <>
          <table className="analytics-table" aria-labelledby={id}>
            <thead>
              <tr>
                <th scope="col">Route</th>
                <th scope="col">Amount</th>
                <th scope="col">Share</th>
                <th scope="col">Time UTC</th>
              </tr>
            </thead>
            <tbody>
              {block.routes.map(
                ({
                  id: routeId,
                  label,
                  amount,
                  share,
                  firstHour,
                  lastHour,
                }) => (
                  <tr key={routeId}>
                    <th scope="row">{label}</th>
                    <td>{money.format(amount)}</td>
                    <td
                      data-share-of={
                        block.shareStatus === 'complete' ? id : undefined
                      }
                    >
                      {share === null ? '—' : percent.format(share)}
                    </td>
                    <td>
                      {firstHour === null ? '—' : formatHour(firstHour)}
                      {firstHour !== null &&
                      lastHour !== null &&
                      firstHour !== lastHour
                        ? ` – ${formatHour(lastHour)}`
                        : ''}
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
          {block.shareStatus !== 'complete' && (
            <p className="research-note">
              {block.shareStatus === 'partial'
                ? 'The listed rows cover part of the reported total.'
                : 'Shares are unavailable for this allocation.'}
            </p>
          )}
        </>
      ) : (
        <p className="research-note">No capital entries for this window.</p>
      )}
    </div>
  );
}

export function MigrationEvidence({
  data,
  snapshot,
  token,
  tokenRef,
}: {
  data: Migration;
  snapshot: number;
  token: Token;
  tokenRef: string;
}) {
  const [view, setView] = useState(0);
  const id = useId();
  const date = snapshots[snapshot];
  const sorted = (flows: Flow[]) =>
    flows.toSorted((a, b) => b.amount - a.amount);
  const outflow = sorted(
    data.destinations.filter(({ evidence }) => evidence === 'capital'),
  );
  const rows = [
    sorted(data.origins.filter(({ evidence }) => evidence === 'capital')),
    outflow,
    sorted(
      data.destinations.filter(({ evidence }) => evidence === 'community'),
    ),
  ][view];
  const shares = roundedShares(rows.map(({ amount }) => amount));
  const insights = computeMigrationInsights(data);

  return (
    <>
      <section className="research-panel" aria-labelledby={`${id}-title`}>
        <div className="research-heading">
          <span className="panel-icon">
            <GitBranch size={18} aria-hidden="true" />
          </span>
          <div>
            <h2 id={`${id}-title`}>Migration evidence</h2>
            <p>Route amounts and attribution</p>
          </div>
        </div>
        <p className="research-note">
          Transaction-linked routes are unavailable for {token.symbol}. Use the
          example ledger to explore how NecFlow would present them.
        </p>
        <WorkspaceLink
          view="community-intelligence"
          token={tokenRef}
          className="text-link"
        >
          View reported trading activity{' '}
          <ArrowRight size={15} aria-hidden="true" />
        </WorkspaceLink>
        <div className="evidence-ledger">
          <div className="evidence-ledger-bar">
            <DemoBadge detail={date.label} />
            <div
              className="flow-filters"
              role="group"
              aria-label="Migration evidence view"
            >
              {views.map(({ label }, index) => (
                <button
                  type="button"
                  key={label}
                  aria-pressed={view === index}
                  onClick={() => setView(index)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <p className="research-note">{views[view].scope}. Times are UTC.</p>
          {rows.length ? (
            <table className="analytics-table">
              <caption className="sr-only">
                Demo data for {views[view].label.toLowerCase()}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Route</th>
                  <th scope="col">Amount</th>
                  <th scope="col">Share</th>
                  <th scope="col">Time</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ from, to, amount, hour }, index) => {
                  const endpoint = view === 0 ? from : to;
                  return (
                    <tr key={`${from.id}:${to.id}:${hour}`}>
                      <th scope="row" title={`${from.label} to ${to.label}`}>
                        {view === 0
                          ? `${endpoint.label} → ${token.symbol}`
                          : `${token.symbol} → ${endpoint.label}`}
                      </th>
                      <td>{money.format(amount)}</td>
                      <td data-share-of="example-ledger">
                        {percent.format(shares[index])}
                      </td>
                      <td>{flowTime.format(date.day + hour * 3_600_000)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p className="research-note">No routes in this example window.</p>
          )}
        </div>
      </section>
      <section
        className="research-panel migration-read"
        aria-labelledby={`${id}-read`}
      >
        <div className="research-heading">
          <div>
            <h2 id={`${id}-read`}>What this means</h2>
            <p>Capital allocation and later activity</p>
          </div>
          <DemoBadge detail={date.label} />
        </div>
        <div className="migration-read-grid">
          <MigrationReadBlock
            title="Inflow"
            description="Sources ranked by share of attributable inflow."
            block={insights.inflow}
            eventTime={date.day}
          />
          <MigrationReadBlock
            title="Outflow"
            description="Share of sale proceeds, including retained and unresolved amounts."
            block={insights.outflow}
            eventTime={date.day}
          />
        </div>
        <div className="migration-read-grid migration-read-cards">
          {insights.cards.map((card) => (
            <InsightCard key={card.title} {...card} evidence="Inferred" demo />
          ))}
        </div>
      </section>
      <FollowFlows token={token} outflow={outflow} exampleDate={date.label} />
    </>
  );
}
