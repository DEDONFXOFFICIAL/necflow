'use client';

import { useEffect, useRef, useState } from 'react';
import { getMediaQuery } from '../lib/browser-media';
import { dampedFollow, reducedMotionQuery, type Point } from '../lib/motion';

export type NecOrbMode = 'idle' | 'thinking' | 'alert';

const inactivityMs = 45_000;
const breathMs = 5000;
const activityEvents = ['pointermove', 'pointerdown', 'pointerup', 'keydown', 'keyup', 'input', 'click', 'wheel', 'scroll', 'touchstart'] as const;

export function useQuietBreath(allowed: boolean) {
  const [quiet, setQuiet] = useState(false);
  const enabled = useRef(allowed);
  const stop = useRef<() => void>(() => {});
  enabled.current = allowed;

  useEffect(() => {
    if (!allowed) stop.current();
  }, [allowed]);
  useEffect(() => {
    const preference = getMediaQuery(reducedMotionQuery);
    let lastInput = performance.now();
    let playing = false;
    let timeout = 0;
    let end = 0;

    function finish() {
      window.clearTimeout(end);
      if (playing) {
        playing = false;
        setQuiet(false);
      }
    }
    stop.current = finish;

    function check() {
      timeout = 0;
      if (document.hidden || preference?.matches !== false) return;
      const remaining = inactivityMs - (performance.now() - lastInput);
      if (remaining > 0) timeout = window.setTimeout(check, remaining);
      else if (enabled.current) {
        playing = true;
        setQuiet(true);
        end = window.setTimeout(finish, breathMs);
      }
    }

    function activity() {
      lastInput = performance.now();
      finish();
      if (!timeout && !document.hidden && preference?.matches === false)
        timeout = window.setTimeout(check, inactivityMs);
    }

    function restart() {
      window.clearTimeout(timeout);
      timeout = 0;
      activity();
    }

    for (const event of activityEvents)
      window.addEventListener(event, activity, { capture: true, passive: true });
    document.addEventListener('visibilitychange', restart);
    preference?.addEventListener?.('change', restart);
    restart();

    return () => {
      window.clearTimeout(timeout);
      window.clearTimeout(end);
      stop.current = () => {};
      for (const event of activityEvents) window.removeEventListener(event, activity, true);
      document.removeEventListener('visibilitychange', restart);
      preference?.removeEventListener?.('change', restart);
    };
  }, []);
  return quiet;
}

const center: Point = { x: 0, y: 0 };

export function NecOrb({
  mode,
  quiet = false,
  size = 'small',
  enabled = true,
}: {
  mode: NecOrbMode;
  quiet?: boolean;
  size?: 'small' | 'large';
  enabled?: boolean;
}) {
  const element = useRef<HTMLSpanElement>(null);
  const [attentive, setAttentive] = useState(false);

  useEffect(() => {
    const orb = element.current;
    const region = orb?.closest<HTMLElement>('[data-nec-orb-region]');
    if (!orb || !region || !enabled || mode !== 'idle') return;
    const preference = getMediaQuery(reducedMotionQuery);
    let frame = 0;
    let last = 0;
    let target = center;
    let current = center;
    let watching = false;

    function paint(now: number) {
      frame = 0;
      const dt = last ? Math.min(0.05, Math.max(0, (now - last) / 1000)) : 1 / 60;
      last = now;
      current = {
        x: dampedFollow(current.x, target.x, dt, 18),
        y: dampedFollow(current.y, target.y, dt, 18),
      };
      orb!.style.setProperty('--nec-x', current.x.toFixed(2) + 'px');
      orb!.style.setProperty('--nec-y', current.y.toFixed(2) + 'px');
      if (Math.hypot(target.x - current.x, target.y - current.y) > .12)
        frame = requestAnimationFrame(paint);
      else last = 0;
    }

    function aim(next: Point, active: boolean) {
      target = next;
      if (watching !== active) {
        watching = active;
        setAttentive(active);
      }
      if (preference?.matches === false && !document.hidden && !frame)
        frame = requestAnimationFrame(paint);
    }

    function move(event: PointerEvent) {
      if (event.pointerType !== 'mouse' || document.hidden) return;
      const box = orb!.getBoundingClientRect();
      const x = event.clientX - box.left - box.width / 2;
      const y = event.clientY - box.top - box.height / 2;
      const distance = Math.hypot(x, y);
      if (distance > 115) return aim(center, false);
      const reach = size === 'large' ? 6 : 3.5;
      const factor = Math.min(.19, reach / Math.max(1, distance));
      aim({ x: x * factor, y: y * factor }, true);
    }

    function leave() { aim(center, false); }
    function focus(event: FocusEvent) {
      if (event.target instanceof Element && event.target.matches(':focus-visible'))
        aim(center, true);
    }
    function blur(event: FocusEvent) {
      if (!(event.relatedTarget instanceof Node) || !region!.contains(event.relatedTarget)) leave();
    }
    function reset() {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
      current = center;
      target = center;
      orb!.style.removeProperty('--nec-x');
      orb!.style.removeProperty('--nec-y');
      if (watching) { watching = false; setAttentive(false); }
    }

    region.addEventListener('pointermove', move, { passive: true });
    region.addEventListener('pointerleave', leave);
    region.addEventListener('focusin', focus);
    region.addEventListener('focusout', blur);
    preference?.addEventListener?.('change', reset);
    document.addEventListener('visibilitychange', reset);
    return () => {
      region.removeEventListener('pointermove', move);
      region.removeEventListener('pointerleave', leave);
      region.removeEventListener('focusin', focus);
      region.removeEventListener('focusout', blur);
      preference?.removeEventListener?.('change', reset);
      document.removeEventListener('visibilitychange', reset);
      reset();
    };
  }, [enabled, mode, size]);

  return (
    <span
      ref={element}
      className="nec-orb"
      data-component="nec-orb"
      data-state={mode === 'idle' && attentive && enabled ? 'attentive' : mode}
      data-size={size}
      data-quiet={quiet && enabled}
      aria-hidden="true"
    >
      <span className="nec-orb-travel">
        <span className="nec-orb-ring" />
        <span className="nec-orb-core"><img src="/necflow-mark.webp" width={74} height={74} alt="" /></span>
      </span>
    </span>
  );
}
