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
  const amount = (value: number) => basis === 'usd' ? usd(value) : `${number.format(value)} swaps`;
  const flows = basis === 'usd'
    ? `In the last ${span}, buyers put ${amount(entries)} into ${symbol} and sellers took out ${amount(exits)}.`
    : `In the last ${span}, ${symbol} had ${number.format(entries)} buys and ${number.format(exits)} sells.`;
  const light = basis === 'usd' && entries + exits < 1_000 ? ' Trading is light, so a few trades can swing this reading.' : '';
  const s = score ?? 50;
  if (s < 45) return { tone: 'exit', label: s <= 25 ? 'Exit dominance' : 'Exit lean',
    detail: `${flows} Sellers are in control: ${100 - s}% of the ${basis === 'usd' ? 'volume' : 'swaps'} was selling.${light}` };
  if (s > 55) return { tone: 'entry', label: s >= 75 ? 'Entry dominance' : 'Entry lean',
    detail: `${flows} Buyers are in control: ${s}% of the ${basis === 'usd' ? 'volume' : 'swaps'} was buying.${light}` };
  return { tone: 'neutral', label: 'Two-way flow', detail: `${flows} Buying and selling are roughly even.${light}` };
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
        <span>Exits</span><span>Entries</span>
      </div>
    </div>
  );
}

const tradeTime = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });

function IndexReading({ reading, symbol }: { reading: MigrationIndexReading; symbol: string }) {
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
      <dl className="migration-index-breakdown">
        <div><dt>{basis === 'usd' ? 'Buy volume (USD)' : 'Buy swaps'}</dt><dd>{format(entries)}</dd></div>
        <div><dt>{basis === 'usd' ? 'Sell volume (USD)' : 'Sell swaps'}</dt><dd>{format(exits)}</dd></div>
      </dl>
      <div className="migration-index-source">
        <p>{number.format(sampleSize)} {coverage === 'sample' ? 'retrieved' : 'reported'} swaps in {poolName}.</p>
        {reading.pools && reading.pools.length > 1 && <ul className="pressure-pools">
          {reading.pools.map((pool, index) => <li key={index}><span>{pool.name}</span>
            <span>{format(pool.entries)} in · {format(pool.exits)} out</span></li>)}
        </ul>}
        {coverage === 'sample' && earliestTradeAt && latestTrade && (
          <p>{truncated ? 'Partial window. ' : ''}Trades span {tradeTime.format(earliestTradeAt)} to {tradeTime.format(latestTrade)} UTC.</p>
        )}
        <p>The dial shows the buy share of {basis === 'usd' ? 'trading volume' : 'swap count'} in this reading.</p>
      </div>
    </>
  );
}

export function MigrationIndex({ token }: { token: TokenProfile }) {
  const state = useMarket<MigrationIndexReading | null>(
    token.address ? { op: 'migration-index', token: token.address } : null,
    migrationRefreshSeconds * 1000,
  );

  return (
    <section className="research-panel migration-index-panel" aria-labelledby="migration-index-heading">
      <div className="research-heading flow-pressure-heading">
        <div>
          <h2 id="migration-index-heading">Flow Pressure</h2>
          <p>Compare buys and sells over the last {migrationIndexMinutes} minutes.</p>
        </div>
      </div>
      {state.data ? (
        <>
          {state.error && <DataStatus error={'Showing the last reading. ' + state.error} retry={state.retry} />}
          <IndexReading key={state.data.poolAddress} reading={state.data} symbol={token.symbol} />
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
