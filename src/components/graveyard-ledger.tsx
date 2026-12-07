'use client';

import { ArrowUpRight, ChevronDown, Search } from 'lucide-react';
import { useId, useMemo, useRef, useState } from 'react';
import {
  changePercent,
  graveyardDrawdown,
  number,
  usd,
  type GraveyardAsset,
  type GraveyardPage,
} from '../lib/market-types';
import { DiscoveryPager } from './discovery-pager';
import { FallenTickerStrip } from './fallen-ticker-strip';
import { DataStatus } from './market-analysis';
import { buildScenario, getMigration, snapshots } from './migration-data';
import { useObituaryMotion } from './obituary-motion';
import { DemoBadge, EvidenceChips, EvidenceTag } from './signals';
import { illustrativeTokens, TokenIcon } from './tokens';
import { useMarket } from './use-market';
import { WorkspaceLink } from './workspace-link';

const intro = 'Recorded peaks tell us how far a token fell. Example routes show where funds might go next.';
const peakDateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });

function Obituary({ token, id }: { token: GraveyardAsset; id: string }) {
  const destinations = useMemo(() => {
    const catalog = [token, ...illustrativeTokens.filter(({ id }) => id !== token.id)];
    return getMigration(token, buildScenario(catalog, snapshots.length - 1))
      .destinations.filter(({ evidence, to }) => evidence === 'community' && to.token)
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 3);
  }, [token]);
  const peakTime = token.peakDate && Date.parse(token.peakDate);
  return (
    <section id={id} className="obituary-detail" aria-label={token.name + ' obituary'}>
      <header className="obituary-record-heading">
        <h3>Market record</h3>
        <div className="signal-labels">
          <EvidenceTag status="Observed" />
          <EvidenceChips sources={['CoinGecko · USD']} />
        </div>
      </header>
      <dl className="obituary-metrics">
        <div><dt>Peak price</dt><dd>{usd(token.peak)}</dd></div>
        <div>
          <dt>Peak date</dt>
          <dd>
            {typeof peakTime === 'number' && Number.isFinite(peakTime) ? (
              <time dateTime={new Date(peakTime).toISOString()}>{peakDateFormat.format(peakTime)}</time>
            ) : 'Unavailable'}
          </dd>
        </div>
        <div><dt>Drop from peak</dt><dd className="graveyard-decline">{changePercent(token.fromPeak)}</dd></div>
        <div><dt>30-day change</dt><dd className="graveyard-decline">{changePercent(token.change30d)}</dd></div>
      </dl>
      <div className="obituary-body">
        <div className="obituary-autopsy">
          <header><h3>Autopsy</h3><DemoBadge /></header>
          <p>In this example, sales met fewer bids as liquidity thinned. The next trades cleared at lower prices.</p>
        </div>
        <div className="obituary-destinations">
          <header><h3>Where holders went</h3><DemoBadge /></header>
          <p>The NecFlow timeline model shows these example destinations. Holder destinations remain unverified.</p>
          {destinations.length > 0 ? (
            <ul>
              {destinations.map(({ to }) => (
                <li key={to.id}>
                  {to.token && <TokenIcon token={to.token} />}
                  <strong>{to.label}</strong>
                </li>
              ))}
            </ul>
          ) : <p>The model supplies no destinations for this token.</p>}
        </div>
      </div>
      <footer className="obituary-links">
        <WorkspaceLink className="text-link" view="overview" token={token.id} prefetch={false}>
          Open token analysis <ArrowUpRight size={14} aria-hidden="true" />
        </WorkspaceLink>
        <WorkspaceLink className="text-link" view="migration-timeline" token={token.id} prefetch={false}>
          View example routes <ArrowUpRight size={14} aria-hidden="true" />
        </WorkspaceLink>
      </footer>
    </section>
  );
}

