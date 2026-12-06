'use client';

import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  ChartNoAxesCombined,
  GitBranch,
  Info,
  Users,
} from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import {
  changePercent,
  historyRanges,
  number,
  usd,
  type History,
  type HistoryRange,
  type HolderCoverage,
  type PoolActivity,
  type TokenProfile,
} from '../lib/market-types';
import { StaticFlowPreview } from './landing-flow';
import { useMarket } from './use-market';
import { WorkspaceLink } from './workspace-link';

export function DataStatus({
  loading,
  error,
  retry,
  empty,
}: {
  loading?: boolean;
  error?: string;
  retry?: () => void;
  empty?: string;
}) {
  return (
    <div className="data-status" role="status">
      <Info size={19} aria-hidden="true" />
      <p>
        {loading
          ? 'Loading CoinGecko data…'
          : (error ?? empty ?? 'No data is available for this selection.')}
      </p>
      {error && retry && (
        <button className="subtle-button" type="button" onClick={retry}>
          Retry
        </button>
      )}
    </div>
  );
}

const dateLabel = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const clockLabel = new Intl.DateTimeFormat('en-US', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC',
});
const secondsLabel = new Intl.DateTimeFormat('en-US', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC',
});
const chartLeft = 98;
const chartRight = 600;

export function SeriesChart({
  points,
  format,
  formatTick = format,
  name,
  intervalMs,
  empty,
}: {
  points: [number, number][];
  format: (value: number) => string;
  formatTick?: (value: number) => string;
  name: string;
  intervalMs?: number;
  empty?: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const gradient = useId().replace(/[^\w-]/g, '');
  if (!points.length) return <DataStatus empty={empty} />;
  const hasSeries = points.length > 1;
  const index = Math.min(points.length - 1, active ?? points.length - 1);
  const high = Math.max(...points.map(([, value]) => value));
  const low = Math.min(...points.map(([, value]) => value));
  const padding = (high - low || high * 0.01 || 1) * 0.12;
  const floor = Math.max(0, low - padding);
  const ceiling = high + padding;
  const first = points[0][0];
  const last = points.at(-1)![0];
  const x = (time: number) =>
    first === last
      ? (chartLeft + chartRight) / 2
      : chartLeft +
        ((time - first) / (last - first)) * (chartRight - chartLeft);
  const y = (value: number) =>
    170 - ((value - floor) / (ceiling - floor || 1)) * 154;
  const line = points
    .map(
      ([time, value], position) =>
        `${position ? 'L' : 'M'}${x(time).toFixed(2)} ${y(value).toFixed(2)}`,
    )
    .join(' ');
  const [time, value] = points[index];
  const ticks = [floor, (floor + ceiling) / 2, ceiling];
  const step = intervalMs ?? (hasSeries ? points[1][0] - first : 86_400_000);
  const clock = step < 60_000 ? secondsLabel : clockLabel;
  const intraday = step < 86_400_000;
  const sameDay =
    Math.floor(first / 86_400_000) === Math.floor(last / 86_400_000);
  const readout =
    dateLabel.format(time) + (intraday ? ' · ' + clock.format(time) : '');
  const axisDate = (timestamp: number) =>
    intraday && sameDay ? clock.format(timestamp) : dateLabel.format(timestamp);

  function inspect(event: { clientX: number; currentTarget: SVGSVGElement }) {
    const rect = event.currentTarget.getBoundingClientRect();
    const fraction = Math.min(
      1,
      Math.max(
        0,
        (((event.clientX - rect.left) / rect.width) * 618 - chartLeft) /
          (chartRight - chartLeft),
      ),
    );
    const target = first + (last - first) * fraction;
    let start = 0;
    let end = points.length - 1;
    while (start < end) {
      const middle = Math.floor((start + end) / 2);
      if (points[middle][0] < target) start = middle + 1;
      else end = middle;
    }
    setActive(
      start &&
        Math.abs(points[start - 1][0] - target) <
          Math.abs(points[start][0] - target)
        ? start - 1
        : start,
    );
  }

  return (
    <div
      className="market-chart"
      role="group"
      tabIndex={hasSeries ? 0 : undefined}
      aria-label={`${name} on ${readout} UTC: ${format(value)}.${hasSeries ? ' Use arrow keys to inspect historical points.' : ''}`}
      onKeyDown={(event) => {
        const next = {
          ArrowLeft: index - 1,
          ArrowRight: index + 1,
          Home: 0,
          End: points.length - 1,
        }[event.key];
        if (next !== undefined) {
          event.preventDefault();
          setActive(Math.min(points.length - 1, Math.max(0, next)));
        }
      }}
    >
      <div className="chart-readout">
        <span>{readout} UTC</span>
        <strong>{format(value)}</strong>
      </div>
      <svg
        viewBox="0 0 618 202"
        preserveAspectRatio="none"
        aria-hidden="true"
        onPointerMove={(event) => {
          if (event.pointerType === 'mouse') inspect(event);
        }}
        onPointerDown={inspect}
        onPointerLeave={() => setActive(null)}
      >
        <defs>
          <linearGradient id={gradient} x2="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".30" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              className="holder-grid"
              x1={chartLeft}
              x2={chartRight}
              y1={y(tick)}
              y2={y(tick)}
            />
            <text x={chartLeft - 6} y={y(tick) + 4} textAnchor="end">
              {formatTick(tick)}
            </text>
          </g>
        ))}
        {hasSeries && (
          <>
            <path
              d={`${line} L${chartRight} 170 H${chartLeft}Z`}
              fill={`url(#${gradient})`}
            />
            <path d={line} className="holder-line" />
          </>
        )}
        <line
          className="holder-guide"
          x1={x(time)}
          x2={x(time)}
          y1="16"
          y2="170"
        />
        <circle className="holder-dot" cx={x(time)} cy={y(value)} r="4" />
        {hasSeries ? (
          <>
            <text x={chartLeft} y="193">
              {axisDate(first)}
            </text>
            <text x={chartRight} y="193" textAnchor="end">
              {axisDate(last)}
            </text>
          </>
        ) : (
          <text x={x(time)} y="193" textAnchor="middle">
            {axisDate(time)}
          </text>
        )}
      </svg>
      {!hasSeries && (
        <p className="chart-coverage-note">
          One recorded observation in this range.
        </p>
      )}
    </div>
  );
}

