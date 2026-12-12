'use client';

import { ArrowDownUp, ArrowLeft, CircleCheck, ChevronDown, QrCode, Smartphone, Wallet as WalletIcon, X } from 'lucide-react';
import type { Wallet } from '@wallet-standard/base';
import QRCode from 'qrcode';
import { useEffect, useId, useRef, useState } from 'react';
import { isMint } from '../lib/market-types';
import { decimalAmount, fromAtomic, shareAmount, solanaMainnet, solMint, type SwapQuote, type WalletHolding } from '../lib/swap-types';
import { announceSwap } from './swap-toast';
import { TokenSearch } from './token-search';
import { nativeSol, TokenIcon, type Token } from './tokens';
import { useSolanaWallets, WalletChooser, walletFeatures as features } from './wallet-connect';
import { connectWallet, useWalletSession, type Session } from './wallet-session';

type FollowToken = Token & { address?: string | null };
type Holdings = { rows: WalletHolding[]; partial: boolean };
type Receipt = { signature?: string; failed?: boolean; pending?: boolean; reason?: string; fill?: { mint: string; amount: string } };
type Confirmation = { status: 'pending' } | { status: 'confirmed'; signature: string; fill?: { mint: string; amount: string } }
  | { status: 'failed'; signature: string; reason?: string };
export type TradeSide = 'buy' | 'sell';
type PairSide = 'base' | 'counter';
// Not connected: choose to connect a wallet here or scan into NecTrader. The swap only shows once a wallet is connected.
type Stage = 'choose' | 'wallets' | 'qr';
const nectraderDownload = 'https://github.com/DEDONFXOFFICIAL/nectrader/releases';
// Kept back from Max on SOL so the network fee can still be paid.
const solReserve = BigInt(10_000_000);
const shares = [10, 25, 50, 75, 100] as const;

export type FollowTradeSheetProps = {
  source: FollowToken;
  destination: FollowToken;
  initialSide?: TradeSide;
  onWatch?: () => boolean;
  onClose: () => void;
};

const base58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function toBase58(bytes: Uint8Array) {
  let digits = [0];
  for (const byte of bytes) {
    let carry = byte;
    for (let i = 0; i < digits.length; i++) { carry += digits[i] << 8; digits[i] = carry % 58; carry = (carry / 58) | 0; }
    while (carry) { digits.push(carry % 58); carry = (carry / 58) | 0; }
  }
  let out = '';
  for (const byte of bytes) { if (byte) break; out += '1'; }
  return out + digits.reverse().map(d => base58[d]).join('');
}
const tokenRef = (token: FollowToken) => token.id === 'solana' ? solMint : token.address || token.id;
const mintLabel = (mint: string) => mint.slice(0, 5) + '…' + mint.slice(-4);
const places = (value: string) => value.split('.')[1]?.length ?? 0;
const atomic = (value: string, scale: number) => {
  const [whole, fraction = ''] = value.split('.');
  return BigInt((whole || '0') + fraction.padEnd(scale, '0').slice(0, scale));
};
const exceeds = (amount: string, balance: string) => {
  const scale = Math.max(places(amount), places(balance));
  return atomic(amount, scale) > atomic(balance, scale);
};
const shown = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 6 });
const readable = (value: string) => Number.isFinite(Number(value)) ? shown.format(Number(value)) : value;

const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

class Unconfirmed extends Error {
  constructor(readonly signature: string) { super('Solana has not confirmed the swap yet. Check the transaction before trying again.'); }
}

