'use client';

import { useEffect, useRef } from 'react';
import { getMediaQuery } from '../lib/browser-media';
import { number } from '../lib/market-types';
import { reducedMotionQuery, tween } from '../lib/motion';

export function WorkbenchNumber({
  value,
  format = number.format,
  empty = 'n/a',
}: {
  value: number | null | undefined;
  format?: (value: number) => string;
  empty?: string;
}) {
  const display = useRef<HTMLSpanElement>(null);
  const played = useRef(false);
  const formatted = value == null || !Number.isFinite(value) ? empty : format(value);
  const latest = useRef({ format, formatted });
  latest.current = { format, formatted };

  useEffect(() => {
    const element = display.current;
    if (!element || value == null || value === 0 || !Number.isFinite(value) ||
      played.current || getMediaQuery(reducedMotionQuery)?.matches !== false ||
      typeof IntersectionObserver !== 'function') return;

    let stop: (() => void) | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || document.hidden) return;
      observer.disconnect();
      played.current = true;
      element.dataset.counting = 'true';
      stop = tween({
        duration: 420,
        update: (progress) => {
          element.textContent = latest.current.format(value * progress);
        },
        finish: () => {
          element.textContent = latest.current.formatted;
          delete element.dataset.counting;
        },
      });
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      stop?.();
      element.textContent = latest.current.formatted;
      delete element.dataset.counting;
    };
  }, [value]);

  return (
    <span className="workbench-number">
      <span className="sr-only">{formatted}</span>
      <span ref={display} aria-hidden="true">{formatted}</span>
    </span>
  );
}
