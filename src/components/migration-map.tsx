'use client';

import { Coins, LocateFixed, Minus, Plus } from 'lucide-react';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import type { Point } from '../lib/motion';
import {
  evidenceName,
  flowTime,
  money,
  percent,
  snapshots,
  totalAmount,
  type Evidence,
  type Flow,
  type Migration,
} from './migration-data';
import {
  columns,
  curve,
  projectMigration,
  sceneHeight,
  sceneWidth,
  stages,
  type Link,
  type Node,
} from './migration-projection';
import { GroupGlyph, PathwayDetails } from './pathway-details';
import { TokenIcon, type Token } from './tokens';

export type FlowFilter = 'all' | Evidence;
const nodeSteps: Record<string, Point> = {
  ArrowLeft: { x: -14, y: 0 },
  ArrowRight: { x: 14, y: 0 },
  ArrowUp: { x: 0, y: -12 },
  ArrowDown: { x: 0, y: 12 },
};

type NodeGesture = {
  pointer: number;
  node: Node;
  element: HTMLButtonElement;
  client: Point;
  origin: Point;
  units: Point;
  moved: boolean;
  pending?: Point;
};

type Tip = {
  lines: Flow[];
  title: string;
  share: number;
  evidence: Evidence;
  x: number;
  y: number;
  mode: 'hover' | 'focus' | 'pinned';
  scene: string;
};

function MapGlyph({ node }: { node: Node }) {
  const members = node.members.flatMap(({ asset }) =>
    asset.token ? [asset.token] : [],
  );
  const marks = members.slice(0, 3);
  if (!marks.length) return <GroupGlyph group={node.group} />;
  return (
    <span className="map-logo-stack" data-size={marks.length}>
      {marks.map((token) => (
        <TokenIcon key={token.id} token={token} />
      ))}
    </span>
  );
}

