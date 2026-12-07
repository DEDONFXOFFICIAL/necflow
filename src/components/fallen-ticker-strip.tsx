'use client';

import { Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { changePercent, type GraveyardAsset } from '../lib/market-types';
import { WorkbenchSkeleton } from './workbench-loading';

export function FallenTickerStrip({
  rows,
  loading,
}: {
  rows?: GraveyardAsset[];
  loading: boolean;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLUListElement>(null);
  const [paused, setPaused] = useState(false);
  const symbols = [...(rows ?? [])].sort((a, b) => a.change30d - b.change30d).slice(0, 10);

  useEffect(() => {
    const lane = viewport.current;
    const track = strip.current;
    const run = first.current;
    if (!lane || !track || !run || typeof ResizeObserver !== 'function') return;
    const size = new ResizeObserver(() => {
      if (!lane.clientWidth || !run.scrollWidth) return;
      track.style.setProperty('--fallen-run-width', lane.clientWidth + 'px');
      track.style.setProperty('--fallen-duration', Math.max(30, run.scrollWidth / 22) + 's');
      lane.dataset.marquee = 'true';
    });
    size.observe(lane);
    size.observe(run);
    let visible = true;
    const sync = () => {
      lane.dataset.visible = String(visible && !document.hidden);
    };
    const intersection = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); })
      : undefined;
    intersection?.observe(lane);
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => {
      size.disconnect();
      intersection?.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }, [rows]);

  return (
    <div className="fallen-strip">
      <header className="fallen-strip-title">
        <h2>Recently fallen</h2>
        <span>30-day change · CoinGecko</span>
      </header>
      <div className="fallen-viewport" ref={viewport} data-paused={paused}>
        {loading ? <WorkbenchSkeleton label="Loading recently fallen tokens" /> : symbols.length ? (
          <div className="fallen-track" ref={strip}>
            {[false, true].map((copy) => (
              <ul
                key={String(copy)}
                ref={copy ? undefined : first}
                className="fallen-run"
                aria-hidden={copy || undefined}
                aria-label={copy ? undefined : 'Recently fallen tickers'}
              >
                {symbols.map(({ id, symbol, change30d }) => (
                  <li key={id}>
                    <strong>{symbol}</strong>
                    <span>{changePercent(change30d)}</span>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        ) : <p className="fallen-empty">No tickers available.</p>}
      </div>
      {symbols.length > 0 && (
        <button
          className="icon-button fallen-pause"
          type="button"
          onClick={() => setPaused((value) => !value)}
          aria-label={paused ? 'Resume ticker' : 'Pause ticker'}
          title={paused ? 'Resume ticker' : 'Pause ticker'}
        >
          {paused ? <Play aria-hidden="true" size={15} /> : <Pause aria-hidden="true" size={15} />}
        </button>
      )}
    </div>
  );
}
