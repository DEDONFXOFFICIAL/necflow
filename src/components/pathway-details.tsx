'use client';

import {
  ArrowLeftRight,
  ArrowUpRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Coins,
  Network,
  Search,
  Vault,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  amountLabel,
  count,
  evidenceName,
  flowTime,
  percent,
  roundedShares,
  type Asset,
  type Evidence,
  type Group,
  type Unit,
} from './migration-data';
import { stages, type Node } from './migration-projection';
import { nativeSol, TokenIcon, type Token } from './tokens';

const glyphs = {
  stablecoins: Coins,
  tokens: Network,
  bridges: ArrowLeftRight,
  exchanges: Building2,
  swaps: ArrowLeftRight,
  wraps: ArrowLeftRight,
  wallets: Network,
  retained: Vault,
  unresolved: CircleHelp,
};

export function GroupGlyph({ group }: { group: Group }) {
  if (group === 'sol') return <TokenIcon token={nativeSol} />;
  const Glyph = glyphs[group];
  return <Glyph size={17} aria-hidden="true" />;
}

export function PathwayDetails({
  node,
  unit = 'usd',
  date,
  onDismiss,
  onToken,
}: {
  node: Node;
  unit?: Unit;
  date: number;
  onDismiss: () => void;
  onToken: (token: Token, keyboard: boolean) => void;
}) {
  const close = useRef<HTMLButtonElement>(null);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const singleToken = node.members.length === 1 ? node.members[0].asset.token : undefined;
  const entries = new Map<
    string,
    {
      asset: Asset;
      evidence: Evidence;
      amount: number;
      earliest: number;
      latest: number;
    }
  >();
  for (const flow of node.flows) {
    const asset = node.stage === 0 ? flow.from : flow.to;
    const key = `${asset.id}:${flow.evidence}`;
    const entry = entries.get(key);
    if (entry) {
      entry.amount += flow.amount;
      entry.earliest = Math.min(entry.earliest, flow.hour);
      entry.latest = Math.max(entry.latest, flow.hour);
    } else
      entries.set(key, {
        asset,
        evidence: flow.evidence,
        amount: flow.amount,
        earliest: flow.hour,
        latest: flow.hour,
      });
  }
  const shares = roundedShares([...entries.values()].map(entry => entry.amount));
  const displayed = new Map([...entries.keys()].map((key, index) => [key, shares[index]]));
  const matches = [...entries.values()]
    .filter(({ asset }) =>
      `${asset.label} ${asset.token?.name ?? ''}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => b.amount - a.amount);
  const perPage = 5;
  const pages = Math.max(1, Math.ceil(matches.length / perPage));
  const activePage = Math.min(page, pages - 1);
  const visible = matches.slice(
    activePage * perPage,
    (activePage + 1) * perPage,
  );

  useEffect(() => {
    close.current?.focus({ preventScroll: true });
  }, []);

  return (
    <aside
      className="pathway-drawer"
      id="pathway-details"
      aria-labelledby="pathway-title"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          onDismiss();
        }
      }}
    >
      <div className="pathway-heading">
        <span className="panel-icon">
          {singleToken ? <TokenIcon token={singleToken} /> : <GroupGlyph group={node.group} />}
        </span>
        <div>
          <p className="technical-label">{stages[node.stage]}</p>
          <h3 id="pathway-title">{node.label}</h3>
        </div>
        <button
          ref={close}
          className="icon-button"
          type="button"
          aria-label="Close pathway details"
          onClick={onDismiss}
        >
          <X size={17} />
        </button>
      </div>
      <p className="pathway-scope">
        {node.label} holds {percent.format(node.share)} of the reviewed {unit === 'wallets' ? 'traders' : 'value'} at this stage. Each row shows its share of the group and of all reviewed {unit === 'wallets' ? 'traders' : 'value'}.
      </p>
      {entries.size > perPage && (
        <label className="catalog-search pathway-search">
          <Search size={15} aria-hidden="true" />
          <input
            value={query}
            placeholder="Filter pathways"
            aria-label="Filter pathways"
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(0);
            }}
          />
        </label>
      )}
      <ul className="pathway-entries">
        {visible.map(({ asset, evidence, amount, earliest, latest }) => {
          const time =
            earliest === latest
              ? flowTime.format(date + earliest * 3_600_000)
              : `${flowTime.format(date + earliest * 3_600_000)} – ${flowTime.format(date + latest * 3_600_000)}`;
          const content = (
            <>
              <span className="pathway-token">
                {asset.token ? (
                  <TokenIcon token={asset.token} />
                ) : (
                  <GroupGlyph group={asset.source ?? asset.group} />
                )}
              </span>
              <span className="pathway-name">
                <strong>{asset.label}</strong>
                <small>{evidenceName[evidence]}</small>
              </span>
              <span className="pathway-values" title={`${time} UTC`}>
                <strong>{amountLabel(amount, unit)}</strong>
                <small>
                  {percent.format(displayed.get(`${asset.id}:${evidence}`) ?? 0)} of group
                  {node.stage !== 1 && <> · {percent.format((displayed.get(`${asset.id}:${evidence}`) ?? 0) * node.share)} of reviewed</>}
                </small>
              </span>
              {asset.token && <ArrowUpRight size={13} aria-hidden="true" />}
            </>
          );
          return (
            <li key={`${asset.id}:${evidence}`}>
              {asset.token ? (
                <button
                  type="button"
                  aria-label={`Refocus on ${asset.token.symbol}, ${evidenceName[evidence]}, ${amountLabel(amount, unit)}`}
                  onClick={(event) => onToken(asset.token!, event.detail === 0)}
                >
                  {content}
                </button>
              ) : (
                <div className="pathway-entry">{content}</div>
              )}
            </li>
          );
        })}
      </ul>
      {!matches.length && (
        <p className="pathway-scope" role="status">
          No pathways match this selection.
        </p>
      )}
      {entries.size > perPage && (
        <nav className="pagination" aria-label="Pathway pages">
          <button
            type="button"
            aria-label="Previous pathway page"
            disabled={!activePage}
            onClick={() => setPage(activePage - 1)}
          >
            <ChevronLeft size={15} />
          </button>
          <span aria-live="polite">
            {count.format(matches.length)} pathways · {activePage + 1}/{pages}
          </span>
          <button
            type="button"
            aria-label="Next pathway page"
            disabled={activePage >= pages - 1}
            onClick={() => setPage(activePage + 1)}
          >
            <ChevronRight size={15} />
          </button>
        </nav>
      )}
    </aside>
  );
}
