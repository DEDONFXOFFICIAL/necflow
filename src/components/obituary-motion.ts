import { useLayoutEffect, type RefObject } from 'react';
import { getMediaQuery } from '../lib/browser-media';
import type { GraveyardAsset } from '../lib/market-types';
import { easings, reducedMotionQuery } from '../lib/motion';

const fraction = (value: number) => Math.max(0, Math.min(1, value));

export function useObituaryMotion(
  ref: RefObject<HTMLElement | null>,
  rows: GraveyardAsset[] | undefined,
  expanded: ReadonlySet<string>,
) {
  useLayoutEffect(() => {
    const ledger = ref.current;
    if (!ledger) return;
    const preference = getMediaQuery(reducedMotionQuery);
    const intro = ledger.querySelector<HTMLElement>('.graveyard-intro');
    const toolbar = ledger.closest('main')?.querySelector<HTMLElement>('.token-workspace-header');
    const entries = Array.from(ledger.querySelectorAll<HTMLElement>('.obituary-entry[data-open="true"]'));
    let stacking: { entry: HTMLElement; height: number; inset: number }[] = [];
    let available = false;
    let revealStart = 0;
    let frame = 0;

    function render() {
      frame = 0;
      if (!available || document.hidden || !ledger) return;
      if (intro) {
        const scrolled = revealStart - intro.getBoundingClientRect().top;
        ledger.style.setProperty('--graveyard-reveal', (easings.outCubic(fraction(scrolled / 125)) * 100) + '%');
      }
      const tops = stacking.map(({ entry }) => entry.getBoundingClientRect().top);
      stacking.forEach(({ entry, height, inset: target }, index) => {
        const travel = height * 0.55;
        const nextTop = tops[index + 1];
        const progress = nextTop !== undefined && tops[index] <= target + 2
          ? fraction(1 - (nextTop - target) / travel)
          : 0;
        entry.style.setProperty('--obituary-scale', String(1 - progress * 0.038));
      });
    }

    function wake() {
      if (!frame && available && !document.hidden) frame = requestAnimationFrame(render);
    }

    function measure() {
      if (!ledger) return;
      available = preference?.matches === false
        && window.CSS?.supports('position', 'sticky') === true;
      ledger.dataset.motion = String(available);
      const inset = (toolbar?.offsetHeight ?? 0) + 8;
      ledger.style.setProperty('--obituary-inset', inset + 'px');
      if (intro) revealStart = intro.getBoundingClientRect().top + window.scrollY;
      const reserve = window.innerWidth <= 850 ? 94 : 32;
      const limit = window.innerHeight - inset - reserve;
      stacking = [];
      for (const entry of entries) {
        const height = entry.offsetHeight;
        const depth = Math.min(stacking.length, 3) * 7;
        const fits = available && height + depth <= limit;
        entry.dataset.stack = String(fits);
        entry.style.setProperty('--obituary-depth', depth + 'px');
        entry.style.removeProperty('--obituary-scale');
        if (fits) stacking.push({ entry, height, inset: inset + depth });
      }
      wake();
    }

    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : undefined;
    if (toolbar) observer?.observe(toolbar);
    if (intro) observer?.observe(intro);
    for (const entry of entries) observer?.observe(entry);
    window.addEventListener('scroll', wake, { passive: true });
    window.addEventListener('resize', measure);
    preference?.addEventListener?.('change', measure);
    document.addEventListener('visibilitychange', wake);
    measure();
    return () => {
      observer?.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', wake);
      window.removeEventListener('resize', measure);
      preference?.removeEventListener?.('change', measure);
      document.removeEventListener('visibilitychange', wake);
      for (const entry of entries) {
        delete entry.dataset.stack;
        entry.style.removeProperty('--obituary-scale');
      }
    };
  }, [ref, rows, expanded]);
}
