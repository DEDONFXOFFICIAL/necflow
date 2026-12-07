'use client';

import {
  Activity,
  ArrowUpRight,
  Compass,
  Radar,
} from 'lucide-react';
import { useState } from 'react';
import {
  changePercent,
  number,
  usd,
  type DirectoryPage,
  type PoolSignal,
} from '../lib/market-types';
import { DiscoveryPager } from './discovery-pager';
import { DataStatus } from './market-analysis';
import { TokenSearch } from './token-search';
import { TokenIcon } from './tokens';
import { useMarket } from './use-market';
import { WorkspaceLink } from './workspace-link';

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
            <DiscoveryPager page={data.page} last={data.pages} setPage={setPage} />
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
          <DiscoveryPager page={page} last={3} setPage={setPage} />
        </div>
      </section>
    </>
  );
}
