'use client';

import { ArrowRight, Bookmark, GitBranch } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { readLocalData, watchlistData, writeLocalData, type WatchRoute } from '../lib/local-data';
import { coverageText, type MigrationTrace, type TraceAsset, type TraceRoute } from '../lib/trace-types';
import { FollowTradeSheet } from './follow-trade-sheet';
import { DataCredit } from './data-credit';
import { destinationToken, flowTime, money, percent, rankRoutes } from './migration-data';
import { EvidenceTag } from './signals';
import { TokenIcon, type Token } from './tokens';
import { WorkspaceLink } from './workspace-link';

export type EvidenceLoad<T> = { data?: T; error?: string; loading: boolean; retry: () => void };

export function EvidenceState({ loading, reason, retry }: { loading?: boolean; reason?: string; retry?: () => void }) {
  return <div className="research-note" role="status">
    {loading ? 'Loading on-chain evidence…' : <><EvidenceTag status="Unavailable" />{' '}{reason ?? 'No matching records were returned.'}</>}
    {!loading && retry && <button className="subtle-button" type="button" onClick={retry}>Try again</button>}
  </div>;
}

export function Coverage({ trace, side }: { trace: MigrationTrace; side: 'buy' | 'sell' }) {
  return <p className="research-note">{coverageText(trace, side)}{trace.pool && ` Pool: ${trace.pool.name}.`}</p>;
}

export function TraceCredit({ trace }: { trace?: MigrationTrace }) {
  return <p className="research-note"><DataCredit onchain />
    {trace?.historySources.includes('CoinGecko') && ' · CoinGecko wallet activity'}
    {trace?.historySources.includes('Helius') && ' · Helius supplements wallet history where CoinGecko coverage is missing.'}
  </p>;
}

function AssetLabel({ asset }: { asset: TraceAsset }) {
  return asset.sourceUrl ? <a href={asset.sourceUrl} target="_blank" rel="noreferrer">{asset.label} · labelled list</a>
    : <span title={asset.name ?? asset.mint}>{asset.label}</span>;
}

export function LaterBuyRows({ trace }: { trace: MigrationTrace }) {
  if (!trace.laterBuys.length) return <EvidenceState reason={trace.reason ?? 'The reviewed wallet histories returned no matching later purchase of a different token.'} />;
  const grouped = new Map<string, { asset: TraceAsset; count: number; amount: number; priced: number; usd: number }>();
  for (const row of trace.laterBuys) {
    const item = grouped.get(row.asset.id) ?? { asset: row.asset, count: 0, amount: 0, priced: 0, usd: 0 };
    item.count++;
    item.amount += row.amount;
    if (row.observedUsd !== null) { item.usd += row.observedUsd; item.priced++; }
    grouped.set(row.asset.id, item);
  }
  return <>
    <EvidenceTag status="Derived" />
    <p className="research-note">First later purchase found per matched seller, grouped by token. USD totals use priced GeckoTerminal purchases.</p>
    <table className="analytics-table">
      <caption className="sr-only">Later token purchases by matched sellers</caption>
      <thead><tr><th scope="col">Token</th><th scope="col">Tokens bought</th><th scope="col">Observed USD value</th><th scope="col">Buyers</th></tr></thead>
      <tbody>{[...grouped.values()].sort((a, b) => b.count - a.count || b.usd - a.usd).map(row => <tr key={row.asset.id}>
        <th scope="row"><AssetLabel asset={row.asset} /></th>
        <td>{new Intl.NumberFormat('en-US', { maximumSignificantDigits: 8 }).format(row.amount)}</td>
        <td>{row.priced ? `${money.format(row.usd)} (${row.priced}/${row.count} priced)` : 'Unavailable'}</td>
        <td>{row.count}</td>
      </tr>)}</tbody>
    </table>
  </>;
}

