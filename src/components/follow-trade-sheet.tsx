'use client';

import { ArrowLeft, ArrowRight, QrCode, Smartphone, Wallet as WalletIcon, X } from 'lucide-react';
import type { Wallet, WalletAccount } from '@wallet-standard/base';
import QRCode from 'qrcode';
import { useEffect, useId, useRef, useState } from 'react';
import { isMint } from '../lib/market-types';
import { decimalAmount, shareAmount, solanaMainnet, solMint, type SwapQuote, type WalletHolding } from '../lib/swap-types';
import { TokenSearch } from './token-search';
import { nativeSol, TokenIcon, type Token } from './tokens';
import { useSolanaWallets, WalletChooser, walletFeatures as features } from './wallet-connect';

type FollowToken = Token & { address?: string | null };
type Session = { wallet: Wallet; account: WalletAccount };
type Holdings = { rows: WalletHolding[]; partial: boolean };
type Receipt = { signature?: string; failed?: boolean };
export type TradeSide = 'buy' | 'sell';
type PairSide = 'base' | 'counter';
// Not connected: choose to connect a wallet here or scan into NecTrader. The swap only shows once a wallet is connected.
type Stage = 'choose' | 'wallets' | 'qr' | 'swap';
// The connected wallet stays connected for the rest of the visit, so the next Follow goes straight to the swap.
let remembered: Session | null = null;
const nectraderDownload = 'https://github.com/DEDONFXOFFICIAL/nectrader/releases';

export type FollowTradeSheetProps = {
  source: FollowToken;
  destination: FollowToken;
  initialSide?: TradeSide;
  onWatch?: () => boolean;
  onClose: () => void;
};

const options = [
  { id: 'full', label: 'Full amount' },
  { id: 'partial', label: 'Partial' },
  { id: 'watch', label: 'Just watch' },
] as const;

const mainnetAccount = (accounts: readonly WalletAccount[]) => accounts.find((a) =>
  a.chains.includes(solanaMainnet) && isMint(a.address)
  && (a.features.includes('solana:signTransaction') || a.features.includes('solana:signAndSendTransaction')),
);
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

export function FollowTradeSheet({ source, destination, initialSide = 'sell', onWatch, onClose }: FollowTradeSheetProps) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController | null>(null);
  const current = useRef<Session | null>(null);
  const [side, setSide] = useState<TradeSide>(initialSide);
  const [pair, setPair] = useState({ base: source, counter: destination });
  const [picking, setPicking] = useState<PairSide>();
  const wallets = useSolanaWallets();
  const [session, setSession] = useState<Session | null>(() => remembered);
  const [stage, setStage] = useState<Stage>(() => remembered ? 'swap' : 'choose');
  const [qr, setQr] = useState('');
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
  // Opens NecTrader on the token being left (if it is a token) and follows into the token being bought.
  const appLink = (() => {
    const params = new URLSearchParams();
    if (payToken.kind === 'tokens' && isMint(input)) params.set('from', input);
    if (isMint(output)) params.set('to', output);
    return (typeof window === 'undefined' ? 'https://necflow.vercel.app' : window.location.origin) + '/follow?' + params;
  })();

  useEffect(() => {
    if (stage !== 'qr') return;
    let live = true;
    void QRCode.toDataURL(appLink, { margin: 1, width: 440, color: { dark: '#111111', light: '#ffffff' } })
      .then(url => { if (live) setQr(url); }).catch(() => { if (live) setError('The QR code could not be drawn.'); });
    return () => { live = false; };
  }, [stage, appLink]);

  useEffect(() => {
    const panel = dialog.current;
    if (panel && !panel.open) panel.showModal();
    return () => {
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
      remembered = next;
      setSession(next);
      if (!next) setStage('choose');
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
      if (!account) throw new Error('Choose a Solana mainnet account that can approve swaps.');
      current.current = { wallet, account };
      remembered = current.current;
      setSession(current.current);
      setStage('swap');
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
    const sender = features(session.wallet)['solana:signAndSendTransaction'];
    if (!signer && !sender) return;
    setBusy('sign');
    setError('');
    let submitting = false;
    try {
      const transaction = Uint8Array.from(atob(quote.transaction), (char) => char.charCodeAt(0));
      if (!signer && sender) {
        // Some mobile wallets only sign and send; the wallet submits the swap itself.
        const [sent] = await sender.signAndSendTransaction({ account: session.account, chain: solanaMainnet, transaction });
        if (sent) setReceipt({ signature: toBase58(sent.signature) });
        submitting = true;
        return;
      }
      if (!signer) return;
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
          <h2 id={id + '-title'}>{side === 'buy' ? `Follow into ${pair.base.symbol}` : `Exit ${pair.base.symbol}`}</h2>
          <p className="follow-sheet-sub">{side === 'buy' ? `Swap ${pair.counter.symbol} for ${pair.base.symbol} through Jupiter.` : `Swap ${pair.base.symbol} for ${pair.counter.symbol} through Jupiter.`}</p>
        </div>
        <button className="icon-button" type="button" aria-label="Close" disabled={busy === 'submit'} onClick={() => dialog.current?.close()}>
          <X size={17} aria-hidden="true" />
        </button>
      </header>
      {stage !== 'swap' && <button className="subtle-button follow-back" type="button" hidden={stage === 'choose'} disabled={Boolean(busy)}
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
      {stage === 'swap' && <>
      <div className="flow-filters follow-direction" role="group" aria-label="Follow or exit">
        {(['buy', 'sell'] as const).map(direction => (
          <button key={direction} type="button" disabled={Boolean(busy)} aria-pressed={side === direction}
            onClick={() => {
              if (side === direction) return;
              setSide(direction);
              resetTrade();
            }}>
            {direction === 'buy' ? 'Follow' : 'Exit'}
          </button>
        ))}
      </div>
      <div className="follow-wallet-tools">
        {owner && (
          <>
            <span className="signal-pill wallet-connected">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {session?.wallet.icon ? <img src={session.wallet.icon} alt="" width={16} height={16} /> : <WalletIcon size={14} aria-hidden="true" />}
              {session?.wallet.name} · {mintLabel(owner)}</span>
            <button className="subtle-button" type="button" disabled={Boolean(busy)} onClick={() => {
              current.current = null; remembered = null; setSession(null); setQuote(undefined); setHoldings(undefined); setStage('choose');
            }}>Disconnect</button>
          </>
        )}
      </div>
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
                  {available.map(({ mint, symbol, balance, logo }) => {
                    const token: FollowToken = mint === solMint ? nativeSol : {
                      id: mint, address: mint, symbol, name: symbol, kind: 'tokens', logo,
                    };
                    return (
                      <li key={mint}>
                        <button type="button" title={mint} className="subtle-button" onClick={() => pick(token)}>
                          <span className="follow-holding-token"><TokenIcon token={token} />{symbol}</span>
                          <span>{balance}</span>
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
                {busy === 'sign' ? 'Approve in your wallet…' : busy === 'submit' ? 'Submitting swap…'
                  : side === 'buy' ? `Follow into ${pair.base.symbol}` : `Exit to ${pair.counter.symbol}`}
              </button>
            )}
          </div>
        </>
      )}
      </>}
      {error && <p className="research-note" role="alert">{error}</p>}
      {receipt?.signature && <a className="text-link" href={'https://solscan.io/tx/' + receipt.signature} target="_blank" rel="noreferrer">{receipt.failed ? 'View failed transaction' : 'View confirmed swap'}</a>}
    </dialog>
  );
}
