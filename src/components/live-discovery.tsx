'use client';

import {
  Activity,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Compass,
  Flame,
  Search,
  TrendingDown,
  X,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import {
  changePercent,
  graveyardCapLimits,
  graveyardPeakCap,
  graveyardScanDelay,
  number,
  usd,
  type DirectoryPage,
  type GraveyardAsset,
  type GraveyardPage,
  type MigrationRadarData,
  type PoolSignal,
} from '../lib/market-types';
import type { MigrationTrace } from '../lib/trace-types';
import { DataStatus } from './market-analysis';
import { destinationToken, percent, rankRoutes } from './migration-data';
import { Coverage, EvidenceState } from './migration-evidence';
import { HeatBar, heatLevel } from './migration-heat';
import { EvidenceTag } from './signals';
import { TokenSearch } from './token-search';
import { TokenIcon } from './tokens';
import { useMarket } from './use-market';
import { WorkspaceLink } from './workspace-link';
import { WorkspaceSelect } from './workspace-select';

const directoryKinds = [
  { value: 'meme', label: 'Meme tokens' },
  { value: 'utility', label: 'Utility & other tokens' },
  { value: 'all', label: 'All tokens' },
] as const;

const directorySorts = [
  { value: 'cap', label: 'Market cap' },
  { value: 'volume', label: '24h volume' },
  { value: 'change', label: '24h change on this page' },
] as const;

const graveyardLimits = graveyardCapLimits.map((value) => ({ value, label: `Below $${number.format(value)}` }));

function Pager({
  page,
  hasNext,
  setPage,
}: {
  page: number;
  hasNext: boolean;
  setPage: (value: number) => void;
}) {
  return (
    <nav className="pagination" aria-label="Results pagination">
      <button
        type="button"
        aria-label="Previous page"
        disabled={page <= 1}
        onClick={() => setPage(page - 1)}
      >
        <ChevronLeft size={16} />
      </button>
      <span>
        Page {page}
      </span>
      <button
        type="button"
        aria-label="Next page"
        disabled={!hasNext}
        onClick={() => setPage(page + 1)}
      >
        <ChevronRight size={16} />
      </button>
    </nav>
  );
}

export function TokenExplorer() {
  const [kind, setKind] = useState('meme');
  const [sort, setSort] = useState('volume');
  const [page, setPage] = useState(1);
  const state = useMarket<DirectoryPage>({
    op: 'directory',
    kind,
    sort,
    page: String(page),
  });
  const data = state.data;

  return (
    <section className="research-panel market-directory">
      <div className="research-heading">
        <span className="panel-icon">
          <Compass size={19} />
        </span>
        <div>
          <h2>Solana market directory</h2>
          <p>Live Solana token markets in USD, refreshed every 5 minutes</p>
        </div>
        {!state.loading && <EvidenceTag status={data?.rows.length ? 'Observed' : 'Unavailable'} />}
      </div>
      <div className="discovery-controls">
        <TokenSearch scope="discovery" />
        <WorkspaceSelect
          label="Filter market category"
          value={kind}
          choices={directoryKinds}
          onChange={(value) => { setKind(value); setPage(1); }}
        />
        <WorkspaceSelect
          label="Sort market directory"
          prefix="Sort"
          value={sort}
          choices={directorySorts}
          onChange={(value) => { setSort(value); setPage(1); }}
        />
      </div>
      {state.loading || state.error ? (
        <DataStatus {...state} />
      ) : data?.rows.length ? (
        <table className="catalog-table live-table">
            <thead>
              <tr>
                <th scope="col">Asset</th>
                <th scope="col">Price</th>
                <th scope="col">24h change</th>
                <th scope="col" className="catalog-optional">
                  Market cap
                </th>
                <th scope="col" className="catalog-optional">
                  24h volume
                </th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((token) => (
                <tr key={token.id}>
                  <th scope="row">
                    <WorkspaceLink
                      prefetch={false}
                      view="migration-timeline"
                      token={token.id}
                      className="catalog-row-link"
                    >
                      <TokenIcon token={token} />
                      <span>
                        <strong>{token.symbol}</strong>
                        <small>{token.name}{kind === 'all' && (token.meme ? ' · Meme' : ' · Utility & other')}</small>
                      </span>
                      <ArrowUpRight size={14} />
                    </WorkspaceLink>
                  </th>
                  <td>{usd(token.price)}</td>
                  <td>
                    <span
                      className="market-change"
                      data-negative={(token.change ?? 0) < 0}
                    >
                      {changePercent(token.change)}
                    </span>
                  </td>
                  <td className="catalog-optional">{usd(token.cap, true)}</td>
                  <td className="catalog-optional">
                    {usd(token.volume, true)}
                  </td>
                </tr>
              ))}
            </tbody>
        </table>
      ) : (
        <DataStatus empty="No listings match this filter on this page." />
      )}
      {data && (
        <div className="workbench-footer">
          <span>{number.format(data.rows.length)} on this page</span>
          <Pager page={data.page} hasNext={data.hasNext} setPage={setPage} />
        </div>
      )}
    </section>
  );
}

const shortDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

function formatPeakDate(peakDate: string | null) {
  return peakDate && Number.isFinite(Date.parse(peakDate))
    ? shortDate.format(new Date(peakDate))
    : 'Unavailable';
}

function GraveyardDrawer({
  token,
  onClose,
}: {
  token: GraveyardAsset;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const state = useMarket<MigrationTrace>(token.address ? { op: 'migration-evidence', token: token.address } : null);
  const trace = state.data;
  const destinations = rankRoutes((trace?.destinations ?? []).filter(route => route.phase !== 'retained' && route.asset.group !== 'unresolved')).slice(0, 3);

  useEffect(() => {
    const drawer = dialog.current;
    if (drawer && !drawer.open) drawer.showModal();
  }, []);

  return (
    <dialog
      className="graveyard-drawer"
      ref={dialog}
      aria-labelledby={title}
      onClose={onClose}
    >
      <header className="graveyard-drawer-heading">
        <TokenIcon token={token} />
        <div>
          <p>{token.symbol} · Graveyard</p>
          <h2 id={title}>{token.name}</h2>
        </div>
        <button
          className="icon-button"
          type="button"
          aria-label="Close Graveyard details"
          onClick={() => dialog.current?.close()}
        >
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      <div className="graveyard-drawer-section">
        <h3>What happened to its market cap</h3>
        <EvidenceTag status="Observed" />
        <p>{token.symbol} reached a recorded market cap of {usd(token.peakCap)} on {formatPeakDate(token.peakDate)}.</p>
        <p>Its latest reported cap is {usd(token.cap)}, {changePercent(-token.fromPeak).replace(/^\+/, '')} below that peak.</p>
        <p>Recorded market caps from {formatPeakDate(token.historyStart)} through {formatPeakDate(token.historyEnd)}.</p>
        <dl className="graveyard-drawer-metrics">
          <div>
            <dt>Peak market cap</dt>
            <dd>{usd(token.peakCap)}</dd>
          </div>
          <div>
            <dt>Peak date</dt>
            <dd>{formatPeakDate(token.peakDate)}</dd>
          </div>
          <div>
            <dt>From peak</dt>
            <dd className="graveyard-decline">
              {changePercent(token.fromPeak)}
            </dd>
          </div>
          <div>
            <dt>Current market cap</dt>
            <dd>{usd(token.cap)}</dd>
          </div>
        </dl>
      </div>
      <div className="graveyard-drawer-section">
        <div className="graveyard-drawer-evidence-heading">
          <h3>What the figures tell us</h3>
        </div>
        <p>
          Market cap estimates the value of circulating tokens. This decline shows how much that estimate fell.
          Finding the cause would require evidence about trading, liquidity, and changes in supply.
        </p>
      </div>
      <div className="graveyard-drawer-section">
        <div className="graveyard-drawer-evidence-heading">
          <h3>Where the community went</h3>
        </div>
        <p><EvidenceTag status="Unavailable" /> Historical wallet destinations at the recorded peak require trade and wallet coverage from that period.</p>
        {trace?.pool && <Coverage trace={trace} side="sell" />}
        {trace?.heat && <div className="graveyard-drawer-heat">
          <p><strong>Migration Heat {percent.format(trace.heat.score)}</strong> · {heatLevel(trace.heat.score)} rotation into other tokens among {trace.heat.sellers} recent sellers.</p>
          <HeatBar trace={trace} />
        </div>}
        {destinations.length && trace ? <>
          <p>These destinations come from recent pool trades. Tracing the historical market-cap decline requires historical trades and wallet histories.</p>
          <ul className="graveyard-drawer-destinations">{destinations.map(({ asset, usd }) => {
            const destination = destinationToken(asset);
            return <li key={asset.id}>{destination && <TokenIcon token={destination} />}<strong>{asset.label}</strong>
              <span>{percent.format(usd / trace.sells.matchedUsd)} of reviewed sell volume</span></li>;
          })}</ul>
        </> : <EvidenceState loading={state.loading} reason={state.error ?? trace?.reason ?? (token.address ? 'No named destination was established for recent sampled sells.' : 'No Solana mint address is available for tracing.')} retry={state.error ? state.retry : undefined} />}
      </div>
      <WorkspaceLink
        prefetch={false}
        view="migration-timeline"
        token={token.id}
        className="subtle-button graveyard-open-analysis"
      >
        Open migration flow <ArrowUpRight size={16} aria-hidden="true" />
      </WorkspaceLink>
    </dialog>
  );
}

export function Graveyard() {
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [cursors, setCursors] = useState<Record<number, string>>({});
  const [capLimit, setCapLimit] = useState<number>(graveyardCapLimits[0]);
  const [selection, setSelection] = useState<GraveyardAsset | null>(null);
  const state = useMarket<GraveyardPage>({
    op: 'graveyard',
    page: String(page),
    cap: String(capLimit),
    q: query,
    ...(cursors[page] ? { after: cursors[page] } : {}),
  }, graveyardScanDelay);
  const data = state.data;

  function resetPage() {
    setPage(1);
    setCursors({});
  }

  function selectPage(next: number) {
    const cursor = data?.nextCursor;
    if (next > page && cursor) {
      setCursors(current => ({ ...current, [next]: cursor }));
    }
    setPage(next);
  }

  return (
    <section className="research-panel market-directory graveyard-panel">
      <div className="research-heading">
        <span className="panel-icon">
          <TrendingDown size={19} aria-hidden="true" />
        </span>
        <div>
          <h2>Market cap collapses</h2>
          <p>
            Recorded peak market cap of at least {usd(graveyardPeakCap)}. Current market cap below {usd(capLimit)}.
            Sorted by current market cap, lowest first.
          </p>
        </div>
      </div>
      <form
        className="discovery-controls graveyard-controls"
        onSubmit={(event) => {
          event.preventDefault();
          resetPage();
          setQuery(draft.trim());
        }}
      >
        <label className="catalog-search">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            aria-label="Filter Graveyard tokens"
            placeholder="Name, symbol or mint address"
            value={draft}
            maxLength={100}
            onChange={(event) => {
              setDraft(event.target.value);
              if (!event.target.value) {
                resetPage();
                setQuery('');
              }
            }}
          />
        </label>
        <WorkspaceSelect
          label="Graveyard market cap limit"
          prefix="Current cap"
          value={capLimit}
          choices={graveyardLimits}
          onChange={(value) => { resetPage(); setCapLimit(value); }}
        />
        <button type="submit" className="subtle-button">
          Filter
        </button>
      </form>
      {state.loading || state.error ? (
        <DataStatus {...state} />
      ) : data?.rows.length ? (
        <table className="catalog-table live-table graveyard-table">
            <caption className="sr-only">
              Solana tokens ranked by current market cap, lowest first
            </caption>
            <thead>
              <tr>
                <th scope="col">Token</th>
                <th scope="col">Current cap</th>
                <th scope="col">Peak cap</th>
                <th scope="col" className="catalog-optional">From peak</th>
                <th scope="col" className="catalog-optional">
                  Peak date
                </th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((token) => (
                <tr key={token.id}>
                  <th scope="row">
                    <button
                      type="button"
                      className="catalog-row-link graveyard-row-trigger"
                      aria-haspopup="dialog"
                      onClick={() => setSelection(token)}
                    >
                      <TokenIcon token={token} />
                      <span>
                        <strong>{token.symbol}</strong>
                        <small>{token.name}</small>
                      </span>
                      <ChevronRight size={14} aria-hidden="true" />
                    </button>
                  </th>
                  <td>{usd(token.cap)}</td>
                  <td>{usd(token.peakCap)}</td>
                  <td className="catalog-optional graveyard-decline">
                    {changePercent(token.fromPeak)}
                  </td>
                  <td className="catalog-optional">
                    {formatPeakDate(token.peakDate)}
                  </td>
                </tr>
              ))}
            </tbody>
        </table>
      ) : (
        !data?.pending && <DataStatus empty="No tokens on this page met both market cap thresholds." />
      )}
      {data && (
        <div className="workbench-footer">
          <span>{number.format(data.rows.length)} {data.rows.length === 1 ? 'record' : 'records'}</span>
          <Pager page={data.page} hasNext={data.hasNext} setPage={selectPage} />
        </div>
      )}
      {data?.pending && (
        <p className="research-note" role="status">
          {data.warning ?? 'Checking more histories for this page.'}
          {data.warning && !data.retryAfter && (
            <> <button className="subtle-button" type="button" onClick={state.retry}>Retry histories</button></>
          )}
        </p>
      )}
      <p className="research-note">
        Open a record to see the dates its market cap history covers.
      </p>
      {selection && (
        <GraveyardDrawer token={selection} onClose={() => setSelection(null)} />
      )}
    </section>
  );
}