function FlowTable({ routes, total, children }: { routes: TraceRoute[]; total: number; children?: ReactNode }) {
  if (!routes.length) return <EvidenceState reason="No transaction-linked routes were returned for this side." />;
  return <table className="analytics-table">
    <caption className="sr-only">{children}</caption>
    <thead><tr><th scope="col">Route</th><th scope="col">Trade value</th><th scope="col">Share of matched volume</th></tr></thead>
    <tbody>{rankRoutes(routes).map(row => <tr key={row.asset.id}>
      <th scope="row"><AssetLabel asset={row.asset} /></th>
      <td>{money.format(row.usd)}</td><td>{total > 0 ? percent.format(row.usd / total) : 'Unavailable'}</td>
    </tr>)}</tbody>
  </table>;
}

export function describeTrace(trace: MigrationTrace, side: 'buy' | 'sell') {
  const funding = side === 'buy';
  const coverage = funding ? trace.buys : trace.sells;
  const routes = funding ? trace.origins : trace.destinations;
  const ranked = rankRoutes(routes);
  const leader = ranked.find(({ asset }) => asset.group !== 'unresolved' && asset.group !== 'retained');
  if (!coverage.matched) return trace.reason ?? `None of the sampled ${funding ? 'buyers' : 'sellers'} had a usable matching history.`;
  const unknown = ranked.find(({ asset }) => asset.group === 'unresolved')?.usd ?? 0;
  const explanation = leader ? `${leader.asset.label} was the largest named ${funding ? 'payment or funding route' : 'destination'}. ` +
    `It accounted for ${money.format(leader.usd)}, or ${percent.format(leader.usd / coverage.matchedUsd)} of matched value.` :
    `The matched trades did not establish a named ${funding ? 'funding source' : 'destination'}.`;
  return `${explanation}${unknown > 0 ? ` ${money.format(unknown)} remains unresolved.` : ''}`;
}

function FollowFlows({ token, trace, state }: { token: Token; trace?: MigrationTrace; state: EvidenceLoad<MigrationTrace> }) {
  const [routes, setRoutes] = useState<WatchRoute[]>([]);
  const [message, setMessage] = useState('');
  const [trade, setTrade] = useState<{ destination: Token; watch: WatchRoute }>();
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
      <div><h2>Follow the flow</h2><p>Token destinations from matched sells</p></div>
      {destinations.length > 0 && <EvidenceTag status="Derived" />}
    </div>
    {trace?.pool && <Coverage trace={trace} side="sell" />}
    {trace?.pool && <TraceCredit trace={trace} />}
    {destinations.length && trace ? <ul className="flow-destinations">{destinations.map(({ destination, usd }) => {
      const share = usd / trace.sells.matchedUsd;
      const route: WatchRoute = { from: token.id, fromSymbol: token.symbol, to: destination.id, toSymbol: destination.symbol };
      const saved = routes.some(item => item.from === route.from && item.to === route.to);
      return <li key={destination.id}>
        <WorkspaceLink className="flow-destination" view="migration-index" token={destination.id}>
          <TokenIcon token={destination} /><strong>{destination.symbol}</strong><span>{percent.format(share)}</span>
        </WorkspaceLink>
        <meter aria-label={`${destination.symbol} share of matched sell volume`} min={0} max={1} value={Math.min(1, share)} />
        <div className="follow-actions">
          <button className="follow-primary" type="button" aria-haspopup="dialog" onClick={() => setTrade({ destination, watch: route })}>Follow to {destination.symbol}</button>
          <button className="subtle-button" type="button" aria-pressed={saved} onClick={() => watch(route)}>{saved ? 'Watching' : 'Watch destination'}</button>
        </div>
      </li>;
    })}</ul> : <EvidenceState loading={state.loading} reason={state.error ?? trace?.reason ?? 'The matched sells returned no named token destination to follow.'} />}
    <p className="research-note">Watchlist entries are stored in this browser. Trade quotes use Jupiter’s live market.</p>
    <p className="sr-only" role="status">{message}</p>
    <details className="analytics-details"><summary>Watchlist ({routes.length})</summary>
      {routes.length ? <ul className="watch-routes">{routes.map(route => <li key={`${route.from}:${route.to}`}>
        <WorkspaceLink className="analytics-link" view="migration-index" token={route.to}>{route.fromSymbol} <ArrowRight size={13} aria-hidden="true" /> {route.toSymbol}</WorkspaceLink>
        <span>{route.savedAt ? `Saved ${flowTime.format(new Date(route.savedAt))} UTC` : 'Saved watchlist entry'}</span>
        <button className="subtle-button" type="button" aria-label={`Remove ${route.toSymbol} from watchlist`} onClick={() => watch(route, false)}>Remove</button>
      </li>)}</ul> : <p className="research-note">Save a destination to keep it here.</p>}
    </details>
    {trade && <FollowTradeSheet source={token} destination={trade.destination} onWatch={() => watch(trade.watch, true)} onClose={() => setTrade(undefined)} />}
  </section>;
}

