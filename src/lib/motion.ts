import { getMediaQuery } from './browser-media';

export const reducedMotionQuery = '(prefers-reduced-motion: reduce)';
export type Point = { x: number; y: number };

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const bezier = (t: number, a: number, b: number) =>
  3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;

export const easings = {
  outCubic: (t: number) => 1 - (1 - t) ** 3,
  inOutQuart: (t: number) => t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2,
  glide: (t: number) => {
    if (t <= 0 || t >= 1) return t;
    let low = 0;
    let high = 1;
    for (let i = 0; i < 13; i++) {
      const mid = (low + high) / 2;
      if (bezier(mid, 0.25, 0.2) < t) low = mid;
      else high = mid;
    }
    return bezier((low + high) / 2, 0.75, 1);
  },
};

export function dampedFollow(current: number, target: number, dt: number, k: number) {
  return current + (target - current) * (1 - Math.exp(-dt * k));
}

export function tween({
  duration,
  ease = easings.outCubic,
  update,
  finish,
}: {
  duration: number;
  ease?: (progress: number) => number;
  update: (progress: number) => void;
  finish: () => void;
}) {
  const started = performance.now();
  let frame = 0;
  let cancelled = false;
  const preference = getMediaQuery(reducedMotionQuery);
  function tick(now: number) {
    if (cancelled) return;
    const progress = !preference || preference.matches || duration <= 0
      ? 1
      : clamp((now - started) / duration);
    update(ease(progress));
    if (cancelled) return;
    if (progress === 1) finish();
    else frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
  return () => {
    cancelled = true;
    cancelAnimationFrame(frame);
  };
}

export function createMotionQueue<T>(start: (value: T, done: () => void) => () => void) {
  type Motion = { cancel?: () => void; cancelled?: boolean };
  let active: Motion | undefined;
  let next: { value: T } | undefined;

  function enqueue(value: T) {
    if (active) {
      next = { value };
      return;
    }
    const motion: Motion = {};
    active = motion;
    try {
      motion.cancel = start(value, () => {
        if (active !== motion) return;
        active = undefined;
        const pending = next;
        next = undefined;
        if (pending) enqueue(pending.value);
      });
      if (motion.cancelled) motion.cancel();
    } catch (error) {
      if (active === motion) {
        active = undefined;
        next = undefined;
      }
      throw error;
    }
  }

  return {
    enqueue,
    clear() {
      const motion = active;
      active = undefined;
      next = undefined;
      if (motion) {
        motion.cancelled = true;
        motion.cancel?.();
      }
    },
  };
}

export function revealCircle(element: HTMLElement, origin: Point, done: () => void) {
  const { innerWidth: width, innerHeight: height } = window;
  const x = Math.max(0, Math.min(width, origin.x));
  const y = Math.max(0, Math.min(height, origin.y));
  const radius = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
  const reset = () => {
    element.style.removeProperty('clip-path');
    element.style.removeProperty('opacity');
    element.hidden = true;
  };
  if (
    getMediaQuery(reducedMotionQuery)?.matches === false &&
    window.CSS?.supports('clip-path', 'circle(0px)') &&
    radius > 0
  ) {
    element.hidden = false;
    element.style.clipPath = `circle(0px at ${x}px ${y}px)`;
    const stop = tween({
      duration: width < 768 ? 460 : 560,
      ease: easings.glide,
      update(progress) {
        element.style.clipPath = `circle(${radius * progress}px at ${x}px ${y}px)`;
        element.style.opacity = String(0.27 * (1 - progress));
      },
      finish() {
        reset();
        done();
      },
    });
    return () => { stop(); reset(); };
  }
  done();
  return () => {};
}
