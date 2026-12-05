'use client';

import {
  CircleHelp,
  Coins,
  LocateFixed,
  Minus,
  Plus,
  Sparkles,
  Vault,
} from 'lucide-react';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import {
  assetName,
  flowTime,
  flowTitle,
  getMigration,
  money,
  percent,
  snapshots,
  tokenBySymbol,
  type Asset,
  type Evidence,
  type Flow,
  type Symbol,
} from './migration-data';
import { TokenIcon, type Token } from './tokens';

const stages = [
  'Capital origins',
  'Selected token',
  'Capital destinations',
  'Subsequent migration',
];
const columns = [114, 418, 738, 1001];
const sceneWidth = 1120;
const sceneHeight = 408;

function minimumMapWidth(viewport: number) {
  return viewport > 0 && viewport <= 650 ? 560 : 820;
}

export type FlowFilter = 'all' | Evidence;
type Stage = 0 | 1 | 2 | 3;
type Node = { asset: Asset; stage: Stage; x: number; y: number };
type Link = { id: string; start: Node; end: Node; flow: Flow };
type Tip = {
  lines: Flow[];
  title: string;
  share: number;
  shareLabel: string;
  x: number;
  y: number;
  mode: 'hover' | 'focus' | 'pinned';
  scene: string;
};

function place(assets: Asset[], stage: Stage) {
  return assets.map((asset, index): Node => ({
    asset,
    stage,
    x: columns[stage],
    y: assets.length === 1 ? 220 : 87 + (251 * index) / (assets.length - 1),
  }));
}

function layout(token: Symbol, data: ReturnType<typeof getMigration>) {
  const groups = [
    place(
      data.origins.map(({ from }) => from),
      0,
    ),
    place([token], 1),
    place(
      data.destinations.map(({ to }) => to),
      2,
    ),
    place([...new Set(data.nextWave.map(({ to }) => to))], 3),
  ];
  const links = [data.origins, data.destinations, data.nextWave].flatMap(
    (flows, stage) =>
      flows.map((flow): Link => ({
        id: `${stage}-${flow.from}-${flow.to}`,
        start: groups[stage].find(({ asset }) => asset === flow.from)!,
        end: groups[stage + 1].find(({ asset }) => asset === flow.to)!,
        flow,
      })),
  );
  return { nodes: groups.flat(), links };
}

function curve({ start, end }: Link, braid = 0) {
  const gap = end.x - start.x;
  return `M${start.x} ${start.y} C${start.x + gap * 0.48} ${start.y + braid},${end.x - gap * 0.45} ${end.y - braid},${end.x} ${end.y}`;
}

function MapGlyph({ asset }: { asset: Asset }) {
  const token = tokenBySymbol.get(asset);
  if (token) return <TokenIcon token={token} />;
  const Icon =
    asset === 'fresh' ? Sparkles : asset === 'retained' ? Vault : CircleHelp;
  return <Icon size={17} aria-hidden="true" />;
}

