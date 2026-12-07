'use client';

import Link from 'next/link';
import { ArrowUp, ArrowUpRight, X } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from 'react';
import { getMediaQuery } from '../lib/browser-media';
import { workspaceUrl, type Section } from '../lib/market-types';
import {
  askSectionLabels,
  askSuggestions,
} from './ask-necflow-data';
import { NecOrb, type NecOrbMode } from './nec-orb';
import type { PriceWatch } from './nec-price-watch';
import { quotePrompt, resolveNecReply, unavailableReply, type NecReply } from './nec-replies';
import { NecWatchPanel } from './nec-watch-panel';
import {
  ConfidenceLabel,
  EvidenceChips,
  EvidenceTag,
} from './signals';
import { TokenIcon, type Token } from './tokens';
import { scrollToWorkspaceStart } from './workspace-link';

const mobileWidth = 850;
const mobileQuery = `(max-width: ${mobileWidth}px)`;
type AskTurn = { id: number; question: string; reply?: NecReply };
const noTurns: readonly AskTurn[] = [];

function subscribeMobile(update: () => void) {
  const query = getMediaQuery(mobileQuery);
  if (query?.addEventListener) {
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }
  window.addEventListener('resize', update);
  return () => window.removeEventListener('resize', update);
}

function isMobile() {
  return getMediaQuery(mobileQuery)?.matches ?? window.innerWidth <= mobileWidth;
}

