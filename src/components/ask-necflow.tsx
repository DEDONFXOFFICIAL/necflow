'use client';

import { ArrowUp, X } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from 'react';
import { getMediaQuery } from '../lib/browser-media';
import { ChatLauncher } from './chat-launcher';
import { workspaceUrl, type Section, type TokenProfile } from '../lib/market-types';
import {
  askSuggestions,
  getAskReply,
  readAskQuestion,
  type AskTopic,
} from './ask-necflow-data';
import type { getTimelineExample } from './migration-data';

const mobileWidth = 850;
const mobileQuery = `(max-width: ${mobileWidth}px)`;
type Turn = { question: string; topic?: AskTopic; reply?: string };
const noTurns: readonly Turn[] = [];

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
  turns,
  onAsk,
}: {
  section: Section;
  turns: readonly Turn[];
  onAsk: (question: string) => void;
}) {
  const [draft, setDraft] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const pending = turns.length > 0 && turns.at(-1)?.reply === undefined;

  useEffect(() => {
    const list = log.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [turns]);

  function ask(question: string) {
    const value = question.trim();
    if (!value || pending) return;
    onAsk(value);
    setDraft('');
    input.current?.focus({ preventScroll: true });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    ask(draft);
  }

  return (
    <>
      <div
        className="ask-necflow-log"
        ref={log}
        role="log"
        aria-label="Ask NecFlow conversation"
        tabIndex={turns.length ? 0 : undefined}
      >
        {!turns.length && (
          <div className="ask-necflow-start">
            <p>What are you looking into?</p>
            <div className="ask-necflow-prompts" aria-label="Suggested questions" role="group">
              {askSuggestions[section].map((question) => (
                <button key={question} type="button" onClick={() => ask(question)}>{question}</button>
              ))}
            </div>
          </div>
        )}
        {turns.map(({ question, reply }, index) => (
          <div className="ask-necflow-turn" key={index}>
            <p className="ask-necflow-question">{question}</p>
            <article className="ask-necflow-reply" aria-label="NecFlow reply">
              {(reply ?? 'Checking that for you…').split('\n\n').map((paragraph) => (
                <p className="ask-necflow-answer" key={paragraph}>{paragraph}</p>
              ))}
            </article>
          </div>
        ))}
      </div>
      <footer className="ask-necflow-footer">
        <form className="ask-necflow-composer" onSubmit={submit}>
          <input
            ref={input}
            aria-label="Ask about this view"
            placeholder="Ask about this view…"
            value={draft}
            maxLength={280}
            onChange={(event) => setDraft(event.target.value)}
          />
          <button
            type="submit"
            aria-label="Send question"
            disabled={pending || !draft.trim()}
          >
            <ArrowUp size={17} aria-hidden="true" />
          </button>
        </form>
      </footer>
    </>
  );
}

export function AskNecFlow({
  open,
  section,
  token,
  example,
  tokenRef,
  launcher,
  onOpen,
  onClose,
}: {
  open: boolean;
  section: Section;
  token?: TokenProfile;
  example?: ReturnType<typeof getTimelineExample>;
  tokenRef: string;
  launcher: React.RefObject<HTMLButtonElement | null>;
  onOpen: () => void;
  onClose: (restoreDesktopFocus: boolean) => void;
}) {
  const mobile = useSyncExternalStore(subscribeMobile, isMobile, () => false);
  const [conversations, setConversations] = useState<Record<string, readonly Turn[]>>(
    {},
  );
  const context = workspaceUrl(section, tokenRef);
  const turns = conversations[context] ?? noTurns;
  const sending = useRef(new Set<string>());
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

  async function ask(question: string) {
    if (sending.current.has(context)) return;
    sending.current.add(context);
    const previous = turns.reduce<AskTopic | undefined>((topic, turn) => turn.topic ?? topic, undefined);
    const { topic, followUp } = readAskQuestion(question, section, previous);
    const turn = { question, topic };
    setConversations((current) => ({ ...current, [context]: [...(current[context] ?? noTurns), turn] }));
    let reply;
    try {
      reply = await getAskReply({ section, tokenRef, token, example, question, topic, followUp });
    } catch {
      reply = 'I couldn’t pull those figures right now. Try asking again in a moment.';
    } finally {
      sending.current.delete(context);
    }
    setConversations((current) => ({
      ...current,
      [context]: (current[context] ?? noTurns).map((item) => item === turn ? { ...turn, reply } : item),
    }));
  }

  const content = (
    <>
      <header className="ask-necflow-heading">
        <div className="ask-necflow-heading-row">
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
      </header>
      <AskConversation
        key={context}
        section={section}
        turns={turns}
        onAsk={(question) => void ask(question)}
      />
    </>
  );

  return (
    <>
      <ChatLauncher open={open} mobile={mobile} onClick={onOpen} button={launcher} />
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