export function Metric({
  title,
  children,
  hint,
}: {
  title: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <div className="market-metric">
      <dt>{title}</dt>
      <dd>{children}</dd>
      {hint && <dd className="metric-context">{hint}</dd>}
    </div>
  );
}

export function EvidenceSummary({
  token,
  tokenRef = token.id,
  distribution = false,
  showTimelineLink = true,
}: {
  token: TokenProfile;
  tokenRef?: string;
  distribution?: boolean;
  showTimelineLink?: boolean;
}) {
  return (
    <section className="research-panel evidence-summary">
      <div className="research-heading">
        <span className="panel-icon">
          <GitBranch size={18} />
        </span>
        <div>
          <h2>
            {distribution ? 'Migration distributions' : 'Migration evidence'}
          </h2>
          <p>Capital and community pathways</p>
        </div>
      </div>
      <p>
        No transaction-linked flows have been verified in NecFlow for{' '}
        {token.symbol}. Market movements, buys and venue transfers do not
        establish where sale proceeds went.
      </p>
      {showTimelineLink && (
        <WorkspaceLink
          className="text-link"
          view="migration-timeline"
          token={tokenRef}
        >
          Open Migration Timeline <ArrowRight size={15} />
        </WorkspaceLink>
      )}
    </section>
  );
}

function HolderSummary({
  token,
  tokenRef,
}: {
  token: TokenProfile;
  tokenRef: string;
}) {
  const state = useMarket<HolderCoverage>({ op: 'holders', token: token.id });
  return (
    <section className="research-panel evidence-summary">
      <div className="research-heading">
        <span className="panel-icon">
          <Users size={18} />
        </span>
        <div>
          <h2>Community Intelligence</h2>
          <p>Coverage for holding addresses</p>
        </div>
      </div>
      {state.loading || state.error ? (
        <DataStatus {...state} />
      ) : state.data?.count != null ? (
        <>
          <strong className="holder-count">
            {number.format(state.data.count)}
          </strong>
          <p>
            Addresses holding {token.symbol} in the latest available CoinGecko
            snapshot. One person can control multiple addresses.
          </p>
        </>
      ) : (
        <p>
          CoinGecko has not reported a holder count for this token in the
          available feed.
        </p>
      )}
      <WorkspaceLink
        className="text-link"
        view="community-intelligence"
        token={tokenRef}
      >
        Open Community Intelligence <ArrowRight size={15} />
      </WorkspaceLink>
    </section>
  );
}

