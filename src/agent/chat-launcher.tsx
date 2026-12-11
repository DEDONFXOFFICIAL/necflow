'use client';

import { useEffect, useId, useRef, type PointerEvent } from 'react';
import { chatPositionData, readLocalData, writeLocalData } from '../lib/local-data';

type Position = { x: number; y: number };
const moves: Record<string, Position> = {
  ArrowLeft: { x: -24, y: 0 }, ArrowRight: { x: 24, y: 0 },
  ArrowUp: { x: 0, y: -24 }, ArrowDown: { x: 0, y: 24 },
};
const clamp = (value: number) => Math.max(0, Math.min(1, value));

export function ChatLauncher({
  open, mobile, onClick, button,
}: {
  open: boolean;
  mobile: boolean;
  onClick: () => void;
  button: React.RefObject<HTMLButtonElement | null>;
}) {
  const instructions = useId();
  const position = useRef<Position | undefined>(undefined);
  const drag = useRef<{ pointer: number; start: Position; origin: Position; original?: Position; moved: boolean } | null>(null);
  const skipClick = useRef(false);

  function bounds(element: HTMLButtonElement) {
    return {
      x: Math.max(1, window.innerWidth - element.offsetWidth - 24),
      y: Math.max(1, window.innerHeight - element.offsetHeight - (window.innerWidth <= 850 ? 88 : 24)),
    };
  }

  function place(element: HTMLButtonElement, next?: Position) {
    position.current = next;
    if (!next) {
      element.removeAttribute('data-positioned');
      // At its default bottom-right spot the "Nec AI" label opens toward the page.
      element.dataset.reach = 'left';
      return;
    }
    element.dataset.reach = next.x > 0.5 ? 'left' : 'right';
    const travel = bounds(element);
    element.style.setProperty('--chat-left', 12 + next.x * travel.x + 'px');
    element.style.setProperty('--chat-top', 12 + next.y * travel.y + 'px');
    element.dataset.positioned = 'true';
  }

  function move(element: HTMLButtonElement, point: Position) {
    const travel = bounds(element);
    place(element, { x: clamp((point.x - 12) / travel.x), y: clamp((point.y - 12) / travel.y) });
  }

  useEffect(() => {
    const element = button.current;
    if (!element) return;
    place(element, readLocalData(chatPositionData) ?? undefined);
    const resize = () => { if (position.current) place(element, position.current); };
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [button]);

  function finish(event: PointerEvent<HTMLButtonElement>, cancelled = false) {
    const gesture = drag.current;
    if (!gesture || gesture.pointer !== event.pointerId) return;
    drag.current = null;
    delete event.currentTarget.dataset.dragging;
    if (!gesture.moved) return;
    skipClick.current = true;
    if (cancelled) place(event.currentTarget, gesture.original);
    else if (position.current) writeLocalData(chatPositionData, position.current);
  }

  return (
    <>
      <p className="sr-only" id={instructions}>Drag or use arrow keys to move the chat button. Home resets its position.</p>
      <button
        type="button"
        ref={button}
        className="ask-necflow-fab"
        aria-label="Nec AI"
        title="Nec AI"
        aria-describedby={instructions}
        aria-haspopup={mobile ? 'dialog' : undefined}
        aria-expanded={open}
        aria-controls={open ? 'nec-ai-panel' : undefined}
        tabIndex={open && !mobile ? -1 : undefined}
        onPointerDown={(event) => {
          if (event.button !== 0 || !event.isPrimary) return;
          const rect = event.currentTarget.getBoundingClientRect();
          skipClick.current = false;
          drag.current = {
            pointer: event.pointerId, moved: false,
            start: { x: event.clientX, y: event.clientY },
            origin: { x: rect.left, y: rect.top }, original: position.current,
          };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const gesture = drag.current;
          if (!gesture || gesture.pointer !== event.pointerId) return;
          const x = event.clientX - gesture.start.x;
          const y = event.clientY - gesture.start.y;
          if (!gesture.moved && Math.hypot(x, y) < 6) return;
          gesture.moved = true;
          event.currentTarget.dataset.dragging = 'true';
          move(event.currentTarget, { x: gesture.origin.x + x, y: gesture.origin.y + y });
        }}
        onPointerUp={finish}
        onPointerCancel={(event) => finish(event, true)}
        onLostPointerCapture={(event) => finish(event, true)}
        onClick={(event) => {
          if (event.detail > 0 && skipClick.current) {
            skipClick.current = false;
            return;
          }
          onClick();
        }}
        onKeyDown={(event) => {
          const delta = moves[event.key];
          if (delta) {
            event.preventDefault();
            const rect = event.currentTarget.getBoundingClientRect();
            move(event.currentTarget, { x: rect.left + delta.x, y: rect.top + delta.y });
            if (position.current) writeLocalData(chatPositionData, position.current);
          } else if (event.key === 'Home') {
            event.preventDefault();
            place(event.currentTarget);
            writeLocalData(chatPositionData, null);
          }
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="nec-fab-mark" src="/necflow-mark.webp" alt="" width={24} height={14} draggable={false} />
        <span className="nec-fab-label" aria-hidden="true">Nec AI</span>
      </button>
    </>
  );
}
