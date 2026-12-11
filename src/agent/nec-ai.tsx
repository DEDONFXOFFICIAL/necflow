'use client';

import { ArrowUp, RotateCcw, Sparkles, X } from 'lucide-react';
import { Fragment, useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { changePercent, number, usd } from '../lib/market-types';
import type { BriefCard, Card, RadarCard } from '../lib/nec-ai/tools';
import { TokenIcon } from '../components/tokens';
import { WorkspaceLink } from '../components/workspace-link';

type Reply = { status?: string; cards: Card[]; text?: string; error?: string; done: boolean };
type Turn = { question: string; reply: Reply };

const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 0 });
const tokenOf = (row: { symbol: string; name?: string; mint: string; logo?: string }) =>
  ({ id: row.mint, symbol: row.symbol, name: row.name ?? row.symbol, kind: 'tokens' as const, logo: row.logo, address: row.mint });

/** **bold** inside a line. */
function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={index}>{part.slice(2, -2)}</strong> : <Fragment key={index}>{part}</Fragment>);
}

/** Paragraphs, "- " bullets and short headings, drawn as React elements (never raw HTML). */
function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (bullets.length) blocks.push(<ul key={blocks.length}>{bullets.map((item, index) => <li key={index}>{inline(item)}</li>)}</ul>);
    bullets = [];
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (/^[-*•]\s+/.test(line)) { bullets.push(line.replace(/^[-*•]\s+/, '')); continue; }
    flush();
    if (!line) continue;
    const heading = /^#{1,4}\s+(.*)$/.exec(line);
    blocks.push(heading ? <h3 key={blocks.length}>{inline(heading[1])}</h3> : <p key={blocks.length}>{inline(line)}</p>);
  }
  flush();
  return <div className="nec-ai-text">{blocks}</div>;
}

function Brief({ card }: { card: BriefCard }) {
  const people = card.buys + card.sells;
  const top = card.destinations[0]?.share ?? 1;
  return (
    <section className="nec-ai-card">
      <header>
        <TokenIcon token={{ ...tokenOf(card.token), id: card.token.id }} />
        <div>
          <strong>{card.token.symbol}</strong>
          <small>{card.window}</small>
        </div>
        <span className="nec-ai-verdict" data-verdict={card.verdict}>{card.verdict}</span>
      </header>
      <dl className="nec-ai-stats">
        <div><dt>Buys · sells</dt><dd>{number.format(card.buys)} · {number.format(card.sells)}</dd></div>
        <div><dt>Buying</dt><dd>{people ? percent.format(card.buys / people) : '—'}</dd></div>
        <div><dt>Joined other tokens</dt><dd>{number.format(card.joined)} of {number.format(card.followed)}</dd></div>
        <div><dt>Heat</dt><dd>{card.heat === null ? '—' : percent.format(card.heat)}</dd></div>
      </dl>
      {card.destinations.length > 0 && <ol className="nec-ai-moves">
        {card.destinations.map(row => (
          <li key={row.mint}>
            <WorkspaceLink className="nec-ai-move" prefetch={false} view="migration-timeline" token={row.mint}>
              <TokenIcon token={tokenOf(row)} />
              <strong>{row.symbol}</strong>
              <span className="nec-ai-bar"><span style={{ width: `${Math.max(6, (row.share / top) * 100)}%` }} /></span>
              <small>{row.sellers} {row.sellers === 1 ? 'seller' : 'sellers'}</small>
            </WorkspaceLink>
          </li>
        ))}
      </ol>}
      <footer>
        Reviewed {card.coverage.sellers} of {card.coverage.sellersSeen} sellers and {card.coverage.buyers} of {card.coverage.buyersSeen} buyers.{' '}
        <WorkspaceLink className="text-link" prefetch={false} view="migration-timeline" token={card.token.id}>Open timeline</WorkspaceLink>
      </footer>
    </section>
  );
}

function Radar({ card }: { card: RadarCard }) {
  return (
    <section className="nec-ai-card">
      <header><Sparkles size={17} aria-hidden="true" /><div><strong>Where big communities are moving</strong></div></header>
      <ol className="nec-ai-moves">
        {card.rows.slice(0, 8).map(row => (
          <li key={row.mint}>
            <WorkspaceLink className="nec-ai-move" prefetch={false} view="community-intelligence" token={row.mint}>
              <TokenIcon token={tokenOf(row)} />
              <strong>{row.symbol}</strong>
              <small className="nec-ai-from">{Math.max(1, Math.floor(row.ageDays))}d · {usd(row.cap, true)} · from {row.from.slice(0, 2).join(', ')}</small>
              <small className="market-change" data-negative={(row.change ?? 0) < 0}>{changePercent(row.change)}</small>
            </WorkspaceLink>
          </li>
        ))}
      </ol>
    </section>
  );
}

