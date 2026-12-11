'use client';

import { ArrowRight, Bookmark, GitBranch } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { readLocalData, watchlistData, writeLocalData, type WatchRoute } from '../lib/local-data';
import { coverageText, traceTradeLimit, type MigrationTrace, type TraceAsset } from '../lib/trace-types';
import { FollowTradeSheet } from './follow-trade-sheet';
import { WatchSheet } from './watch-sheet';
import { describeLaterPurchases, describeTrace, destinationToken, flowTime, groupedRoutes, laterPurchases, money, percent, phaseLabel, rankRoutes, reviewRoutes } from './migration-data';
import { TokenIcon, type Token } from './tokens';
import { WorkspaceLink } from './workspace-link';

export type EvidenceLoad<T> = { data?: T; error?: string; loading: boolean; retry: () => void };

export function EvidenceState({ loading, loadingText, reason, retry }: { loading?: boolean; loadingText?: string; reason?: string; retry?: () => void }) {
  return <div className="research-note" role="status">
    {loading ? loadingText ?? 'Loading evidence…' : reason ?? 'No matching records were returned.'}
    {!loading && retry && <button className="subtle-button" type="button" onClick={retry}>Try again</button>}
  </div>;
}

export function Coverage({ trace, side }: { trace: MigrationTrace; side: 'buy' | 'sell' }) {
  return <p className="research-note">{coverageText(trace, side)}{trace.pool && ` Pool: ${trace.pool.name}.`}</p>;
}

export function SampleWindow({ trace }: { trace: MigrationTrace }) {
  if (trace.window === '30d' && trace.sample) return <p className="research-note">
    Trades of at least {money.format(trace.sample.minUsd)} across all Solana pools, sampled in {trace.sample.slices} equal slices
    from {flowTime.format(trace.sample.since)} to {flowTime.format(trace.asOf)} UTC. Wallets are picked from every slice, newest first.
    {trace.span && ` Sampled trades span ${flowTime.format(trace.span.first)} to ${flowTime.format(trace.span.last)} UTC.`}</p>;
  return <p className="research-note">Up to {traceTradeLimit} recent trades from this pool within the past {trace.windowHours} hours.
    {trace.span && ` This sample spans ${flowTime.format(trace.span.first)} to ${flowTime.format(trace.span.last)} UTC.`}</p>;
}

function AssetLabel({ asset }: { asset: TraceAsset }) {
  return asset.sourceUrl ? <a href={asset.sourceUrl} target="_blank" rel="noreferrer">{asset.label} · labelled list</a>
    : <span title={asset.name ?? asset.mint}>{asset.label}</span>;
}

export function LaterBuyRows({ trace, symbol }: { trace: MigrationTrace; symbol: string }) {
  if (!trace.laterBuys.length) return <EvidenceState reason={trace.reason ?? describeLaterPurchases(trace, symbol)} />;
  const { rows, paths } = laterPurchases(trace);
  return <>
    <p className="migration-narrative">{describeLaterPurchases(trace, symbol)}</p>
    <p className="research-note">These are each seller's first later buy, {trace.followUp ? `followed for up to ${trace.followUp.days} days after the sale` : `within ${trace.historyHours} hours of the sale`}. One address may represent several people, and the same asset can come from an existing balance.</p>
    <details className="analytics-details">
      <summary>See later buys by token and payment asset</summary>
      <table className="analytics-table">
        <caption className="sr-only">Share of the first later buys found</caption>
        <thead><tr><th scope="col">Token</th><th scope="col">Share of later buyers</th><th scope="col">Priced purchases</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.asset.id}>
          <th scope="row"><AssetLabel asset={row.asset} /></th>
          <td>{percent.format(row.share)} ({row.count})</td>
          <td>{row.priced ? `${money.format(row.usd)} (${row.priced}/${row.count})` : 'Unavailable'}</td>
        </tr>)}</tbody>
      </table>
      <ul className="migration-share-list" aria-label="Routes between payment and purchase">
        {paths.map(row => <li key={row.paidWith.id + ':' + row.asset.id}>
          <span><AssetLabel asset={row.paidWith} /> → <AssetLabel asset={row.asset} />
            {row.matched > 0 && <small>{row.matched} used the same asset as the earlier payout</small>}
          </span>
          <strong>{percent.format(row.share)}</strong>
        </li>)}
      </ul>
    </details>
  </>;
}

function FlowTable({ review, side, children }: { review: ReturnType<typeof reviewRoutes>; side: 'buy' | 'sell'; children?: ReactNode }) {
  if (!review.rows.length) return <EvidenceState reason="The sample returned no routes for this side." />;
  return <table className="analytics-table">
    <caption className="sr-only">{children}</caption>
    <thead><tr><th scope="col">Route and evidence</th><th scope="col">Trade value</th><th scope="col">Share reviewed</th></tr></thead>
    <tbody>{review.rows.map(row => <tr key={`${row.phase}:${row.asset.id}`}>
      <th scope="row"><AssetLabel asset={row.asset} /><br /><small>{phaseLabel(row.phase, side)}</small></th>
      <td>{money.format(row.displayedUsd)}</td><td>{percent.format(row.share)}</td>
    </tr>)}</tbody>
  </table>;
}

