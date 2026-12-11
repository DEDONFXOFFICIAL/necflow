'use client';

import { useEffect, useRef, useState } from 'react';
import {
  migrationIndexMinutes,
  migrationRefreshSeconds,
  minimumMigrationSwaps,
  type MigrationIndexReading,
} from '../lib/migration-index';
import { number, usd, type TokenProfile } from '../lib/market-types';
import { DataStatus } from './market-analysis';
import { useMarket } from './use-market';

const center = { x: 180, y: 154 };
const sweep = 112;
const angleFor = (score: number) => -sweep + (score / 100) * 2 * sweep;
const rotation = (angle: number) => 'rotate(' + angle + ' ' + center.x + ' ' + center.y + ')';

function dialPoint(score: number, radius: number) {
  const radians = (angleFor(score) * Math.PI) / 180;
  return { x: center.x + radius * Math.sin(radians), y: center.y - radius * Math.cos(radians) };
}

const bands = [
  { name: 'exit', start: 0, end: 44 },
  { name: 'neutral', start: 45, end: 55 },
  { name: 'entry', start: 56, end: 100 },
] as const;

const arcs = bands.map(({ name, start, end }) => {
  const from = dialPoint(start, 125);
  const to = dialPoint(end, 125);
  return { name, path: 'M ' + from.x + ' ' + from.y + ' A 125 125 0 0 1 ' + to.x + ' ' + to.y };
});

const ticks = Array.from({ length: 21 }, (_, index) => {
  const score = index * 5;
  const major = index % 5 === 0;
  return { score, major, inner: dialPoint(score, major ? 102 : 109), outer: dialPoint(score, 115) };
});

function PressureNeedle({ score }: { score: number }) {
  const target = angleFor(score);
  const [initialAngle] = useState(target);
  const shown = useRef(initialAngle);
  const needle = useRef<SVGGElement>(null);

  useEffect(() => {
    const element = needle.current;
    if (!element || shown.current === target) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let previousTime = 0;
    let onScreen = true;

    function draw(angle: number) {
      shown.current = angle;
      element?.setAttribute('transform', rotation(angle));
    }

    function advance(now: number) {
      const elapsed = previousTime ? Math.min(0.05, Math.max(0, (now - previousTime) / 1000)) : 0;
      previousTime = now;
      const next = shown.current + (target - shown.current) * (1 - Math.exp(-13 * elapsed));
      if (Math.abs(target - next) < 0.15) {
        draw(target);
        frame = 0;
      } else {
        draw(next);
        frame = window.requestAnimationFrame(advance);
      }
    }

    function sync() {
      window.cancelAnimationFrame(frame);
      frame = 0;
      previousTime = 0;
      if (reducedMotion.matches || document.hidden || !onScreen) draw(target);
      else if (shown.current !== target) frame = window.requestAnimationFrame(advance);
    }

    const observer = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting;
        sync();
      })
      : undefined;
    if (observer) observer.observe(element.ownerSVGElement ?? element);
    else sync();
    document.addEventListener('visibilitychange', sync);
    reducedMotion.addEventListener('change', sync);
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', sync);
      reducedMotion.removeEventListener('change', sync);
      window.cancelAnimationFrame(frame);
    };
  }, [target]);

  return (
    <g className="flow-pressure-needle" transform={rotation(initialAngle)} ref={needle}>
      <path d="M180 53 184 150 180 169 176 150Z" />
    </g>
  );
}

function describePressure(reading: MigrationIndexReading, symbol: string) {
  const { score, basis, entries, exits, windowMinutes } = reading;
  const span = windowMinutes === 60 ? 'hour' : `${windowMinutes} minutes`;
  const people = basis === 'wallets';
  const flows = people
    ? `In the last ${span}, ${number.format(entries)} wallets bought ${symbol} and ${number.format(exits)} sold.`
    : basis === 'usd'
      ? `In the last ${span}, buys came to ${usd(entries)} and sells to ${usd(exits)}.`
      : `In the last ${span}, ${symbol} had ${number.format(entries)} buys and ${number.format(exits)} sells.`;
  const unit = people ? 'wallets trading' : basis === 'usd' ? 'volume' : 'swaps';
  const light = people && entries + exits < 40 ? ' Few wallets traded, so a handful can swing this reading.' : '';
  const ratio = reading.sizeRatio;
  const size = people && ratio && ratio >= 1.5 ? ` Sells are bigger than buys: a typical sell is ${ratio.toFixed(1)}× a typical buy, so a few large holders are selling into the crowd.`
    : people && ratio && ratio <= 0.67 ? ` Buys are bigger than sells: a typical buy is ${(1 / ratio).toFixed(1)}× a typical sell.` : '';
  const s = score ?? 50;
  if (s < 45) return { tone: 'exit', label: s <= 30 ? 'Sellers dominate' : 'Sellers lead',
    detail: `${flows} ${100 - s}% of the ${unit} were selling.${size}${light}` };
  if (s > 55) return { tone: 'entry', label: s >= 70 ? 'Buyers dominate' : 'Buyers lead',
    detail: `${flows} ${s}% of the ${unit} were buying.${size}${light}` };
  return { tone: 'neutral', label: 'Even', detail: `${flows} Buyers and sellers are roughly even.${size}${light}` };
}

