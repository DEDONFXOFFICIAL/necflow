'use client';

import { useEffect, useRef } from 'react';
import { getMediaQuery } from '../lib/browser-media';
import { dampedFollow, easings, reducedMotionQuery } from '../lib/motion';

const rowCenters = [83, 172, 261];

export type LedgerEntry = { symbol: string; amount: string; weight: number };

export function LandingFlow({ sale, destinations }: { sale: string; destinations: LedgerEntry[] }) {
  const figure = useRef<HTMLElement>(null);
  const illustration = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const panel = figure.current;
    const drawing = illustration.current;
    const preference = getMediaQuery(reducedMotionQuery);
    if (!panel || !drawing || !preference) return;
    let frame = 0;
    let last: number | undefined;
    let current = 0;
    let top = 0;
    let revealHeight = 1;
    let measure = true;
    let painted = -1;

    const draw = (now: number) => {
      frame = 0;
      const scroll = window.scrollY;
      if (measure) {
        measure = false;
        const bounds = panel.getBoundingClientRect();
        top = bounds.top + scroll;
        revealHeight = Math.max(1, Math.min(bounds.height, window.innerHeight));
      }
      const target = Math.min(1, Math.max(0, (window.innerHeight + scroll - top) / revealHeight));
      const dt = last === undefined ? 0 : Math.min(0.05, (now - last) / 1_000);
      current = preference.matches ? 1 : dampedFollow(current, target, dt, 12);
      last = now;
      const settled = preference.matches || Math.abs(current - target) < 0.003;
      if (settled && !preference.matches) current = target;
      const offset = Math.round(1000 * (1 - easings.inOutQuart(current)));
      if (offset !== painted) {
        drawing.style.setProperty('--route-offset', String(offset / 1000));
        painted = offset;
      }
      if (!settled) frame = requestAnimationFrame(draw);
    };

    function refresh() {
      if (!frame) frame = requestAnimationFrame(draw);
    }
    function resize() {
      measure = true;
      refresh();
    }
    refresh();
    window.addEventListener('scroll', refresh, { passive: true });
    window.addEventListener('resize', resize);
    preference.addEventListener?.('change', refresh);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', refresh);
      window.removeEventListener('resize', resize);
      preference.removeEventListener?.('change', refresh);
      drawing.style.removeProperty('--route-offset');
    };
  }, []);

  return (
    <figure className="ledger-figure" ref={figure}>
      <figcaption className="ledger-figure-head">
        <img src="/necflow-mark.webp" alt="" width={23} height={23} />
        <span>Migration ledger</span>
        <span className="ledger-demo">Demo data</span>
      </figcaption>
      <svg className="ledger-route" viewBox="0 0 540 340" ref={illustration} aria-hidden="true">
        <defs>
          <pattern id="ledger-grid" width="22" height="22" patternUnits="userSpaceOnUse">
            <path d="M 22 0 H 0 V 22" fill="none" className="ledger-gridline" />
          </pattern>
        </defs>
        <rect width="540" height="340" fill="url(#ledger-grid)" />
        <path d="M28 40h10m-5-5v10m469-5h10m-5-5v10M28 302h10m-5-5v10m469-5h10m-5-5v10"
          className="ledger-grid-cross" />
        <text x="34" y="65" className="ledger-svg-label">Source</text>
        <text x="379" y="42" className="ledger-svg-label">Top destinations</text>
        {destinations.map(({ symbol, weight }, index) => {
          const y = rowCenters[index];
          const route = `M162 171 H205 C269 171 252 ${y} 315 ${y} H376`;
          return (
            <g key={symbol} data-leading={index === 0}>
              <path d={route} className="ledger-ghost-line" />
              <path d={route} pathLength={1} className="ledger-drawn-line" strokeWidth={2 + weight * 4} />
            </g>
          );
        })}
        <rect className="ledger-node ledger-source-node" x="34" y="125" width="128" height="90" rx="4" />
        <text x="47" y="153" className="ledger-svg-label">Sale proceeds</text>
        <text x="47" y="181" className="ledger-svg-value">BONK</text>
        <text x="47" y="201" className="ledger-svg-amount">{sale}</text>
        {destinations.map(({ symbol, amount }, index) => {
          const y = rowCenters[index];
          return (
            <g key={symbol} data-leading={index === 0}>
              <rect className="ledger-node" x="376" y={y - 26} width="133" height="53" rx="4" />
              <text x="388" y={y - 3} className="ledger-svg-value">{symbol}</text>
              <text x="388" y={y + 16} className="ledger-svg-amount">{amount}</text>
            </g>
          );
        })}
      </svg>
      <p className="sr-only">
        Demo BONK sale proceeds {sale}. Largest modeled destinations:
        {' '}{destinations.map(({ symbol, amount }) => `${symbol} ${amount}`).join(', ')}.
      </p>
      <div className="ledger-figure-foot">
        <span>Source: NecFlow timeline model</span>
        <span>USD</span>
      </div>
    </figure>
  );
}
