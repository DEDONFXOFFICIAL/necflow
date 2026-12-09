'use client';

import { ArrowRight, ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  changePercent,
  defaultToken,
  graveyardCapLimits,
  graveyardPeakCap,
  graveyardScanDelay,
  usd,
  workspaceUrl,
  type GraveyardPage,
  type PoolSignal,
} from '../lib/market-types';
import { DataStatus } from './market-analysis';
import { DataCredit } from './data-credit';
import { EvidenceTag } from './signals';
import { TokenIcon } from './tokens';
import { useMarket } from './use-market';

const previewLimit = 4;

function LiveProofGroup({
  title,
  description,
  state,
  error,
  empty,
  rows,
  browse,
}: {
  title: string;
  description: string;
  state: { loading: boolean; error?: string; retry: () => void };
  error: string;
  empty: string;
  rows?: ReactNode[];
  browse: { href: string; label: string };
}) {
  return (
    <div className="research-panel live-proof-group">
      <h3>{title}</h3>
      <p className="live-proof-description">{description}</p>
      <p className="research-note"><DataCredit onchain={title.toLowerCase().includes('radar')} />{' '}
        {!state.loading && <EvidenceTag status={!rows?.length || state.error ? 'Unavailable' : title.toLowerCase().includes('graveyard') ? 'Derived' : 'Observed'} />}
      </p>
      {state.loading ? (
        <>
          <p className="sr-only" role="status">
            Loading the {title.toLowerCase()} feed…
          </p>
          <ul className="live-proof-list" aria-hidden="true">
            {Array.from({ length: previewLimit }, (_, index) => (
              <li key={index} className="live-proof-row live-proof-skeleton">
                <span />
                <span />
                <span />
              </li>
            ))}
          </ul>
        </>
      ) : state.error ? (
        <DataStatus error={error} retry={state.retry} />
      ) : rows?.length ? (
        <ul className="live-proof-list" role="list">
          {rows}
        </ul>
      ) : (
        <DataStatus empty={empty} />
      )}
      <Link className="text-link live-proof-more" href={browse.href} prefetch={false}>
        {browse.label} <ArrowRight size={15} aria-hidden="true" />
      </Link>
    </div>
  );
}

function poolNote({ volume, liquidity }: PoolSignal) {
  if (volume !== null) return `${usd(volume, true)} 24h volume`;
  if (liquidity !== null) return `${usd(liquidity, true)} liquidity`;
  return 'Pool metrics unavailable';
}

export function LandingLiveProof() {
  const graveyard = useMarket<GraveyardPage>({ op: 'graveyard', cap: String(graveyardCapLimits[0]) }, graveyardScanDelay);
  const radar = useMarket<PoolSignal[]>({ op: 'radar' });

  return (
    <section
      className="live-proof"
      id="live-proof"
      data-landing-reveal=""
      aria-labelledby="live-proof-title"
    >
      <h2 id="live-proof-title">Live proof</h2>
      <div className="live-proof-grid">
        <LiveProofGroup
          title="Graveyard"
          description={`CoinGecko records peaks of at least ${usd(graveyardPeakCap)} and current caps below ${usd(graveyardCapLimits[0])}.`}
          state={{
            ...graveyard,
            loading: graveyard.loading || Boolean(graveyard.data?.pending && !graveyard.data.warning && !graveyard.data.rows.length),
            error: graveyard.error ?? (!graveyard.data?.rows.length ? graveyard.data?.warning : undefined),
          }}
          error={graveyard.data?.warning ?? 'The Graveyard is temporarily unavailable.'}
          empty="No tokens match the Graveyard screen right now."
          browse={{ href: workspaceUrl('graveyard', defaultToken), label: 'Browse the Graveyard' }}
          rows={graveyard.data?.rows.slice(0, previewLimit).map((token) => (
            <li key={token.id}>
              <Link
                className="live-proof-row"
                href={workspaceUrl('migration-index', token.id)}
                prefetch={false}
              >
                <TokenIcon token={token} />
                <strong>{token.symbol}</strong>
                <span className="live-proof-metric">
                  <span className="graveyard-decline">
                    {changePercent(token.fromPeak)}
                  </span>{' '}
                  from peak cap · {usd(token.cap, true)} now
                </span>
                <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </li>
          ))}
        />
        <LiveProofGroup
          title="Rising pools"
          description="Trending Solana pools on GeckoTerminal."
          state={radar}
          error="Trending pools are temporarily unavailable."
          empty="No trending pools are available right now."
          browse={{ href: workspaceUrl('migration-radar', defaultToken), label: 'Browse trending pools' }}
          rows={radar.data?.slice(0, previewLimit).map((pool) => (
            <li key={pool.id}>
              <Link
                className="live-proof-row"
                href={workspaceUrl('migration-index', pool.token.id)}
                prefetch={false}
              >
                <TokenIcon token={pool.token} />
                <strong>{pool.token.symbol}</strong>
                <span className="live-proof-metric">{poolNote(pool)}</span>
                <ArrowUpRight size={15} aria-hidden="true" />
              </Link>
            </li>
          ))}
        />
      </div>
      <Link
        className="text-link live-proof-more"
        href={workspaceUrl('token-explorer', defaultToken)}
        prefetch={false}
      >
        Browse Solana tokens <ArrowRight size={15} aria-hidden="true" />
      </Link>
    </section>
  );
}
