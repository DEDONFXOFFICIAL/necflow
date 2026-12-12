'use client';

import { ArrowRight, ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import {
  changePercent,
  graveyardCapLimits,
  graveyardPeakCap,
  graveyardScanDelay,
  usd,
  workspaceUrl,
  type GraveyardPage,
  type PoolSignal,
} from '../lib/market-types';
import { DataStatus } from './market-analysis';
import { TokenIcon } from './tokens';
import { useMarket } from './use-market';

const cardLimit = 6;
type Feed = 'rising' | 'graveyard';

function poolNote({ volume, liquidity }: PoolSignal) {
  if (volume !== null) return `${usd(volume, true)} 24h volume`;
  if (liquidity !== null) return `${usd(liquidity, true)} liquidity`;
  return 'Pool metrics unavailable';
}

function Skeleton() {
  return (
    <ul className="lp-token-grid" aria-hidden="true">
      {Array.from({ length: cardLimit }, (_, index) => (
        <li key={index} className="lp-token-card lp-skeleton"><span /><span /><span /></li>
      ))}
    </ul>
  );
}

/** Live Solana feeds as a card grid: pools drawing traders now, and tokens that fell far from their peak. */
export function LandingLiveProof() {
  const [feed, setFeed] = useState<Feed>('rising');
  const radar = useMarket<PoolSignal[]>({ op: 'radar' });
  const graveyard = useMarket<GraveyardPage>({ op: 'graveyard', cap: String(graveyardCapLimits[0]) }, graveyardScanDelay);
  const graveyardLoading = graveyard.loading || Boolean(graveyard.data?.pending && !graveyard.data.warning && !graveyard.data.rows.length);
  const graveyardError = graveyard.error ?? (!graveyard.data?.rows.length ? graveyard.data?.warning : undefined);
  const tabs: { id: Feed; label: string; count?: number }[] = [
    { id: 'rising', label: 'Rising pools', count: radar.data?.length },
    { id: 'graveyard', label: 'Graveyard', count: graveyard.data?.rows.length },
  ];

  return (
    <section className="lp-section lp-live" id="live-proof" data-landing-reveal="" aria-labelledby="live-proof-title">
      <header className="lp-heading lp-heading-row">
        <div>
          <h2 id="live-proof-title">Live on Solana right now</h2>
          <p>Where traders are gathering, and which communities already left.</p>
        </div>
        <Link className="lp-more" href={workspaceUrl(feed === 'rising' ? 'migration-radar' : 'graveyard')} prefetch={false}>
          {feed === 'rising' ? 'Open Migration Radar' : 'Open the Graveyard'} <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </header>
      <div className="lp-tabs" role="tablist" aria-label="Live feeds">
        {tabs.map(tab => (
          <button key={tab.id} type="button" role="tab" aria-selected={feed === tab.id} onClick={() => setFeed(tab.id)}>
            {tab.label}{tab.count ? <span>{tab.count}</span> : null}
          </button>
        ))}
      </div>

      {feed === 'rising' ? (
        radar.loading ? <Skeleton /> : radar.error ? (
          <DataStatus error="Trending pools are temporarily unavailable." retry={radar.retry} />
        ) : radar.data?.length ? (
          <ul className="lp-token-grid" role="list">
            {radar.data.slice(0, cardLimit).map(pool => (
              <li key={pool.id}>
                <Link className="lp-token-card" href={workspaceUrl('migration-timeline', pool.token.id)} prefetch={false}>
                  <TokenIcon token={pool.token} />
                  <span className="lp-token-name"><strong>{pool.token.symbol}</strong><small>{pool.token.name}</small></span>
                  <span className="lp-token-metric">{poolNote(pool)}</span>
                  <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        ) : <DataStatus empty="No trending pools are available right now." />
      ) : (
        graveyardLoading ? <Skeleton /> : graveyardError ? (
          <DataStatus error={graveyard.data?.warning ?? 'The Graveyard is temporarily unavailable.'} retry={graveyard.retry} />
        ) : graveyard.data?.rows.length ? (
          <>
            <p className="lp-feed-note">Peaked above {usd(graveyardPeakCap)}, now under {usd(graveyardCapLimits[0])}. Tap one to see where its community went.</p>
            <ul className="lp-token-grid" role="list">
              {graveyard.data.rows.slice(0, cardLimit).map(token => (
                <li key={token.id}>
                  <Link className="lp-token-card" href={workspaceUrl('migration-timeline', token.id)} prefetch={false}>
                    <TokenIcon token={token} />
                    <span className="lp-token-name"><strong>{token.symbol}</strong><small>{usd(token.cap, true)} now</small></span>
                    <span className="lp-token-metric graveyard-decline">{changePercent(token.fromPeak)} from peak</span>
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : <DataStatus empty="No tokens match the Graveyard screen right now." />
      )}
    </section>
  );
}
