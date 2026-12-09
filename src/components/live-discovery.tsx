'use client';

import {
  Activity,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Compass,
  Radar,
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
  type RadarPage,
} from '../lib/market-types';
import type { MigrationTrace } from '../lib/trace-types';
import { DataStatus } from './market-analysis';
import { DataCredit } from './data-credit';
import { destinationToken, percent, rankRoutes } from './migration-data';
import { Coverage, EvidenceState, TraceCredit } from './migration-evidence';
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

const radarSorts = [
  { value: 'trend', label: 'Trending' },
  { value: 'volume', label: 'Volume on this page' },
  { value: 'new', label: 'Newest on this page' },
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
  const [sort, setSort] = useState('cap');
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
          <p>CoinGecko USD markets</p>
        </div>
        {!state.loading && <EvidenceTag status={data?.rows.length ? 'Observed' : 'Unavailable'} />}
      </div>
      <DataCredit />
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
                      view="migration-index"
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
  const destinations = rankRoutes(trace?.destinations ?? []).filter(({ asset }) => asset.group !== 'retained' && asset.group !== 'unresolved').slice(0, 3);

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
        <p>CoinGecko USD market caps from {formatPeakDate(token.historyStart)} through {formatPeakDate(token.historyEnd)}.</p>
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
          <EvidenceTag status="Derived" />
        </div>
        <p>
          Market cap estimates the value of circulating tokens. This decline shows how much that estimate fell.
          Finding the cause would require evidence about trading, liquidity, and changes in supply.
        </p>
      </div>
      <div className="graveyard-drawer-section">
        <div className="graveyard-drawer-evidence-heading">
          <h3>Where the community went</h3>
          {destinations.length > 0 && <EvidenceTag status="Derived" />}
        </div>
        <p><EvidenceTag status="Unavailable" /> Historical wallet destinations at the recorded peak require trade and wallet coverage from that period.</p>
        {trace?.pool && <Coverage trace={trace} side="sell" />}
        {trace?.pool && <TraceCredit trace={trace} />}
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
        view="migration-index"
        token={token.id}
        className="subtle-button graveyard-open-analysis"
      >
        Open analysis <ArrowUpRight size={16} aria-hidden="true" />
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
        {!state.loading && <EvidenceTag status={data?.rows.length ? 'Derived' : 'Unavailable'} />}
      </div>
      <DataCredit />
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
          {data.warning ?? 'Checking more CoinGecko histories for this page.'}
          {data.warning && !data.retryAfter && (
            <> <button className="subtle-button" type="button" onClick={state.retry}>Retry histories</button></>
          )}
        </p>
      )}
      <p className="research-note">
        CoinGecko supplies the USD market caps. Open a record to see the period its history covers.
      </p>
      {selection && (
        <GraveyardDrawer token={selection} onClose={() => setSelection(null)} />
      )}
    </section>
  );
}

export function MigrationRadar() {
  const [page, setPage] = useState(1);
  const [order, setOrder] = useState('trend');
  const state = useMarket<RadarPage>({ op: 'radar-page', page: String(page) });
  const cards = [...(state.data?.rows ?? [])];
  if (order === 'volume')
    cards.sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1));
  if (order === 'new')
    cards.sort((a, b) => (b.created ?? '').localeCompare(a.created ?? ''));

  return (
    <>
      <div className="radar-context research-panel">
        <span className="panel-icon">
          <Radar size={21} />
        </span>
        <div>
          <h2>Solana pool activity</h2>
          <p>
            Trending pools from GeckoTerminal. Trading and liquidity can surface
            destinations to investigate. They do not identify migrating capital,
            whales, or the source of incoming funds.
          </p>
        </div>
        <span className="data-badge">
          <span className="status-dot" /> {state.loading ? 'Loading' : cards.length ? 'Observed' : 'Unavailable'}
        </span>
      </div>
      <section className="research-panel radar-panel">
        <div className="research-heading">
          <span className="panel-icon">
            <Activity size={19} />
          </span>
          <div>
            <h2>Trending destinations</h2>
            <p>Rankings from GeckoTerminal · 24h trading window</p>
          </div>
          <WorkspaceSelect label="Sort trending pools" prefix="Sort" value={order} choices={radarSorts} onChange={setOrder} />
        </div>
        <DataCredit onchain />
        {!state.loading && <EvidenceTag status={cards.length ? 'Observed' : 'Unavailable'} />}
        {state.loading || state.error ? (
          <DataStatus {...state} />
        ) : cards.length ? (
          <div className="pool-grid">
            {cards.map((pool) => (
              <WorkspaceLink
                key={pool.id}
                className="pool-card"
                prefetch={false}
                view="migration-index"
                token={pool.token.id}
              >
                <div className="pool-title">
                  <TokenIcon token={pool.token} />
                  <div>
                    <strong>{pool.name}</strong>
                    <small>{pool.dex}</small>
                  </div>
                  <ArrowUpRight size={17} />
                </div>
                <dl>
                  <div>
                    <dt>24h volume</dt>
                    <dd>{usd(pool.volume, true)}</dd>
                  </div>
                  <div>
                    <dt>Current liquidity</dt>
                    <dd>{usd(pool.liquidity, true)}</dd>
                  </div>
                  <div>
                    <dt>24h move</dt>
                    <dd
                      className="market-change"
                      data-negative={(pool.change ?? 0) < 0}
                    >
                      {changePercent(pool.change)}
                    </dd>
                  </div>
                </dl>
                <small>
                  {pool.buys === null || pool.sells === null
                    ? 'Trade counts unavailable'
                    : `${number.format(pool.buys)} buys · ${number.format(pool.sells)} sells`}{' '}
                  {pool.created && !Number.isNaN(Date.parse(pool.created))
                    ? `· Pool since ${shortDate.format(new Date(pool.created))}`
                    : ''}
                </small>
              </WorkspaceLink>
            ))}
          </div>
        ) : (
          <DataStatus empty="GeckoTerminal has no trending pools on this page." />
        )}
        {state.data && (
          <div className="workbench-footer">
            <span>Observed pool activity</span>
            <Pager page={state.data.page} hasNext={state.data.hasNext} setPage={setPage} />
          </div>
        )}
      </section>
    </>
  );
}
