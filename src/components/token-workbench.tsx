'use client';

import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Compass,
  Radar,
  Search,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  allocationByGroup,
  compact,
  count,
  holderHistory,
  money,
  signedPercent,
  totalAmount,
  type Scenario,
} from './migration-data';
import { matchesToken, TokenIcon, type Token } from './tokens';

const pageSize = 12;
type Sort = 'featured' | 'name' | 'holders' | 'growth' | 'capital';

function Sparkline({ points, down }: { points: number[]; down: boolean }) {
  const min = Math.min(...points);
  const span = Math.max(...points) - min || 1;
  const path = points
    .map(
      (point, index) =>
        `${index ? 'L' : 'M'}${(index * 71) / (points.length - 1)} ${21 - ((point - min) / span) * 18}`,
    )
    .join(' ');
  return (
    <svg
      className="catalog-spark"
      data-direction={down ? 'down' : 'up'}
      viewBox="0 0 72 24"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

export function TokenWorkbench({
  catalog,
  scenario,
  radar,
  onSelect,
}: {
  catalog: readonly Token[];
  scenario: Scenario;
  radar: boolean;
  onSelect: (token: Token) => void;
}) {
  const [query, setQuery] = useState('');
  const [segment, setSegment] = useState('all');
  const [sort, setSort] = useState<Sort>(radar ? 'growth' : 'featured');
  const [page, setPage] = useState(0);
  const rows = useMemo(
    () =>
      catalog.map((token) => {
        const history = holderHistory(token, scenario.day);
        const routes = scenario.fromIndex.get(token.id) ?? [];
        const allocated = routes.filter((flow) => flow.evidence === 'capital');
        return {
          token,
          holders: history.current,
          change: history.change,
          series: history.days
            .slice(-30)
            .filter((_, index) => index % 4 === 0 || index === 29)
            .map(({ value }) => value),
          capital: totalAmount(allocated),
          leading: allocationByGroup(routes, 'capital')[0]?.label,
        };
      }),
    [catalog, scenario],
  );

  const filtered = rows.filter(
    ({ token, change }) =>
      matchesToken(token, query) &&
      (segment === 'all' ||
        (segment === 'featured' && !token.synthetic) ||
        (segment === 'stablecoins' && token.kind === 'stablecoins') ||
        (segment === 'rising' && change >= 0) ||
        (segment === 'falling' && change < 0)),
  );
  if (sort !== 'featured') {
    filtered.sort((a, b) =>
      sort === 'name'
        ? a.token.symbol.localeCompare(b.token.symbol)
        : sort === 'growth'
          ? Math.abs(b.change) - Math.abs(a.change)
          : b[sort] - a[sort],
    );
  }
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const activePage = Math.min(page, pages - 1);
  const visible = filtered.slice(
    activePage * pageSize,
    (activePage + 1) * pageSize,
  );
  const highlights =
    radar && rows.length
      ? [
          {
            label: 'Largest holder gain',
            row: rows.reduce((best, current) =>
              current.change > best.change ? current : best,
            ),
            measure: 'change',
          },
          {
            label: 'Largest holder decline',
            row: rows.reduce((best, current) =>
              current.change < best.change ? current : best,
            ),
            measure: 'change',
          },
          {
            label: 'Largest attributed outflow',
            row: rows.reduce((best, current) =>
              current.capital > best.capital ? current : best,
            ),
            measure: 'capital',
          },
        ]
      : [];
  const Icon = radar ? Radar : Compass;
  const segments = radar
    ? [
        { id: 'rising', label: 'Growing' },
        { id: 'falling', label: 'Declining' },
      ]
    : [
        { id: 'featured', label: 'Featured' },
        { id: 'stablecoins', label: 'Stablecoins' },
      ];

  return (
    <section
      className="workbench glass-panel"
      aria-labelledby="workbench-title"
    >
      <header className="timeline-header">
        <div className="timeline-title">
          <span className="panel-icon">
            <Icon size={19} aria-hidden="true" />
          </span>
          <div>
            <h2 id="workbench-title">
              {radar ? 'Migration signals' : 'Solana token catalog'}
            </h2>
            <p>
              {radar
                ? 'Rank simulated changes in holders and attributable outflows.'
                : `${count.format(catalog.length)} entries · Featured tokens and fictional catalog fixtures`}
            </p>
          </div>
        </div>
        <span className="simulation-label">
          <span className="status-dot" /> Simulated data
        </span>
      </header>
      {highlights.length > 0 && (
        <div className="radar-highlights">
          {highlights.map(({ label, row, measure }) => (
            <button
              type="button"
              key={label}
              onClick={() => onSelect(row.token)}
            >
              <span>{label}</span>
              <div>
                <TokenIcon token={row.token} />
                <strong>{row.token.symbol}</strong>
                <ArrowUpRight size={15} aria-hidden="true" />
              </div>
              <strong>
                {measure === 'change'
                  ? signedPercent.format(row.change)
                  : money.format(row.capital)}
              </strong>
            </button>
          ))}
        </div>
      )}
      <div className="workbench-controls">
        <label className="catalog-search">
          <Search size={17} aria-hidden="true" />
          <input
            aria-label="Filter token catalog"
            placeholder="Search ticker or name"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(0);
            }}
          />
        </label>
        <div
          className="flow-filters"
          role="group"
          aria-label={
            radar ? 'Filter holder direction' : 'Filter token catalog type'
          }
        >
          {[{ id: 'all', label: 'All tokens' }, ...segments].map(
            ({ id, label }) => (
              <button
                type="button"
                key={id}
                aria-pressed={segment === id}
                onClick={() => {
                  setSegment(id);
                  setPage(0);
                }}
              >
                {label}
              </button>
            ),
          )}
        </div>
        <label className="catalog-sort">
          <span>Sort</span>
          <select
            aria-label="Sort token results"
            value={sort}
            onChange={(event) => {
              setSort(event.target.value as Sort);
              setPage(0);
            }}
          >
            <option value="featured">Catalog order</option>
            <option value="growth">Largest holder moves</option>
            <option value="capital">Attributed outflow</option>
            <option value="holders">Holder count</option>
            <option value="name">Ticker</option>
          </select>
        </label>
      </div>
      {visible.length ? (
        <table className="catalog-table">
          <thead>
            <tr>
              <th scope="col">Token</th>
              <th scope="col">Holders</th>
              <th scope="col">30-day change</th>
              <th scope="col" className="catalog-optional">
                Holder trend
              </th>
              <th scope="col" className="catalog-optional">
                {radar ? 'Attributed outflow' : 'Top capital destination'}
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={row.token.id}>
                <th scope="row">
                  <button
                    type="button"
                    aria-label={`Open ${row.token.symbol} timeline`}
                    onClick={() => onSelect(row.token)}
                  >
                    <TokenIcon token={row.token} />
                    <span>
                      <strong>{row.token.symbol}</strong>
                      <small>
                        {row.token.name}
                        {row.token.synthetic ? ' · Fixture' : ''}
                      </small>
                    </span>
                    <ArrowUpRight size={13} aria-hidden="true" />
                  </button>
                </th>
                <td title={count.format(row.holders)}>
                  {compact.format(row.holders)}
                </td>
                <td>
                  <span
                    className="catalog-change"
                    data-direction={row.change < 0 ? 'down' : 'up'}
                  >
                    {row.change < 0 ? (
                      <ArrowDownRight size={13} />
                    ) : (
                      <ArrowUpRight size={13} />
                    )}
                    {signedPercent.format(row.change)}
                  </span>
                </td>
                <td className="catalog-optional">
                  <Sparkline points={row.series} down={row.change < 0} />
                </td>
                <td className="catalog-optional">
                  {radar
                    ? money.format(row.capital)
                    : (row.leading ?? 'No modeled flow')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="workbench-empty" role="status">
          No tokens match the current filters.
        </p>
      )}
      <footer className="workbench-footer">
        <p aria-live="polite">
          {filtered.length
            ? `${activePage * pageSize + 1}–${activePage * pageSize + visible.length} of ${count.format(filtered.length)} tokens`
            : '0 matching tokens'}
        </p>
        <nav className="pagination" aria-label="Token catalog pages">
          <button
            type="button"
            aria-label="Previous token page"
            disabled={activePage === 0}
            onClick={() => setPage(activePage - 1)}
          >
            <ChevronLeft size={16} />
          </button>
          <span>
            {activePage + 1} / {pages}
          </span>
          <button
            type="button"
            aria-label="Next token page"
            disabled={activePage >= pages - 1}
            onClick={() => setPage(activePage + 1)}
          >
            <ChevronRight size={16} />
          </button>
        </nav>
      </footer>
    </section>
  );
}