function OverviewMigration({ token }: { token: TokenProfile }) {
  const activity = useMarket<PoolActivity | null>(
    token.address ? { op: 'pool-activity', token: token.address } : null,
  );
  const pool = activity.data;
  const unavailable = <span aria-label="Unavailable">—</span>;

  return (
    <section
      className="research-panel overview-chart-panel"
      aria-labelledby="overview-migration-title"
    >
      <div className="research-heading">
        <span className="panel-icon">
          <GitBranch size={19} />
        </span>
        <div>
          <h2 id="overview-migration-title">Migration timeline</h2>
        </div>
      </div>
      <StaticFlowPreview token={token} />
      <dl
        className="market-metrics overview-chart-metrics"
        aria-label="Buyer and seller counts"
      >
        <Metric title="24h buyers">
          {pool?.buyers24h == null
            ? unavailable
            : number.format(pool.buyers24h)}
        </Metric>
        <Metric title="24h sellers">
          {pool?.sellers24h == null
            ? unavailable
            : number.format(pool.sellers24h)}
        </Metric>
        <Metric title="Total buyers">{unavailable}</Metric>
        <Metric title="Total sellers">{unavailable}</Metric>
      </dl>
      <p className="overview-metric-note" role="status">
        {pool ? (
          <>
            24h counts from{' '}
            <a
              href={`https://www.geckoterminal.com/solana/pools/${pool.poolAddress}`}
              target="_blank"
              rel="noreferrer"
            >
              {pool.poolName}
            </a>{' '}
            · CoinGecko Onchain.
          </>
        ) : activity.loading ? (
          'Loading 24h pool counts…'
        ) : (
          '24h pool counts unavailable.'
        )}{' '}
        All-time counts unavailable.
      </p>
      <dl
        className="market-metrics overview-chart-metrics overview-migration-metrics"
        aria-label="Verified migration percentages"
      >
        <Metric title="Migrated in (%)">{unavailable}</Metric>
        <Metric title="Migrated out (%)">{unavailable}</Metric>
        <Metric title="In stablecoins (%)">{unavailable}</Metric>
      </dl>
      <p className="overview-metric-note">
        Migration percentages require transaction-linked evidence.
      </p>
    </section>
  );
}

export function Overview({
  token,
  tokenRef,
}: {
  token: TokenProfile;
  tokenRef: string;
}) {
  const [days, setDays] = useState<HistoryRange>(
    token.source === 'GeckoTerminal' ? 1 : 30,
  );
  const history = useMarket<History>({
    op: 'chart',
    token: token.id,
    days: String(days),
  });
  const direction =
    token.change === null
      ? null
      : token.change > 0
        ? 'rose'
        : token.change < 0
          ? 'fell'
          : 'was flat';
  const marketChange =
    token.change === null || token.change === 0
      ? ''
      : ` ${Math.abs(token.change).toFixed(2)}%`;
  const turnover =
    token.volume !== null && token.cap !== null && token.cap > 0
      ? token.volume / token.cap
      : null;
  return (
    <>
      <div className="overview-chart-grid">
        <OverviewMigration token={token} />
        <section
          className="research-panel overview-chart-panel price-panel"
          aria-labelledby="overview-price-title"
        >
          <div className="research-heading">
            <span className="panel-icon">
              <ChartNoAxesCombined size={19} />
            </span>
            <div>
              <h2 id="overview-price-title">Price history</h2>
              <p>{history.data?.source ?? `${token.source} · USD`}</p>
            </div>
            <div
              className="flow-filters"
              role="group"
              aria-label="Price chart period"
            >
              {historyRanges.map((range) => (
                <button
                  type="button"
                  key={range}
                  aria-pressed={range === days}
                  onClick={() => setDays(range)}
                >
                  {range === 1 ? '24H' : range + 'D'}
                </button>
              ))}
            </div>
          </div>
          <div className="overview-price-stage">
            {history.loading || history.error ? (
              <DataStatus {...history} />
            ) : (
              <SeriesChart
                points={history.data?.points ?? []}
                format={usd}
                formatTick={(value) => usd(value, true)}
                name={`${token.symbol} price`}
                intervalMs={history.data?.intervalMs}
                empty="CoinGecko has no recorded price history in this range."
              />
            )}
          </div>
          <dl
            className="market-metrics overview-chart-metrics"
            aria-label="Latest market statistics"
          >
            <Metric title="Price">{usd(token.price)}</Metric>
            <Metric title="24h change">
              <span
                className="market-change"
                data-negative={(token.change ?? 0) < 0}
              >
                {token.change !== null &&
                  (token.change < 0 ? (
                    <ArrowDownRight size={17} />
                  ) : (
                    <ArrowUpRight size={17} />
                  ))}
                {changePercent(token.change)}
              </span>
            </Metric>
            <Metric title="Market cap">{usd(token.cap, true)}</Metric>
            <Metric title="24h volume">{usd(token.volume, true)}</Metric>
          </dl>
        </section>
      </div>
      <div className="overview-grid overview-details">
        <section className="research-panel token-brief">
          <div className="research-heading">
            <span className="panel-icon">
              <Activity size={19} />
            </span>
            <div>
              <h2>Technical brief</h2>
              <p>{token.source} market coverage</p>
            </div>
          </div>
          <p>
            {token.description ||
              `${token.name} is a Solana asset covered by ${token.source}. An issuer description is unavailable for this listing.`}
          </p>
          <p>
            {direction
              ? `${token.symbol} ${direction}${marketChange} over 24 hours.`
              : 'A 24-hour price change is unavailable for this listing.'}{' '}
            {turnover === null
              ? ''
              : `Reported trading volume was ${(turnover * 100).toFixed(1)}% of market capitalization. That ratio measures trading activity and does not identify the source or destination of capital.`}
          </p>
          <dl className="brief-facts">
            <div>
              <dt>CoinGecko rank</dt>
              <dd>
                {token.rank === null
                  ? 'Unavailable'
                  : `#${number.format(token.rank)}`}
              </dd>
            </div>
            <div>
              <dt>Circulating supply</dt>
              <dd>
                {token.supply === null
                  ? 'Unavailable'
                  : number.format(token.supply)}
              </dd>
            </div>
          </dl>
          <a
            className="text-link"
            href={token.sourceUrl}
            target="_blank"
            rel="noreferrer"
          >
            Open token source <ArrowUpRight size={15} />
          </a>
        </section>
        <EvidenceSummary token={token} tokenRef={tokenRef} />
        <HolderSummary token={token} tokenRef={tokenRef} />
      </div>
    </>
  );
}

