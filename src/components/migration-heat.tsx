import { bucketLabels, sampleLabel, type MigrationTrace } from '../lib/trace-types';
import { money, percent } from './migration-data';

export function heatLevel(score: number) {
  return score >= 0.4 ? 'High' : score >= 0.15 ? 'Moderate' : 'Low';
}

const heatDefinition = 'Migration Heat is the share of reviewed sell value that moved into other tokens. SOL and stablecoins count as capital parked on the sidelines.';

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

/** One straight bar under the flow map: where reviewed sell value ended up. */
export function HeatStrip({ trace }: { trace: MigrationTrace }) {
  return (
    <section className="heat-strip" aria-label="Where reviewed sell value ended up">
      <p className="heat-strip-title">
        Where sell value ended up <span>{trace.followUp ? `first buy after each sale, followed up to ${trace.followUp.days} days` : `within ${trace.historyHours}h of each sale`}{sampleLabel(trace) ? ` · ${sampleLabel(trace)}` : ''}</span>
      </p>
      {trace.heat ? <HeatBar trace={trace} /> : (
        <p className="heat-strip-empty">
          {trace.sells.historyWallets ? 'No reviewed sell had wallet activity after the sale.' : 'Needs CoinGecko wallet trades (Analyst plan).'}
        </p>
      )}
    </section>
  );
}

/** Heat and coverage figures, shown as one row at the bottom of the flow panel. */
export function MigrationStats({ trace }: { trace: MigrationTrace }) {
  const { heat, sells, buys } = trace;
  const share = (part: number, whole: number) => whole > 0 ? percent.format(Math.min(1, part / whole)) : '—';
  return (
    <dl className="migration-stats">
      <div title={heatDefinition}>
        <dt>Migration Heat</dt>
        <dd>{heat ? percent.format(heat.score) : '—'}</dd>
        <small data-level={heat ? heatLevel(heat.score) : undefined}>{heat ? `${heatLevel(heat.score)} rotation` : 'Unavailable'}</small>
      </div>
      <div>
        <dt>Sellers reviewed</dt>
        <dd>{sells.matched} of {sells.wallets}</dd>
        <small>{heat?.sellers ?? 0} with later activity</small>
      </div>
      <div>
        <dt>Sampled sells traced</dt>
        <dd>{share(sells.matchedUsd, sells.sampleUsd)}</dd>
        <small>{money.format(sells.matchedUsd)} of {money.format(sells.sampleUsd)} reviewed</small>
      </div>
      <div>
        <dt>Sampled buys traced</dt>
        <dd>{share(buys.matchedUsd, buys.sampleUsd)}</dd>
        <small>{money.format(buys.matchedUsd)} of {money.format(buys.sampleUsd)} reviewed</small>
      </div>
    </dl>
  );
}
