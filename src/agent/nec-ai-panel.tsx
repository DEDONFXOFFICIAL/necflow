'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';
import { getMediaQuery } from '../lib/browser-media';
import { ChatLauncher } from './chat-launcher';
import { NecAI } from './nec-ai';

const mobileQuery = '(max-width: 850px)';

function subscribeMobile(update: () => void) {
  const query = getMediaQuery(mobileQuery);
  if (query?.addEventListener) {
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }
  window.addEventListener('resize', update);
  return () => window.removeEventListener('resize', update);
}

const isMobile = () => getMediaQuery(mobileQuery)?.matches ?? window.innerWidth <= 850;

/** Nec AI beside the page: docked on the right on desktop, a sheet over the dimmed page on phones. */
export function NecAIPanel({
  open, token, launcher, onOpen, onClose,
}: {
  open: boolean;
  token?: { symbol: string; id: string };
  launcher: React.RefObject<HTMLButtonElement | null>;
  onOpen: () => void;
  onClose: (restoreFocus: boolean) => void;
}) {
  const mobile = useSyncExternalStore(subscribeMobile, isMobile, () => false);
  const sheet = useRef<HTMLDialogElement>(null);
  const dock = useRef<HTMLElement>(null);

  useEffect(() => {
    const panel = sheet.current;
    if (mobile && panel) {
      if (open && !panel.open) panel.showModal();
      if (!open && panel.open) panel.close();
    }
    if (open && !mobile) dock.current?.querySelector('textarea')?.focus({ preventScroll: true });
  }, [open, mobile]);

  // The chat stays mounted while closed, so a conversation survives closing the panel.
  const chat = <NecAI token={token} onClose={() => onClose(!mobile)} />;
  return (
    <>
      <ChatLauncher open={open} mobile={mobile} onClick={onOpen} button={launcher} />
      {mobile ? (
        <dialog id="nec-ai-panel" ref={sheet} className="nec-ai-sheet" aria-label="Nec AI" onClose={() => onClose(false)}>
          {chat}
        </dialog>
      ) : (
        <aside id="nec-ai-panel" ref={dock} className="nec-ai-dock" aria-label="Nec AI" hidden={!open}
          onKeyDown={event => { if (event.key === 'Escape') onClose(true); }}>
          {chat}
        </aside>
      )}
    </>
  );
}
