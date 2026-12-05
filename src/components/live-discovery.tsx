'use client';

import Link from 'next/link';
import {
  Activity,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Compass,
  Radar,
  Search,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  changePercent,
  number,
  usd,
  workspaceUrl,
  type DirectoryPage,
  type PoolSignal,
} from '../lib/market-types';
import { DataStatus } from './market-analysis';
import { TokenIcon } from './tokens';
import { useMarket } from './use-market';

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
  const [query, setQuery] = useState('');
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('all');
  const [sort, setSort] = useState('cap');
  const [page, setPage] = useState(1);
  useEffect(() => {
    const timer = setTimeout(() => setQ(query.trim()), 280);
    return () => clearTimeout(timer);
  }, [query]);
  const pendingQuery = query.trim() !== q;
  const state = useMarket<DirectoryPage>(
    pendingQuery
      ? null
      : { op: 'directory', q, kind, sort, page: String(page) },
  );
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
              ? `${number.format(data.universe)} covered tokens · CoinGecko USD markets`
              : 'CoinGecko USD markets'}
          </p>
        </div>
      </div>
      <div className="discovery-controls">
        <label className="catalog-search">
          <Search size={16} aria-hidden="true" />
          <input
            aria-label="Filter token directory"
            placeholder="Filter name, ticker or mint"
            maxLength={100}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
          />
        </label>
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
      {pendingQuery || state.loading || state.error ? (
        <DataStatus {...state} loading={pendingQuery || state.loading} />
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
                    <Link
                      prefetch={false}
                      href={workspaceUrl('overview', token.id)}
                      className="catalog-row-link"
                    >
                      <TokenIcon token={token} />
                      <span>
                        <strong>{token.symbol}</strong>
                        <small>{token.name}</small>
                      </span>
                      <ArrowUpRight size={14} />
                    </Link>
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
        <DataStatus empty="No tokens in the market directory match these filters. Global token search checks additional CoinGecko coverage." />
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
              <Link
                key={pool.id}
                className="pool-card"
                prefetch={false}
                href={workspaceUrl('overview', pool.token.id)}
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
                    <dt>Liquidity</dt>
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
              </Link>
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