/** Waits up to 90 seconds for Solana to confirm a wallet-sent swap. */
async function confirmOnChain(signature: string, order: string): Promise<Receipt> {
  const deadline = Date.now() + 90_000;
  let first = true;
  while (Date.now() < deadline) {
    await pause(Math.min(first ? 1_500 : 2_000, Math.max(0, deadline - Date.now())));
    first = false;
    const left = deadline - Date.now();
    if (left <= 0) break;
    let result: Confirmation;
    try {
      result = await swapRequest<Confirmation>({ action: 'confirm', signature, order }, AbortSignal.timeout(Math.min(10_000, left)));
    } catch (error) {
      // A refusal will not change; network trouble, a busy server or rate limits might. Either way the transaction
      // may have landed, so the trader keeps its Solscan link.
      if (error instanceof SwapError && error.status < 500 && error.status !== 429) throw new Unconfirmed(signature);
      continue;
    }
    if (result.status === 'confirmed') return { signature, fill: result.fill };
    if (result.status === 'failed') return { signature, failed: true, reason: result.reason };
  }
  throw new Unconfirmed(signature);
}

class SwapError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function swapRequest<T>(body: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/swap', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new SwapError(typeof data?.error === 'string' ? data.error : 'The swap service is unavailable.', response.status);
  if (!data || typeof data !== 'object') throw new SwapError('The swap service is unavailable.', 502);
  return data;
}

