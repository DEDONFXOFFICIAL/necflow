'use client';

import { Gauge } from 'lucide-react';
import type { CSSProperties } from 'react';
import { minimumMigrationSwaps, type MigrationIndexReading } from '../lib/migration-index';
import { number, usd, type TokenProfile } from '../lib/market-types';
import { DataStatus } from './market-analysis';
import { useMarket } from './use-market';

function describeScore(score: number, symbol: string) {
  if (score <= 25) return { label: 'Strong exit pressure', detail: `Selling dominated the sampled trades for ${symbol}.` };
  if (score < 45) return { label: 'Exit pressure', detail: `Trading in the sample leaned toward selling ${symbol}.` };
  if (score >= 75) return { label: 'Strong entry pressure', detail: `Buying dominated the sampled trades for ${symbol}.` };
  if (score > 55) return { label: 'Entry pressure', detail: `Trading in the sample leaned toward buying ${symbol}.` };
  return { label: 'Balanced activity', detail: `Buying and selling ${symbol} were close in the sampled trades.` };
}

function IndexReading({ reading, symbol }: { reading: MigrationIndexReading; symbol: string }) {
  const { basis, entries, exits, poolAddress, poolName, sampleSize, score } = reading;
  const describe = score === null ? null : describeScore(score, symbol);
  const format = (amount: number) => basis === 'usd' ? usd(amount) : number.format(amount);

  return (
    <>
      {score === null ? (
        <DataStatus empty={`A score needs at least ${minimumMigrationSwaps} observed swaps. This pool had ${number.format(sampleSize)} in the sample.`} />
      ) : (
        <div className="migration-index-summary">
          <div className="migration-index-score"><strong>{score}</strong><span> / 100</span></div>
          <div>
            <h3>{describe?.label}</h3>
            <p>{describe?.detail}</p>
          </div>
          <div className="migration-index-scale" role="meter" aria-label="Migration Index"
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={score}
            aria-valuetext={`${score} out of 100, ${describe?.label}`}>
            <span className="migration-index-marker" style={{ '--migration-score': `${score}%` } as CSSProperties} />
          </div>
          <div className="migration-index-legend" aria-hidden="true">
            <span>Exits</span><span>Balanced</span><span>Entries</span>
          </div>
        </div>
      )}
      <dl className="migration-index-breakdown">
        <div><dt>{basis === 'usd' ? 'Buy volume (USD)' : 'Buy swaps'}</dt><dd>{format(entries)}</dd></div>
        <div><dt>{basis === 'usd' ? 'Sell volume (USD)' : 'Sell swaps'}</dt><dd>{format(exits)}</dd></div>
      </dl>
      <div className="migration-index-source">
        <p>{number.format(sampleSize)} observed swaps from the last 24 hours in {poolName}.</p>
        <p>The score is the share of {basis === 'usd' ? 'trading volume' : 'swaps'} on the buy side.</p>
        <a className="text-link" href={`https://www.geckoterminal.com/solana/pools/${encodeURIComponent(poolAddress)}`}>
          View pool on GeckoTerminal
        </a>
      </div>
    </>
  );
}

export function MigrationIndex({ token }: { token: TokenProfile }) {
  const state = useMarket<MigrationIndexReading | null>(token.address ? { op: 'migration-index', token: token.address } : null);

  return (
    <section className="research-panel migration-index-panel" aria-labelledby="migration-index-heading">
      <div className="research-heading">
        <span className="panel-icon"><Gauge size={19} aria-hidden="true" /></span>
        <div>
          <h2 id="migration-index-heading">Migration Index</h2>
          <p>See whether recent trades lean toward entries or exits.</p>
        </div>
        {state.data && <span className="data-badge" data-evidence="observed">Observed</span>}
      </div>
      {state.loading ? (
        <div className="migration-index-loading" role="status">
          <span className="sr-only">Loading Migration Index</span>
          <span className="migration-index-loading-score" aria-hidden="true" /><span aria-hidden="true" />
        </div>
      ) : state.data ? (
        <IndexReading reading={state.data} symbol={token.symbol} />
      ) : (
        <DataStatus {...state} empty={token.address
          ? 'GeckoTerminal has no recent pool swaps available for this token.'
          : 'This token has no verified Solana mint for pool activity.'} />
      )}
    </section>
  );
}