export function MigrationMap({
  token,
  snapshot,
  data,
  filter,
  fullscreen,
  onToken,
  controls,
  actions,
}: {
  token: Token;
  snapshot: number;
  data: Migration;
  filter: FlowFilter;
  fullscreen: boolean;
  onToken: (token: Token, keyboard: boolean) => void;
  controls: ReactNode;
  actions: ReactNode;
}) {
  const { nodes, links } = useMemo(() => projectMigration(data), [data]);
  const scroller = useRef<HTMLDivElement>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  const instructions = useId();
  const positions = useMemo(() => new Map<string, Point>(), [token.id, snapshot]);
  const nodeElements = useRef(new Map<string, HTMLButtonElement>());
  const linkElements = useRef(new Map<string, SVGGElement>());
  const nodeGesture = useRef<NodeGesture | null>(null);
  const nodeFrame = useRef(0);
  const ignoreClick = useRef<string | null>(null);
  const categoryTrigger = useRef<HTMLButtonElement>(null);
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
  const [viewport, setViewport] = useState({ width: 980, height: sceneHeight });
  const [usesResizeFallback, setUsesResizeFallback] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [storedTip, setTip] = useState<Tip | null>(null);
  const [category, setCategory] = useState<{
    id: string;
    scene: string;
  } | null>(null);
  const scene = `${token.id}-${snapshot}-${filter}`;
  const expanded =
    category?.scene === scene
      ? nodes.find(({ id }) => id === category.id)
      : undefined;
  const tip = storedTip?.scene === scene ? storedTip : null;
  const worldWidth = Math.round(viewport.width * zoom);
  const worldHeight = Math.round(viewport.height * zoom);
  const shown = (flow: Flow) => filter === 'all' || flow.evidence === filter;
  const highlights = [0, 1, 2].map(
    (stage) =>
      links.find(
        (link) =>
          link.start.stage === stage &&
          (filter === 'all' || link.evidence === filter),
      )?.id,
  );

  const current = useRef({ zoom, worldWidth, worldHeight });
  current.current = { zoom, worldWidth, worldHeight };

  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const measure = () =>
      setViewport({ width: element.clientWidth, height: element.clientHeight });
    measure();
    if (typeof ResizeObserver === 'function') {
      try {
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        return () => observer.disconnect();
      } catch {
        // Use the browser window's resize event when observation fails.
      }
    }
    setUsesResizeFallback(true);
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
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
  }, [token.id, viewport.width, viewport.height]);

  useLayoutEffect(() => {
    reset();
  }, [fullscreen]);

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

  function goToStage(stage: number) {
    const element = scroller.current!;
    setTip(null);
    if (current.current.zoom === 1)
      element
        .querySelector<HTMLButtonElement>(`.map-node[data-stage="${stage}"]`)
        ?.focus({ preventScroll: true });
    element.scrollTo({
      left:
        (current.current.worldWidth * columns[stage]) / sceneWidth -
        element.clientWidth / 2,
      top: Math.max(
        0,
        (220 / sceneHeight) * current.current.worldHeight -
          element.clientHeight / 2,
      ),
      behavior: 'instant',
    });
  }

  function reset() {
    for (const node of nodes) {
      const element = nodeElements.current.get(node.id);
      if (positions.has(node.id) && element) drawNode(node, node, element);
    }
    positions.clear();
    zoomAnchor.current = null;
    setZoom(1);
    const element = scroller.current!;
    element.scrollTo({ left: 0, top: 0 });
    setTip(null);
  }

  function positioned(link: Link) {
    return {
      ...link,
      start: { ...link.start, ...positions.get(link.start.id) },
      end: { ...link.end, ...positions.get(link.end.id) },
    };
  }

  function incident(nodeId: string) {
    return links.filter(({ start, end }) => start.id === nodeId || end.id === nodeId);
  }

  function drawNode(node: Node, point: Point, element: HTMLButtonElement) {
    const center = columns[node.stage];
    const x = Math.min(sceneWidth - 62, center + 76, Math.max(center - 76, point.x));
    const y = Math.min(sceneHeight - 45, Math.max(51, point.y));
    positions.set(node.id, { x, y });
    element.style.left = (x / sceneWidth) * 100 + '%';
    element.style.top = (y / sceneHeight) * 100 + '%';
    for (const link of incident(node.id)) {
      const adjusted = positioned(link);
      const path = curve(adjusted);
      const group = linkElements.current.get(link.id);
      group?.querySelectorAll('path').forEach((element) => {
        const braid = Number(element.dataset.braid);
        element.setAttribute('d', braid ? curve(adjusted, braid) : path);
      });
    }
  }

  function beginNode(event: PointerEvent<HTMLButtonElement>, node: Node) {
    if (event.button !== 0 || !event.isPrimary || nodeGesture.current) return;
    const element = event.currentTarget;
    const plane = element.parentElement?.getBoundingClientRect();
    if (!plane?.width || !plane.height) return;
    ignoreClick.current = null;
    nodeGesture.current = {
      node, element, pointer: event.pointerId,
      origin: positions.get(node.id) ?? node,
      client: { x: event.clientX, y: event.clientY },
      units: { x: sceneWidth / plane.width, y: sceneHeight / plane.height },
      moved: false,
    };
    element.setPointerCapture(event.pointerId);
  }

  function moveNode(event: PointerEvent<HTMLButtonElement>) {
    const drag = nodeGesture.current;
    if (!drag || drag.pointer !== event.pointerId) return;
    const dx = event.clientX - drag.client.x;
    const dy = event.clientY - drag.client.y;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < 5) return;
      drag.moved = true;
      ignoreClick.current = drag.node.id;
      drag.element.dataset.moving = 'true';
      for (const link of incident(drag.node.id)) {
        linkElements.current.get(link.id)?.setAttribute('data-moving', 'true');
      }
      setTip(null);
    }
    drag.pending = {
      x: drag.origin.x + dx * drag.units.x,
      y: drag.origin.y + dy * drag.units.y,
    };
    if (!nodeFrame.current) nodeFrame.current = requestAnimationFrame(() => {
      nodeFrame.current = 0;
      if (drag.pending) drawNode(drag.node, drag.pending, drag.element);
    });
  }

  function endNode(event: PointerEvent<HTMLButtonElement>) {
    const drag = nodeGesture.current;
    if (!drag || drag.pointer !== event.pointerId) return;
    nodeGesture.current = null;
    cancelAnimationFrame(nodeFrame.current);
    nodeFrame.current = 0;
    if (drag.pending) drawNode(drag.node, drag.pending, drag.element);
    delete drag.element.dataset.moving;
    for (const link of incident(drag.node.id)) {
      linkElements.current.get(link.id)?.removeAttribute('data-moving');
    }
    if (drag.element.hasPointerCapture(event.pointerId))
      drag.element.releasePointerCapture(event.pointerId);
  }

  useEffect(() => () => {
    cancelAnimationFrame(nodeFrame.current);
    nodeFrame.current = 0;
    nodeGesture.current = null;
    ignoreClick.current = null;
  }, [positions]);

  function moveNodeByKey(event: KeyboardEvent<HTMLButtonElement>, node: Node) {
    const delta = nodeSteps[event.key];
    if (!delta) return;
    event.preventDefault();
    const point = positions.get(node.id) ?? node;
    drawNode(node, { x: point.x + delta.x, y: point.y + delta.y }, event.currentTarget);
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
    share: number,
    point?: { clientX: number; clientY: number },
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
      share,
      evidence: lines[0].evidence,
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
    const visible = node.flows.filter(shown);
    const candidates = visible.length ? visible : node.flows;
    const evidence =
      candidates.find((flow) => flow.evidence === 'capital')?.evidence ??
      candidates[0]?.evidence;
    const lines = candidates.filter((flow) => flow.evidence === evidence);
    const pool =
      node.stage === 3
        ? data.nextWave
        : node.stage === 2
          ? data.destinations
          : data.origins;
    const total = totalAmount(
      pool.filter((flow) => flow.evidence === evidence),
    );
    show(
      node.label,
      lines,
      mode,
      target,
      total ? totalAmount(lines) / total : 0,
    );
  }

  function closeCategory() {
    setCategory(null);
    categoryTrigger.current?.focus({ preventScroll: true });
  }

  function refocus(next: Token, keyboard: boolean) {
    setCategory(null);
    onToken(next, keyboard);
  }

  function hideTransient() {
    setTip((currentTip) => (currentTip?.mode === 'pinned' ? currentTip : null));
  }

  const date = snapshots[snapshot].day;
  const tipAmount = tip ? totalAmount(tip.lines) : 0;
  const tipHours = tip?.lines.map(({ hour }) => hour) ?? [];

  return (
    <>
      <div className="migration-controls">
        {controls}
        <div className="map-view-controls">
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
            <button
              type="button"
              aria-label="Fit full timeline"
              title="Fit full timeline and reset node positions"
              onClick={reset}
            >
              <LocateFixed size={16} />
            </button>
          </div>
          {actions}
        </div>
      </div>
      {usesResizeFallback && (
        <p className="research-note">The map resizes with the browser window.</p>
      )}
      <p id={instructions} className="sr-only">Use arrow keys to move this node. Fit the full timeline to reset positions.</p>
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
            <div className="map-scene" key={`${token.id}-${snapshot}`}>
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
                    {['−24h to sale', 'Sale event', '+0–24h', '+24–48h'][index]}
                  </span>
                </div>
              ))}
              <svg
                className="map-art"
                viewBox={`0 0 ${sceneWidth} ${sceneHeight}`}
                preserveAspectRatio="none"
                aria-label="Simulated migration connections"
              >
                {links.map((link) => {
                  const { evidence, flows, amount, share, start, end } = link;
                  const visible = filter === 'all' || evidence === filter;
                  const active =
                    (tip?.lines.some((flow) => flows.includes(flow)) ??
                      false) ||
                    expanded === start ||
                    expanded === end;
                  const title = `${start.label} → ${end.label}`;
                  const adjusted = positioned(link);
                  const svgPath = curve(adjusted);
                  return (
                    <g
                      key={link.id}
                      ref={(element) => {
                        if (element) linkElements.current.set(link.id, element);
                        else linkElements.current.delete(link.id);
                      }}
                      className="map-link"
                      data-evidence={evidence}
                      data-outcome={
                        end.group === 'unresolved' ? 'unresolved' : undefined
                      }
                      data-muted={!visible}
                      data-active={active}
                    >
                      <path className="map-path-braid" data-braid="24" d={curve(adjusted, 24)} />
                      <path className="map-path-braid" data-braid="-24" d={curve(adjusted, -24)} />
                      <path
                        className="map-path-glow"
                        d={svgPath}
                        strokeWidth={5 + share * 7}
                      />
                      <path
                        className="map-path-line"
                        d={svgPath}
                        strokeWidth={1.15 + Math.sqrt(share) * 2}
                      />
                      {visible && highlights.includes(link.id) && (
                        <path
                          className="map-path-current"
                          pathLength={100}
                          d={svgPath}
                          style={{ animationDelay: start.stage * -0.55 + 's' }}
                          aria-hidden="true"
                        />
                      )}
                      {visible && (
                        <path
                          className="map-path-signal"
                          aria-hidden="true"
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
                          aria-label={`${title}, ${evidenceName[evidence]}, simulated data: ${money.format(amount)}, ${percent.format(share)}`}
                          onPointerEnter={(event) => {
                            if (event.pointerType === 'mouse')
                              show(
                                title,
                                flows,
                                'hover',
                                event.currentTarget,
                                share,
                                event,
                              );
                          }}
                          onPointerLeave={hideTransient}
                          onFocus={(event) =>
                            show(
                              title,
                              flows,
                              'focus',
                              event.currentTarget,
                              share,
                            )
                          }
                          onBlur={hideTransient}
                          onClick={(event) =>
                            show(
                              title,
                              flows,
                              'pinned',
                              event.currentTarget,
                              share,
                              event,
                            )
                          }
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              show(
                                title,
                                flows,
                                'pinned',
                                event.currentTarget,
                                share,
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
                const movable = node.stage >= 2;
                const point = positions.get(node.id) ?? node;
                const stage = stages[node.stage];
                const singleToken =
                  !isFocal && node.members.length === 1
                    ? node.members[0].asset.token
                    : undefined;
                const opensWorkspace =
                  singleToken && singleToken.id !== token.id;
                return (
                  <button
                    className="map-node"
                    data-stage={node.stage}
                    data-movable={movable}
                    data-group={node.group}
                    ref={(element) => {
                      if (element) nodeElements.current.set(node.id, element);
                      else nodeElements.current.delete(node.id);
                    }}
                    key={node.id}
                    type="button"
                    style={{
                      left: `${(point.x / sceneWidth) * 100}%`,
                      top: `${(point.y / sceneHeight) * 100}%`,
                    }}
                    aria-expanded={
                      isFocal || opensWorkspace ? undefined : expanded === node
                    }
                    aria-controls={
                      expanded === node ? 'pathway-details' : undefined
                    }
                    aria-describedby={movable ? instructions : undefined}
                    onPointerDown={movable ? (event) => beginNode(event, node) : undefined}
                    onPointerMove={movable ? moveNode : undefined}
                    onPointerUp={movable ? endNode : undefined}
                    onPointerCancel={movable ? endNode : undefined}
                    onLostPointerCapture={movable ? endNode : undefined}
                    onKeyDown={movable ? (event) => moveNodeByKey(event, node) : undefined}
                    onPointerEnter={(event) => {
                      if (event.pointerType === 'mouse' && !nodeGesture.current?.moved)
                        inspectNode(node, 'hover', event.currentTarget);
                    }}
                    onPointerLeave={hideTransient}
                    onFocus={(event) => {
                      if (event.currentTarget.matches(':focus-visible'))
                        inspectNode(node, 'focus', event.currentTarget);
                    }}
                    onBlur={hideTransient}
                    onClick={(event) => {
                      if (event.detail > 0 && ignoreClick.current === node.id) {
                        ignoreClick.current = null;
                        return;
                      }
                      if (isFocal) {
                        inspectNode(node, 'pinned', event.currentTarget);
                        return;
                      }
                      if (opensWorkspace) {
                        refocus(singleToken, event.detail === 0);
                        return;
                      }
                      setTip(null);
                      if (expanded === node) closeCategory();
                      else {
                        categoryTrigger.current = event.currentTarget;
                        setCategory({ id: node.id, scene });
                      }
                    }}
                  >
                    <span className="map-node-glyph">
                      {isFocal ? (
                        <TokenIcon token={token} />
                      ) : (
                        <MapGlyph node={node} />
                      )}
                    </span>
                    <span className="map-node-label">
                      <strong>{node.label}</strong>
                      {isFocal && <small>{token.name} · focal token</small>}
                      {!isFocal && node.members.length > 1 && (
                        <small className="map-member-count">
                          {node.members.length}
                        </small>
                      )}
                    </span>
                    <span className="sr-only">
                      {isFocal
                        ? ', inspect flows'
                        : opensWorkspace
                          ? ', open token workspace'
                          : ', expand in ' + stage.toLowerCase()}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        {expanded && (
          <PathwayDetails
            key={expanded.id}
            node={expanded}
            date={date}
            filter={filter}
            onDismiss={closeCategory}
            onToken={refocus}
          />
        )}
        {tip && !expanded && (
          <div
            className="map-tooltip"
            role="tooltip"
            style={{ left: tip.x, top: tip.y }}
          >
            <p className="technical-label">
              <Coins size={12} aria-hidden="true" /> Simulated data
            </p>
            <strong>{tip.title}</strong>
            <div className="map-tooltip-values">
              <span>{money.format(tipAmount)}</span>
              <span>
                {percent.format(tip.share)} · {evidenceName[tip.evidence]}
              </span>
            </div>
            <small>
              {flowTime.format(date + Math.min(...tipHours) * 3_600_000)}
              {tip.lines.length > 1
                ? ` – ${flowTime.format(date + Math.max(...tipHours) * 3_600_000)}`
                : ''}{' '}
              UTC
            </small>
            {tip.lines.some(({ from }) => from.group === 'fresh') && (
              <small>Hypothetical funding entering the selected token.</small>
            )}
            {tip.lines[0].evidence === 'community' && (
              <small>
                Subsequent purchases with an unconfirmed funding source.
              </small>
            )}
            {tip.evidence === 'transfer' && (
              <small>
                Transfer observed in the simulation. The original funding source
                is unverified.
              </small>
            )}
            {tip.lines.some(({ to }) => to.group === 'unresolved') && (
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
