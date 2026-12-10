import { bucketLabels, type MigrationTrace } from '../lib/trace-types';
import { money, percent } from './migration-data';

export function heatLevel(score: number) {
  return score >= 0.4 ? 'High' : score >= 0.15 ? 'Moderate' : 'Low';
}

function sellCoverage(trace: MigrationTrace) {
  return trace.sells.sampleUsd > 0 ? Math.min(1, trace.sells.matchedUsd / trace.sells.sampleUsd) : null;
}

export function HeatBar({ trace }: { trace: MigrationTrace }) {
  if (!trace.heat) return null;
  return (
    <>
      <div className="allocation-bar heat-bar" aria-hidden="true">
        {trace.heat.buckets.filter(row => row.share > 0).map(row => (
          <i key={row.bucket} data-bucket={row.bucket} style={{ flexGrow: row.share }} />
        ))}
      </div>
      <ul className="heat-legend" aria-label="Where reviewed sell value ended up">
        {trace.heat.buckets.map(row => (
          <li key={row.bucket} data-bucket={row.bucket}>
            <i aria-hidden="true" />
            {bucketLabels[row.bucket]} <strong>{percent.format(row.share)}</strong>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Migration Heat and sample coverage, shown above the flow map. */
export function MigrationSummary({ trace, symbol }: { trace: MigrationTrace; symbol: string }) {
  const { heat } = trace;
  const coverage = sellCoverage(trace);
  return (
    <section className="migration-summary" aria-label="Migration Heat and coverage">
      <dl className="migration-metrics">
        <div>
          <dt>Migration Heat</dt>
          <dd>{heat ? percent.format(heat.score) : 'Unavailable'}</dd>
          {heat && <small className="heat-level" data-level={heatLevel(heat.score)}>{heatLevel(heat.score)} rotation</small>}
        </div>
        <div>
          <dt>Sellers reviewed</dt>
          <dd>{trace.sells.matched} of {trace.sells.wallets}</dd>
          <small>{heat?.sellers ?? 0} with wallet activity after the sale</small>
        </div>
        <div>
          <dt>Sell volume covered</dt>
          <dd>{coverage === null ? 'Unavailable' : percent.format(coverage)}</dd>
          <small>{money.format(trace.sells.matchedUsd)} of {money.format(trace.sells.sampleUsd)} sampled</small>
        </div>
      </dl>
      <div className="migration-allocation">
        <p>Where reviewed {symbol} sell value ended up within {trace.historyHours} hours</p>
        {heat ? <HeatBar trace={trace} /> : (
          <p className="research-note">
            {trace.sells.historyWallets
              ? 'No reviewed sell had usable wallet activity after the sale.'
              : 'Wallet activity after the sale was unavailable, so the Heat score needs CoinGecko wallet trades (Analyst plan or higher).'}
          </p>
        )}
        <p>
          Heat is the share of reviewed sell value that moved into other tokens. SOL and stablecoins count as capital parked on
          the sidelines. Based on the latest {trace.sells.trades} sells in the main pool from CoinGecko’s on-chain trade feed.
        </p>
      </div>
    </section>
  );
}
