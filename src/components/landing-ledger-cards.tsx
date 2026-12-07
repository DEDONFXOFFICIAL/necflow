'use client';

import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { defaultToken, usd, workspaceUrl, type History } from '../lib/market-types';
import { DataStatus, SeriesChart } from './market-analysis';
import { DemoBadge, EvidenceChips, EvidenceTag } from './signals';
import { useMarket } from './use-market';

type Point = { x: number; y: number };
type Destination = { symbol: string; amount: string };
type RouteNode = { symbol: string; amount?: string };

const positions: Point[] = [
  { x: 19, y: 50 },
  { x: 79, y: 18 },
  { x: 79, y: 50 },
  { x: 79, y: 82 },
];

const moves: Record<string, Point> = {
  ArrowLeft: { x: -4, y: 0 },
  ArrowRight: { x: 4, y: 0 },
  ArrowUp: { x: 0, y: -5 },
  ArrowDown: { x: 0, y: 5 },
};

function routePath(start: Point, end: Point) {
  const turn = (end.x - start.x) * 0.53;
  return `M ${start.x} ${start.y} C ${start.x + turn} ${start.y}, ${end.x - turn} ${end.y}, ${end.x} ${end.y}`;
}

function RouteGraph({ nodes, mode }: { nodes: RouteNode[]; mode: 'drag' | 'pulse' }) {
  const graph = useRef<HTMLDivElement>(null);
  const controls = useRef<(HTMLButtonElement | null)[]>([]);
  const paths = useRef<(SVGPathElement | null)[]>([]);
  const placed = useRef(positions.map((point) => ({ ...point })));
  const dragging = useRef<{ index: number; pointer: number; rect: DOMRect; offset: Point } | null>(null);
  const pending = useRef<Point | undefined>(undefined);
  const frame = useRef(0);
  const [hovered, setHovered] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const endpoint = hovered ?? focused ?? selected;
  const streaming = mode === 'pulse';

  useEffect(() => {
    const surface = graph.current;
    let observer: IntersectionObserver | undefined;
    if (surface && streaming && typeof IntersectionObserver === 'function') {
      observer = new IntersectionObserver(([entry]) => {
        surface.dataset.inView = String(entry.isIntersecting);
      });
      observer.observe(surface);
    }
    return () => {
      observer?.disconnect();
      cancelAnimationFrame(frame.current);
    };
  }, [streaming]);

  function paint(index: number, point: Point) {
    const next = {
      x: Math.max(14, Math.min(86, point.x)),
      y: Math.max(14, Math.min(86, point.y)),
    };
    placed.current[index] = next;
    const button = controls.current[index];
    if (button) {
      button.style.left = next.x + '%';
      button.style.top = next.y + '%';
    }
    for (let i = 1; i < nodes.length; i++) {
      if (index === 0 || index === i) {
        paths.current[i - 1]?.setAttribute('d', routePath(placed.current[0], placed.current[i]));
      }
    }
  }

  function start(event: PointerEvent<HTMLButtonElement>, index: number) {
    if (event.button !== 0 || !graph.current || dragging.current) return;
    const rect = graph.current.getBoundingClientRect();
    const point = placed.current[index];
    dragging.current = {
      index,
      pointer: event.pointerId,
      rect,
      offset: {
        x: point.x - (event.clientX - rect.left) / rect.width * 100,
        y: point.y - (event.clientY - rect.top) / rect.height * 100,
      },
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.dataset.dragging = 'true';
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragging.current;
    if (!drag || drag.pointer !== event.pointerId) return;
    pending.current = {
      x: (event.clientX - drag.rect.left) / drag.rect.width * 100 + drag.offset.x,
      y: (event.clientY - drag.rect.top) / drag.rect.height * 100 + drag.offset.y,
    };
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      if (pending.current && dragging.current) paint(dragging.current.index, pending.current);
      pending.current = undefined;
    });
  }

  function finish(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragging.current;
    if (!drag || drag.pointer !== event.pointerId) return;
    if (pending.current) paint(drag.index, pending.current);
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    pending.current = undefined;
    dragging.current = null;
    delete event.currentTarget.dataset.dragging;
  }

  function moveByKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const delta = moves[event.key];
    if (!delta) return;
    event.preventDefault();
    const point = placed.current[index];
    paint(index, { x: point.x + delta.x, y: point.y + delta.y });
  }

  return (
    <div>
      <div className="ledger-route-playground" data-mode={mode} ref={graph}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {nodes.slice(1).map((node, index) => {
            const destination = index + 1;
            const [source, target] = [positions[0], positions[destination]];
            const pulsePath = endpoint === 0 ? routePath(target, source) : routePath(source, target);
            return (
              <g key={node.symbol}>
                <path
                  ref={(el) => { paths.current[index] = el; }}
                  className="ledger-route-wire"
                  d={routePath(source, target)}
                />
                {streaming && (endpoint === 0 || endpoint === destination) && (
                  <path
                    key={endpoint}
                    className="ledger-route-pulse"
                    data-toward={nodes[endpoint].symbol}
                    pathLength={100}
                    d={pulsePath}
                  />
                )}
              </g>
            );
          })}
        </svg>
        {nodes.map(({ symbol, amount }, index) => (
          <button
            key={symbol}
            ref={(el) => { controls.current[index] = el; }}
            type="button"
            className="ledger-route-node"
            style={{ left: positions[index].x + '%', top: positions[index].y + '%' }}
            data-active={streaming && endpoint === index}
            aria-pressed={streaming ? selected === index : undefined}
            aria-label={amount ? `${symbol}, ${amount}` : `${symbol} source`}
            onPointerEnter={streaming ? (event) => {
              if (event.pointerType !== 'touch') setHovered(index);
            } : undefined}
            onPointerLeave={streaming ? () => setHovered(null) : undefined}
            onFocus={streaming ? (event) => {
              if (event.currentTarget.matches(':focus-visible')) setFocused(index);
            } : undefined}
            onBlur={streaming ? () => setFocused(null) : undefined}
            onClick={streaming ? () => setSelected((value) => value === index ? null : index) : undefined}
            onPointerDown={streaming ? undefined : (event) => start(event, index)}
            onPointerMove={streaming ? undefined : move}
            onPointerUp={streaming ? undefined : finish}
            onPointerCancel={streaming ? undefined : finish}
            onLostPointerCapture={streaming ? undefined : finish}
            onKeyDown={streaming ? undefined : (event) => moveByKey(event, index)}
          >
            {symbol}
          </button>
        ))}
      </div>
      {!streaming && (
        <button
          type="button"
          className="subtle-button ledger-route-reset"
          onClick={() => positions.forEach((point, index) => paint(index, point))}
        >
          Reset positions
        </button>
      )}
    </div>
  );
}

