'use client';

import { ArrowRight, Wallet as WalletIcon, X } from 'lucide-react';
import { getWallets } from '@wallet-standard/app';
import type { Wallet, WalletAccount } from '@wallet-standard/base';
import type { StandardConnectFeature, StandardEventsFeature } from '@wallet-standard/features';
import type { SolanaSignTransactionFeature } from '@solana/wallet-standard-features';
import { useEffect, useId, useRef, useState } from 'react';
import { isMint } from '../lib/market-types';
import { decimalAmount, shareAmount, solanaMainnet, solMint, type SwapQuote, type WalletHolding } from '../lib/swap-types';
import { percent } from './migration-data';
import { DemoBadge } from './signals';
import { TokenSearch } from './token-search';
import { TokenIcon, type Token } from './tokens';

type FollowToken = Token & { address?: string | null };
type Features = Partial<StandardConnectFeature & StandardEventsFeature & SolanaSignTransactionFeature>;
type Session = { wallet: Wallet; account: WalletAccount };
type Holdings = { rows: WalletHolding[]; partial: boolean };
type Receipt = { signature?: string; failed?: boolean };
export type TradeSide = 'buy' | 'sell';
type PairSide = 'base' | 'counter';

export type FollowTradeSheetProps = {
  source: FollowToken;
  destination: FollowToken;
  modeledRoute?: { proceedsShare: number; hoursAfterSale: number };
  initialSide?: TradeSide;
  onWatch?: () => boolean;
  onClose: () => void;
};

const options = [
  { id: 'full', label: 'Full amount' },
  { id: 'partial', label: 'Partial' },
  { id: 'watch', label: 'Just watch' },
] as const;

const features = (wallet: Wallet) => wallet.features as Features;
const mainnetAccount = (accounts: readonly WalletAccount[]) => accounts.find((a) =>
  a.chains.includes(solanaMainnet) && a.features.includes('solana:signTransaction') && isMint(a.address),
);
const tokenRef = (token: FollowToken) => token.id === 'solana' ? solMint : token.address || token.id;
const mintLabel = (mint: string) => mint.slice(0, 5) + '…' + mint.slice(-4);

async function swapRequest<T>(body: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/swap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'The swap service is unavailable.');
  return data;
}

