'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import type { LandingToken } from '../lib/market-types';
import { useMarket } from './use-market';

export type LandingRider = {
  token: LandingToken;
  track: number;
  duration: number;
  startsAt: number;
};

const endsAt = (rider: LandingRider) => rider.startsAt + rider.duration;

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
  paused: boolean,
) {
  const { data } = useMarket<LandingToken[]>({ op: 'landing-tokens' });
  const pool = data && data.length >= fallback.length ? data : fallback;
  const [riders, setRiders] = useState(initial);
  const latest = useRef(initial);
  const turn = useRef(0);
  const lastUsed = useRef(new Map(initial.map(({ token }) => [token.id, 0])));

  useEffect(() => {
    const svg = artwork.current;
    if (!svg || paused) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer: number | undefined;

    function advance() {
      window.clearTimeout(timer);
      if (!svg || document.hidden || reduced.matches) return;

      const now = svg.getCurrentTime();
      const slots = latest.current.slice();
      let changed = false;
      for (const [i, rider] of slots.entries()) {
        if (endsAt(rider) > now) continue;
        const active = slots.filter((slot) => endsAt(slot) > now);
        const token = chooseToken(pool, active, lastUsed.current);
        if (!token) continue;

        const laneStarts = active
          .filter((slot) => slot.track === rider.track)
          .map((slot) => slot.startsAt + rider.duration / 4);
        const startsAt = Math.max(
          now + 2.5 + Math.random() * 4.5,
          ...laneStarts,
        );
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
    }

    advance();
    document.addEventListener('visibilitychange', advance);
    reduced.addEventListener('change', advance);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', advance);
      reduced.removeEventListener('change', advance);
    };
  }, [artwork, paused, pool]);

  return riders;
}