export function FollowTradeSheet({ source, destination, initialSide = 'sell', onWatch, onClose }: FollowTradeSheetProps) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const session = useWalletSession();
  const live = useRef<Session | null>(session);
  live.current = session;
  const [side, setSide] = useState<TradeSide>(initialSide);
  const [pair, setPair] = useState({ base: source, counter: destination });
  const [picking, setPicking] = useState<PairSide>();
  const wallets = useSolanaWallets();
  const [stage, setStage] = useState<Stage>('choose');
  const [qr, setQr] = useState('');
  const [holdings, setHoldings] = useState<{ owner: string; data?: Holdings; error?: string }>();
  const [amount, setAmount] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'wallet' | 'sign' | 'submit'>();
  const [quoteState, setQuote] = useState<{ key: string; quote?: SwapQuote; error?: string }>();
  const [refresh, setRefresh] = useState(0);
  const [receipt, setReceipt] = useState<Receipt>();
  const owner = session?.account.address;
  const paySide = side === 'sell' ? 'base' : 'counter';
  const receiveSide = side === 'sell' ? 'counter' : 'base';
  const payToken = pair[paySide];
  const receiveToken = pair[receiveSide];
  const input = tokenRef(payToken);
  const output = tokenRef(receiveToken);
  const effective = decimalAmount.test(amount) && Number(amount) > 0 ? amount : '';
  const comparable = JSON.stringify([input, output, effective, owner]);
  const current = quoteState?.key === comparable ? quoteState : undefined;
  const quote = current?.quote;
  const quoting = Boolean(owner && effective && input !== output) && !current;
  const walletData = holdings?.owner === owner ? holdings : undefined;
  const balanceOf = (mint: string) => walletData?.data ? walletData.data.rows.find(row => row.mint === mint)?.balance ?? '0' : undefined;
  const payBalance = balanceOf(input);
  const receiveBalance = balanceOf(output);
  const short = Boolean(effective && payBalance !== undefined && exceeds(effective, payBalance));
  const otherMint = picking === paySide ? output : input;
  const available = walletData?.data?.rows.filter(({ mint }) => mint !== otherMint) ?? [];
  // Opens NecTrader on the token being left (if it is a token) and follows into the token being bought.
  const appLink = (() => {
    const params = new URLSearchParams();
    if (payToken.kind === 'tokens' && isMint(input)) params.set('from', input);
    if (isMint(output)) params.set('to', output);
    return (typeof window === 'undefined' ? 'https://www.necflow.xyz' : window.location.origin) + '/follow?' + params;
  })();

  useEffect(() => {
    if (stage !== 'qr' || owner) return;
    let active = true;
    void QRCode.toDataURL(appLink, { margin: 1, width: 440, color: { dark: '#111111', light: '#ffffff' } })
      .then(url => { if (active) setQr(url); }).catch(() => { if (active) setError('The QR code could not be drawn.'); });
    return () => { active = false; };
  }, [stage, appLink, owner]);

  useEffect(() => {
    const panel = dialog.current;
    if (panel && !panel.open) panel.showModal();
  }, []);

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

  // Live quote: a moment after the amount or tokens change, and again before each quote expires.
  useEffect(() => {
    if (!owner || !effective || input === output || busy) return;
    const key = comparable;
    const abort = new AbortController();
    const timer = setTimeout(() => {
      swapRequest<SwapQuote>({ action: 'quote', source: input, destination: output, amount: effective, owner }, abort.signal)
        .then(next => { if (!abort.signal.aborted) setQuote({ key, quote: next }); })
        .catch(failure => {
          if (!abort.signal.aborted) setQuote({ key, error: failure instanceof Error ? failure.message : 'No quote is available right now.' });
        });
    }, refresh ? 0 : 450);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [comparable, refresh, busy, owner, effective, input, output]);

  useEffect(() => {
    if (!quote?.expiresAt || busy) return;
    const timer = setTimeout(() => setRefresh(value => value + 1), Math.max(1000, quote.expiresAt - Date.now() - 3000));
    return () => clearTimeout(timer);
  }, [quote, busy]);

  function pick(token: FollowToken) {
    if (!picking) return;
    if (tokenRef(token) === otherMint) {
      setError('Choose two different tokens.');
      return;
    }
    setPair(currentPair => ({ ...currentPair, [picking]: token }));
    setPicking(undefined);
    setReceipt(undefined);
    setError('');
  }

  function flip() {
    setSide(value => value === 'buy' ? 'sell' : 'buy');
    setAmount('');
    setReceipt(undefined);
    setError('');
  }

  function fill(percent: (typeof shares)[number]) {
    if (payBalance === undefined) return;
    let next = percent === 100 ? payBalance : shareAmount(payBalance, percent);
    if (percent === 100 && input === solMint) {
      const kept = atomic(payBalance, 9) - solReserve;
      next = kept > BigInt(0) ? fromAtomic(kept, 9) : '0';
    }
    // Trim zeros after the decimal point only: a whole balance of 100 stays 100.
    setAmount(next.includes('.') ? next.replace(/\.?0+$/, '') || '0' : next);
    setReceipt(undefined);
    setError('');
  }

  async function connect(wallet: Wallet) {
    if (busy) return;
    setBusy('wallet');
    setError('');
    try {
      await connectWallet(wallet);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The wallet did not connect.');
    } finally {
      setBusy(undefined);
    }
  }

  async function signSwap() {
    if (!session || !quote?.transaction || !quote.order || busy) return;
    if (!quote.expiresAt || quote.expiresAt <= Date.now()) {
      setRefresh(value => value + 1);
      return;
    }
    const signer = features(session.wallet)['solana:signTransaction'];
    const sender = features(session.wallet)['solana:signAndSendTransaction'];
    if (!signer && !sender) return;
    setBusy('sign');
    setError('');
    let submitted = false;
    const paid = { amount: effective, symbol: payToken.symbol };
    const getting = receiveToken;
    try {
      const transaction = Uint8Array.from(atob(quote.transaction), (char) => char.charCodeAt(0));
      let result: Receipt;
      // Wallets such as Phantom and Solflare add their own safety instructions when they sign, so a swap only the trader
      // signs is signed and sent by the wallet itself; NecFlow then waits for Solana to confirm it.
      const v0 = (versions?: readonly (number | string)[]) => Boolean(versions?.some(version => String(version) === '0'));
      if (!quote.selfSend && !signer) {
        setError('This route needs another signer, and your wallet can only sign and send. Try another amount or wallet.');
        return;
      }
      if (sender && quote.selfSend && v0(sender.supportedTransactionVersions)) {
        const [sent] = await sender.signAndSendTransaction({ account: session.account, chain: solanaMainnet, transaction });
        if (!sent) return;
        submitted = true;
        setBusy('submit');
        result = await confirmOnChain(toBase58(sent.signature), quote.order);
      } else {
        if (!signer || !v0(signer.supportedTransactionVersions)) {
          setError('Your wallet cannot sign this kind of Solana swap. Try another wallet.');
          return;
        }
        const [signed] = await signer.signTransaction({ account: session.account, chain: solanaMainnet, transaction });
        if (!signed || !dialog.current?.open || live.current?.account.address !== session.account.address) return;
        const encoded = btoa(String.fromCharCode(...signed.signedTransaction));
        submitted = true;
        setBusy('submit');
        result = await swapRequest<Receipt>({ action: 'execute', order: quote.order, transaction: encoded });
        // Jupiter could not say whether it landed: ask Solana before calling it done or failed.
        if (result.pending && result.signature) result = await confirmOnChain(result.signature, quote.order);
      }
      setReceipt(result);
      if (result.failed) {
        setError(result.reason ? 'The swap failed: ' + result.reason : 'The swap failed on Solana. Nothing left your wallet except the network fee, if any.');
      } else if (result.signature) {
        // Confirmed on chain: say exactly what happened, then return to the page the swap started from.
        const got = result.fill ? `${readable(result.fill.amount)} ${getting.symbol}` : getting.symbol;
        announceSwap({ text: `Swapped ${readable(paid.amount)} ${paid.symbol} for ${got}.`, signature: result.signature });
        dialog.current?.close();
      }
    } catch (failure) {
      if (failure instanceof Unconfirmed) setReceipt({ signature: failure.signature, failed: true });
      setError(failure instanceof Error ? failure.message : 'The swap did not complete.');
    } finally {
      if (submitted) { setQuote(undefined); setAmount(''); }
      setBusy(undefined);
    }
  }

  const action = side === 'buy' ? `Follow into ${pair.base.symbol}` : `Exit to ${pair.counter.symbol}`;
  const label = busy === 'sign' ? `Confirm in ${session?.wallet.name ?? 'your wallet'}…` : busy === 'submit' ? 'Confirming swap…'
    : !effective ? 'Enter an amount' : input === output ? 'Choose two different tokens'
      : short ? `Not enough ${payToken.symbol}` : current?.error ? 'Try again' : quoting ? 'Getting the best price…' : action;
  const ready = Boolean(quote?.transaction) && !short && !busy;
  const rate = quote && effective && Number(effective) > 0 ? Number(quote.estimated) / Number(effective) : null;
  const success = receipt?.signature && !receipt.failed;

  return (
    <dialog
      ref={dialog}
      className="follow-sheet glass-panel"
      aria-labelledby={id + '-title'}
      onClose={onClose}
      onCancel={(event) => { if (busy === 'sign' || busy === 'submit') event.preventDefault(); }}
    >
      <header className={'follow-sheet-heading' + (picking ? ' picking' : '')}>
        {picking ? <>
          <button className="icon-button" type="button" aria-label="Back to the swap" onClick={() => { setPicking(undefined); setError(''); }}>
            <ArrowLeft size={17} aria-hidden="true" />
          </button>
          <h2 id={id + '-title'} className="follow-picker-title">{picking === paySide ? 'Pay with' : 'Receive'}</h2>
        </> : <div>
          <h2 id={id + '-title'}>{side === 'buy' ? `Follow into ${pair.base.symbol}` : `Exit ${pair.base.symbol}`}</h2>
          <p className="follow-sheet-sub">Live quote from Jupiter. You approve the swap in your wallet.</p>
        </div>}
        <button className="icon-button" type="button" aria-label="Close" disabled={busy === 'sign' || busy === 'submit'} onClick={() => dialog.current?.close()}>
          <X size={17} aria-hidden="true" />
        </button>
      </header>

      {!owner && <>
        {stage !== 'choose' && <button className="subtle-button follow-back" type="button" disabled={Boolean(busy)}
          onClick={() => { setStage('choose'); setError(''); }}><ArrowLeft size={15} aria-hidden="true" /> Back</button>}
        {stage === 'choose' && <div className="follow-choice">
          <button type="button" className="follow-choice-option" onClick={() => setStage('wallets')}>
            <WalletIcon size={22} aria-hidden="true" />
            <span><strong>Connect wallet</strong><small>Follow here with your Solana wallet</small></span>
          </button>
          <button type="button" className="follow-choice-option" onClick={() => setStage('qr')}>
            <QrCode size={22} aria-hidden="true" />
            <span><strong>Scan with NecTrader</strong><small>Follow from the NecTrader app</small></span>
          </button>
        </div>}
        {stage === 'wallets' && <WalletChooser wallets={wallets} busy={Boolean(busy)} onConnect={(wallet) => void connect(wallet)} />}
        {stage === 'qr' && <div className="follow-qr">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {qr ? <img src={qr} alt={`QR code to follow into ${receiveToken.symbol} in NecTrader`} width={220} height={220} /> : <span className="follow-qr-blank" aria-hidden="true" />}
          <p>In NecTrader, tap the scan button and point it here to follow into {receiveToken.symbol}. Your phone camera opens it too.</p>
          <div className="follow-wallet-tools">
            <a className="subtle-button" href={appLink}><Smartphone size={15} aria-hidden="true" /> Open on this phone</a>
            <a className="text-link" href={nectraderDownload} target="_blank" rel="noreferrer">Get NecTrader for Android</a>
          </div>
        </div>}
      </>}

      {owner && picking && (
        <div className="follow-picker">
          <TokenSearch landmarkLabel="Search for a swap token" keyboardShortcut={false} onSelect={pick} onUnlistedMint={(mint) => pick({
            id: mint, address: mint, symbol: mintLabel(mint), name: 'Solana token', kind: 'tokens',
          })} />
          {!walletData && <p className="research-note" role="status">Reading wallet balances…</p>}
          {walletData?.error && <p className="research-note">{walletData.error}</p>}
          {walletData?.data && (
            <>
              <strong className="follow-picker-heading">In your wallet</strong>
              {walletData.data.partial && <p className="research-note">Some wallet balances are unavailable. Search by mint for more assets.</p>}
              {available.length ? (
                <ul className="follow-holdings">
                  {available.map(({ mint, symbol, balance, logo }) => {
                    const token: FollowToken = mint === solMint ? nativeSol : {
                      id: mint, address: mint, symbol, name: symbol, kind: 'tokens', logo,
                    };
                    return (
                      <li key={mint}>
                        <button type="button" title={mint} onClick={() => pick(token)}>
                          <span className="follow-holding-token"><TokenIcon token={token} />{symbol}</span>
                          <span>{readable(balance)}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="research-note">No other token balances were reported for this wallet.</p>}
            </>
          )}
        </div>
      )}

      {owner && !picking && <>
        <div className="flow-filters follow-direction" role="group" aria-label="Follow or exit">
          {(['buy', 'sell'] as const).map(direction => (
            <button key={direction} type="button" disabled={Boolean(busy)} aria-pressed={side === direction}
              onClick={() => { if (side !== direction) flip(); }}>
              {direction === 'buy' ? 'Follow' : 'Exit'}
            </button>
          ))}
        </div>

        <div className="swap-cards">
          <div className="swap-card">
            <div className="swap-card-top">
              <label htmlFor={id + '-amount'}>You pay</label>
              <span className="swap-balance">{payBalance === undefined ? 'Balance …' : `Balance ${readable(payBalance)} ${payToken.symbol}`}</span>
            </div>
            <div className="swap-card-row">
              <input id={id + '-amount'} className="swap-amount" type="text" inputMode="decimal" autoComplete="off" placeholder="0"
                maxLength={42} value={amount} disabled={Boolean(busy)} aria-invalid={short || undefined}
                onChange={(event) => { setAmount(event.currentTarget.value.replace(',', '.')); setReceipt(undefined); setError(''); }} />
              <button className="swap-token" type="button" disabled={Boolean(busy)} aria-label={`Pay with ${payToken.symbol}. Change token`}
                onClick={() => { setPicking(paySide); setError(''); }}>
                <TokenIcon token={payToken} /><span>{payToken.symbol}</span><ChevronDown size={15} aria-hidden="true" />
              </button>
            </div>
            <div className="swap-shares" role="group" aria-label={`Share of your ${payToken.symbol} balance`}>
              {shares.map(percent => (
                <button key={percent} type="button" disabled={Boolean(busy) || !payBalance || payBalance === '0'} onClick={() => fill(percent)}>
                  {percent === 100 ? 'Max' : percent + '%'}
                </button>
              ))}
            </div>
          </div>
          <button className="swap-flip" type="button" disabled={Boolean(busy)} aria-label={side === 'buy' ? 'Switch to Exit' : 'Switch to Follow'} onClick={flip}>
            <ArrowDownUp size={16} aria-hidden="true" />
          </button>
          <div className="swap-card">
            <div className="swap-card-top">
              <span>You receive (estimated)</span>
              {receiveBalance !== undefined && <span className="swap-balance">Balance {readable(receiveBalance)} {receiveToken.symbol}</span>}
            </div>
            <div className="swap-card-row">
              <output className={'swap-amount' + (quoting ? ' loading' : '')} aria-live="polite">
                {quote ? readable(quote.estimated) : quoting ? '…' : '0'}
              </output>
              <button className="swap-token" type="button" disabled={Boolean(busy)} aria-label={`Receive ${receiveToken.symbol}. Change token`}
                onClick={() => { setPicking(receiveSide); setError(''); }}>
                <TokenIcon token={receiveToken} /><span>{receiveToken.symbol}</span><ChevronDown size={15} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {quote && <dl className="swap-details">
          {rate !== null && <div><dt>Rate</dt><dd>1 {payToken.symbol} ≈ {shown.format(rate)} {receiveToken.symbol}</dd></div>}
          <div><dt>Minimum received</dt><dd>{readable(quote.minimum)} {receiveToken.symbol}</dd></div>
          {quote.priceImpactPercent !== undefined && <div><dt>Price impact</dt><dd>{quote.priceImpactPercent.toFixed(2)}%</dd></div>}
          <div><dt>Slippage</dt><dd>{quote.slippageBps / 100}%</dd></div>
          {quote.feePercent !== undefined && <div><dt>NecFlow fee</dt><dd>{quote.feePercent}%</dd></div>}
          <div><dt>Route</dt><dd>Jupiter</dd></div>
        </dl>}
        {current?.error && <p className="research-note" role="alert">{current.error}</p>}

        {success ? <div className="swap-done" role="status">
          <CircleCheck size={20} aria-hidden="true" />
          <span><strong>Swap confirmed</strong>
            <a className="text-link" href={'https://solscan.io/tx/' + receipt.signature} target="_blank" rel="noreferrer">View on Solscan</a></span>
        </div> : null}
        <button className="follow-primary swap-submit" type="button" disabled={!ready && !current?.error}
          onClick={() => { if (current?.error) { setQuote(undefined); setRefresh(value => value + 1); } else void signSwap(); }}>
          {label}
        </button>
        {onWatch && <button className="text-button swap-watch" type="button" onClick={() => setNotice(onWatch()
          ? `${destination.symbol} is on your watchlist.` : 'This browser could not save the watchlist.')}>
          Not ready? Watch {destination.symbol} instead
        </button>}
        {notice && <p className="research-note" role="status">{notice}</p>}
      </>}
      {error && <p className="research-note" role="alert">{error}</p>}
      {receipt?.failed && receipt.signature && <a className="text-link" href={'https://solscan.io/tx/' + receipt.signature} target="_blank" rel="noreferrer">{error.startsWith('Solana has not confirmed') ? 'Check the transaction on Solscan' : 'View failed transaction'}</a>}
    </dialog>
  );
}
