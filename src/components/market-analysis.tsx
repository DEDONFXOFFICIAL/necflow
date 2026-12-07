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
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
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
import { percent, roundedShares } from './migration-data';
import { computeHealthRead, healthRules } from './overview-insights';
import {
  ConfidenceLabel,
  EvidenceChips,
  EvidenceTag,
  InsightCard,
} from './signals';
import { useMarket } from './use-market';
import { WorkbenchSkeleton, type SkeletonKind } from './workbench-loading';
import { WorkbenchNumber } from './workbench-number';
import { WorkspaceLink } from './workspace-link';

export function DataStatus({
  loading,
  error,
  retry,
  empty,
  skeleton,
}: {
  loading?: boolean;
  error?: string;
  retry?: () => void;
  empty?: string;
  skeleton?: SkeletonKind;
}) {
  if (loading && skeleton) return <WorkbenchSkeleton kind={skeleton} />;
  return (
    <div className="data-status" role="status">
      <Info size={19} aria-hidden="true" />
      <p>
        {loading
          ? 'Loading market data…'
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
const defaultPlot = { width: 618, height: 202 };

export function SeriesChart({
  points,
  format,
  formatTick = format,
  name,
  intervalMs,
  empty,
  fitPlot = false,
  scrubTouch = false,
}: {
  points: [number, number][];
  format: (value: number) => string;
  formatTick?: (value: number) => string;
  name: string;
  intervalMs?: number;
  empty?: string;
  fitPlot?: boolean;
  scrubTouch?: boolean;
}) {
  const [active, setActive] = useState<number | null>(null);
  const [plot, setPlot] = useState(defaultPlot);
  const svg = useRef<SVGSVGElement>(null);
  const hasPoints = points.length > 0;

  useEffect(() => {
    const element = svg.current;
    if (!fitPlot || !hasPoints || !element) return;
    const resize = () => {
      const { clientWidth: width, clientHeight: height } = element;
      if (width <= chartLeft + 36 || height <= 64) return;
      setPlot((old) => old.width === width && old.height === height ? old : { width, height });
    };
    resize();
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(resize);
      observer.observe(element);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [fitPlot, hasPoints]);

  const { width, height } = fitPlot ? plot : defaultPlot;
  const chartRight = width - 18;
  const chartTop = 16;
  const chartBottom = height - 32;
  const geometry = useMemo(() => {
    if (!points.length) return null;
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
        : chartLeft + ((time - first) / (last - first)) * (chartRight - chartLeft);
    const y = (value: number) =>
      chartBottom - ((value - floor) / (ceiling - floor || 1)) * (chartBottom - chartTop);
    const line = points.map(([time, value], position) =>
      `${position ? 'L' : 'M'}${x(time).toFixed(2)} ${y(value).toFixed(2)}`,
    ).join(' ');
    return { x, y, line, first, last, ticks: [floor, (floor + ceiling) / 2, ceiling] };
  }, [points, chartRight, chartBottom, chartTop]);

  if (!geometry) return <DataStatus empty={empty} />;
  const { x, y, line, first, last, ticks } = geometry;
  const hasSeries = points.length > 1;
  const index = Math.min(points.length - 1, active ?? points.length - 1);
  const [time, value] = points[index];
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
        (((event.clientX - rect.left) / rect.width) * width - chartLeft) /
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
      data-inspecting={active !== null}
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
        ref={svg}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
        onPointerMove={(event) => {
          if (event.pointerType === 'mouse' || (
            scrubTouch && event.currentTarget.hasPointerCapture(event.pointerId)
          )) inspect(event);
        }}
        onPointerDown={(event) => {
          if (scrubTouch && event.pointerType !== 'mouse') {
            event.currentTarget.setPointerCapture(event.pointerId);
          }
          inspect(event);
        }}
        onPointerLeave={(event) => {
          if (!scrubTouch || event.pointerType === 'mouse') setActive(null);
        }}
      >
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
        {hasSeries && <path d={line} className="holder-line" />}
        <line
          className="holder-guide"
          x1={x(time)}
          x2={x(time)}
          y1={chartTop}
          y2={chartBottom}
        />
        <circle className="holder-dot" cx={x(time)} cy={y(value)} r="4" />
        {hasSeries ? (
          <>
            <text x={chartLeft} y={height - 9}>
              {axisDate(first)}
            </text>
            <text x={chartRight} y={height - 9} textAnchor="end">
              {axisDate(last)}
            </text>
          </>
        ) : (
          <text x={x(time)} y={height - 9} textAnchor="middle">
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
    value == null ? 'n/a' : number.format(value);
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
      </div>
      {activity.loading || activity.error ? (
        <DataStatus {...activity} skeleton="table" />
      ) : pool ? (
        <>
          <h3 className="community-buy-sell-title">Buy vs sell</h3>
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
            Counts cover one pool. An address can appear on both sides.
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
                  skeleton="table"
                  empty="GeckoTerminal lists no recent swaps for this token in the selected pool."
                />
              ) : (
                <>
                  <p className="research-note">
                    GeckoTerminal reports these swaps for {token.symbol} in UTC.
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
        <DataStatus empty="GeckoTerminal has no pool data for this token." />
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
      </div>
      {change === null ? (
        <DataStatus
          {...history}
          skeleton="copy"
          empty="A trend needs at least two recorded prices."
        />
      ) : (
        <dl className="analysis-read">
          <div>
            <dt>What changed</dt>
            <dd>
              {token.symbol}{' '}
              {range === 0 ? 'was flat' : `moved ${changePercent(change)}`}{' '}
              across the available chart observations.
            </dd>
          </div>
          <div>
            <dt>What it suggests</dt>
            <dd>
              {diverges
                ? daily > 0
                  ? 'The price rose over 24h and fell across the full chart period.'
                  : 'The price fell over 24h and rose across the full chart period.'
                : zone
                  ? `The latest close sits in the ${zone} of the observed range.`
                  : 'The recorded prices stayed flat over this period.'}
            </dd>
          </div>
          <div>
            <dt>What to watch</dt>
            <dd>
              {high > low
                ? `Watch for a close above ${usd(high)} or below ${usd(low)}.`
                : 'Watch for additional closes to establish a price range.'}{' '}
              Volume history is unavailable in this chart.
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
  const waiting = history.loading || holders.loading || pool.loading;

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
          {!waiting && <ConfidenceLabel level={read.confidence} />}
        </div>
      </div>
      {waiting ? (
        <WorkbenchSkeleton kind="metrics" label="Loading health inputs" />
      ) : read.score === null ? (
        <DataStatus {...history} empty={read.reason} />
      ) : (
        <>
          <div className="health-score">
            <div
              className="health-score-value"
              aria-label={`Health score ${read.score} out of 100`}
            >
              <strong><WorkbenchNumber value={read.score} /></strong>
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
            {read.factors.length} of {Object.keys(healthRules.inputs).length}{' '}
            factors scored.
            {read.missing.length > 0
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
              More complete price, holder, and pool data can raise confidence.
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

const compactMoney = (value: number) => usd(value, true);
const rankLabel = (value: number) => '#' + number.format(value);
const shareLabel = (value: number) => value.toFixed(1) + '%';

export function Overview({ token }: { token: TokenProfile }) {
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
                {range === 1 ? '24h' : range + 'd'}
              </button>
            ))}
          </div>
        </div>
        <div className="overview-price-stage">
          {history.loading || history.error ? (
            <DataStatus {...history} skeleton="chart" />
          ) : (
            <SeriesChart
              points={history.data?.points ?? []}
              format={usd}
              formatTick={(value) => usd(value, true)}
              name={`${token.symbol} price`}
              intervalMs={history.data?.intervalMs}
              empty="No recorded prices are available in this range."
              fitPlot
              scrubTouch
            />
          )}
        </div>
        <dl
          className="market-metrics overview-chart-metrics"
          aria-label="Latest market statistics"
        >
          <Metric title="Price"><WorkbenchNumber value={token.price} format={usd} /></Metric>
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
              <WorkbenchNumber value={token.change} format={changePercent} />
            </span>
          </Metric>
          <Metric title="Market cap"><WorkbenchNumber value={token.cap} format={compactMoney} /></Metric>
          <Metric title="24h volume"><WorkbenchNumber value={token.volume} format={compactMoney} /></Metric>
        </dl>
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
        </div>
        <p>
          {token.description ||
            `${token.source} lists ${token.name} on Solana. The listing has no issuer description.`}
        </p>
        <dl className="brief-facts">
          <div>
            <dt>CoinGecko rank</dt>
            <dd>
              <WorkbenchNumber value={token.rank} empty="Unavailable" format={rankLabel} />
            </dd>
          </div>
          <div>
            <dt>Circulating supply</dt>
            <dd>
              <WorkbenchNumber value={token.supply} empty="Unavailable" />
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
          <DataStatus {...state} skeleton="chart" />
        ) : (
          <>
            {points.length > 0 ? (
              <SeriesChart
                points={points}
                format={(value) => number.format(Math.round(value))}
                name="Holding addresses"
                fitPlot
                scrubTouch
              />
            ) : (
              <DataStatus empty={holding?.detail} />
            )}
            <dl className="market-metrics">
              <Metric title="Latest reported holders">
                <WorkbenchNumber value={holding?.count ?? latest} />
              </Metric>
              <Metric title="Peak in available history">
                <WorkbenchNumber value={peak} />
              </Metric>
              <Metric title="Change over available history">
                <WorkbenchNumber value={growth} format={changePercent} />
              </Metric>
              <Metric title="Top 10 supply share">
                <WorkbenchNumber value={holding?.top10} format={shareLabel} />
              </Metric>
            </dl>
            <p className="research-note">
              {holding?.count != null && latest !== undefined && (
                <>
                  Last chart observation on{' '}
                  {dateLabel.format(points.at(-1)![0])} UTC.{' '}
                </>
              )}
              CoinGecko counts addresses with a token balance.
              One person can control several addresses, and a pool or custodian can hold tokens for many people.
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
        {state.loading || state.error ? <DataStatus {...state} skeleton="copy" /> : <p>
          {growth === null
            ? `Holder data is too sparse to measure change for ${token.symbol}.`
            : `Reported holding addresses changed ${changePercent(growth)} across the available observations.`}{' '}
          Retention requires tracking the same cohort over time. NecFlow has no
          verified cohort-retention dataset for this token.
        </p>}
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
        <p>
          To trace destinations, match sellers to their later swaps across pools.
          NecFlow has no address-linked destinations for {token.symbol}.
        </p>
        <WorkspaceLink
          view="migration-timeline"
          token={tokenRef}
          className="text-link"
        >
          Explore example pathways <ArrowUpRight size={15} aria-hidden="true" />
        </WorkspaceLink>
      </section>
      <CommunityPreviews tokenId={token.id} />
    </>
  );
}
