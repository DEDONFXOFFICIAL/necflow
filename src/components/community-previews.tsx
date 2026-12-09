'use client';

import { Activity, Timer, Users, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';
import { number } from '../lib/market-types';
import type { HolderSnapshot, MigrationTrace, WalletPnlSignal } from '../lib/trace-types';
import { DataCredit } from './data-credit';
import { Coverage, EvidenceState, TraceCredit, type EvidenceLoad } from './migration-evidence';
import { money, percent } from './migration-data';
import { EvidenceTag } from './signals';
import { useMarket } from './use-market';

function ResearchPanel({ title, Icon, children }: { title: string; Icon: typeof Users; children: ReactNode }) {
  return <section className="research-panel community-metrics-panel" aria-label={title}>
    <div className="research-heading"><span className="panel-icon"><Icon size={18} aria-hidden="true" /></span><h2>{title}</h2></div>
    {children}
  </section>;
}

export function CommunityPreviews({ mint, traceState }: { mint: string | null; traceState: EvidenceLoad<MigrationTrace> }) {
  const holders = useMarket<HolderSnapshot>(mint ? { op: 'holder-balances', token: mint } : null);
  const pnl = useMarket<WalletPnlSignal | null>(mint ? { op: 'wallet-pnl-signal', token: mint } : null);
  const split = holders.data?.split;
  const trace = traceState.data;
  const reference = mint ? undefined : 'No Solana mint address is available for this token.';
  return <div className="community-metrics-grid" aria-label="Community research">
    <ResearchPanel title="Whale vs retail split" Icon={Users}>
      {split ? <>
        <EvidenceTag status="Derived" />
        <p className="research-note">{split.source === 'CoinGecko' ? 'CoinGecko lists up to 40 top Solana addresses. This split describes those retrieved balances.' : 'Helius DAS supplies a wider balance sample when CoinGecko top-holder balances are unavailable.'}</p>
        {split.source === 'CoinGecko' && <DataCredit onchain />}
        <div className="allocation-bar" aria-hidden="true"><i style={{ flexGrow: split.whaleShare }} /><i style={{ flexGrow: 1 - split.whaleShare }} /></div>
        <dl className="community-metrics-values">
          <div><dt>Largest owners ({number.format(split.whales)})</dt><dd>{percent.format(split.whaleShare)}</dd></div>
          <div><dt>Other owners ({number.format(split.owners - split.whales)})</dt><dd>{percent.format(1 - split.whaleShare)}</dd></div>
        </dl>
        <p className="research-note">Reviewed {number.format(split.accounts)} {split.source === 'CoinGecko' ? 'top-holder entries' : 'token accounts'}. Included {number.format(split.owners)} owners and excluded {number.format(split.excluded)} identified program or pool entries.</p>
        {split.unchecked > 0 && <p className="research-note">Ownership type could not be verified for {number.format(split.unchecked)} addresses.</p>}
        {split.capped && <p className="research-note">Results cover the retrieved pages of balances. The split represents the sample.</p>}
        {holders.data?.limitReason && <p className="research-note">{holders.data.limitReason}</p>}
      </> : <EvidenceState loading={holders.loading} reason={holders.error ?? holders.data?.reason ?? reference} retry={holders.error ? holders.retry : undefined} />}
    </ResearchPanel>
    <ResearchPanel title="New vs churned holders" Icon={Activity}>
      <EvidenceState reason="This needs timestamped balances for the same owner addresses across at least two observations. CoinGecko supplies aggregate counts and Helius supplies a current balance snapshot." />
    </ResearchPanel>
    <ResearchPanel title="Average hold time" Icon={Timer}>
      <EvidenceState reason="This needs timestamped acquisition and disposal records, including transfers and opening balances, for a holder sample." />
    </ResearchPanel>
    <ResearchPanel title="Top exiting wallets" Icon={Wallet}>
      {trace?.exits.length ? <>
        <EvidenceTag status="Derived" />
        <p className="research-note">Ranks use all priced sells per wallet in the main-pool sample. The Timeline reviews only the largest priced sell per selected seller.</p>
        <table className="analytics-table"><caption className="sr-only">Largest sellers within the sampled pool trades</caption>
          <thead><tr><th scope="col">Seller rank</th><th scope="col">Sampled sells</th><th scope="col">Sell volume</th></tr></thead>
          <tbody>{trace.exits.map(({ rank, trades, usd }) => <tr key={rank}>
            <th scope="row">Seller {rank}</th>
            <td>{trades}</td><td>{money.format(usd)}</td>
          </tr>)}</tbody>
        </table>
        <Coverage trace={trace} side="sell" />
        <TraceCredit trace={trace} />
      </> : <EvidenceState loading={traceState.loading} reason={traceState.error ?? trace?.reason ?? reference ?? 'No priced sell trades with a wallet address were returned.'} />}
    </ResearchPanel>
    {pnl.data && <ResearchPanel title="Smart-money signal" Icon={Activity}>
      <EvidenceTag status="Derived" />
      <p className="research-note">CoinGecko returned realized PnL for {pnl.data.usable} of {pnl.data.checked} selected wallets. The pool sample contained {pnl.data.wallets} wallets with sender addresses.</p>
      <p className="research-note">{pnl.data.positive} had positive reported realized PnL for this token. Of those, {pnl.data.bought} bought and {pnl.data.sold} sold in the pool sample. A wallet can appear on both sides.</p>
      <p className="research-note">Realized PnL covers completed trades in CoinGecko’s record. These counts describe the reviewed sample.</p>
      <DataCredit onchain />
    </ResearchPanel>}
  </div>;
}
