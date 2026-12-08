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
  number,
  usd,
  type DirectoryPage,
  type GraveyardAsset,
  type GraveyardPage,
  type PoolSignal,
} from '../lib/market-types';
import { DataStatus } from './market-analysis';
import { buildScenario, getMigration, snapshots } from './migration-data';
import { DemoBadge } from './signals';
import { TokenSearch } from './token-search';
import { illustrativeTokens, TokenIcon } from './tokens';
import { useMarket } from './use-market';
import { WorkspaceLink } from './workspace-link';

function Pager({
  page,
  last,
  setPage,
}: {
  page: number;
  last: number;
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
        {page} / {last}
      </span>
      <button
        type="button"
        aria-label="Next page"
        disabled={page >= last}
        onClick={() => setPage(page + 1)}
      >
        <ChevronRight size={16} />
      </button>
    </nav>
  );
}

export function TokenExplorer() {
  const [kind, setKind] = useState('all');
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
          <p>
            {data
              ? `${number.format(data.universe)} market listings · CoinGecko USD markets`
              : 'CoinGecko USD markets'}
          </p>
        </div>
      </div>
      <div className="discovery-controls">
        <TokenSearch scope="discovery" />
        <label className="catalog-sort">
          Category{' '}
          <select
            aria-label="Filter market category"
            value={kind}
            onChange={(event) => {
              setKind(event.target.value);
              setPage(1);
            }}
          >
            <option value="all">All assets</option>
            <option value="sol">Solana</option>
            <option value="tokens">Meme and utility tokens</option>
          </select>
        </label>
        <label className="catalog-sort">
          Sort{' '}
          <select
            aria-label="Sort market directory"
            value={sort}
            onChange={(event) => {
              setSort(event.target.value);
              setPage(1);
            }}
          >
            <option value="cap">Market cap</option>
            <option value="volume">24h volume</option>
            <option value="change">24h change</option>
          </select>
        </label>
      </div>
      {state.loading || state.error ? (
        <DataStatus {...state} />
      ) : data?.rows.length ? (
        <>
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
                      view="overview"
                      token={token.id}
                      className="catalog-row-link"
                    >
                      <TokenIcon token={token} />
                      <span>
                        <strong>{token.symbol}</strong>
                        <small>{token.name}</small>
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
          <div className="workbench-footer">
            <span>{number.format(data.total)} matching assets</span>
            <Pager page={data.page} last={data.pages} setPage={setPage} />
          </div>
        </>
      ) : (
        <DataStatus empty="No market listings match these filters." />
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
  const scenario = buildScenario(
    [token, ...illustrativeTokens.filter(({ id }) => id !== token.id)],
    snapshots.length - 1,
  );
  const destinations = getMigration(token, scenario)
    .destinations.filter(({ evidence }) => evidence === 'community')
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3);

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
        <div className="graveyard-drawer-demo-heading">
          <h3>What the figures tell us</h3>
        </div>
        <p>
          Market cap estimates the value of circulating tokens. This decline shows how much that estimate fell.
          Finding the cause would require evidence about trading, liquidity, and changes in supply.
        </p>
      </div>
      <div className="graveyard-drawer-section">
        <div className="graveyard-drawer-demo-heading">
          <h3>Where the community went</h3>
          <DemoBadge />
        </div>
        <p>Simulated follow-on activity from the Timeline scenario.</p>
        <ul className="graveyard-drawer-destinations">
          {destinations.map(({ to }) => (
            <li key={to.id}>
              {to.token && <TokenIcon token={to.token} />}
              <strong>{to.label}</strong>
              {to.token && <span>{to.token.name}</span>}
            </li>
          ))}
        </ul>
      </div>
      <WorkspaceLink
        prefetch={false}
        view="overview"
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
  const [capLimit, setCapLimit] = useState<number>(graveyardCapLimits[0]);
  const [selection, setSelection] = useState<GraveyardAsset | null>(null);
  const state = useMarket<GraveyardPage>({
    op: 'graveyard',
    page: String(page),
    cap: String(capLimit),
    q: query,
  });
  const data = state.data;

  return (
    <section className="research-panel market-directory graveyard-panel">
      <div className="research-heading">
        <span className="panel-icon">
          <TrendingDown size={19} aria-hidden="true" />
        </span>
        <div>
          <h2>From millions to thousands</h2>
          <p>
            Recorded peak market cap of at least {usd(graveyardPeakCap, true)}. Current market cap below {usd(capLimit, true)}.
          </p>
        </div>
      </div>
      <form
        className="discovery-controls graveyard-controls"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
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
                setPage(1);
                setQuery('');
              }
            }}
          />
        </label>
        <label className="catalog-sort">
          Current cap{' '}
          <select aria-label="Graveyard market cap limit" value={capLimit} onChange={(event) => {
            setPage(1);
            setCapLimit(Number(event.target.value));
          }}>
            {graveyardCapLimits.map((limit) => <option key={limit} value={limit}>Below {usd(limit, true)}</option>)}
          </select>
        </label>
        <button type="submit" className="subtle-button">
          Filter
        </button>
      </form>
      {state.loading || state.error ? (
        <DataStatus {...state} />
      ) : data?.rows.length ? (
        <>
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
                  <td>{usd(token.cap, true)}</td>
                  <td>{usd(token.peakCap, true)}</td>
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
          <div className="workbench-footer">
            <span>{number.format(data.total)} matching tokens</span>
            <Pager page={data.page} last={data.pages} setPage={setPage} />
          </div>
        </>
      ) : (
        <DataStatus empty="No tokens in the available market-cap histories meet both thresholds." />
      )}
      <p className="research-note">
        CoinGecko supplies the USD market caps. Open a record to see the period its history covers.
        {data && <> The screen checked {number.format(data.historiesChecked)} market-cap histories across {number.format(data.universe)} low-cap candidates.</>}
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
  const state = useMarket<PoolSignal[]>({ op: 'radar', page: String(page) });
  const cards = [...(state.data ?? [])];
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
          <span className="status-dot" /> Live pool feed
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
          <label className="catalog-sort">
            Sort{' '}
            <select
              aria-label="Sort trending pools"
              value={order}
              onChange={(event) => setOrder(event.target.value)}
            >
              <option value="trend">Trending</option>
              <option value="volume">Volume</option>
              <option value="new">Newest pools</option>
            </select>
          </label>
        </div>
        {state.loading || state.error ? (
          <DataStatus {...state} />
        ) : cards.length ? (
          <div className="pool-grid">
            {cards.map((pool) => (
              <WorkspaceLink
                key={pool.id}
                className="pool-card"
                prefetch={false}
                view="overview"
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
        <div className="workbench-footer">
          <span>Observed pool activity</span>
          <Pager page={page} last={3} setPage={setPage} />
        </div>
      </section>
    </>
  );
}
