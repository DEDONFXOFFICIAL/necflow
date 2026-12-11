'use client';

import { Flame } from 'lucide-react';
import { number, usd, type TokenProfile, type TokenPulse } from '../lib/market-types';
import { useMarket } from './use-market';

const windowLabels = { m5: '5m', h1: '1h', h6: '6h', h24: '24h' } as const;
const day = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });
const count = (value: number | null) => value === null ? '—' : number.format(value);

/** Real trading across the token's pools, and how far it sits from its all-time high. */
export function TradingPulse({ token }: { token: TokenProfile }) {
  const pulse = useMarket<TokenPulse>(token.address ? { op: 'pulse', token: token.id } : null, 60_000);
  const data = pulse.data;
  if (!token.address) return null;
  const high = data?.high;
  const fromHigh = high && token.price ? token.price / high.price - 1 : null;
  const rows: { label: string; value: (row: TokenPulse['windows'][number]) => string }[] = [
    { label: 'Volume', value: row => row.volume === null ? '—' : usd(row.volume, true) },
    { label: 'Buys', value: row => count(row.buys) },
    { label: 'Sells', value: row => count(row.sells) },
    { label: 'Buyers', value: row => count(row.buyers) },
    { label: 'Sellers', value: row => count(row.sellers) },
  ];
  return (
    <section className="research-panel trading-pulse" aria-labelledby="trading-pulse-title">
      <div className="research-heading">
        <span className="panel-icon"><Flame size={19} aria-hidden="true" /></span>
        <div>
          <h2 id="trading-pulse-title">Live trading</h2>
          <p>All trades across {data?.pools && data.pools > 1 ? `its ${data.pools} main pools` : 'its main pool'}</p>
        </div>
      </div>
      {!data ? <p className="research-note" role="status">{pulse.error ?? 'Reading live trading…'}</p> : <>
        {high && <dl className="market-metrics pulse-high">
          <div className="market-metric"><dt>All-time high</dt><dd>{usd(high.price)}</dd></div>
          {high.cap !== null && <div className="market-metric"><dt>Market cap at the high</dt><dd>{usd(high.cap, true)}</dd></div>}
          <div className="market-metric"><dt>From the high</dt><dd>{fromHigh === null ? '—' : `${(fromHigh * 100).toFixed(fromHigh > -0.1 ? 1 : 0)}%`}</dd></div>
          <div className="market-metric"><dt>High reached</dt><dd className="pulse-when">{day.format(high.at)} UTC</dd></div>
        </dl>}
        <div className="pulse-table-wrap">
          <table className="pulse-table">
            <thead><tr><th scope="col"><span className="sr-only">Measure</span></th>
              {data.windows.map(row => <th key={row.window} scope="col">{windowLabels[row.window]}</th>)}</tr></thead>
            <tbody>{rows.map(item => <tr key={item.label}><th scope="row">{item.label}</th>
              {data.windows.map(row => <td key={row.window}>{item.value(row)}</td>)}</tr>)}</tbody>
          </table>
        </div>
        <p className="research-note">From CoinGecko on-chain pool data{data.launched ? `, since the first pool opened on ${day.format(data.launched)} UTC` : ''}. The high is the highest candle, not the highest close.</p>
      </>}
    </section>
  );
}