const age = (days: number | null) => days === null ? 'Age unknown' : days < 1 ? `${Math.max(1, Math.round(days * 24))}h old`
  : `${Math.floor(days)} day${Math.floor(days) === 1 ? '' : 's'} old`;

const radarStatus = {
  growing: 'Growing',
  cooling: 'Cooling',
  falling: 'Falling',
} as const;

/** Young, small tokens the sellers of Solana's biggest meme tokens moved into. Read live, nothing hard-coded. */
function GrowingCommunities() {
  const state = useMarket<MigrationRadarData>({ op: 'migration-radar' },
    data => data.sources.some(source => source.status === 'reading') ? 20_000 : 300_000);
  const data = state.data;
  const read = data?.sources.filter(source => source.status === 'read').length ?? 0;
  const reading = data ? read < data.sources.length : false;
  const left = data?.left;
  const leftOut = left && data ? [
    left.old && `${left.old} older than ${data.rules.maxAgeDays} days`,
    left.big && `${left.big} already above ${usd(data.rules.maxCap, true)}`,
    left.quiet && `${left.quiet} with almost no trading`,
    left.unknown && `${left.unknown} without a launch date`,
  ].filter(Boolean).join(', ') : '';

  return (
    <section className="research-panel radar-panel">
      <div className="research-heading">
        <span className="panel-icon">
          <Activity size={19} />
        </span>
        <div>
          <h2>Communities steadily growing</h2>
          <p>
            Sellers of the biggest Solana meme tokens, followed to the next token they bought. Only tokens under{' '}
            {data?.rules.maxAgeDays ?? 30} days old and under {usd(data?.rules.maxCap ?? 5_000_000, true)} market cap.
          </p>
        </div>
        {!state.loading && <EvidenceTag status={data?.rows.length ? 'Observed' : 'Unavailable'} />}
      </div>
      {data && data.sources.length > 0 && (
        <div className="radar-sources" aria-label="Big tokens being followed">
          <span className="radar-sources-label">
            {reading ? `Following ${read} of ${data.sources.length} big communities…` : `Following ${data.sources.length} big communities`}
          </span>
          {data.sources.map(source => (
            <WorkspaceLink key={source.mint} className="radar-source" data-reading={source.status === 'reading'}
              prefetch={false} view="migration-timeline" token={source.mint}
              title={source.status === 'reading' ? `Reading ${source.symbol} sellers` : `${number.format(source.moved)} of ${source.symbol}'s sellers bought another token`}>
              <TokenIcon token={{ id: source.mint, kind: 'tokens', name: source.name, symbol: source.symbol, address: source.mint, logo: source.logo }} />
              <span>{source.symbol}</span>
            </WorkspaceLink>
          ))}
        </div>
      )}
      {state.loading || state.error ? (
        <DataStatus {...state} />
      ) : data?.rows.length ? (
        <ol className="growing-list">
          {data.rows.map((row, index) => {
            const traders = (row.buyers ?? 0) + (row.sellers24 ?? 0);
            return (
              <li key={row.token.id}>
                <WorkspaceLink className="growing-row" prefetch={false} view="community-intelligence" token={row.token.id}>
                  <span className="trending-rank">{index + 1}</span>
                  <TokenIcon token={row.token} />
                  <span className="trending-name">
                    <strong>{row.token.symbol}<em data-status={row.status}>{radarStatus[row.status]}</em></strong>
                    <small>{row.token.name} · {age(row.ageDays)} · {usd(row.cap, true)} cap</small>
                  </span>
                  <span className="growing-from">
                    <strong>{number.format(row.sellers)} {row.sellers === 1 ? 'seller' : 'sellers'} moved in</strong>
                    <span className="growing-sources">
                      from{' '}
                      {row.from.slice(0, 3).map((from, at) => (
                        <span key={from.mint}>{at ? ', ' : ''}{from.symbol}{row.from.length > 1 || from.count > 1 ? ` (${number.format(from.count)})` : ''}</span>
                      ))}
                      {row.from.length > 3 ? ` +${row.from.length - 3} more` : ''}
                    </span>
                  </span>
                  <span className="trending-people">
                    {traders ? `${number.format(row.buyers ?? 0)} buyers · ${number.format(row.sellers24 ?? 0)} sellers` : '—'}
                  </span>
                  <span className="market-change trending-change" data-negative={(row.change ?? 0) < 0}>{changePercent(row.change)}</span>
                </WorkspaceLink>
              </li>
            );
          })}
        </ol>
      ) : reading ? (
        <p className="research-note" role="status">Following the sellers of each big token. The first results appear in about a minute.</p>
      ) : (
        <DataStatus empty="No young token picked up sellers from the big communities right now." />
      )}
      {data && (
        <p className="research-note inflow-footnote">
          Big communities: the most-traded Solana meme tokens above {usd(data.rules.minSourceCap, true)} market cap. For each one we
          follow wallets that sold it in the last 30 days to the next token they bought. Growing means more of today&apos;s
          traders bought than sold; falling means down 50% or more today. Buyers and sellers are unique wallets over 24 hours.
          {leftOut ? ` Left out: ${leftOut}.` : ''}
        </p>
      )}
    </section>
  );
}

