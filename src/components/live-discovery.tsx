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
  graveyardDrawdown,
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
        <TokenSearch keyboardShortcut={false} />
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
            <option value="stablecoins">Stablecoins</option>
            <option value="sol">Solana</option>
            <option value="tokens">Other tokens</option>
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
        <DataStatus {...state} skeleton="table" />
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
        <h3>Recorded peak and decline</h3>
        <p>CoinGecko USD market data</p>
        <dl className="graveyard-drawer-metrics">
          <div>
            <dt>Peak price</dt>
            <dd>{usd(token.peak)}</dd>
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
            <dt>30d change</dt>
            <dd className="graveyard-decline">
              {changePercent(token.change30d)}
            </dd>
          </div>
        </dl>
      </div>
      <div className="graveyard-drawer-section">
        <div className="graveyard-drawer-demo-heading">
          <h3>Autopsy hypothesis</h3>
          <DemoBadge />
        </div>
        <span className="signal-pill">Liquidity dried up</span>
        <p>
          This scenario assumes liquidity fell. Price data alone cannot show why.
        </p>
      </div>
      <div className="graveyard-drawer-section">
        <div className="graveyard-drawer-demo-heading">
          <h3>Where the community went</h3>
          <DemoBadge />
        </div>
        <p>The timeline model shows these example destinations.</p>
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
  const [selection, setSelection] = useState<GraveyardAsset | null>(null);
  const state = useMarket<GraveyardPage>({
    op: 'graveyard',
    page: String(page),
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
          <h2>Tokens below their peak</h2>
          <p>
            These tokens fell at least {graveyardDrawdown}% from their recorded peak
            and declined over the last 30 days.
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
        <button type="submit" className="subtle-button">
          Filter
        </button>
      </form>
      {state.loading || state.error ? (
        <DataStatus {...state} skeleton="table" />
      ) : data?.rows.length ? (
        <>
          <table className="catalog-table live-table graveyard-table">
            <caption className="sr-only">
              Solana tokens ranked by drawdown from their recorded peak
            </caption>
            <thead>
              <tr>
                <th scope="col">Token</th>
                <th scope="col">From peak</th>
                <th scope="col">30d change</th>
                <th scope="col" className="catalog-optional">
                  Peak price
                </th>
                <th scope="col" className="catalog-optional">
                  Peak date
                </th>
                <th scope="col" className="catalog-optional">
                  Current price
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
                  <td className="graveyard-decline">
                    {changePercent(token.fromPeak)}
                  </td>
                  <td className="graveyard-decline">
                    {changePercent(token.change30d)}
                  </td>
                  <td className="catalog-optional">{usd(token.peak)}</td>
                  <td className="catalog-optional">
                    {formatPeakDate(token.peakDate)}
                  </td>
                  <td className="catalog-optional">{usd(token.price)}</td>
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
        <DataStatus empty="No covered tokens match these criteria." />
      )}
      <p className="research-note">
        CoinGecko provides USD prices for{' '}
        {data ? number.format(data.universe) : 'up to 500'} Solana listings.
        Open a token to see its trading activity and migration evidence.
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
            GeckoTerminal ranks Solana pools. Compare their 24h volume, price change, and current liquidity.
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
            <h2>Trending pools</h2>
            <p>GeckoTerminal rankings for the last 24 hours</p>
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
          <DataStatus {...state} skeleton="table" />
        ) : cards.length ? (
          <table className="catalog-table live-table ledger-radar-table">
            <caption className="sr-only">Trending Solana pools from GeckoTerminal</caption>
            <thead>
              <tr>
                <th scope="col">Pool</th>
                <th scope="col">24h volume</th>
                <th scope="col">24h change</th>
                <th scope="col" className="catalog-optional">Liquidity</th>
                <th scope="col" className="catalog-optional">Trades</th>
                <th scope="col" className="catalog-optional">Pool opened</th>
              </tr>
            </thead>
            <tbody>
              {cards.map((pool) => (
                <tr key={pool.id}>
                  <th scope="row">
                    <WorkspaceLink
                      className="catalog-row-link"
                      prefetch={false}
                      view="overview"
                      token={pool.token.id}
                    >
                      <TokenIcon token={pool.token} />
                      <span><strong>{pool.name}</strong><small>{pool.dex}</small></span>
                    </WorkspaceLink>
                  </th>
                  <td>{usd(pool.volume, true)}</td>
                  <td>
                    <span className="market-change" data-negative={(pool.change ?? 0) < 0}>
                      {changePercent(pool.change)}
                    </span>
                  </td>
                  <td className="catalog-optional">{usd(pool.liquidity, true)}</td>
                  <td className="catalog-optional">
                    {pool.buys === null || pool.sells === null
                      ? 'n/a'
                      : number.format(pool.buys) + ' buys · ' + number.format(pool.sells) + ' sells'}
                  </td>
                  <td className="catalog-optional">
                    {pool.created && !Number.isNaN(Date.parse(pool.created))
                      ? shortDate.format(new Date(pool.created))
                      : 'n/a'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