export function MigrationEvidence({ token, state }: { token: Token; state: EvidenceLoad<MigrationTrace> }) {
  const [view, setView] = useState<'Inflow' | 'Outflow' | 'Later buys'>('Inflow');
  const trace = state.data;
  const buy = view === 'Inflow';
  const routes = buy ? trace?.origins : trace?.destinations;
  const reason = state.error ?? trace?.reason ?? 'This token has no Solana mint address for tracing.';
  return <>
    <section className="research-panel">
      <div className="research-heading"><span className="panel-icon"><GitBranch size={18} aria-hidden="true" /></span>
        <div><h2>Migration evidence</h2><p>GeckoTerminal pool trades matched to Helius wallet history</p></div>
      </div>
      <div className="evidence-ledger">
        <div className="evidence-ledger-bar"><div className="flow-filters" role="group" aria-label="Migration evidence view">
          {(['Inflow', 'Outflow', 'Later buys'] as const).map(label => <button type="button" key={label} aria-pressed={view === label} onClick={() => setView(label)}>{label}</button>)}
        </div></div>
        {trace?.pool && <><Coverage trace={trace} side={buy ? 'buy' : 'sell'} /><TraceCredit trace={trace} /></>}
        {trace?.limitReason && <p className="research-note">{trace.limitReason}</p>}
        {trace && view === 'Later buys' ? <LaterBuyRows trace={trace} /> : trace && routes?.length ? <>
          <EvidenceTag status="Derived" />
          <p className="research-note">{buy ? 'The pool supplies the payment asset. Wallet activity can identify earlier funding within two hours.' : 'Outflow combines first received assets and identifiable transfers in the two hours after the sale.'}</p>
          <FlowTable routes={routes} total={buy ? trace.buys.matchedUsd : trace.sells.matchedUsd}>{view} evidence</FlowTable>
        </> : <EvidenceState loading={state.loading} reason={state.error ?? trace?.reason ?? (trace ? 'No matched routes were found for this side.' : reason)} retry={state.error ? state.retry : undefined} />}
      </div>
    </section>
    <section className="research-panel migration-read">
      <div className="research-heading"><div><h2>What this means</h2><p>Concentration within the matched sample</p></div>
        {trace && (trace.buys.matched > 0 || trace.sells.matched > 0) && <EvidenceTag status="Derived" />}
      </div>
      {trace?.pool ? <div className="migration-read-grid">
        {(['buy', 'sell'] as const).map(side => <div className="migration-read-block" key={side}>
          <h3>{side === 'buy' ? 'Inflow concentration' : 'Outflow concentration'}</h3>
          <p>{side === 'buy' ? 'Inflow shows what buyers paid with and any earlier funding we could link.' : 'Outflow shows what sellers received and where we could trace it.'}</p>
          {(side === 'buy' ? trace.buys : trace.sells).matched ? <p>{describeTrace(trace, side)}</p> : <EvidenceState reason={describeTrace(trace, side)} />}
          <Coverage trace={trace} side={side} />
        </div>)}
      </div> : <EvidenceState loading={state.loading} reason={reason} />}
      {trace?.pool && <TraceCredit trace={trace} />}
    </section>
    <FollowFlows token={token} trace={trace} state={state} />
  </>;
}
