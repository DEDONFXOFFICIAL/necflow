'use client';

import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getMediaQuery } from '../lib/browser-media';
import { defaultToken, workspaceUrl, type Section } from '../lib/market-types';
import { createMotionQueue, dampedFollow, easings, reducedMotionQuery, tween } from '../lib/motion';
import { DemoBadge } from './signals';

type Pose = { x: number; y: number; scale: number; rotation: number };

const steps = [
  {
    name: 'Token',
    tone: 'token',
    title: 'Start with a mint address',
    copy: 'Check the token’s price history and the pools where it trades.',
    link: { label: 'Open Overview', section: 'overview' },
    pose: { x: 18, y: 65, scale: 0.92, rotation: -16 },
  },
  {
    name: 'Death',
    tone: 'death',
    title: 'Read the decline',
    copy: 'The Graveyard lists tokens that fell from their recorded peaks and declined over 30 days.',
    link: { label: 'Open the Graveyard', section: 'graveyard' },
    pose: { x: 40, y: 33, scale: 0.68, rotation: 24 },
  },
  {
    name: 'Flow',
    tone: 'flow',
    title: 'Follow an example sale',
    copy: 'The demo ledger groups sale proceeds by destination, retained balance, and unknown routes.',
    link: { label: 'Open Migration Timeline', section: 'migration-timeline' },
    pose: { x: 62, y: 66, scale: 0.82, rotation: -14 },
  },
  {
    name: 'Follow',
    tone: 'follow',
    title: 'Watch a destination',
    copy: 'Save a route to your watchlist. Open its destination to review live market activity.',
    link: { label: 'Review destination routes', section: 'migration-timeline' },
    pose: { x: 83, y: 43, scale: 1, rotation: 0 },
  },
] satisfies { name: string; tone: string; title: string; copy: string; link: { label: string; section: Section }; pose: Pose }[];

const lastStep = steps.length - 1;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const blend = (start: number, end: number, t: number) => start + (end - start) * t;
const controlY = (from: Pose, to: Pose) => (from.y + to.y) / 2 - 15;
const guide = steps.reduce((path, { pose }, index) => {
  if (index === 0) return `M ${pose.x} ${pose.y}`;
  const from = steps[index - 1].pose;
  return path + ` Q ${(from.x + pose.x) / 2} ${controlY(from, pose)} ${pose.x} ${pose.y}`;
}, '');

function pathPose(progress: number): Pose {
  const index = Math.min(lastStep - 1, Math.floor(progress));
  const start = steps[index].pose;
  const end = steps[index + 1].pose;
  const t = easings.inOutQuart(progress - index);
  const middle = controlY(start, end);
  return {
    x: blend(start.x, end.x, t),
    y: blend(blend(start.y, middle, t), blend(middle, end.y, t), t),
    scale: blend(start.scale, end.scale, t),
    rotation: blend(start.rotation, end.rotation, t),
  };
}

