'use client';

import Link from 'next/link';
import { ArrowUp, ArrowUpRight, MessageCircle, X } from 'lucide-react';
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
  getAskReply,
} from './ask-necflow-data';
import {
  ConfidenceLabel,
  EvidenceChips,
  EvidenceTag,
} from './signals';
import { TokenIcon, type Token } from './tokens';
import { scrollToWorkspaceStart } from './workspace-link';

const mobileWidth = 850;
const mobileQuery = `(max-width: ${mobileWidth}px)`;
const noQuestions: string[] = [];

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
  questions,
  onAsk,
  onAction,
}: {
  section: Section;
  tokenRef: string;
  questions: readonly string[];
  onAsk: (question: string) => void;
  onAction: (view: Section) => void;
}) {
  const [draft, setDraft] = useState('');
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = log.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [questions]);

  function ask(question: string) {
    const value = question.trim();
    if (!value) return;
    onAsk(value);
    setDraft('');
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    ask(draft);
  }

  return (
    <>
      <div
        className="ask-necflow-prompts"
        aria-label="Suggested prompts"
        role="group"
      >
        {askSuggestions[section].map(({ prompt }) => (
          <button key={prompt} type="button" onClick={() => ask(prompt)}>
            {prompt}
          </button>
        ))}
      </div>
      <div
        className="ask-necflow-log"
        ref={log}
        role="log"
        aria-label="Ask NecFlow conversation"
        tabIndex={questions.length ? 0 : undefined}
      >
        {questions.map((question, index) => {
          const reply = getAskReply(section, question);
          return (
            <div className="ask-necflow-turn" key={index}>
              <p className="ask-necflow-question">{question}</p>
              <article className="ask-necflow-reply" aria-label="NecFlow reply">
                <p className="ask-necflow-answer">
                  <span>{reply.answer[0]}</span>
                  <span>{reply.answer[1]}</span>
                </p>
                <EvidenceChips sources={reply.sources} />
                <div className="signal-labels">
                  <span className="signal-pill">Preset reply</span>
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
            </div>
          );
        })}
      </div>
      <footer className="ask-necflow-footer">
        <form className="ask-necflow-composer" onSubmit={submit}>
          <input
            aria-label="Ask about this view"
            placeholder="Ask about this view…"
            value={draft}
            maxLength={280}
            onChange={(event) => setDraft(event.target.value)}
          />
          <button
            type="submit"
            aria-label="Send question"
            disabled={!draft.trim()}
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
  onOpen,
  onClose,
}: {
  open: boolean;
  section: Section;
  token?: Token;
  tokenRef: string;
  onOpen: () => void;
  onClose: (restoreDesktopFocus: boolean) => void;
}) {
  const mobile = useSyncExternalStore(subscribeMobile, isMobile, () => false);
  const [conversations, setConversations] = useState<Record<string, string[]>>(
    {},
  );
  const context = workspaceUrl(section, tokenRef);
  const sheet = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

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
        <div className="ask-necflow-heading-row">
          <span className="panel-icon">
            <MessageCircle size={17} aria-hidden="true" />
          </span>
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
        questions={conversations[context] ?? noQuestions}
        onAsk={(question) =>
          setConversations((previous) => ({
            ...previous,
            [context]: [...(previous[context] ?? noQuestions), question],
          }))
        }
        onAction={(view) => {
          scrollToWorkspaceStart();
          if (mobile) close();
          else if (view !== section)
            closeButton.current?.focus({ preventScroll: true });
        }}
      />
    </>
  );

  return (
    <>
      <button
        type="button"
        className="ask-necflow-fab"
        aria-label="Ask NecFlow"
        aria-haspopup="dialog"
        aria-expanded={open && mobile}
        aria-controls={open && mobile ? 'ask-necflow-panel' : undefined}
        onClick={onOpen}
      >
        <MessageCircle size={21} aria-hidden="true" />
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