export function MigrationMap({
  token,
  snapshot,
  data,
  filter,
  onToken,
}: {
  token: Token;
  snapshot: number;
  data: ReturnType<typeof getMigration>;
  filter: FlowFilter;
  onToken: (token: Token) => void;
}) {
  const { nodes, links } = layout(token.symbol, data);
  const scroller = useRef<HTMLDivElement>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const focal = useRef<HTMLButtonElement>(null);
  const focusFocal = useRef(false);
  const gesture = useRef<{
    id: number;
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);
  const zoomAnchor = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
    scale: number;
  } | null>(null);
  const [viewport, setViewport] = useState({ width: 0, height: sceneHeight });
  const [zoom, setZoom] = useState(1);
  const [storedTip, setTip] = useState<Tip | null>(null);
  const scene = `${token.symbol}-${snapshot}-${filter}`;
  const tip = storedTip?.scene === scene ? storedTip : null;
  const worldWidth = Math.round(
    Math.max(minimumMapWidth(viewport.width), viewport.width) * zoom,
  );
  const worldHeight = Math.round(viewport.height * zoom);
  const shown = (flow: Flow) => filter === 'all' || flow.evidence === filter;

  const current = useRef({ zoom, worldWidth, worldHeight });
  current.current = { zoom, worldWidth, worldHeight };

  useLayoutEffect(() => {
    const element = scroller.current!;
    const measure = () =>
      setViewport({ width: element.clientWidth, height: element.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const element = scroller.current!;
    const position = (current.current.worldWidth * columns[1]) / sceneWidth;
    element.scrollTo({
      left: position - element.clientWidth / 2,
      top: Math.max(
        0,
        (220 / sceneHeight) * current.current.worldHeight -
          element.clientHeight / 2,
      ),
    });
    if (focusFocal.current) {
      focal.current?.focus({ preventScroll: true });
      focusFocal.current = false;
    }
  }, [token.symbol, viewport.width, viewport.height]);

  useLayoutEffect(() => {
    const anchor = zoomAnchor.current;
    if (!anchor) return;
    const ratio = zoom / anchor.scale;
    scroller.current?.scrollTo({
      left: (anchor.left + anchor.x) * ratio - anchor.x,
      top: (anchor.top + anchor.y) * ratio - anchor.y,
    });
    zoomAnchor.current = null;
  }, [zoom]);

  function changeZoom(wanted: number, x?: number, y?: number) {
    const element = scroller.current!;
    const scale = current.current.zoom;
    const next = Math.min(2.2, Math.max(1, Math.round(wanted * 100) / 100));
    if (next === scale) return;
    zoomAnchor.current = {
      x: x ?? element.clientWidth / 2,
      y: y ?? element.clientHeight / 2,
      left: element.scrollLeft,
      top: element.scrollTop,
      scale,
    };
    setTip(null);
    setZoom(next);
  }

  useEffect(() => {
    const element = scroller.current!;
    function wheel(event: WheelEvent) {
      if (!event.altKey) return;
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      changeZoom(
        current.current.zoom + (event.deltaY < 0 ? 0.2 : -0.2),
        event.clientX - rect.left,
        event.clientY - rect.top,
      );
    }
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, []);

  function goToStage(stage: number, smooth = true) {
    const element = scroller.current!;
    setTip(null);
    const animate =
      smooth && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    element.scrollTo({
      left:
        (current.current.worldWidth * columns[stage]) / sceneWidth -
        element.clientWidth / 2,
      top: Math.max(
        0,
        (220 / sceneHeight) * current.current.worldHeight -
          element.clientHeight / 2,
      ),
      behavior: animate ? 'smooth' : 'instant',
    });
  }

  function reset() {
    zoomAnchor.current = null;
    setZoom(1);
    const element = scroller.current!;
    element.scrollTo({
      left:
        (Math.max(minimumMapWidth(element.clientWidth), element.clientWidth) *
          columns[1]) /
          sceneWidth -
        element.clientWidth / 2,
      top: 0,
    });
    setTip(null);
  }

  function onMapKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') setTip(null);
    if (event.target !== event.currentTarget) return;
    const steps: Record<string, [number, number]> = {
      ArrowLeft: [-100, 0],
      ArrowRight: [100, 0],
      ArrowUp: [0, -85],
      ArrowDown: [0, 85],
    };
    const step = steps[event.key];
    if (step) {
      event.preventDefault();
      scroller.current?.scrollBy(step[0], step[1]);
    } else if (['+', '=', '-', '0', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      if (event.key === '0') reset();
      else if (event.key === 'Home' || event.key === 'End')
        goToStage(event.key === 'Home' ? 0 : 3);
      else changeZoom(zoom + (event.key === '-' ? -0.2 : 0.2));
    }
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (
      event.pointerType !== 'mouse' ||
      event.button !== 0 ||
      (event.target as Element).closest('button, [role="button"]')
    )
      return;
    const element = event.currentTarget;
    gesture.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: element.scrollLeft,
      top: element.scrollTop,
    };
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const start = gesture.current;
    if (!start || start.id !== event.pointerId) return;
    const element = event.currentTarget;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) + Math.abs(dy) < 5 && !element.hasPointerCapture(start.id))
      return;
    if (!element.hasPointerCapture(start.id)) {
      element.setPointerCapture(start.id);
      element.dataset.dragging = 'true';
      setTip(null);
    }
    element.scrollTo(start.left - dx, start.top - dy);
  }

  function stopDrag(event: PointerEvent<HTMLDivElement>) {
    if (gesture.current?.id !== event.pointerId) return;
    gesture.current = null;
    delete event.currentTarget.dataset.dragging;
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
  }

  function show(
    title: string,
    lines: Flow[],
    mode: Tip['mode'],
    target: Element,
    point?: { clientX: number; clientY: number },
    aggregateShare?: number,
  ) {
    if (!lines.length || !wrapper.current) return;
    const bounds = wrapper.current.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    const referenceX = point?.clientX ?? rect.left + rect.width / 2;
    const referenceY = point?.clientY ?? rect.top + rect.height / 2;
    setTip({
      title,
      lines,
      mode,
      scene,
      share: aggregateShare ?? lines[0].share,
      shareLabel:
        lines[0].evidence === 'capital'
          ? 'of capital flows'
          : 'of community flows',
      x: Math.min(
        Math.max(referenceX - bounds.left + 14, 10),
        Math.max(10, bounds.width - 294),
      ),
      y: Math.min(
        Math.max(referenceY - bounds.top + 16, 10),
        bounds.height - 152,
      ),
    });
  }

  function inspectNode(node: Node, mode: Tip['mode'], target: Element) {
    const allConnected = links
      .filter(({ start, end }) => start === node || end === node)
      .map(({ flow }) => flow);
    const filtered = allConnected.filter(shown);
    const connected = filtered.length ? filtered : allConnected;
    const primary =
      node.stage === 0
        ? connected.filter(({ from }) => from === node.asset)
        : connected.filter(({ to }) => to === node.asset);
    const candidates = primary.length ? primary : connected;
    const evidence = candidates.some((flow) => flow.evidence === 'capital')
      ? 'capital'
      : 'community';
    const lines = candidates.filter((flow) => flow.evidence === evidence);
    const pool = node.stage === 3 ? data.nextWave : data.origins;
    const total = pool
      .filter((flow) => flow.evidence === evidence)
      .reduce((sum, { amount }) => sum + amount, 0);
    const share =
      lines.length > 1 && total
        ? lines.reduce((sum, { amount }) => sum + amount, 0) / total
        : undefined;
    show(
      lines.length === 1
        ? flowTitle(lines[0])
        : `${assetName(node.asset)} · ${node.stage === 1 ? 'incoming flows' : 'converging flows'}`,
      lines,
      mode,
      target,
      undefined,
      share,
    );
  }

  function hideTransient() {
    setTip((currentTip) => (currentTip?.mode === 'pinned' ? currentTip : null));
  }

  const date = snapshots[snapshot].day;
  const tipAmount = tip?.lines.reduce((sum, flow) => sum + flow.amount, 0) ?? 0;
  const tipHours = tip?.lines.map(({ hour }) => hour) ?? [];

  return (
    <>
      <div className="map-tools">
        <div className="map-stages" aria-label="Jump to a timeline stage">
          {stages.map((stage, index) => (
            <button
              type="button"
              key={stage}
              onClick={() => goToStage(index)}
              title={`Jump to ${stage}`}
            >
              <span>0{index + 1}</span>
              <span>{stage}</span>
            </button>
          ))}
        </div>
        <div className="map-zoom" role="group" aria-label="Map zoom controls">
          <button
            type="button"
            aria-label="Zoom out"
            disabled={zoom === 1}
            onClick={() => changeZoom(zoom - 0.2)}
          >
            <Minus size={15} />
          </button>
          <output aria-label="Map zoom">{Math.round(zoom * 100)}%</output>
          <button
            type="button"
            aria-label="Zoom in"
            disabled={zoom >= 2.2}
            onClick={() => changeZoom(zoom + 0.2)}
          >
            <Plus size={15} />
          </button>
          <button type="button" aria-label="Reset map view" onClick={reset}>
            <LocateFixed size={16} />
          </button>
        </div>
      </div>
      <div className="map-wrap" ref={wrapper}>
        <div
          ref={scroller}
          className="map-scroll"
          role="region"
          tabIndex={0}
          aria-label="Migration map. Arrow keys pan, plus and minus zoom, and zero resets."
          onKeyDown={onMapKey}
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={stopDrag}
          onPointerCancel={stopDrag}
          onLostPointerCapture={stopDrag}
          onClick={(event) => {
            if (!(event.target as Element).closest('button, [role="button"]'))
              setTip(null);
          }}
          onPointerLeave={(event) => {
            if (!event.currentTarget.hasPointerCapture(event.pointerId))
              gesture.current = null;
          }}
          onScroll={() => setTip(null)}
        >
          <div
            className="map-world"
            style={{ width: worldWidth, height: worldHeight }}
          >
            <div className="map-scene" key={`${token.symbol}-${snapshot}`}>
              <div className="map-hub-light" aria-hidden="true" />
              {stages.map((stage, index) => (
                <div
                  key={stage}
                  className="map-column"
                  data-stage={index}
                  style={{ left: `${(columns[index] / sceneWidth) * 100}%` }}
                  aria-hidden="true"
                >
                  <span>
                    {
                      [
                        '−24h to sale',
                        'Sale event',
                        '0–24h after sale',
                        '24–48h after sale',
                      ][index]
                    }
                  </span>
                </div>
              ))}
              <svg
                className="map-art"
                viewBox={`0 0 ${sceneWidth} ${sceneHeight}`}
                preserveAspectRatio="none"
                aria-label="Directed illustrative migration connections"
              >
                {links.map((link) => {
                  const { flow } = link;
                  const visible = shown(flow);
                  const active = tip?.lines.includes(flow) ?? false;
                  const title = flowTitle(flow);
                  const svgPath = curve(link);
                  return (
                    <g
                      key={link.id}
                      className="map-link"
                      data-evidence={flow.evidence}
                      data-outcome={
                        flow.to === 'unresolved' ? 'unresolved' : undefined
                      }
                      data-muted={!visible}
                      data-active={active}
                    >
                      <path className="map-path-braid" d={curve(link, 24)} />
                      <path className="map-path-braid" d={curve(link, -24)} />
                      <path
                        className="map-path-glow"
                        d={svgPath}
                        strokeWidth={6 + flow.share * 5}
                      />
                      <path
                        className="map-path-line"
                        d={svgPath}
                        strokeWidth={1.35 + flow.share * 1.65}
                      />
                      {active && visible && (
                        <path
                          className="map-path-signal"
                          pathLength={100}
                          d={svgPath}
                        />
                      )}
                      {visible && (
                        <path
                          className="map-path-hit"
                          d={svgPath}
                          role="button"
                          tabIndex={0}
                          aria-label={`${title}, illustrative ${money.format(flow.amount)}, ${percent.format(flow.share)}`}
                          onPointerEnter={(event) => {
                            if (event.pointerType === 'mouse')
                              show(
                                title,
                                [flow],
                                'hover',
                                event.currentTarget,
                                event,
                              );
                          }}
                          onPointerLeave={hideTransient}
                          onFocus={(event) =>
                            show(title, [flow], 'focus', event.currentTarget)
                          }
                          onBlur={hideTransient}
                          onClick={(event) =>
                            show(
                              title,
                              [flow],
                              'pinned',
                              event.currentTarget,
                              event,
                            )
                          }
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              show(
                                title,
                                [flow],
                                'pinned',
                                event.currentTarget,
                              );
                            }
                          }}
                        />
                      )}
                    </g>
                  );
                })}
              </svg>
              {nodes.map((node) => {
                const isFocal = node.stage === 1;
                const next = tokenBySymbol.get(node.asset);
                const stage = stages[node.stage];
                return (
                  <button
                    className="map-node"
                    data-stage={node.stage}
                    key={`${node.stage}-${node.asset}`}
                    ref={isFocal ? focal : undefined}
                    type="button"
                    style={{
                      left: `${(node.x / sceneWidth) * 100}%`,
                      top: `${(node.y / sceneHeight) * 100}%`,
                    }}
                    aria-label={
                      isFocal
                        ? `Selected token ${token.symbol}, inspect flows`
                        : next
                          ? `Explore ${next.symbol} from ${stage.toLowerCase()}`
                          : `Inspect ${assetName(node.asset)}`
                    }
                    onPointerEnter={(event) => {
                      if (event.pointerType === 'mouse')
                        inspectNode(node, 'hover', event.currentTarget);
                    }}
                    onPointerLeave={hideTransient}
                    onFocus={(event) => {
                      if (event.currentTarget.matches(':focus-visible'))
                        inspectNode(node, 'focus', event.currentTarget);
                    }}
                    onBlur={hideTransient}
                    onClick={(event) => {
                      if (next && !isFocal) {
                        setTip(null);
                        if (next.symbol === token.symbol) goToStage(1);
                        else {
                          focusFocal.current = event.detail === 0;
                          onToken(next);
                        }
                      } else inspectNode(node, 'pinned', event.currentTarget);
                    }}
                  >
                    <span className="map-node-glyph">
                      <MapGlyph asset={node.asset} />
                    </span>
                    <span className="map-node-label">
                      <strong>{assetName(node.asset)}</strong>
                      {isFocal && <small>{token.name} · focal token</small>}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        {tip && (
          <div
            className="map-tooltip"
            role="tooltip"
            style={{ left: tip.x, top: tip.y }}
          >
            <p className="technical-label">
              <Coins size={12} /> Illustrative movement
            </p>
            <strong>{tip.title}</strong>
            <div className="map-tooltip-values">
              <span>{money.format(tipAmount)}</span>
              <span>
                {percent.format(tip.share)} {tip.shareLabel}
              </span>
            </div>
            <small>
              {flowTime.format(date + Math.min(...tipHours) * 3_600_000)}
              {tip.lines.length > 1
                ? ` – ${flowTime.format(date + Math.max(...tipHours) * 3_600_000)}`
                : ''}{' '}
              UTC
            </small>
            {tip.lines.some(({ from }) => from === 'fresh') && (
              <small>Hypothetical funding entering the selected token.</small>
            )}
            {tip.lines[0].evidence === 'community' && (
              <small>
                Subsequent purchases with an unconfirmed funding source.
              </small>
            )}
            {tip.lines.some(({ to }) => to === 'unresolved') && (
              <small>
                Illustrative sale proceeds with an unknown destination.
              </small>
            )}
          </div>
        )}
      </div>
    </>
  );
}
