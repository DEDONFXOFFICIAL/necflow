'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { createMotionQueue, revealCircle, type Point } from '../lib/motion';

export function WorkspaceStage() {
  const path = usePathname();
  const token = useSearchParams().get('token');
  const route = `${path}:${token ?? ''}`;
  const previous = useRef(route);
  const overlay = useRef<HTMLDivElement>(null);
  const origin = useRef<(Point & { time: number }) | undefined>(undefined);
  const queue = useRef<ReturnType<typeof createMotionQueue<Point>> | undefined>(undefined);

  useEffect(() => {
    const element = overlay.current;
    if (!element) return;
    const motion = createMotionQueue<Point>((point, done) => revealCircle(element, point, done));
    queue.current = motion;

    function remember(target: EventTarget | null) {
      if (!(target instanceof Element)) return;
      const trigger = target.closest('a[href^="/app/"], .map-node, .live-search');
      if (!trigger) return;
      const box = trigger.getBoundingClientRect();
      origin.current = { x: box.left + box.width / 2, y: box.top + box.height / 2, time: performance.now() };
    }
    function onClick(event: MouseEvent) {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      remember(event.target);
    }
    function onSubmit(event: SubmitEvent) {
      remember(event.submitter ?? event.target);
    }
    document.addEventListener('click', onClick, true);
    document.addEventListener('submit', onSubmit, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('submit', onSubmit, true);
      motion.clear();
      queue.current = undefined;
    };
  }, []);

  useEffect(() => {
    if (route === previous.current) return;
    previous.current = route;
    const point = origin.current;
    origin.current = undefined;
    if (!path?.startsWith('/app/')) return;
    const main = document.getElementById('workspace-main')?.getBoundingClientRect();
    queue.current?.enqueue(point && performance.now() - point.time < 5_000
      ? point
      : { x: main?.left ?? 0, y: Math.max(0, main?.top ?? 0) });
  }, [path, route]);

  return <div className="workspace-stage-reveal" ref={overlay} aria-hidden="true" hidden />;
}