function LedgerEntry({
  token,
  open,
  onToggle,
}: {
  token: GraveyardAsset;
  open: boolean;
  onToggle: () => void;
}) {
  const id = useId();
  return (
    <li className="obituary-entry" data-open={open}>
      <article className="obituary-card">
        <button type="button" className="obituary-row" aria-expanded={open} aria-controls={id} onClick={onToggle}>
          <span className="obituary-identity">
            <TokenIcon token={token} />
            <span><strong>{token.symbol}</strong><small>{token.name}</small></span>
          </span>
          <span className="graveyard-decline obituary-row-value"><span className="sr-only">From peak </span>{changePercent(token.fromPeak)}</span>
          <span className="graveyard-decline obituary-row-value"><span className="sr-only">30-day change </span>{changePercent(token.change30d)}</span>
          <ChevronDown className="obituary-chevron" size={17} aria-hidden="true" />
        </button>
        {open ? <Obituary token={token} id={id} /> : <div id={id} hidden />}
      </article>
    </li>
  );
}

export function Graveyard() {
  const ledger = useRef<HTMLElement>(null);
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const firstPage = useMarket<GraveyardPage>({ op: 'graveyard', page: '1', q: '' });
  const unfiltered = page === 1 && !query;
  const filtered = useMarket<GraveyardPage>(unfiltered ? null : { op: 'graveyard', page: String(page), q: query });
  const state = unfiltered ? firstPage : filtered;
  const data = state.data;
  useObituaryMotion(ledger, data?.rows, expanded);

  function search(value: string) {
    if (value !== query || page !== 1) setExpanded(new Set());
    setPage(1);
    setQuery(value);
  }

  function turnPage(next: number) {
    setExpanded(new Set());
    setPage(next);
  }

  function toggle(id: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <section ref={ledger} className="graveyard-ledger" aria-labelledby="graveyard-title">
      <header className="graveyard-intro">
        <div>
          <p className="technical-label">Obituary ledger</p>
          <h1 id="graveyard-title">Graveyard</h1>
          <p className="graveyard-intro-text">
            <span>{intro}</span>
            <span aria-hidden="true">{intro}</span>
          </p>
        </div>
        <div className="graveyard-criteria">
          <p className="technical-label">Entry criteria</p>
          <p><strong>{graveyardDrawdown}%</strong> or more below peak</p>
          <p>Down over the last <strong>30 days</strong></p>
        </div>
      </header>
      <FallenTickerStrip rows={firstPage.data?.rows} loading={firstPage.loading} />
      <section className="obituary-index" aria-labelledby="obituary-index-title">
        <header className="obituary-index-header">
          <div>
            <h2 id="obituary-index-title">Ledger entries</h2>
            <p>{data ? number.format(data.total) + ' matching tokens · CoinGecko' : 'Drawdowns from CoinGecko'}</p>
          </div>
          <form className="graveyard-controls discovery-controls" onSubmit={(event) => {
            event.preventDefault();
            search(draft.trim());
          }}>
            <label className="catalog-search">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                aria-label="Filter Graveyard tokens"
                placeholder="Name, symbol or mint address"
                value={draft}
                maxLength={100}
                onChange={(event) => {
                  setDraft(event.target.value);
                  if (!event.target.value) search('');
                }}
              />
            </label>
            <button type="submit" className="subtle-button">Filter</button>
          </form>
        </header>
        {state.loading || state.error ? (
          <DataStatus {...state} skeleton="table" />
        ) : data?.rows.length ? (
          <>
            <div className="obituary-columns" aria-hidden="true">
              <span>Token</span><span>From peak</span><span>30-day change</span><span />
            </div>
            <ol className="obituary-entries" aria-label="Tokens ordered by drawdown from peak">
              {data.rows.map((token) => (
                <LedgerEntry key={token.id} token={token} open={expanded.has(token.id)} onToggle={() => toggle(token.id)} />
              ))}
            </ol>
            <footer className="workbench-footer obituary-footer">
              <span>CoinGecko covers {number.format(data.universe)} Solana listings in this dataset.</span>
              <DiscoveryPager page={data.page} last={data.pages} setPage={turnPage} />
            </footer>
          </>
        ) : <DataStatus empty="No covered tokens match the entry criteria." />}
      </section>
    </section>
  );
}