function PricePreview() {
  const card = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(false);
  const history = useMarket<History>(inView ? { op: 'chart', token: defaultToken, days: '7' } : null);

  useEffect(() => {
    const element = card.current;
    if (!element || typeof IntersectionObserver !== 'function') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setInView(true);
        observer.disconnect();
      }
    }, { rootMargin: '260px' });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <article className="research-panel ledger-play-card ledger-play-price" ref={card}>
      <header>
        <h3>BONK price history</h3>
        <p>Scrub the chart or use the arrow keys to read seven days of prices.</p>
        <div className="signal-labels">
          <EvidenceTag status="Observed" />
          <EvidenceChips sources={[history.data?.source ?? 'CoinGecko']} />
        </div>
      </header>
      <div className="ledger-play-chart">
        {!inView || history.loading || history.error ? (
          <DataStatus loading={!inView || history.loading} error={history.error} retry={history.retry} />
        ) : (
          <SeriesChart
            points={history.data?.points ?? []}
            intervalMs={history.data?.intervalMs}
            format={usd}
            name="BONK price"
            empty="CoinGecko has no BONK prices in this range."
            fitPlot
            scrubTouch
          />
        )}
      </div>
      <Link href={workspaceUrl('overview', defaultToken)} className="text-link" prefetch={false}>
        See price history <ArrowUpRight size={15} aria-hidden="true" />
      </Link>
    </article>
  );
}

export function LandingLedgerCards({ destinations }: { destinations: Destination[] }) {
  const nodes = [{ symbol: 'BONK' }, ...destinations.slice(0, positions.length - 1)];
  return (
    <section className="ledger-play" aria-labelledby="ledger-play-title">
      <h2 id="ledger-play-title">Inspect a route</h2>
      <div className="ledger-play-grid">
        <PricePreview />
        <article className="research-panel ledger-play-card">
          <header>
            <h3>Move the destinations</h3>
            <DemoBadge detail="NecFlow timeline model" />
            <p>Drag a token or use the arrow keys to move it.</p>
          </header>
          <RouteGraph nodes={nodes} mode="drag" />
        </article>
        <article className="research-panel ledger-play-card">
          <header>
            <h3>Trace a pulse</h3>
            <DemoBadge detail="NecFlow timeline model" />
            <p>Hover, focus, or tap a token to send pulses toward it.</p>
          </header>
          <RouteGraph nodes={nodes} mode="pulse" />
        </article>
      </div>
    </section>
  );
}