const windowNames = { m5: '5 min', m15: '15 min', h1: '1 hour' } as const;

/** 5 minutes, 15 minutes and an hour side by side, and which way the crowd is moving. */
function PressureWindows({ reading, symbol }: { reading: MigrationIndexReading; symbol: string }) {
  const rows = reading.windows ?? [];
  if (!rows.length) return null;
  const recent = rows.find(row => row.window === 'm5')?.score;
  const hour = rows.find(row => row.window === 'h1')?.score;
  const shift = recent != null && hour != null ? recent - hour : null;
  const trend = shift === null ? null : shift >= 5
    ? `Buyers are picking up: ${recent}% of wallets bought ${symbol} in the last 5 minutes, against ${hour}% over the hour.`
    : shift <= -5 ? `Sellers are picking up: ${recent}% of wallets bought ${symbol} in the last 5 minutes, against ${hour}% over the hour.`
      : `Steady: the last 5 minutes look like the past hour.`;
  return (
    <div className="pressure-windows">
      <ul>
        {rows.map(row => (
          <li key={row.window} data-tone={row.score === null ? undefined : row.score > 55 ? 'entry' : row.score < 45 ? 'exit' : 'neutral'}>
            <span>{windowNames[row.window]}</span>
            <strong>{row.score === null ? '—' : `${row.score}%`}</strong>
            <span className="pressure-window-bar" aria-hidden="true"><i style={{ width: `${row.score ?? 0}%` }} /></span>
            <small>{number.format(row.buyers)} buying · {number.format(row.sellers)} selling</small>
          </li>
        ))}
      </ul>
      {trend && <p>{trend}</p>}
    </div>
  );
}

/** The reading every 15 seconds since this page opened, so the movement shows as it happens. */
function PressureTrail({ points }: { points: { at: number; score: number }[] }) {
  if (points.length < 2) return <p className="pressure-trail-wait">The live trail starts after the next update, about every {migrationRefreshSeconds} seconds.</p>;
  const first = points[0].at;
  const span = Math.max(1, points.at(-1)!.at - first);
  const x = (at: number) => ((at - first) / span) * 300;
  // Zoom around the 50% line so a few points of movement show, while even stays in the middle.
  const reach = Math.max(4, ...points.map(point => Math.abs(point.score - 50))) * 1.15;
  const y = (score: number) => 35 - ((score - 50) / reach) * 35;
  const line = points.map(point => `${x(point.at).toFixed(1)},${y(point.score).toFixed(1)}`).join(' ');
  const last = points.at(-1)!;
  const minutes = Math.max(1, Math.round(span / 60_000));
  return (
    <figure className="pressure-trail">
      <figcaption>Live since you opened this page ({minutes} min): buyers&apos; share of wallets, updated every {migrationRefreshSeconds} seconds</figcaption>
      <svg viewBox="0 0 300 70" preserveAspectRatio="none" role="img"
        aria-label={`Buyers' share moved from ${points[0].score}% to ${last.score}% over ${minutes} minutes`}>
        <line className="pressure-trail-mid" x1="0" x2="300" y1="35" y2="35" />
        <polyline className="pressure-trail-line" points={line} vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="pressure-trail-axis"><span>{points[0].score}% at first</span><span>Dashed line: 50% even · scale ±{Math.round(reach)} points</span><span>{last.score}% now</span></div>
    </figure>
  );
}

function PressureDial({ score, label }: { score: number | null; label?: string }) {
  return (
    <div className="flow-pressure-dial" role={score === null ? 'img' : 'meter'}
      aria-label={score === null ? 'Flow Pressure dial waiting for recent swaps' : 'Flow Pressure'}
      aria-valuemin={score === null ? undefined : 0} aria-valuemax={score === null ? undefined : 100}
      aria-valuenow={score ?? undefined} aria-valuetext={score === null ? undefined : score + ' out of 100, ' + label}>
      <svg viewBox="0 0 360 230" aria-hidden="true" focusable="false">
        {arcs.map(({ name, path }) => <path key={name} className="flow-pressure-arc" data-band={name} d={path} />)}
        {ticks.map(({ score: tick, major, inner, outer }) => (
          <line key={tick} className={major ? 'flow-pressure-tick flow-pressure-tick-major' : 'flow-pressure-tick'}
            x1={inner.x} y1={inner.y} x2={outer.x} y2={outer.y} />
        ))}
        <text x="57" y="217" className="flow-pressure-scale-label" textAnchor="middle">0</text>
        <text x="180" y="15" className="flow-pressure-scale-label" textAnchor="middle">50</text>
        <text x="303" y="217" className="flow-pressure-scale-label" textAnchor="middle">100</text>
        {score !== null && (
          <>
            <PressureNeedle score={score} />
            <circle className="flow-pressure-pivot" cx={center.x} cy={center.y} r="6" />
          </>
        )}
      </svg>
      <div className="flow-pressure-direction" aria-hidden="true">
        <span>Selling</span><span>Buying</span>
      </div>
    </div>
  );
}