function FollowFlows({ token, trace, state }: { token: Token; trace?: MigrationTrace; state: EvidenceLoad<MigrationTrace> }) {
  const [routes, setRoutes] = useState<WatchRoute[]>([]);
  const [message, setMessage] = useState('');
  const [trade, setTrade] = useState<{ destination: Token; watch: WatchRoute }>();
  const [watching, setWatching] = useState<{ destination: Token; watch: WatchRoute }>();
  const destinations = rankRoutes(trace?.destinations ?? []).flatMap(row => {
    const destination = destinationToken(row.asset);
    return destination && destination.id !== token.id ? [{ destination, usd: row.usd }] : [];
  }).slice(0, 3);
  useEffect(() => {
    const refresh = () => setRoutes(readLocalData(watchlistData) ?? []);
    refresh();
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);

  function watch(route: WatchRoute, keep?: boolean) {
    const current = readLocalData(watchlistData) ?? [];
    const matches = (item: WatchRoute) => item.from === route.from && item.to === route.to;
    const saved = current.some(matches);
    const add = keep ?? !saved;
    if (add === saved) return true;
    const next = add ? [...current, { ...route, savedAt: new Date().toISOString() }] : current.filter(item => !matches(item));
    if (!writeLocalData(watchlistData, next)) { setMessage('This browser could not save the watchlist.'); return false; }
    setRoutes(next);
    setMessage(`${route.toSymbol} ${add ? 'saved to' : 'removed from'} the watchlist.`);
    return true;
  }

  return <section className="research-panel">
    <div className="research-heading"><span className="panel-icon"><Bookmark size={18} aria-hidden="true" /></span>
      <div><h2>Follow the flow</h2><p>Token payouts from the reviewed sells</p></div>
    </div>
    {destinations.length && trace ? <ul className="flow-destinations">{destinations.map(({ destination, usd }) => {
      const share = usd / trace.sells.matchedUsd;
      const route: WatchRoute = { from: token.id, fromSymbol: token.symbol, to: destination.id, toSymbol: destination.symbol };
      const saved = routes.some(item => item.from === route.from && item.to === route.to);
      return <li key={destination.id}>
        <WorkspaceLink className="flow-destination" view="migration-timeline" token={destination.id}>
          <TokenIcon token={destination} /><strong>{destination.symbol}</strong><span>{percent.format(share)}</span>
        </WorkspaceLink>
        <meter aria-label={`${destination.symbol} share of reviewed sell volume`} min={0} max={1} value={Math.min(1, share)} />
        <div className="follow-actions">
          <button className="follow-primary" type="button" aria-haspopup="dialog" onClick={() => setTrade({ destination, watch: route })}>Follow to {destination.symbol}</button>
          <button className="subtle-button" type="button" aria-haspopup="dialog" onClick={() => setWatching({ destination, watch: route })}>{saved ? 'Watching' : 'Watch destination'}</button>
        </div>
      </li>;
    })}</ul> : <EvidenceState loading={state.loading} reason={state.error ?? trace?.reason ?? 'The matched sells returned no named token destination to follow.'} />}
    <p className="research-note">Watch on your phone with NecTrader for alerts, or in this browser. Trade quotes use Jupiter’s live market.</p>
    <p className="sr-only" role="status">{message}</p>
    <details className="analytics-details"><summary>Watchlist ({routes.length})</summary>
      {routes.length ? <ul className="watch-routes">{routes.map(route => <li key={`${route.from}:${route.to}`}>
        <WorkspaceLink className="analytics-link" view="migration-timeline" token={route.to}>{route.fromSymbol} <ArrowRight size={13} aria-hidden="true" /> {route.toSymbol}</WorkspaceLink>
        <span>{route.savedAt ? `Saved ${flowTime.format(new Date(route.savedAt))} UTC` : 'Saved watchlist entry'}</span>
        <button className="subtle-button" type="button" aria-label={`Remove ${route.toSymbol} from watchlist`} onClick={() => watch(route, false)}>Remove</button>
      </li>)}</ul> : <p className="research-note">Save a destination to keep it here.</p>}
    </details>
    {watching && <WatchSheet source={token} destination={watching.destination}
      saved={routes.some(item => item.from === watching.watch.from && item.to === watching.watch.to)}
      onWatchHere={() => watch(watching.watch, true)} onClose={() => setWatching(undefined)} />}
    {trade && <FollowTradeSheet source={token} destination={trade.destination} onWatch={() => watch(trade.watch, true)} onClose={() => setTrade(undefined)} />}
  </section>;
}

export function MigrationEvidence({ token, state }: { token: Token; state: EvidenceLoad<MigrationTrace> }) {
  const [view, setView] = useState<'Inflow' | 'Outflow' | 'Later buys'>('Inflow');
  const trace = state.data;
  const buy = view === 'Inflow';
  const routes = (buy ? trace?.origins : trace?.destinations) ?? [];
  const review = reviewRoutes(routes);
  const leadingSource = groupedRoutes(trace?.origins ?? [])[0];
  const leadingDestination = groupedRoutes(trace?.destinations ?? [])[0];
  const reason = state.error ?? trace?.reason ?? 'This token has no Solana mint address for tracing.';
  return <>
    <section className="research-panel">
      <div className="research-heading"><span className="panel-icon"><GitBranch size={18} aria-hidden="true" /></span>
        <div><h2>Migration evidence</h2><p>What buyers used, what sellers received, and where they traded next</p></div>
      </div>
      <div className="evidence-ledger">
        <div className="evidence-ledger-bar"><div className="flow-filters" role="group" aria-label="Migration evidence view">
          {(['Inflow', 'Outflow', 'Later buys'] as const).map(label => <button type="button" key={label} aria-pressed={view === label} onClick={() => setView(label)}>{label}</button>)}
        </div></div>
        {trace && view === 'Later buys' ? <LaterBuyRows trace={trace} symbol={token.symbol} /> : trace && review.rows.length ? <>
          <p className="migration-narrative">{describeTrace(trace, buy ? 'buy' : 'sell', token.symbol)}</p>
          <ul className="migration-share-list" aria-label={`Shares of reviewed ${buy ? 'buy' : 'sell'} value`}>
            {groupedRoutes(routes).map(row => <li key={row.group}><span>{row.label}</span><strong>{percent.format(row.share)}</strong></li>)}
          </ul>
          <details className="analytics-details">
            <summary>See individual routes and amounts</summary>
            <FlowTable review={review} side={buy ? 'buy' : 'sell'}>{view} evidence</FlowTable>
          </details>
        </> : <EvidenceState loading={state.loading} reason={state.error ?? trace?.reason ?? (trace ? 'No matched routes were found for this side.' : reason)} retry={state.error ? state.retry : undefined} />}
      </div>
    </section>
    <section className="research-panel migration-read">
      <div className="research-heading"><div><h2>What this means</h2><p>How the pool sample and wallet review fit together</p></div>
      </div>
      {leadingSource && leadingDestination && <p className="migration-narrative">
        {leadingSource.group === leadingDestination.group
          ? `${leadingSource.label} led the reviewed buy and sell sides by value. The records cover separate trades on each side.`
          : `${leadingSource.label} led the reviewed buy side. Sell value was most concentrated in ${leadingDestination.label.toLowerCase()}.`}
      </p>}
      {trace?.pool ? <div className="migration-read-grid">
        {(['buy', 'sell'] as const).map(side => {
          const sample = side === 'buy' ? trace.buys : trace.sells;
          const reviewed = reviewRoutes(side === 'buy' ? trace.origins : trace.destinations);
          const sampleUsd = Math.round(sample.sampleUsd * 100) / 100;
          return <div className="migration-read-block" key={side}>
            <h3>{side === 'buy' ? 'Inflow review' : 'Outflow review'}</h3>
            {sample.matched ? <>
              <details className="analytics-details">
                <summary>How the dollar amounts add up</summary>
                <dl className="community-metrics-values">
                <div><dt>Pool sample ({sample.trades} {sample.trades === 1 ? 'trade' : 'trades'})</dt><dd>{money.format(sampleUsd)}</dd></div>
                <div><dt>Outside the review</dt><dd>{money.format(Math.max(0, sampleUsd - reviewed.totalUsd))}</dd></div>
                <div><dt><strong>Reviewed ({sample.matched} {sample.matched === 1 ? 'trade' : 'trades'})</strong></dt><dd>{money.format(reviewed.totalUsd)}</dd></div>
                {reviewed.phases.map(row => <div key={row.phase}>
                  <dt>{phaseLabel(row.phase, side)}</dt><dd>{money.format(row.usd)} · {percent.format(row.share)}</dd>
                </div>)}
                </dl>
              </details>
            </> : <EvidenceState reason={describeTrace(trace, side)} />}
          </div>;
        })}
      </div> : <EvidenceState loading={state.loading} reason={reason} />}
      {trace?.pool && <>
        {trace.laterBuys.length > 0 && <p className="migration-narrative">{describeLaterPurchases(trace, token.symbol)}</p>}
        <p className="research-note">The chart separates assets used at the pool from activity linked before or afterward. These shares describe the sampled trades.</p>
        <SampleWindow trace={trace} />
        {trace.limitReason && <p className="research-note">{trace.limitReason}</p>}
      </>}
    </section>
    <FollowFlows token={token} trace={trace} state={state} />
  </>;
}
