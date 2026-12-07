'use client';

import { ArrowRight, Wallet, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { percent } from './migration-data';
import { DemoBadge } from './signals';
import { TokenIcon, type Token } from './tokens';

type FollowToken = Token & { address?: string | null };

export type FollowQuoteInput = {
  source: FollowToken;
  destination: FollowToken;
  amount: number;
};

export type FollowQuote = {
  sourceId: string;
  destinationId: string;
  inputAmount: number;
  estimatedSlippageBps: number | null;
};

export type FollowWalletAdapter = { connected: boolean };

export type FollowTradeSheetProps = {
  source: FollowToken;
  destination: FollowToken;
  modeledRoute: { proceedsShare: number; hoursAfterSale: number };
  quote?: FollowQuote;
  wallet?: FollowWalletAdapter;
  onQuoteInputChange?: (input: FollowQuoteInput | null) => void;
  onWatch: () => boolean;
  onClose: () => void;
};

const choices = [
  { id: 'full', label: 'Follow 100%' },
  { id: 'partial', label: 'Partial' },
  { id: 'watch', label: 'Just watch' },
] as const;

const amountFormat = new Intl.NumberFormat('en-US', {
  maximumSignificantDigits: 9,
});
const slippageFormat = new Intl.NumberFormat('en-US', {
  style: 'percent',
  maximumFractionDigits: 2,
});

export function FollowTradeSheet({
  source,
  destination,
  modeledRoute,
  quote,
  wallet,
  onQuoteInputChange,
  onWatch,
  onClose,
}: FollowTradeSheetProps) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<(typeof choices)[number]['id']>('full');
  const [portion, setPortion] = useState(50);
  const [watchStatus, setWatchStatus] = useState('');
  const inputAmount = Number(amount);
  const watching = mode === 'watch';
  const effectiveAmount =
    watching || !Number.isFinite(inputAmount) || inputAmount <= 0
      ? null
      : mode === 'partial'
        ? inputAmount * (portion / 100)
        : inputAmount;
  const estimatedSlippage =
    quote?.sourceId === source.id &&
    quote.destinationId === destination.id &&
    quote.inputAmount === effectiveAmount
      ? quote.estimatedSlippageBps
      : null;

  useEffect(() => {
    const panel = dialog.current;
    if (panel && !panel.open) panel.showModal();
  }, []);

  useEffect(() => {
    onQuoteInputChange?.(
      effectiveAmount === null
        ? null
        : {
            source,
            destination,
            amount: effectiveAmount,
          },
    );
  }, [destination, effectiveAmount, onQuoteInputChange, source]);

  return (
    <dialog
      ref={dialog}
      className="follow-sheet glass-panel"
      aria-labelledby={`${id}-title`}
      onClose={onClose}
    >
      <header className="follow-sheet-heading">
        <div>
          <DemoBadge />
          <h2 id={`${id}-title`}>Follow to {destination.symbol}</h2>
        </div>
        <span className="signal-pill follow-wallet">
          <Wallet size={14} aria-hidden="true" />{' '}
          {wallet?.connected ? 'Wallet connected' : 'Wallet disconnected'}
        </span>
        <button
          type="button"
          className="icon-button"
          aria-label="Close trade sheet"
          onClick={() => dialog.current?.close()}
        >
          <X size={17} aria-hidden="true" />
        </button>
      </header>
      <div className="follow-sheet-pair">
        <div>
          <span>Source token</span>
          <strong>
            <TokenIcon token={source} /> {source.symbol}
          </strong>
        </div>
        <ArrowRight size={19} aria-hidden="true" />
        <div>
          <span>Destination token</span>
          <strong>
            <TokenIcon token={destination} /> {destination.symbol}
          </strong>
        </div>
      </div>
      <label className="follow-sheet-amount">
        <span>Source amount</span>
        <span className="follow-sheet-input">
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            placeholder="0"
            value={amount}
            disabled={watching}
            onChange={(event) => setAmount(event.currentTarget.value)}
          />
          <span aria-hidden="true">{source.symbol}</span>
        </span>
      </label>

      <fieldset className="follow-sheet-options">
        <legend>How much to follow</legend>
        <div>
          {choices.map((choice) => (
            <label key={choice.id}>
              <input
                className="sr-only"
                type="radio"
                name={`${id}-mode`}
                checked={mode === choice.id}
                onChange={() => {
                  setMode(choice.id);
                  if (choice.id === 'watch') {
                    setWatchStatus(
                      onWatch()
                        ? 'Destination saved to this browser’s watchlist.'
                        : 'This browser could not save the destination.',
                    );
                  }
                }}
              />
              <span>{choice.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {mode === 'partial' && (
        <div className="follow-sheet-slider">
          <label htmlFor={`${id}-portion`}>Share of source amount</label>
          <output htmlFor={`${id}-portion`}>{portion}%</output>
          <input
            id={`${id}-portion`}
            type="range"
            min={1}
            max={99}
            value={portion}
            aria-valuetext={`${portion}%`}
            onChange={(event) => setPortion(event.currentTarget.valueAsNumber)}
          />
        </div>
      )}
      {watching ? (
        <p className="research-note" role="status">
          {watchStatus}
        </p>
      ) : (
        <dl className="follow-sheet-estimates">
          <div>
            <dt>Simulated follow amount</dt>
            <dd>
              {effectiveAmount === null
                ? '—'
                : `${amountFormat.format(effectiveAmount)} ${source.symbol}`}
            </dd>
          </div>
          <div>
            <dt>Estimated slippage</dt>
            <dd>
              {estimatedSlippage === null || !Number.isFinite(estimatedSlippage)
                ? 'Quote unavailable'
                : slippageFormat.format(estimatedSlippage / 10_000)}
            </dd>
          </div>
        </dl>
      )}
      <p className="follow-sheet-risk">
        <strong>Timing risk</strong> In this example,{' '}
        {percent.format(modeledRoute.proceedsShare)} of sale proceeds had
        already moved to {destination.symbol} by {modeledRoute.hoursAfterSale}h
        after the sale. The price and available liquidity could differ for a
        later entry.
      </p>
      <button
        type="button"
        className="follow-primary follow-sheet-confirm"
        disabled
      >
        {wallet?.connected ? 'Review swap' : 'Connect wallet'}
      </button>
    </dialog>
  );
}