export function CommunityAnalysis({
  token,
  tokenRef,
}: {
  token: TokenProfile;
  tokenRef: string;
}) {
  const state = useMarket<HolderCoverage>({ op: 'holders', token: token.id });
  const holding = state.data;
  const points = holding?.points ?? [];
  const earliest = points[0]?.[1];
  const latest = points.at(-1)?.[1];
  const growth =
    earliest && latest !== undefined ? (latest / earliest - 1) * 100 : null;
  const peak = points.length
    ? Math.max(...points.map(([, value]) => value))
    : null;
  return (
    <>
      <section className="research-panel community-panel">
        <div className="research-heading">
          <span className="panel-icon">
            <Users size={19} />
          </span>
          <div>
            <h2>Holder coverage</h2>
            <p>CoinGecko Onchain · addresses with a token balance</p>
          </div>
        </div>
        {state.loading || state.error ? (
          <DataStatus {...state} />
        ) : (
          <>
            <dl className="market-metrics">
              <Metric title="Reported holders">
                {holding?.count != null
                  ? number.format(holding.count)
                  : latest !== undefined
                    ? number.format(latest)
                    : '—'}
              </Metric>
              <Metric title="Peak in available history">
                {peak === null ? '—' : number.format(peak)}
              </Metric>
              <Metric title="Change over available history">
                {changePercent(growth)}
              </Metric>
              <Metric title="Top 10 supply share">
                {holding?.top10 == null ? '—' : `${holding.top10.toFixed(1)}%`}
              </Metric>
            </dl>
            {points.length > 1 ? (
              <SeriesChart
                points={points}
                format={(value) => number.format(Math.round(value))}
                name="Holding addresses"
              />
            ) : (
              <DataStatus empty={holding?.detail} />
            )}
            <p className="research-note">
              A holder is an address with a balance. Custodians and pools can
              represent many people, and one person can control several
              addresses.
            </p>
          </>
        )}
      </section>
      <div className="overview-grid overview-evidence">
        <section className="research-panel evidence-summary">
          <div className="research-heading">
            <span className="panel-icon">
              <Activity size={18} />
            </span>
            <div>
              <h2>Growth and retention</h2>
              <p>Holder history and cohort coverage</p>
            </div>
          </div>
          <p>
            {growth === null
              ? `Growth or contraction cannot be calculated from the available holder coverage for ${token.symbol}.`
              : `Reported holding addresses changed ${changePercent(growth)} across the available observations.`}{' '}
            Retention requires tracking the same cohort over time. NecFlow has
            no verified cohort-retention dataset for this token.
          </p>
        </section>
        <EvidenceSummary token={token} tokenRef={tokenRef} distribution />
      </div>
    </>
  );
}
