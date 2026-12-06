'use client';

import { ArrowRight, Bookmark, GitBranch } from 'lucide-react';
import { useId, useState, useSyncExternalStore } from 'react';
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
import { TokenIcon, type Token } from './tokens';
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
  const total = totalAmount(outflow);
  const destinations = outflow.filter(({ to }) => to.token).slice(0, 3);

  function toggle(route: WatchRoute) {
    const current = readRoutes(getWatchSnapshot());
    const matches = (item: WatchRoute) =>
      item.from === route.from && item.to === route.to;
    const saved = current.some(matches);
    const next = saved
      ? current.filter((item) => !matches(item))
      : [...current, route];
    try {
      localStorage.setItem(watchKey, JSON.stringify(next));
      window.dispatchEvent(new Event(watchEvent));
      setMessage(
        saved
          ? `${route.toSymbol} route removed.`
          : `${route.toSymbol} route saved to this browser.`,
      );
    } catch {
      setMessage('This browser could not save the watchlist.');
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
          <p>Example destinations · share of simulated sale proceeds</p>
        </div>
      </div>
      {destinations.length ? (
        <ul className="flow-destinations">
          {destinations.map(({ to, amount }) => {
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
                <button
                  className="subtle-button"
                  type="button"
                  aria-label={`Watch ${destination.symbol} destination`}
                  aria-pressed={saved}
                  onClick={() => toggle(route)}
                >
                  {saved ? 'Watching' : 'Watch destination'}
                </button>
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
                <span>Example route · {route.exampleDate}</span>
                <button
                  type="button"
                  className="subtle-button"
                  aria-label={`Remove ${route.fromSymbol} to ${route.toSymbol} from watchlist`}
                  onClick={() => toggle(route)}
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
  const leading = outflow[0]?.to;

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
            <span className="data-badge">Example · {date.label}</span>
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
                Example {views[view].label.toLowerCase()}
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
      <section className="research-panel" aria-labelledby={`${id}-read`}>
        <div className="research-heading">
          <div>
            <h2 id={`${id}-read`}>What this means</h2>
            <p>Example interpretation · {date.label}</p>
          </div>
        </div>
        <dl className="analysis-read">
          <div>
            <dt>Observation</dt>
            <dd>
              {leading?.token
                ? `${leading.label} is the largest destination in the example outflow.`
                : `${leading?.label ?? 'An unclassified route'} is the largest part of the example outflow.`}
            </dd>
          </div>
          <div>
            <dt>Possible interpretation</dt>
            <dd>
              {leading?.group === 'stablecoins'
                ? 'A rotation into stablecoins could indicate lower exposure to volatile tokens.'
                : leading?.group === 'retained'
                  ? 'A large retained balance could indicate that sellers are waiting to redeploy.'
                  : leading?.group === 'unresolved'
                    ? 'Unresolved proceeds leave the destination of the rotation uncertain.'
                    : `Activity in ${leading?.label ?? 'a destination token'} could indicate traders rotating into another asset.`}
            </dd>
          </div>
          <div>
            <dt>What would change this view</dt>
            <dd>
              Linked swaps across repeated windows would strengthen the read.
              Transfers to venues and unresolved proceeds lower coverage.
            </dd>
          </div>
        </dl>
      </section>
      <FollowFlows token={token} outflow={outflow} exampleDate={date.label} />
    </>
  );
}
