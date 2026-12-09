'use client';

import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  ChartNoAxesCombined,
  Info,
  Gauge,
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
  type PoolSwap,
  type TokenProfile,
} from '../lib/market-types';
import { CommunityPreviews } from './community-previews';
import type { MigrationTrace, TokenSecurity } from '../lib/trace-types';
import { DataCredit } from './data-credit';
import { Coverage, EvidenceState, LaterBuyRows, TraceCredit, type EvidenceLoad } from './migration-evidence';
import { percent, roundedShares } from './migration-data';
import { computeHealthRead, healthRules } from './overview-insights';
import {
  ConfidenceLabel,
  EvidenceChips,
  EvidenceTag,
  InsightCard,
} from './signals';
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

function TradingActivity({ token }: { token: TokenProfile }) {
  const activity = useMarket<PoolActivity | null>(
    token.address ? { op: 'pool-activity', token: token.address } : null,
  );
  const pool = activity.data;
  const [showSwaps, setShowSwaps] = useState(false);
  const recent = useMarket<PoolSwap[]>(
    showSwaps && pool && token.address
      ? { op: 'pool-swaps', pool: pool.poolAddress, token: token.address }
      : null,
  );
  const amount = (value: number | null) =>
    value == null ? '—' : number.format(value);
  const buys = pool?.buys24h;
  const sells = pool?.sells24h;
  const split =
    buys != null && sells != null && buys + sells > 0
      ? roundedShares([buys, sells])
      : null;
  return (
    <section className="research-panel">
      <div className="research-heading">
        <span className="panel-icon">
          <Activity size={18} aria-hidden="true" />
        </span>
        <div>
          <h2>Trading activity</h2>
          <p>
            {pool
              ? `24h · ${pool.poolName} · GeckoTerminal`
              : '24h pool coverage'}
          </p>
        </div>
        {!activity.loading && <EvidenceTag status={pool && !activity.error ? 'Observed' : 'Unavailable'} />}
      </div>
      <DataCredit onchain />
      {activity.loading || activity.error ? (
        <DataStatus {...activity} />
      ) : pool ? (
        <>
          <h3 className="community-buy-sell-title">Buy vs sell</h3>
          <p className="research-note">
            {buys == null || sells == null ? 'The pool did not report both sides of trading in this window.' :
              `Over 24 hours, this pool recorded ${number.format(buys)} buys and ${number.format(sells)} sells of ${token.symbol}. ${buys === sells ? 'Buy and sell counts were equal.' : buys > sells ? 'Buys were more frequent. A few large sells could still account for more traded value.' : 'Sells were more frequent. A few large buys could still account for more traded value.'}`}
            {' '}Use volume to compare the value traded on each side. Use addresses to compare participation within this pool.
          </p>
          {split && (
            <div className="community-swap-mix">
              <div
                className="community-split"
                data-side="swaps"
                aria-hidden="true"
              >
                {split.map((share, index) => (
                  <span
                    key={index}
                    style={{ flexBasis: percent.format(share) }}
                  />
                ))}
              </div>
              <div className="community-mix-labels">
                <span>Buy {percent.format(split[0])}</span>
                <span>Share of reported swaps</span>
                <span>Sell {percent.format(split[1])}</span>
              </div>
            </div>
          )}
          <table className="analytics-table">
            <caption className="sr-only">
              Pool-reported 24-hour trading activity
            </caption>
            <thead>
              <tr>
                <th scope="col">Side</th>
                <th scope="col">Swaps</th>
                <th scope="col">Addresses</th>
                <th scope="col">Volume</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Buy</th>
                <td>{amount(pool.buys24h)}</td>
                <td>{amount(pool.buyers24h)}</td>
                <td>{usd(pool.buyVolume24h ?? null, true)}</td>
              </tr>
              <tr>
                <th scope="row">Sell</th>
                <td>{amount(pool.sells24h)}</td>
                <td>{amount(pool.sellers24h)}</td>
                <td>{usd(pool.sellVolume24h ?? null, true)}</td>
              </tr>
            </tbody>
          </table>
          <p className="research-note">
            An address can buy and sell during the same day. These figures cover the named pool and trade window.
            Understanding where sellers moved their funds requires matching their transactions across pools.
          </p>
          <a
            className="text-link"
            href={`https://www.geckoterminal.com/solana/pools/${pool.poolAddress}`}
            target="_blank"
            rel="noreferrer"
          >
            {pool.poolName} on GeckoTerminal <ArrowUpRight size={15} />
          </a>
          <details
            className="analytics-details"
            onToggle={(event) => {
              if (event.currentTarget.open) setShowSwaps(true);
            }}
          >
            <summary>Recent swaps</summary>
            {showSwaps &&
              (recent.loading || recent.error || !recent.data?.length ? (
                <DataStatus
                  {...recent}
                  empty="No recent swaps were returned for this token in the selected pool."
                />
              ) : (
                <>
                  <p className="research-note">
                    Latest reported swaps involving {token.symbol} in this pool.
                    Times are UTC.
                  </p>
                  <table className="analytics-table">
                    <caption className="sr-only">
                      Recent reported swaps for {token.symbol}
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Time UTC</th>
                        <th scope="col">Side</th>
                        <th scope="col">{token.symbol}</th>
                        <th scope="col">Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recent.data.map((swap) => (
                        <tr key={swap.id}>
                          <td>
                            <a
                              className="analytics-link"
                              href={`https://solscan.io/tx/${encodeURIComponent(swap.signature)}`}
                              target="_blank"
                              rel="noreferrer"
                              title="View transaction on Solscan"
                            >
                              {dateLabel.format(swap.timestamp)} ·{' '}
                              {clockLabel.format(swap.timestamp)}
                            </a>
                          </td>
                          <td>{swap.side}</td>
                          <td>{amount(swap.tokenAmount)}</td>
                          <td>{usd(swap.volume, true)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              ))}
          </details>
        </>
      ) : (
        <DataStatus empty="Pool activity coverage is unavailable for this asset." />
      )}
    </section>
  );
}

function MarketRead({
  token,
  history,
  days,
}: {
  token: TokenProfile;
  history: ReturnType<typeof useMarket<History>>;
  days: HistoryRange;
}) {
  const points = history.data?.points ?? [];
  const first = points[0];
  const last = points.at(-1);
  const change =
    first && last && last[0] > first[0] && first[1] > 0
      ? ((last[1] - first[1]) / first[1]) * 100
      : null;
  const timed = points.length > 1 && first && last;
  const intraday =
    timed &&
    new Date(first[0]).toISOString().slice(0, 10) ===
      new Date(last[0]).toISOString().slice(0, 10);
  const label = (timestamp: number) =>
    intraday
      ? clockLabel.format(timestamp)
      : days === 1
        ? `${dateLabel.format(timestamp)} · ${clockLabel.format(timestamp)}`
        : dateLabel.format(timestamp);
  const high = Math.max(...points.map(([, value]) => value));
  const low = Math.min(...points.map(([, value]) => value));
  const daily = Number(token.change?.toFixed(2));
  const range = Number(change?.toFixed(2));
  const diverges =
    days !== 1 && ((daily > 0 && range < 0) || (daily < 0 && range > 0));
  const position = last && high > low ? (last[1] - low) / (high - low) : null;
  const zone =
    position === null
      ? null
      : position > 2 / 3
        ? 'upper third'
        : position < 1 / 3
          ? 'lower third'
          : 'middle third';
  return (
    <section className="research-panel">
      <div className="research-heading">
        <span className="panel-icon">
          <Activity size={18} aria-hidden="true" />
        </span>
        <div>
          <h2>Market read</h2>
          <p>
            {timed
              ? `${label(first[0])} – ${label(last[0])} UTC · ${history.data?.source}`
              : 'Price interpretation'}
          </p>
        </div>
        {!history.loading && <EvidenceTag status={change === null ? 'Unavailable' : 'Derived'} />}
      </div>
      <DataCredit onchain={history.data?.source.includes('GeckoTerminal')} />
      {change === null || !last ? (
        <DataStatus
          {...history}
          empty="Two recorded prices are needed to interpret this range."
        />
      ) : (
        <dl className="analysis-read">
          <div>
            <dt>What changed</dt>
            <dd>
              {token.symbol} began the recorded window at {usd(first[1])} and ended at {usd(last[1])}.{' '}
              {range === 0 ? 'The two prices were roughly flat.' : `That was a ${changePercent(Math.abs(change)).replace(/^\+/, '')} ${change > 0 ? 'rise' : 'fall'} between those points.`}{' '}
              {high > low && `During the window it traded between ${usd(low)} and ${usd(high)}.`}
            </dd>
          </div>
          <div>
            <dt>What it suggests</dt>
            <dd>
              {diverges
                ? daily > 0
                  ? 'The latest 24-hour reading rose while the wider chart window fell. The two windows tell you how recent trading compares with the longer move.'
                  : 'The latest 24-hour reading fell while the wider chart window rose. The shorter window captures a different part of the move.'
                : zone
                  ? `The latest close sits in the ${zone} of the observed range. This compares today’s recorded level with the highest and lowest prices on this chart.`
                  : 'The recorded prices establish a flat range for this window.'}
            </dd>
          </div>
          <div>
            <dt>What to watch</dt>
            <dd>
              {high > low
                ? `Watch whether later closes move above ${usd(high)} or below ${usd(low)}, the observed range boundaries.`
                : 'Watch for additional closes to establish a price range.'}{' '}
              The chart records prices. The separate 24-hour volume figure shows how much traded in the latest day.
            </dd>
          </div>
        </dl>
      )}
    </section>
  );
}

function HealthRead({
  token,
  history,
  days,
}: {
  token: TokenProfile;
  history: ReturnType<typeof useMarket<History>>;
  days: HistoryRange;
}) {
  const holders = useMarket<HolderCoverage>({ op: 'holders', token: token.id });
  const pool = useMarket<PoolActivity | null>(
    token.address ? { op: 'pool-activity', token: token.address } : null,
  );
  const read = computeHealthRead({
    token,
    history: history.data,
    days,
    holders: holders.data,
    pool: pool.data,
  });
  const { growing, plateau, bleeding } = healthRules.lifecycle;

  return (
    <section
      className="research-panel health-read"
      aria-labelledby="overview-health-title"
    >
      <div className="research-heading">
        <span className="panel-icon">
          <Gauge size={18} aria-hidden="true" />
        </span>
        <div>
          <h2 id="overview-health-title">Health read</h2>
          <p>Rule-based read</p>
        </div>
        <div className="signal-labels">
          <EvidenceTag status="Inferred" />
          <ConfidenceLabel level={read.confidence} />
        </div>
      </div>
      {read.score === null ? (
        <DataStatus {...history} empty={read.reason} />
      ) : (
        <>
          <div className="health-score">
            <div
              className="health-score-value"
              aria-label={`Health score ${read.score} out of 100`}
            >
              <strong>{read.score}</strong>
              <span> / 100</span>
            </div>
            <div>
              <span
                className="signal-pill health-stage"
                data-stage={read.lifecycle}
              >
                {read.lifecycle}
              </span>
              <p>{read.reason}</p>
            </div>
          </div>
          <EvidenceChips sources={read.factors.map(({ source }) => source)} />
          <p className="research-note">
            NecFlow combines the available price, holder, and trading signals into a score out of 100. A lower score means those measurements meet fewer of NecFlow’s health rules. Missing inputs affect how much confidence to put in the score.
          </p>
          <p className="research-note">
            {read.factors.length} of {Object.keys(healthRules.inputs).length}{' '}
            factors scored.
            {holders.loading || pool.loading
              ? ' Checking holder history and pool coverage.'
              : read.missing.length > 0
                ? ` Unscored: ${read.missing.join(', ').toLowerCase()}.`
                : ''}
          </p>
          <details className="analytics-details">
            <summary>How the score works</summary>
            <p className="research-note">
              The score averages the available factors by weight. Sparse charts
              or missing inputs lower confidence. Drawdown uses the highest
              recorded price in the selected chart window.
            </p>
            <dl className="health-factors">
              {Object.values(healthRules.inputs).map((rule) => {
                const factor = read.factors.find(
                  ({ label }) => label === rule.label,
                );
                return (
                  <div key={rule.label}>
                    <dt>
                      {rule.label} <span>· {rule.weight}% weight</span>
                    </dt>
                    <dd>
                      {factor?.reading ?? 'Unscored'}{' '}
                      <span>
                        · 0 points at {rule.zeroAt}%, 100 at {rule.fullAt}%
                      </span>
                    </dd>
                  </div>
                );
              })}
            </dl>
            <p className="research-note">
              Pool buy share uses at least{' '}
              {healthRules.coverage.minimumPoolSwaps} reported swaps. The
              lifecycle label follows the score bands. Growing {growing}–100,
              Plateau {plateau}–{growing - 1}, Bleeding {bleeding}–{plateau - 1}
              , Dying 0–{bleeding - 1}.
            </p>
          </details>
          <div className="health-outlook">
            <h3>Conditional outlook</h3>
            <p className="research-note">
              Confidence reflects the available inputs for this read.
            </p>
            <div className="health-scenarios">
              {read.outlook.map((caseRead) => (
                <InsightCard
                  key={caseRead.title}
                  {...caseRead}
                  evidence="Inferred"
                  confidence={read.confidence}
                />
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

export function Overview({ token }: { token: TokenProfile }) {
  const security = useMarket<TokenSecurity>(token.address ? { op: 'token-security', token: token.address } : null);
  const [days, setDays] = useState<HistoryRange>(
    token.source === 'GeckoTerminal' ? 1 : 30,
  );
  const history = useMarket<History>({
    op: 'chart',
    token: token.id,
    days: String(days),
  });
  return (
    <>
      <section
        className="research-panel price-panel"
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
        <p className="research-note">Market cap estimates the dollar value of tokens in circulation. The 24-hour volume adds up the value traded during the latest day. Those two figures describe different things, so a small market can still have a busy trading day.</p>
        <DataCredit onchain={history.data?.source.includes('GeckoTerminal')} />
        {history.data?.source.includes('GeckoTerminal') && token.source === 'CoinGecko' && <p className="research-note"><DataCredit /></p>}
      </section>
      <MarketRead token={token} history={history} days={days} />
      <HealthRead token={token} history={history} days={days} />
      <section className="research-panel token-brief">
        <div className="research-heading">
          <span className="panel-icon">
            <Activity size={19} />
          </span>
          <div>
            <h2>Technical brief</h2>
            <p>{token.source} market coverage</p>
          </div>
          <EvidenceTag status="Observed" />
        </div>
        <p>
          {token.description ||
            `${token.name} is a Solana asset covered by ${token.source}. An issuer description is unavailable for this listing.`}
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
        <div className="migration-read-block">
          <h3>Token controls</h3>
          {security.data && Object.values(security.data).some(value => value !== null) ? <>
            <EvidenceTag status="Observed" />
            <dl className="brief-facts">
              <Metric title="Mint authority">{security.data.mintAuthority === null ? 'Unavailable' : security.data.mintAuthority ? 'Enabled' : 'Disabled'}</Metric>
              <Metric title="Freeze authority">{security.data.freezeAuthority === null ? 'Unavailable' : security.data.freezeAuthority ? 'Enabled' : 'Disabled'}</Metric>
              <Metric title="Honeypot flag">{security.data.honeypot === null ? 'Unavailable' : security.data.honeypot ? 'Flagged' : 'No flag reported'}</Metric>
            </dl>
            <DataCredit onchain />
          </> : <EvidenceState loading={security.loading} reason={security.error ?? 'CoinGecko returned no token control fields.'} />}
        </div>
        <a
          className="text-link"
          href={token.sourceUrl}
          target="_blank"
          rel="noreferrer"
        >
          Open token source <ArrowUpRight size={15} />
        </a>
      </section>
    </>
  );
}

export function CommunityAnalysis({
  token,
  tokenRef,
  traceState,
}: {
  token: TokenProfile;
  tokenRef: string;
  traceState: EvidenceLoad<MigrationTrace>;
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
          {!state.loading && <EvidenceTag status={holding?.count != null || points.length || holding?.top10 != null ? 'Observed' : 'Unavailable'} />}
        </div>
        <DataCredit onchain />
        {state.loading || state.error ? (
          <DataStatus {...state} />
        ) : (
          <>
            {points.length > 0 ? (
              <SeriesChart
                points={points}
                format={(value) => number.format(Math.round(value))}
                name="Holding addresses"
              />
            ) : (
              <DataStatus empty={holding?.detail} />
            )}
            <dl className="market-metrics">
              <Metric title="Latest reported holders">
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
            <p className="research-note">
              {growth !== null && points.length > 1 && `Addresses with a balance went from ${number.format(earliest!)} on ${dateLabel.format(points[0][0])} to ${number.format(latest!)} on ${dateLabel.format(points[points.length - 1][0])}. `}
              {holding?.top10 != null && `The ten largest addresses hold ${holding.top10.toFixed(1)}% of the supply reported by CoinGecko. That shows how much of the balance sits in the largest addresses. `}
              Changes in address counts can come from buyers, sellers, transfers, or wallets splitting balances.
            </p>
            <p className="research-note">
              {holding?.count != null && latest !== undefined && (
                <>
                  Last chart observation on{' '}
                  {dateLabel.format(points.at(-1)![0])} UTC.{' '}
                </>
              )}
              A holder is an address with a balance. Custodians and pools can
              represent many people, and one person can control several
              addresses.
            </p>
          </>
        )}
      </section>
      <TradingActivity key={token.id} token={token} />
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
          Retention asks how many of the original addresses still held the token later. To measure that, we would need to compare the same addresses on both dates. This panel measures the total at each observation.
        </p>
        <EvidenceTag status={growth === null ? 'Unavailable' : 'Derived'} />
        <DataCredit onchain />
      </section>
      <section className="research-panel evidence-summary">
        <div className="research-heading">
          <span className="panel-icon">
            <Users size={18} aria-hidden="true" />
          </span>
          <div>
            <h2>Where sellers traded next</h2>
            <p>Address-level coverage</p>
          </div>
        </div>
        {traceState.data?.pool && <Coverage trace={traceState.data} side="sell" />}
        {traceState.data?.pool && <TraceCredit trace={traceState.data} />}
        {traceState.data ? <LaterBuyRows trace={traceState.data} /> :
          <EvidenceState loading={traceState.loading} reason={traceState.error ?? 'No Solana mint address is available for tracing.'}
            retry={traceState.error ? traceState.retry : undefined} />}
        <WorkspaceLink
          view="migration-timeline"
          token={tokenRef}
          className="text-link"
        >
          Open Migration Timeline <ArrowUpRight size={15} aria-hidden="true" />
        </WorkspaceLink>
      </section>
      <CommunityPreviews mint={token.address} traceState={traceState} />
    </>
  );
}
