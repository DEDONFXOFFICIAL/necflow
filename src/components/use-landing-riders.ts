'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { getMediaQuery } from '../lib/browser-media';
import type { LandingToken } from '../lib/market-types';
import { useMarket } from './use-market';

export type LandingRider = {
  token: LandingToken;
  track: number;
  duration: number;
  hubWindow: readonly [entry: number, exit: number];
  startsAt: number;
};

const endsAt = (rider: LandingRider) => rider.startsAt + rider.duration;
const hubGap = 0.65;

function reserveHub(
  rider: LandingRider,
  active: readonly LandingRider[],
  earliest: number,
) {
  const [entry, exit] = rider.hubWindow;
  const reserved = active
    .map(({ startsAt, hubWindow: [inTime, outTime] }) => ({
      entry: startsAt + inTime,
      exit: startsAt + outTime,
    }))
    .sort((a, b) => a.entry - b.entry);

  let start = earliest;
  for (const window of reserved) {
    if (start + exit + hubGap <= window.entry) break;
    if (start + entry < window.exit + hubGap)
      start = window.exit + hubGap - entry;
  }
  return start;
}

function chooseToken(
  pool: readonly LandingToken[],
  active: readonly LandingRider[],
  lastUsed: Map<string, number>,
) {
  const inUse = new Set(active.map(({ token }) => token.symbol));
  const hasStablecoin = active.some(
    ({ token }) => token.kind === 'stablecoins',
  );
  const eligible = pool.filter(
    (token) =>
      !inUse.has(token.symbol) &&
      (!hasStablecoin || token.kind !== 'stablecoins'),
  );
  const unseen = eligible.filter((token) => !lastUsed.has(token.id));
  const choices = unseen.length
    ? unseen
    : eligible
        .sort((a, b) => lastUsed.get(a.id)! - lastUsed.get(b.id)!)
        .slice(0, Math.ceil(eligible.length / 3));
  return choices[Math.floor(Math.random() * choices.length)];
}

export function useLandingRiders(
  artwork: RefObject<SVGSVGElement | null>,
  initial: LandingRider[],
  fallback: LandingToken[],
) {
  const { data } = useMarket<LandingToken[]>({ op: 'landing-tokens' });
  const pool = data && data.length >= fallback.length ? data : fallback;
  const [riders, setRiders] = useState(initial);
  const [staticArtwork, setStaticArtwork] = useState(false);
  const latest = useRef(initial);
  const turn = useRef(0);
  const lastUsed = useRef(new Map(initial.map(({ token }) => [token.id, 0])));

  useEffect(() => {
    const svg = artwork.current;
    if (!svg) return;
    const reduced = getMediaQuery('(prefers-reduced-motion: reduce)');
    if (
      typeof svg.getCurrentTime !== 'function' ||
      typeof SVGAnimateMotionElement !== 'function' ||
      !reduced
    ) {
      setStaticArtwork(true);
      return;
    }
    let timer: number | undefined;

    const advance = () => {
      window.clearTimeout(timer);
      if (document.hidden || reduced.matches) return;

      let now: number;
      try {
        now = svg.getCurrentTime();
      } catch {
        setStaticArtwork(true);
        return;
      }
      if (!Number.isFinite(now)) {
        setStaticArtwork(true);
        return;
      }
      const slots = latest.current.slice();
      let changed = false;
      for (const [i, rider] of slots.entries()) {
        if (endsAt(rider) > now) continue;
        const active = slots.filter((slot) => endsAt(slot) > now);
        const token = chooseToken(pool, active, lastUsed.current);
        if (!token) continue;

        const earliest = now + 2.5 + Math.random() * 4.5;
        const startsAt = reserveHub(rider, active, earliest);
        lastUsed.current.set(token.id, ++turn.current);
        slots[i] = { ...rider, token, startsAt };
        changed = true;
      }
      if (changed) {
        latest.current = slots;
        setRiders(slots);
      }

      const due = Math.min(...slots.map(endsAt));
      timer = window.setTimeout(
        advance,
        Math.max(250, (due - now) * 1_000 + 30),
      );
    };

    advance();
    document.addEventListener('visibilitychange', advance);
    reduced.addEventListener?.('change', advance);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', advance);
      reduced.removeEventListener?.('change', advance);
    };
  }, [artwork, pool]);

  return { riders, staticArtwork };
}