const solMintAddress = 'So11111111111111111111111111111111111111112';
const usdcMintAddress = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

/** The same top 10 as NecTrader's "Trending on Solana now" row: CoinGecko's trending Solana pools, one row per token. */
function TrendingNow() {
  const state = useMarket<PoolSignal[]>({ op: 'radar' }, 180_000);
  const rows = (state.data ?? [])
    .filter(pool => pool.token.kind === 'tokens' && pool.token.address && pool.token.address !== solMintAddress && pool.token.address !== usdcMintAddress)
    .filter((pool, index, all) => all.findIndex(other => other.token.address === pool.token.address) === index)
    .slice(0, 10);
  const now = Date.now();
  return (
    <section className="research-panel radar-panel">
      <div className="research-heading">
        <span className="panel-icon">
          <Flame size={19} />
        </span>
        <div>
          <h2>Trending on Solana now</h2>
          <p>The top 10 on CoinGecko right now, the same list as NecTrader. Refreshed every few minutes.</p>
        </div>
        {!state.loading && <EvidenceTag status={rows.length ? 'Observed' : 'Unavailable'} />}
      </div>
      {state.loading || state.error ? <DataStatus {...state} /> : rows.length ? (
        <ol className="trending-list">
          {rows.map((pool, index) => {
            const created = pool.created ? Date.parse(pool.created) : NaN;
            const days = Number.isNaN(created) ? null : (now - created) / 86_400_000;
            const tag = days !== null && days < 3 ? 'New' : (pool.change ?? 0) > 100 ? 'Spiking' : null;
            return (
              <li key={pool.id}>
                <WorkspaceLink className="trending-row" prefetch={false} view="migration-timeline" token={pool.token.id}>
                  <span className="trending-rank">{index + 1}</span>
                  <TokenIcon token={pool.token} />
                  <span className="trending-name">
                    <strong>{pool.token.symbol}{tag && <em data-tag={tag}>{tag}</em>}</strong>
                    <small>{pool.token.name} · {age(days)}</small>
                  </span>
                  <span className="trending-people">
                    {pool.buys === null || pool.sells === null ? '—' : `${number.format(pool.buys)} buys · ${number.format(pool.sells)} sells`}
                  </span>
                  <span className="market-change trending-change" data-negative={(pool.change ?? 0) < 0}>{changePercent(pool.change)}</span>
                </WorkspaceLink>
              </li>
            );
          })}
        </ol>
      ) : <DataStatus empty="No trending Solana tokens are available right now." />}
    </section>
  );
}

export function MigrationRadar() {
  return (
    <>
      <GrowingCommunities />
      <TrendingNow />
    </>
  );
}