export function FollowTradeSheet({ source, destination, modeledRoute, initialSide = 'sell', onWatch, onClose }: FollowTradeSheetProps) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  const current = useRef<Session | null>(null);
  const [side, setSide] = useState<TradeSide>(initialSide);
  const [pair, setPair] = useState({ base: source, counter: destination });
  const [picking, setPicking] = useState<PairSide>();
  const [connecting, setConnecting] = useState(false);
  const [wallets, setWallets] = useState<readonly Wallet[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [holdings, setHoldings] = useState<{ owner: string; data?: Holdings; error?: string }>();
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<(typeof options)[number]['id']>('full');
  const [portion, setPortion] = useState(50);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'wallet' | 'quote' | 'sign' | 'submit'>();
  const [quoteState, setQuote] = useState<{ key: string; quote: SwapQuote }>();
  const [receipt, setReceipt] = useState<Receipt>();
  const owner = session?.account.address;
  const paySide = side === 'sell' ? 'base' : 'counter';
  const receiveSide = side === 'sell' ? 'counter' : 'base';
  const payToken = pair[paySide];
  const receiveToken = pair[receiveSide];
  const input = tokenRef(payToken);
  const output = tokenRef(receiveToken);
  const effective = mode === 'watch' || !decimalAmount.test(amount) ? '' :
    mode === 'partial' ? shareAmount(amount, portion) : amount;
  const comparable = JSON.stringify([input, output, effective, owner]);
  const quote = quoteState?.key === comparable ? quoteState.quote : undefined;
  const walletData = holdings?.owner === owner ? holdings : undefined;
  const otherMint = picking === paySide ? output : input;
  const available = walletData?.data?.rows.filter(({ mint }) => mint !== otherMint) ?? [];

  useEffect(() => {
    const panel = dialog.current;
    if (panel && !panel.open) panel.showModal();
    const registry = getWallets();
    const refresh = () => setWallets(registry.get().filter(wallet =>
      wallet.chains.includes(solanaMainnet) && Boolean(features(wallet)['standard:connect']) &&
      Boolean(features(wallet)['solana:signTransaction']?.supportedTransactionVersions.includes(0)),
    ));
    refresh();
    const stopRegister = registry.on('register', refresh);
    const stopUnregister = registry.on('unregister', refresh);
    return () => {
      stopRegister();
      stopUnregister();
      current.current = null;
      request.current?.abort();
    };
  }, []);

  useEffect(() => {
    const wallet = session?.wallet;
    if (!wallet) return;
    return features(wallet)['standard:events']?.on('change', ({ accounts }) => {
      if (!accounts) return;
      const account = mainnetAccount(accounts);
      const next = account ? { wallet, account } : null;
      current.current = next;
      setSession(next);
      setQuote(undefined);
    });
  }, [session?.wallet]);

  useEffect(() => {
    if (!owner) return;
    const control = new AbortController();
    fetch('/api/swap?' + new URLSearchParams({ owner }), { signal: control.signal })
      .then(async (response) => {
        const data = await response.json();
        if (control.signal.aborted) return;
        setHoldings(response.ok ? { owner, data } : { owner, error: data.error ?? 'Wallet balances are unavailable.' });
      })
      .catch(() => {
        if (!control.signal.aborted) setHoldings({ owner, error: 'Wallet balances are unavailable.' });
      });
    return () => control.abort();
  }, [owner, receipt]);

  function pick(token: FollowToken) {
    if (!picking) return;
    if (tokenRef(token) === otherMint) {
      setError('Choose two different tokens.');
      return;
    }
    setPair(currentPair => ({ ...currentPair, [picking]: token }));
    resetTrade();
  }

  function resetTrade() {
    setPicking(undefined);
    setAmount('');
    setQuote(undefined);
    setReceipt(undefined);
    setError('');
  }

  async function connect(wallet: Wallet) {
    const connect = features(wallet)['standard:connect'];
    if (!connect || busy) return;
    setBusy('wallet');
    setError('');
    try {
      const result = await connect.connect();
      const account = mainnetAccount(result.accounts);
      if (!account) throw new Error('Choose a Solana mainnet account that can sign swaps.');
      current.current = { wallet, account };
      setSession(current.current);
      setConnecting(false);
      setQuote(undefined);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The wallet did not connect.');
    } finally {
      setBusy(undefined);
    }
  }

  async function getQuote() {
    if (!effective || busy) return;
    const abort = new AbortController();
    request.current = abort;
    setBusy('quote');
    setQuote(undefined);
    setReceipt(undefined);
    setError('');
    try {
      const quote = await swapRequest<SwapQuote>({
        action: 'quote', source: input, destination: output, amount: effective, owner,
      }, abort.signal);
      setQuote({ key: comparable, quote });
    } catch (failure) {
      if (!abort.signal.aborted) setError(failure instanceof Error ? failure.message : 'Quote unavailable.');
    } finally {
      setBusy(undefined);
    }
  }

  async function signSwap() {
    if (!session || !quote?.transaction || !quote.order || busy) return;
    if (!quote.expiresAt || quote.expiresAt <= Date.now()) {
      setQuote(undefined);
      setError('The quote expired. Request a new quote.');
      return;
    }
    const signer = features(session.wallet)['solana:signTransaction'];
    if (!signer) return;
    setBusy('sign');
    setError('');
    let submitting = false;
    try {
      const transaction = Uint8Array.from(atob(quote.transaction), (char) => char.charCodeAt(0));
      const [signed] = await signer.signTransaction({ account: session.account, chain: solanaMainnet, transaction });
      if (!signed || !dialog.current?.open || current.current?.account.address !== session.account.address) return;
      const encoded = btoa(String.fromCharCode(...signed.signedTransaction));
      submitting = true;
      setBusy('submit');
      const result = await swapRequest<Receipt>({ action: 'execute', order: quote.order, transaction: encoded });
      setReceipt(result);
      if (result.failed) setError('Jupiter reported the swap failed.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The swap did not complete.');
    } finally {
      if (submitting) setQuote(undefined);
      setBusy(undefined);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="follow-sheet glass-panel"
      aria-labelledby={id + '-title'}
      onClose={onClose}
      onCancel={(event) => { if (busy === 'submit') event.preventDefault(); }}
    >
      <header className="follow-sheet-heading">
        <div>
          <h2 id={id + '-title'}>Trade {pair.base.symbol}</h2>
        </div>
        <button className="icon-button" type="button" aria-label="Close trade sheet" disabled={busy === 'submit'} onClick={() => dialog.current?.close()}>
          <X size={17} aria-hidden="true" />
        </button>
      </header>
      <div className="flow-filters follow-direction" role="group" aria-label="Trade direction">
        {(['buy', 'sell'] as const).map(direction => (
          <button key={direction} type="button" disabled={Boolean(busy)} aria-pressed={side === direction}
            onClick={() => {
              if (side === direction) return;
              setSide(direction);
              resetTrade();
            }}>
            {direction === 'buy' ? 'Buy' : 'Sell'}
          </button>
        ))}
      </div>
      <div className="follow-wallet-tools">
        {owner ? (
          <>
            <span className="signal-pill"><WalletIcon size={14} aria-hidden="true" /> {session?.wallet.name} · {mintLabel(owner)}</span>
            <button className="subtle-button" type="button" disabled={Boolean(busy)} onClick={() => {
              current.current = null; setSession(null); setQuote(undefined); setHoldings(undefined);
            }}>Disconnect</button>
          </>
        ) : (
          <button className="subtle-button" type="button" disabled={Boolean(busy)} aria-expanded={connecting} onClick={() => setConnecting(value => !value)}>
            <WalletIcon size={15} aria-hidden="true" /> Connect wallet
          </button>
        )}
      </div>
      {connecting && !owner && (
        <div className="follow-wallet-tools">
          {wallets.length ? wallets.map((wallet, index) => (
            <button type="button" key={wallet.name + index} className="subtle-button" disabled={Boolean(busy)} onClick={() => void connect(wallet)}>{wallet.name}</button>
          )) : <p className="research-note">Open NecFlow in a browser with a compatible Solana wallet to connect.</p>}
        </div>
      )}
      <div className="follow-sheet-pair">
        <div>
          <span>You pay</span>
          <button className="subtle-button follow-token-picker" type="button" disabled={Boolean(busy)} aria-label={`Change payment token, ${payToken.symbol}`} aria-expanded={picking === paySide} onClick={() => { setPicking(value => value === paySide ? undefined : paySide); setError(''); }}>
            <TokenIcon token={payToken} /> {payToken.symbol} · Change
          </button>
        </div>
        <ArrowRight size={19} aria-hidden="true" />
        <div>
          <span>You receive</span>
          <button className="subtle-button follow-token-picker" type="button" disabled={Boolean(busy)} aria-label={`Change receive token, ${receiveToken.symbol}`} aria-expanded={picking === receiveSide} onClick={() => { setPicking(value => value === receiveSide ? undefined : receiveSide); setError(''); }}>
            <TokenIcon token={receiveToken} /> {receiveToken.symbol} · Change
          </button>
        </div>
      </div>
      {picking && (
        <div className="follow-picker">
          <TokenSearch landmarkLabel="Search for a swap token" keyboardShortcut={false} onSelect={pick} onUnlistedMint={(mint) => pick({
            id: mint, address: mint, symbol: mintLabel(mint), name: 'Solana token', kind: 'tokens',
          })} />
          {owner && !walletData && <p className="research-note" role="status">Reading wallet balances…</p>}
          {walletData?.error && <p className="research-note">{walletData.error}</p>}
          {walletData?.data && (
            <>
              <strong>In your wallet</strong>
              {walletData.data.partial && <p className="research-note">Some wallet balances are unavailable. Search by mint for more assets.</p>}
              {available.length ? (
                <ul className="follow-holdings">
                  {available.map(({ mint, symbol, balance }) => (
                    <li key={mint}>
                      <button type="button" title={mint} className="subtle-button" onClick={() => pick({
                        id: mint, address: mint, symbol, name: symbol, kind: mint === solMint ? 'sol' : 'tokens',
                      })}>
                        <span>{symbol}</span><span>{balance}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : <p className="research-note">No other token balances were reported for this wallet.</p>}
            </>
          )}
        </div>
      )}
      <label className="follow-sheet-amount">
        <span>Amount to pay</span>
        <span className="follow-sheet-input">
          <input type="text" inputMode="decimal" placeholder="0" maxLength={42} value={amount}
            disabled={Boolean(busy) || mode === 'watch'}
            onChange={(event) => { setAmount(event.currentTarget.value); setQuote(undefined); setReceipt(undefined); setError(''); }} />
          <span aria-hidden="true">{payToken.symbol}</span>
        </span>
      </label>
      <fieldset className="follow-sheet-options" disabled={Boolean(busy)}>
        <legend>Amount selection</legend>
        <div>
          {options.filter(({ id: option }) => option !== 'watch' || onWatch).map(({ id: option, label }) => (
            <label key={option}>
              <input className="sr-only" type="radio" name={id + '-mode'} checked={mode === option} onChange={() => {
                setMode(option); setQuote(undefined); setReceipt(undefined); setError('');
                if (option === 'watch') setNotice(onWatch?.() ? 'Destination saved to your watchlist.' : 'This browser could not save the destination.');
              }} />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {mode === 'partial' && (
        <div className="follow-sheet-slider">
          <label htmlFor={id + '-portion'}>Share of entered amount</label>
          <output htmlFor={id + '-portion'}>{portion}%</output>
          <input id={id + '-portion'} type="range" min={1} max={99} value={portion} disabled={Boolean(busy)} onChange={(event) => setPortion(event.currentTarget.valueAsNumber)} />
        </div>
      )}
      {mode === 'watch' ? <p className="research-note" role="status">{notice}</p> : (
        <>
          {effective && <p className="research-note">Swap {effective} {payToken.symbol} for {receiveToken.symbol}.</p>}
          {quote && (
            <dl className="follow-sheet-estimates">
              <div><dt>Estimated receive</dt><dd>{quote.estimated} {receiveToken.symbol}</dd></div>
              <div><dt>Minimum receive</dt><dd>{quote.minimum} {receiveToken.symbol}</dd></div>
              <div><dt>Slippage</dt><dd>{quote.slippageBps / 100}%</dd></div>
              <div><dt>Quote source</dt><dd>Jupiter</dd></div>
            </dl>
          )}
          <div className="follow-wallet-tools">
            <button className="subtle-button" type="button" disabled={!effective || Number(effective) <= 0 || Boolean(busy)} onClick={() => void getQuote()}>
              {busy === 'quote' ? 'Getting quote…' : quote ? 'Refresh quote' : 'Get quote'}
            </button>
            {quote?.transaction && (
              <button className="follow-primary" type="button" disabled={Boolean(busy)} onClick={() => void signSwap()}>
                {busy === 'sign' ? 'Waiting for your wallet…' : busy === 'submit' ? 'Submitting swap…' : 'Review in wallet'}
              </button>
            )}
          </div>
        </>
      )}
      {error && <p className="research-note" role="alert">{error}</p>}
      {receipt?.signature && <a className="text-link" href={'https://solscan.io/tx/' + receipt.signature} target="_blank" rel="noreferrer">{receipt.failed ? 'View failed transaction' : 'View confirmed swap'}</a>}
      {modeledRoute && (
        <div className="follow-sheet-risk">
          <DemoBadge />
          <p>The Timeline example sends {percent.format(modeledRoute.proceedsShare)} of sale proceeds to {destination.symbol} by hour {modeledRoute.hoursAfterSale}. Quotes use Jupiter’s live market.</p>
        </div>
      )}
    </dialog>
  );
}