async function ask(turns: Turn[], question: string, context: string | undefined, update: (reply: Partial<Reply>) => void, signal: AbortSignal) {
  const messages = [...turns.flatMap(turn => [
    { role: 'user', text: turn.question },
    ...(turn.reply.text ? [{ role: 'assistant', text: turn.reply.text }] : []),
  ]), { role: 'user', text: question }];
  const response = await fetch('/api/agent', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages, context }), signal,
  });
  if (!response.ok || !response.body) {
    const data = await response.json().catch(() => null) as { error?: string } | null;
    update({ error: data?.error ?? 'Nec AI is unavailable right now.', done: true });
    return;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const cards: Card[] = [];
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split('\n');
    buffer = done ? '' : lines.pop() ?? '';
    for (const line of lines) {
      if (!line.trim()) continue;
      const event = JSON.parse(line) as { type: string; text?: string; card?: Card };
      if (event.type === 'status') update({ status: event.text });
      else if (event.type === 'card' && event.card) { cards.push(event.card); update({ cards: [...cards] }); }
      else if (event.type === 'answer') update({ text: event.text, status: undefined });
      else if (event.type === 'error') update({ error: event.text, status: undefined });
    }
    if (done) break;
  }
  update({ done: true, status: undefined });
}

/** Nec AI: ask anything about Solana communities; answers come from NecFlow's own data.
 * With `onClose` it is drawn as the side panel, with a header and a close button. */
export function NecAI({ token, onClose }: { token?: { symbol: string; id: string }; onClose?: () => void }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const control = useRef<AbortController | null>(null);
  const busy = turns.length > 0 && !turns.at(-1)!.reply.done;
  const context = token ? `${token.symbol} (${token.id})` : undefined;
  const starters = [
    token ? `Give me the migration brief for ${token.symbol}` : 'Give me the migration brief for POPCAT',
    'Where are sellers of the biggest memes moving right now?',
    token ? `Compare ${token.symbol} with WIF` : 'Compare WIF and MEW',
    'Which young tokens are big communities rotating into?',
  ];

  useEffect(() => () => control.current?.abort(), []);
  useEffect(() => {
    const list = log.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [turns]);

  function send(question: string) {
    const value = question.trim();
    if (!value || busy) return;
    const history = turns;
    setTurns([...history, { question: value, reply: { cards: [], done: false, status: 'Thinking…' } }]);
    setDraft('');
    const controller = new AbortController();
    control.current = controller;
    const update = (patch: Partial<Reply>) => setTurns(current => {
      const next = [...current];
      const last = next.at(-1)!;
      next[next.length - 1] = { ...last, reply: { ...last.reply, ...patch } };
      return next;
    });
    void ask(history, value, context, update, controller.signal)
      .catch(() => { if (!controller.signal.aborted) update({ error: 'The connection dropped. Ask again.', done: true, status: undefined }); });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    send(draft);
  }

  function keys(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send(draft); }
  }

  return (
    <section className={onClose ? 'nec-ai' : 'nec-ai glass-panel'} data-panel={onClose ? 'true' : undefined}>
      {onClose && <header className="nec-ai-head">
        <h2><Sparkles size={16} aria-hidden="true" /> Nec AI</h2>
        <button type="button" className="icon-button" aria-label="Close Nec AI" onClick={onClose}><X size={17} aria-hidden="true" /></button>
      </header>}
      <div className="nec-ai-log" ref={log} role="log" aria-label="Nec AI conversation" aria-live="polite">
        {!turns.length ? (
          <div className="nec-ai-empty">
            <span className="panel-icon"><Sparkles size={20} aria-hidden="true" /></span>
            <h2>Ask about any Solana community</h2>
            <div className="nec-ai-starters">
              {starters.map(text => <button key={text} type="button" className="subtle-button" onClick={() => send(text)}>{text}</button>)}
            </div>
          </div>
        ) : turns.map((turn, index) => (
          <div key={index} className="nec-ai-turn">
            <p className="nec-ai-question">{turn.question}</p>
            <div className="nec-ai-reply">
              {turn.reply.cards.map((card, at) => card.kind === 'brief' ? <Brief key={at} card={card} /> : <Radar key={at} card={card} />)}
              {turn.reply.text && <Markdown text={turn.reply.text} />}
              {turn.reply.error && <p className="nec-ai-error" role="alert">{turn.reply.error}</p>}
              {turn.reply.status && <p className="nec-ai-status"><span className="status-dot" aria-hidden="true" /> {turn.reply.status}</p>}
            </div>
          </div>
        ))}
      </div>
      <form className="nec-ai-composer" onSubmit={submit}>
        {turns.length > 0 && <button type="button" className="icon-button" aria-label="New chat" disabled={busy}
          onClick={() => { control.current?.abort(); setTurns([]); input.current?.focus(); }}>
          <RotateCcw size={16} aria-hidden="true" />
        </button>}
        <textarea ref={input} rows={1} value={draft} maxLength={1000} placeholder="Ask Nec AI…" aria-label="Ask Nec AI"
          onChange={event => setDraft(event.target.value)} onKeyDown={keys} />
        <button type="submit" className="nec-ai-send" aria-label="Send" disabled={busy || !draft.trim()}>
          <ArrowUp size={17} aria-hidden="true" />
        </button>
      </form>
    </section>
  );
}
