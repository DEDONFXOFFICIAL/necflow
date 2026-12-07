'use client';

import { useState, type FormEvent } from 'react';
import type { PriceWatchRule } from '../lib/local-data';
import { usd } from '../lib/market-types';
import type { PriceWatch } from './nec-price-watch';
import { EvidenceChips, EvidenceTag } from './signals';
import type { Token } from './tokens';

function comparison(direction: PriceWatchRule['direction']) {
  return direction === 'below' ? 'at or below' : 'at or above';
}

export function NecWatchPanel({ watch, token }: { watch: PriceWatch; token?: Token }) {
  const { rule, check, alert, save } = watch;
  const [direction, setDirection] = useState<PriceWatchRule['direction']>('below');
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState('');

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!token) return;
    const price = Number(amount);
    if (!Number.isFinite(price) || price <= 0) {
      setMessage('Enter a USD price greater than zero.');
      return;
    }
    if (save({ token: token.id, symbol: token.symbol, direction, price })) {
      setAmount('');
      setMessage('Price rule saved.');
    } else setMessage('This browser could not save the price rule.');
  }

  function remove() {
    setMessage(save(null) ? 'Price rule removed.' : 'This browser could not remove the price rule.');
  }

  return (
    <div className="nec-watch">
      {alert && (
        <div className="nec-watch-alert">
          <strong>{alert.rule.symbol} price rule met</strong>
          <p>{usd(alert.quote.price)} USD {comparison(alert.rule.direction)} {usd(alert.rule.price)}.</p>
          <div className="signal-labels">
            <EvidenceTag status="Observed" />
            <EvidenceChips sources={[alert.quote.source]} />
          </div>
        </div>
      )}
      <details className="nec-watch-details">
        <summary>Watch price{rule ? <span>{rule.symbol}</span> : null}</summary>
        <div className="nec-watch-body">
          <p>Watch one token’s USD price while the workspace is visible.</p>
          {rule && (
            <div className="nec-watch-rule">
              <p><strong>{rule.symbol}</strong> {comparison(rule.direction)} <strong>{usd(rule.price)}</strong></p>
              <p>{check?.quote
                ? (check.matched ? 'Rule met' : 'Latest check') + ' · ' + usd(check.quote.price) + ' · ' + check.quote.source
                : check?.phase === 'unavailable' ? 'Latest quote unavailable.' : 'Checking the latest quote.'}</p>
              <button type="button" className="subtle-button" onClick={remove}>Remove rule</button>
            </div>
          )}
          {token && (
            <form onSubmit={submit}>
              <div className="nec-watch-fields">
                <label>
                  Condition
                  <select value={direction} onChange={(event) => setDirection(event.target.value === 'above' ? 'above' : 'below')}>
                    <option value="below">At or below</option>
                    <option value="above">At or above</option>
                  </select>
                </label>
                <label>
                  Price in USD
                  <input type="number" step="any" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} required />
                </label>
              </div>
              <button className="subtle-button nec-watch-save" type="submit">{rule ? 'Replace with ' : 'Watch '}{token.symbol}</button>
            </form>
          )}
          <p className="nec-watch-message" role="status">{message}</p>
        </div>
      </details>
    </div>
  );
}
