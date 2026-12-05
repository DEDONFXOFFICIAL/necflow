'use client';

import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  ChartNoAxesCombined,
  GitBranch,
} from 'lucide-react';
import {
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import {
  allocationByGroup,
  compact,
  count,
  evidenceName,
  holderHistory,
  money,
  percent,
  shortDate,
  signedPercent,
  totalAmount,
  type Evidence,
  type Migration,
} from './migration-data';
import type { Token } from './tokens';

const periods = [7, 30, 90] as const;
const distributions: { id: Evidence; label: string }[] = [
  { id: 'capital', label: 'Capital' },
  { id: 'community', label: 'Community' },
  { id: 'transfer', label: 'Venues' },
];

function HolderChart({
  days,
}: {
  days: ReturnType<typeof holderHistory>['days'];
}) {
  const [range, setRange] = useState<(typeof periods)[number]>(30);
  const [cursor, setCursor] = useState<number | null>(null);
  const [width, setWidth] = useState(650);
  const chart = useRef<HTMLDivElement>(null);
  const gradient = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const points = days.slice(-range);
  const axis = { left: 46, right: width - 16, top: 13, bottom: 175 };
  useLayoutEffect(() => {
    const element = chart.current!;
    const measure = () => setWidth(Math.max(210, element.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const rawStep = Math.max(...points.map((point) => point.value)) / 3;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const ratio = rawStep / magnitude;
  const step =
    (ratio <= 1 ? 1 : ratio <= 2 ? 2 : ratio <= 5 ? 5 : 10) * magnitude;
  const ceiling = step * 3;
  const x = (index: number) =>
    axis.left + (index / (points.length - 1)) * (axis.right - axis.left);
  const y = (value: number) =>
    axis.bottom - (value / ceiling) * (axis.bottom - axis.top);
  const line = points
    .map(
      ({ value }, index) =>
        `${index ? 'L' : 'M'}${x(index).toFixed(2)} ${y(value).toFixed(2)}`,
    )
    .join(' ');
  const selected = Math.min(cursor ?? points.length - 1, points.length - 1);
  const point = points[selected];

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    const target = {
      ArrowLeft: selected - 1,
      ArrowRight: selected + 1,
      Home: 0,
      End: points.length - 1,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    setCursor(Math.min(Math.max(target, 0), points.length - 1));
  }

  return (
    <article className="holder-panel">
      <header className="insight-panel-heading">
        <div>
          <h3>Holder history</h3>
          <p>Simulated addresses holding the token</p>
        </div>
        <div
          className="flow-filters chart-switch"
          role="group"
          aria-label="Holder history range"
        >
          {periods.map((days) => (
            <button
              type="button"
              key={days}
              aria-pressed={range === days}
              onClick={() => {
                setRange(days);
                setCursor(null);
              }}
            >
              {days}D
            </button>
          ))}
        </div>
      </header>
      <div
        className="holder-chart"
        ref={chart}
        role="group"
        tabIndex={0}
        aria-label={`Simulated holders on ${shortDate.format(point.date)}, ${count.format(point.value)}. Use arrow keys to explore.`}
        onKeyDown={onKey}
      >
        <div className="chart-readout">
          <span>{shortDate.format(point.date)}</span>
          <strong>{count.format(point.value)}</strong>
          <span>holders</span>
        </div>
        <svg
          viewBox={`0 0 ${width} 204`}
          preserveAspectRatio="none"
          aria-hidden="true"
          onPointerMove={(event) => {
            if (event.pointerType !== 'mouse' && event.buttons === 0) return;
            const rect = event.currentTarget.getBoundingClientRect();
            const chartX = ((event.clientX - rect.left) / rect.width) * width;
            setCursor(
              Math.max(
                0,
                Math.min(
                  points.length - 1,
                  Math.round(
                    ((chartX - axis.left) / (axis.right - axis.left)) *
                      (points.length - 1),
                  ),
                ),
              ),
            );
          }}
          onPointerDown={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            const ratio =
              (((event.clientX - rect.left) / rect.width) * width - axis.left) /
              (axis.right - axis.left);
            setCursor(
              Math.max(
                0,
                Math.min(
                  points.length - 1,
                  Math.round(ratio * (points.length - 1)),
                ),
              ),
            );
          }}
        >
          <defs>
            <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity=".29" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, step, 2 * step, ceiling].map((value) => (
            <g key={value}>
              <line
                x1={axis.left}
                x2={axis.right}
                y1={y(value)}
                y2={y(value)}
                className="holder-grid"
              />
              <text x={axis.left - 9} y={y(value) + 4} textAnchor="end">
                {compact.format(value)}
              </text>
            </g>
          ))}
          <path
            d={`${line} L${axis.right} ${axis.bottom} H${axis.left} Z`}
            fill={`url(#${gradient})`}
          />
          <path d={line} className="holder-line" />
          <line
            className="holder-guide"
            x1={x(selected)}
            x2={x(selected)}
            y1={axis.top}
            y2={axis.bottom}
          />
          <circle
            className="holder-dot"
            cx={x(selected)}
            cy={y(point.value)}
            r={4}
          />
          {[0, Math.floor((points.length - 1) / 2), points.length - 1].map(
            (index, tick) => (
              <text
                key={index}
                x={x(index)}
                y={199}
                textAnchor={
                  tick === 0 ? 'start' : tick === 2 ? 'end' : 'middle'
                }
              >
                {shortDate.format(points[index].date)}
              </text>
            ),
          )}
        </svg>
      </div>
    </article>
  );
}

export function CommunityIntelligence({
  token,
  date,
  migration,
}: {
  token: Token;
  date: number;
  migration: Migration;
}) {
  const [evidence, setEvidence] = useState<Evidence>('capital');
  const history = useMemo(() => holderHistory(token, date), [token, date]);
  const split = allocationByGroup(migration.destinations, evidence);
  const leading = allocationByGroup(
    migration.destinations.filter(({ to }) => !!to.token),
    'capital',
  )[0];
  const transfers = totalAmount(
    migration.destinations.filter((flow) => flow.evidence === 'transfer'),
  );
  const distanceToPeak = 1 - history.current / history.peak.value;
  const direction =
    history.change > 0
      ? 'grew'
      : history.change < 0
        ? 'declined'
        : 'held steady';
  const changeMessage =
    history.change === 0
      ? 'held steady'
      : `${direction} ${percent.format(Math.abs(history.change))}`;

  return (
    <section
      className="intelligence glass-panel"
      aria-labelledby="intelligence-title"
    >
      <header className="intelligence-heading">
        <span className="panel-icon">
          <ChartNoAxesCombined size={20} aria-hidden="true" />
        </span>
        <div>
          <h2 id="intelligence-title">Community Intelligence</h2>
          <p>
            {token.symbol} · Snapshot ending {shortDate.format(date)}
          </p>
        </div>
        <span className="simulation-label">
          <span className="status-dot" /> Simulated analytics
        </span>
      </header>
      <dl className="intelligence-metrics">
        <div>
          <dt>Current holders</dt>
          <dd>{count.format(history.current)}</dd>
          <dd className="metric-note">As of {shortDate.format(date)}</dd>
        </div>
        <div>
          <dt>Peak holders</dt>
          <dd>{count.format(history.peak.value)}</dd>
          <dd className="metric-note">
            {shortDate.format(history.peak.date)} · 90-day high
          </dd>
        </div>
        <div>
          <dt>30-day holder change</dt>
          <dd data-direction={history.change < 0 ? 'down' : 'up'}>
            {history.change < 0 ? (
              <ArrowDownRight size={21} />
            ) : (
              <ArrowUpRight size={21} />
            )}
            {signedPercent.format(history.change)}
          </dd>
          <dd className="metric-note">Change in holding addresses</dd>
        </div>
      </dl>
      <div className="intelligence-grid">
        <HolderChart days={history.days} />
        <article className="distribution-panel">
          <header className="insight-panel-heading">
            <div>
              <h3>Migration distribution</h3>
              <p>
                Share of illustrative outgoing{' '}
                {evidence === 'capital'
                  ? 'proceeds'
                  : evidence === 'community'
                    ? 'community activity'
                    : 'venue transfers'}
              </p>
            </div>
            <GitBranch size={17} aria-hidden="true" />
          </header>
          <div
            className="flow-filters chart-switch"
            role="group"
            aria-label="Distribution evidence"
          >
            {distributions.map(({ id, label }) => (
              <button
                type="button"
                key={id}
                aria-pressed={evidence === id}
                onClick={() => setEvidence(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <ul className="distribution-list" data-evidence={evidence}>
            {split.map(({ id, label, amount, share }) => (
              <li key={id}>
                <div>
                  <span>{label}</span>
                  <span>
                    {money.format(amount)}{' '}
                    <strong>{percent.format(share)}</strong>
                  </span>
                </div>
                <div className="distribution-track" aria-hidden="true">
                  <i style={{ width: `${share * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
          {!split.length && (
            <p className="insight-empty">
              No {evidenceName[evidence].toLowerCase()} in this scenario.
            </p>
          )}
        </article>
      </div>
      <div className="intelligence-reading">
        <Activity size={18} aria-hidden="true" />
        <div>
          <h3>What this scenario shows</h3>
          <p>
            {token.symbol} {changeMessage} over 30 days and ended{' '}
            {distanceToPeak > 0
              ? `${percent.format(distanceToPeak)} below its 90-day holder peak`
              : 'at its 90-day holder peak'}
            . Holder counts track addresses with a balance. One person can
            control several addresses, and a shared address can represent many
            people.
          </p>
          <p>
            {leading
              ? `${leading.label} received the largest share of capital assigned to a token group (${percent.format(leading.share)} of assigned capital). `
              : ''}
            {money.format(migration.retained)} was modeled as retained and{' '}
            {money.format(migration.unresolved)} had an unresolved destination.
            Subsequent community purchases have an unverified funding source and
            are measured separately.
          </p>
          <p>
            The scenario shows {money.format(transfers)} moving to exchanges or
            bridges. Venue transfers describe where funds passed through. Fresh
            capital represents hypothetical external funding entering the
            selected token.
          </p>
        </div>
      </div>
    </section>
  );
}