export function LandingLedgerStory() {
  const track = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const art = useRef<HTMLDivElement>(null);
  const orb = useRef<HTMLDivElement>(null);
  const ground = useRef<HTMLDivElement>(null);
  const reveal = useRef<HTMLDivElement>(null);
  const stepList = useRef<HTMLOListElement>(null);
  const anchor = useRef<{ index: number; viewportTop: number } | undefined>(undefined);
  const [canPin, setCanPin] = useState(false);
  const [slow, setSlow] = useState(false);
  const [active, setActive] = useState(0);
  const pinned = canPin && !slow;

  useEffect(() => {
    const query = getMediaQuery(reducedMotionQuery);
    const tall = getMediaQuery('(min-height: 480px)');
    const update = () => setCanPin(
      query?.matches === false && tall?.matches !== false
        && window.CSS?.supports('position', 'sticky') === true,
    );
    update();
    query?.addEventListener?.('change', update);
    tall?.addEventListener?.('change', update);
    return () => {
      query?.removeEventListener?.('change', update);
      tall?.removeEventListener?.('change', update);
    };
  }, []);

  useLayoutEffect(() => {
    if (pinned || !anchor.current) return;
    const { index, viewportTop } = anchor.current;
    const row = stepList.current?.children[index];
    if (row) {
      window.scrollBy({ top: row.getBoundingClientRect().top - viewportTop, behavior: 'instant' });
    }
    anchor.current = undefined;
  }, [pinned]);

  useEffect(() => {
    const bounds = track.current;
    const panel = stage.current;
    const plane = art.current;
    const mark = orb.current;
    const base = ground.current;
    const layer = reveal.current;
    if (!pinned || !bounds || !panel || !plane || !mark || !base || !layer) return;

    const phone = getMediaQuery('(max-width: 700px)');
    let needsMeasure = true;
    let width = 1;
    let height = 1;
    let from = 0;
    let range = 1;
    let latestTime: number | undefined;
    let previousScroll = window.scrollY;
    let lastMove = -Infinity;
    let sampleTime = 0;
    let sampleFrames = 0;
    let frame = 0;
    let current: Pose | undefined;
    let index = -1;
    let onScreen = true;
    let stopped = false;

    const tints = createMotionQueue<{ tone: string; x: number; y: number }>(
      ({ tone, x, y }, done) => {
        if (!CSS.supports('clip-path', 'circle(0px)')) {
          base.dataset.tone = tone;
          done();
          return () => {};
        }
        const rect = panel.getBoundingClientRect();
        const atX = clamp(x - rect.left, 0, rect.width);
        const atY = clamp(y - rect.top, 0, rect.height);
        const r = Math.hypot(Math.max(atX, rect.width - atX), Math.max(atY, rect.height - atY));
        const reset = () => {
          layer.hidden = true;
          layer.style.removeProperty('clip-path');
        };
        layer.dataset.tone = tone;
        layer.style.clipPath = `circle(0px at ${atX}px ${atY}px)`;
        layer.hidden = false;
        const cancel = tween({
          duration: 500,
          ease: easings.glide,
          update(t) {
            layer.style.clipPath = `circle(${t * r}px at ${atX}px ${atY}px)`;
          },
          finish() {
            base.dataset.tone = tone;
            reset();
            done();
          },
        });
        return () => { cancel(); reset(); };
      },
    );

    function wake() {
      if (!frame && !stopped && onScreen && !document.hidden) frame = requestAnimationFrame(render);
    }

    function pause() {
      cancelAnimationFrame(frame);
      frame = 0;
      latestTime = undefined;
      sampleTime = 0;
      sampleFrames = 0;
      tints.clear();
      if (index >= 0 && base) base.dataset.tone = steps[index].tone;
    }

    const render = (now: number) => {
      frame = 0;
      if (stopped || !onScreen || document.hidden) return;

      const scroll = window.scrollY;
      if (needsMeasure) {
        needsMeasure = false;
        width = plane.clientWidth;
        height = plane.clientHeight;
        const inset = Number.parseFloat(getComputedStyle(panel).top) || 0;
        from = bounds.getBoundingClientRect().top + scroll - inset;
        range = Math.max(1, bounds.offsetHeight - panel.offsetHeight);
      }
      if (scroll !== previousScroll) lastMove = now;
      previousScroll = scroll;
      const rawDt = latestTime === undefined ? 0 : now - latestTime;
      latestTime = now;
      const progress = clamp((scroll - from) / range, 0, 1) * lastStep;
      const target = pathPose(progress);
      const dt = clamp(rawDt / 1000, 0, 0.05);
      current = current ? {
        x: dampedFollow(current.x, target.x, dt, 13),
        y: dampedFollow(current.y, target.y, dt, 13),
        scale: dampedFollow(current.scale, target.scale, dt, 13),
        rotation: dampedFollow(current.rotation, target.rotation, dt, 13),
      } : { ...target };

      const step = Math.round(progress);
      const changing = now - lastMove < 130;
      if (phone?.matches && changing && scroll >= from && scroll <= from + range && rawDt > 0) {
        sampleFrames++;
        sampleTime += rawDt;
        if (sampleTime > 650) {
          // Allow clock jitter around 59.94 Hz. A sustained miss switches to the stacked view.
          if (sampleFrames * 1000 / sampleTime < 59) {
            anchor.current = { index: step, viewportTop: panel.getBoundingClientRect().top };
            setSlow(true);
            return;
          }
          sampleTime = 0;
          sampleFrames = 0;
        }
      } else if (!changing) {
        sampleTime = 0;
        sampleFrames = 0;
      }

      const x = current.x / 100 * width;
      const y = current.y / 100 * height;
      mark.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%) rotate(${current.rotation}deg) scale(${current.scale})`;
      if (step !== index) {
        const tone = steps[step].tone;
        if (index < 0) base.dataset.tone = tone;
        else {
          const rect = plane.getBoundingClientRect();
          tints.enqueue({ tone, x: rect.left + x, y: rect.top + y });
        }
        index = step;
        setActive(step);
      }

      const moving = Math.abs(current.x - target.x) > 0.035
        || Math.abs(current.y - target.y) > 0.035
        || Math.abs(current.scale - target.scale) > 0.003
        || Math.abs(current.rotation - target.rotation) > 0.15;
      if (moving || changing) wake();
      else latestTime = undefined;
    };

    const measure = () => { needsMeasure = true; wake(); };
    const visibility = () => { if (document.hidden) pause(); else measure(); };
    const observer = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting;
        if (onScreen) measure();
        else pause();
      })
      : undefined;
    const size = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : undefined;
    observer?.observe(bounds);
    size?.observe(plane);
    window.addEventListener('scroll', wake, { passive: true });
    window.addEventListener('resize', measure);
    document.addEventListener('visibilitychange', visibility);
    void document.fonts?.ready.then(measure);
    measure();

    return () => {
      stopped = true;
      pause();
      observer?.disconnect();
      size?.disconnect();
      window.removeEventListener('scroll', wake);
      window.removeEventListener('resize', measure);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [pinned]);

  return (
    <section className="ledger-story" id="ledger-story" aria-labelledby="ledger-story-title">
      <header className="ledger-story-heading">
        <h2 id="ledger-story-title">After the sale</h2>
      </header>
      <div ref={track} className="ledger-story-track" data-pinned={pinned}>
        <div ref={stage} className="ledger-story-stage">
          <div className="ledger-story-ground" ref={ground} data-tone="token" aria-hidden="true" />
          <div className="ledger-story-reveal" ref={reveal} aria-hidden="true" hidden />
          <header className="ledger-story-nav">
            <DemoBadge detail="NecFlow timeline model" />
            <ol aria-label="Sequence progress">
              {steps.map(({ name }, index) => (
                <li key={name} aria-current={active === index ? 'step' : undefined}>{name}</li>
              ))}
            </ol>
          </header>
          <ol className="ledger-story-steps" ref={stepList}>
            {steps.map(({ name, tone, title, copy, link }, index) => (
              <li key={name} className="ledger-story-step" data-tone={tone} hidden={pinned && active !== index}>
                <span className="ledger-story-step-name">{name}</span>
                <h3>{title}</h3>
                <p>{copy}</p>
                <Link href={workspaceUrl(link.section, defaultToken)} className="text-link" prefetch={false}>
                  {link.label} <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ol>
          <div ref={art} className="ledger-story-art" aria-hidden="true">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none">
              <path d={guide} />
            </svg>
            {steps.map(({ name, pose }) => (
              <span key={name} className="ledger-story-stop" style={{ left: pose.x + '%', top: pose.y + '%' }} />
            ))}
            <div className="ledger-story-orb" ref={orb}>
              <img src="/necflow-mark.webp" alt="" width={74} height={74} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
