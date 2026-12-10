import { flowBucket, type MigrationTrace } from '../lib/trace-types';
import { money } from './migration-data';
import { crowd, migrationStory, verdictLabels, type Verdict } from './migration-story';

const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const compact = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 });

export function VerdictPill({ verdict }: { verdict: Verdict }) {
  return <span className="verdict-pill" data-verdict={verdict}>{verdictLabels[verdict]}</span>;
}

/** The migration read in plain sentences, shown under the flow map. */
export function StoryCard({ trace, symbol, onDeep }: { trace: MigrationTrace; symbol: string; onDeep?: () => void }) {
  const story = migrationStory(trace, symbol);
  return (
    <section className="story-card" aria-label="Migration summary in plain English">
      <div className="story-heading">
        <h3>In plain English</h3>
        <VerdictPill verdict={story.verdict} />
      </div>
      <p className="story-headline">{story.headline}</p>
      {story.lines.map(line => <p key={line}>{line}</p>)}
      <p className="story-basis">{story.basis}</p>
      {onDeep && trace.window === '30d' && trace.sample?.depth !== 'deep' && (
        <button type="button" className="subtle-button story-deep" onClick={onDeep}>
          Review more wallets (50 buyers and 50 sellers)
        </button>
      )}
    </section>
  );
}

/** The community view of the map: where the people came from and where they went, counted once each. */
export function CommunityRead({ trace, symbol }: { trace: MigrationTrace; symbol: string }) {
  const story = migrationStory(trace, symbol);
  const people = crowd(trace);
  const joined = trace.laterBuys.filter(row => flowBucket(row.asset.group) === 'tokens').length;
  const parked = trace.laterBuys.length - joined;
  const follow = trace.followUp;
  const waiting = follow ? Math.max(0, follow.sellers - follow.bought) : 0;
  const stats = [
    people && { label: 'Buys in the sample (arriving)', value: people.buyers },
    people && { label: 'Sells in the sample (leaving)', value: people.sellers },
    { label: 'Sellers who joined other tokens', value: joined },
    { label: 'Sellers who parked in SOL or stablecoins', value: parked },
    follow && { label: 'Sellers still holding the payout', value: waiting },
  ].filter(Boolean) as { label: string; value: number }[];
  return (
    <section className="story-card community-read" aria-label="Community view in plain English">
      <div className="story-heading">
        <h3>The community view</h3>
        <VerdictPill verdict={story.verdict} />
      </div>
      <p className="story-headline">{story.headline}</p>
      <dl className="community-stats">
        {stats.map(row => <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}
      </dl>
      {[story.parts.inflow, story.parts.payout, story.parts.next].filter(Boolean).map(line => <p key={line}>{line}</p>)}
      <p className="story-basis">On this view every reviewed trader counts once, so a small holder weighs the same as a whale. Switch to Capital to weigh by dollars.</p>
    </section>
  );
}

/** Net buying (up, blue) or net selling (down, red) of the sampled large trades in each period. */
export function TrendBars({ trace }: { trace: MigrationTrace }) {
  const rows = trace.trend?.filter(row => row.buys + row.sells > 0) ?? [];
  if (rows.length < 2) return null;
  const peak = Math.max(...rows.map(row => Math.abs(row.buyUsd - row.sellUsd)), 1);
  return (
    <figure className="trend-bars">
      <figcaption>Net buying or selling of large trades, by period</figcaption>
      <div className="trend-plot">
        {rows.map(row => {
          const net = row.buyUsd - row.sellUsd;
          const size = `${Math.max(3, (Math.abs(net) / peak) * 100)}%`;
          const label = `${day.format(row.start)}–${day.format(row.end)}: bought ${money.format(row.buyUsd)}, sold ${money.format(row.sellUsd)}`;
          return (
            <div className="trend-period" key={row.start} tabIndex={0} aria-label={label}>
              <span className="trend-half up">{net > 0 && <i style={{ height: size }} />}</span>
              <span className="trend-half down">{net < 0 && <i style={{ height: size }} />}</span>
              <span className="trend-tip" role="tooltip">
                <strong>{day.format(row.start)} – {day.format(row.end)}</strong>
                Bought {compact.format(row.buyUsd)} · Sold {compact.format(row.sellUsd)}
                <em>{net >= 0 ? 'Net buying' : 'Net selling'} {compact.format(Math.abs(net))}</em>
              </span>
            </div>
          );
        })}
      </div>
      <div className="trend-axis"><span>{day.format(rows[0].start)}</span><span>{day.format(rows.at(-1)!.end)}</span></div>
      <ul className="trend-key">
        <li data-side="up"><i aria-hidden="true" />Above the line: net buying</li>
        <li data-side="down"><i aria-hidden="true" />Below the line: net selling</li>
      </ul>
      <table className="sr-only">
        <caption>Buy and sell value of sampled large trades by period</caption>
        <thead><tr><th scope="col">Period</th><th scope="col">Bought</th><th scope="col">Sold</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.start}>
          <th scope="row">{day.format(row.start)}–{day.format(row.end)}</th><td>{money.format(row.buyUsd)}</td><td>{money.format(row.sellUsd)}</td>
        </tr>)}</tbody>
      </table>
    </figure>
  );
}

function about(text: string) {
  const sentences = text.match(/[^.!?]+[.!?]+(\s|$)/g) ?? [text];
  const short = sentences.slice(0, 2).join('').trim();
  return short.length > 320 ? `${short.slice(0, 317).trimEnd()}…` : short;
}

/** Community read: is money coming in, leaving, or rotating, and what the token is. */
export function CommunityVerdict({ trace, symbol, description, categories }: {
  trace: MigrationTrace; symbol: string; description?: string; categories?: string[];
}) {
  const story = migrationStory(trace, symbol);
  return (
    <div className="community-verdict">
      <div className="story-heading">
        <h3>Coming in or leaving?</h3>
        <VerdictPill verdict={story.verdict} />
      </div>
      <p className="story-headline">{story.headline}</p>
      <p className="community-about">
        <strong>About {symbol}: </strong>
        {description ? about(description) : categories?.length ? `Listed under ${categories.join(', ')}. No project description is published.`
          : 'No project description is published on CoinGecko or GeckoTerminal.'}
      </p>
      <TrendBars trace={trace} />
      {story.parts.trend && <p>{story.parts.trend}</p>}
      {story.parts.inflow && <p><strong>Who is coming in. </strong>{story.parts.inflow}</p>}
      {story.parts.next && <p><strong>Where sellers go. </strong>{story.parts.payout} {story.parts.next}</p>}
      <p className="story-basis">{story.basis}</p>
    </div>
  );
}