function AskConversation({
  section,
  tokenRef,
  turns,
  thinking,
  onAsk,
  onAction,
}: {
  section: Section;
  tokenRef: string;
  turns: readonly AskTurn[];
  thinking: boolean;
  onAsk: (question: string) => void;
  onAction: (view: Section) => void;
}) {
  const [draft, setDraft] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLInputElement>(null);
  const prompts = askSuggestions[section].map(({ prompt }) => prompt);
  if (section === 'overview') prompts.unshift(quotePrompt);

  useEffect(() => {
    const list = log.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [turns]);

  function ask(question: string) {
    const value = question.trim();
    if (!value || thinking) return;
    onAsk(value);
    setDraft('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.trim() || thinking) return;
    composer.current?.focus({ preventScroll: true });
    ask(draft);
  }

  return (
    <>
      <div
        className="ask-necflow-prompts"
        aria-label="Suggested prompts"
        role="group"
      >
        {prompts.map((prompt) => (
          <button key={prompt} type="button" aria-disabled={thinking} onClick={() => ask(prompt)}>
            {prompt}
          </button>
        ))}
      </div>
      <div
        className="ask-necflow-log"
        ref={log}
        role="log"
        aria-label="Ask NecFlow conversation"
        tabIndex={turns.length ? 0 : undefined}
      >
        {turns.map(({ id, question, reply }) => (
          <div className="ask-necflow-turn" key={id}>
            <p className="ask-necflow-question">{question}</p>
            {reply ? (
              <article className="ask-necflow-reply" aria-label="NecFlow reply">
                <p className="ask-necflow-answer">
                  <span>{reply.answer[0]}</span>
                  <span>{reply.answer[1]}</span>
                </p>
                <EvidenceChips sources={reply.sources} />
                <div className="signal-labels">
                  {reply.origin === 'preset' && <span className="signal-pill">Preset reply</span>}
                  <ConfidenceLabel level={reply.confidence} />
                  <EvidenceTag status={reply.evidence} />
                </div>
                <div className="ask-necflow-actions">
                  {reply.actions.map((view) => (
                    <Link
                      key={view}
                      href={workspaceUrl(view, tokenRef)}
                      prefetch={false}
                      scroll={false}
                      onNavigate={() => onAction(view)}
                      className="subtle-button"
                    >
                      Open {askSectionLabels[view]}{' '}
                      <ArrowUpRight size={13} aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              </article>
            ) : (
              <div className="ask-necflow-reply nec-reply-pending" role="status">
                Loading the latest quote
              </div>
            )}
          </div>
        ))}
      </div>
      <footer className="ask-necflow-footer">
        <form className="ask-necflow-composer" onSubmit={submit}>
          <input
            ref={composer}
            aria-label="Ask about this view"
            placeholder="Ask about this view…"
            value={draft}
            maxLength={280}
            onChange={(event) => setDraft(event.target.value)}
          />
          <button
            type="submit"
            aria-label="Send question"
            disabled={thinking || !draft.trim()}
          >
            <ArrowUp size={17} aria-hidden="true" />
          </button>
        </form>
        <p>Analysis only. Trades need your wallet confirmation.</p>
      </footer>
    </>
  );
}

export function AskNecFlow({
  open,
  section,
  token,
  tokenRef,
  mode,
  quiet,
  thinking,
  watch,
  onThinkingChange,
  onOpen,
  onClose,
}: {
  open: boolean;
  section: Section;
  token?: Token;
  tokenRef: string;
  mode: NecOrbMode;
  quiet: boolean;
  thinking: boolean;
  watch: PriceWatch;
  onThinkingChange: (thinking: boolean) => void;
  onOpen: () => void;
  onClose: (restoreDesktopFocus: boolean) => void;
}) {
  const mobile = useSyncExternalStore(subscribeMobile, isMobile, () => false);
  const [conversations, setConversations] = useState<Record<string, readonly AskTurn[]>>({});
  const pending = useRef<AbortController | null>(null);
  const turnId = useRef(0);
  const context = workspaceUrl(section, tokenRef);
  const sheet = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => () => {
    const request = pending.current;
    pending.current = null;
    request?.abort();
  }, []);

  async function ask(question: string) {
    if (pending.current) return;
    const request = new AbortController();
    pending.current = request;
    const id = ++turnId.current;
    onThinkingChange(true);
    setConversations((previous) => ({
      ...previous,
      [context]: [...(previous[context] ?? noTurns), { id, question }],
    }));
    const timeout = window.setTimeout(() => request.abort(), 12_000);
    let reply: NecReply;
    try {
      reply = await resolveNecReply(section, tokenRef, question, request.signal);
    } catch {
      reply = unavailableReply(section);
    } finally {
      window.clearTimeout(timeout);
    }
    if (pending.current !== request) return;
    pending.current = null;
    setConversations((previous) => ({
      ...previous,
      [context]: (previous[context] ?? noTurns).map((turn) => turn.id === id ? { ...turn, reply } : turn),
    }));
    onThinkingChange(false);
  }

  useEffect(() => {
    if (!open) return;
    if (mobile) {
      const panel = sheet.current;
      if (panel && !panel.open) panel.showModal();
    } else {
      closeButton.current?.focus({ preventScroll: true });
    }
  }, [open, mobile]);

  function close() {
    if (mobile) sheet.current?.close();
    else onClose(true);
  }

  const content = (
    <>
      <header className="ask-necflow-heading">
        <div className="ask-necflow-heading-row" data-nec-orb-region>
          <NecOrb mode={mode} quiet={quiet} size="large" />
          <h2 id="ask-necflow-title">Ask NecFlow</h2>
          <button
            ref={closeButton}
            className="icon-button"
            type="button"
            aria-label={mobile ? 'Close Ask NecFlow' : 'Collapse Ask NecFlow'}
            onClick={close}
          >
            <X size={17} aria-hidden="true" />
          </button>
        </div>
        <div className="ask-necflow-context" aria-label="Current token and tab">
          {token && <TokenIcon token={token} />}
          <strong title={token?.name ?? tokenRef}>
            {token?.symbol ?? tokenRef}
          </strong>
          <span>{askSectionLabels[section]}</span>
        </div>
      </header>
      <AskConversation
        key={context}
        section={section}
        tokenRef={tokenRef}
        turns={conversations[context] ?? noTurns}
        thinking={thinking}
        onAsk={ask}
        onAction={(view) => {
          scrollToWorkspaceStart();
          if (mobile) close();
          else if (view !== section)
            closeButton.current?.focus({ preventScroll: true });
        }}
      />
      <NecWatchPanel key={tokenRef} watch={watch} token={token} />
    </>
  );

  return (
    <>
      <button
        type="button"
        className="ask-necflow-fab"
        data-nec-orb-region
        aria-label="Ask NecFlow"
        aria-haspopup="dialog"
        aria-expanded={open && mobile}
        aria-controls={open && mobile ? 'ask-necflow-panel' : undefined}
        onClick={onOpen}
      >
        <NecOrb mode={open ? 'idle' : mode} quiet={quiet && !open} size="large" enabled={mobile && !open} />
      </button>
      {open &&
        (mobile ? (
          <dialog
            id="ask-necflow-panel"
            className="ask-necflow-panel ask-necflow-sheet"
            ref={sheet}
            aria-labelledby="ask-necflow-title"
            onClose={() => onClose(false)}
          >
            {content}
          </dialog>
        ) : (
          <aside
            id="ask-necflow-panel"
            className="ask-necflow-panel ask-necflow-dock"
            aria-labelledby="ask-necflow-title"
            onKeyDown={(event) => {
              if (event.key === 'Escape') close();
            }}
          >
            {content}
          </aside>
        ))}
    </>
  );
}