const tradeTime = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });

function IndexReading({ reading, symbol, trail }: { reading: MigrationIndexReading; symbol: string; trail: { at: number; score: number }[] }) {
  const { basis, entries, exits, poolName, sampleSize, score, latestTradeAt, earliestTradeAt, coverage, truncated } = reading;
  const format = (amount: number) => basis === 'usd' ? usd(amount) : number.format(amount);
  const pressure = score === null ? null : describePressure(reading, symbol);
  const latestTrade = latestTradeAt ? new Date(latestTradeAt) : null;

  return (
    <>
      <div className="flow-pressure-reading" data-tone={pressure?.tone}>
        <PressureDial score={score} label={pressure?.label} />
        {score !== null && pressure ? (
          <div className="flow-pressure-summary">
            <div className="flow-pressure-score"><strong>{score}</strong><span> / 100</span></div>
            <h3>{pressure.label}</h3>
            <p>{pressure.detail}</p>
          </div>
        ) : (
          <DataStatus empty={`The dial needs ${minimumMigrationSwaps} swaps. This reading includes ${number.format(sampleSize)}.`} />
        )}
      </div>
      <PressureWindows reading={reading} symbol={symbol} />
      {reading.basis === 'wallets' && <PressureTrail points={trail} />}
      <dl className="migration-index-breakdown">
        <div><dt>{basis === 'wallets' ? 'Wallets buying' : basis === 'usd' ? 'Buy volume (USD)' : 'Buy swaps'}</dt><dd>{format(entries)}</dd></div>
        <div><dt>{basis === 'wallets' ? 'Wallets selling' : basis === 'usd' ? 'Sell volume (USD)' : 'Sell swaps'}</dt><dd>{format(exits)}</dd></div>
      </dl>
      <div className="migration-index-source">
        <p>{basis === 'wallets' ? `${number.format(sampleSize)} wallets traded in ${poolName}.` : `${number.format(sampleSize)} ${coverage === 'sample' ? 'retrieved' : 'reported'} swaps in ${poolName}.`}</p>
        {reading.pools && reading.pools.length > 1 && <ul className="pressure-pools">
          {reading.pools.map((pool, index) => <li key={index}><span>{pool.name}</span>
            <span>{basis === 'wallets' ? `${format(pool.entries)} buying · ${format(pool.exits)} selling` : `${format(pool.entries)} in · ${format(pool.exits)} out`}</span></li>)}
        </ul>}
        {coverage === 'sample' && earliestTradeAt && latestTrade && (
          <p>{truncated ? 'Partial window. ' : ''}Trades span {tradeTime.format(earliestTradeAt)} to {tradeTime.format(latestTrade)} UTC.</p>
        )}
        <p>{basis === 'wallets'
          ? 'The dial shows the share of wallets trading in the last 15 minutes that bought, from CoinGecko pool data refreshed about every 30 seconds. A wallet that traded in two pools counts in each.'
          : `The dial shows the buy share of ${basis === 'usd' ? 'trading volume' : 'swap count'} in this reading.`}</p>
      </div>
    </>
  );
}

export function MigrationIndex({ token }: { token: TokenProfile }) {
  const state = useMarket<MigrationIndexReading | null>(
    token.address ? { op: 'migration-index', token: token.address, by: 'wallets' } : null,
    migrationRefreshSeconds * 1000,
  );
  // Each refresh adds a point, keeping the last 15 minutes.
  const [trail, setTrail] = useState<{ at: number; score: number }[]>([]);
  const latest = state.data;
  useEffect(() => {
    if (!latest || latest.score === null || latest.basis !== 'wallets') return;
    const point = { at: latest.asOf, score: latest.score };
    setTrail(points => points.at(-1)?.at === point.at ? points
      : [...points, point].filter(item => item.at >= point.at - migrationIndexMinutes * 60_000));
  }, [latest]);

  return (
    <section className="research-panel migration-index-panel" aria-labelledby="migration-index-heading">
      <div className="research-heading flow-pressure-heading">
        <div>
          <h2 id="migration-index-heading">Flow Pressure</h2>
          <p>Are more people buying or selling right now? Wallets over the last {migrationIndexMinutes} minutes, live.</p>
        </div>
      </div>
      {state.data ? (
        <>
          {state.error && <DataStatus error={'Showing the last reading. ' + state.error} retry={state.retry} />}
          <IndexReading key={state.data.poolAddress} reading={state.data} symbol={token.symbol} trail={trail} />
        </>
      ) : state.loading ? (
        <div className="flow-pressure-loading" role="status">
          <span className="sr-only">Loading Flow Pressure</span>
          <span aria-hidden="true" />
        </div>
      ) : (
        <div className="flow-pressure-reading">
          <PressureDial score={null} />
          <DataStatus {...state} empty={token.address
            ? `No swaps are available for this pool in the last ${migrationIndexMinutes} minutes.`
            : 'This token has no verified Solana mint for pool activity.'} />
        </div>
      )}
    </section>
  );
}
