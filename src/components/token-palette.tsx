'use client';

import { Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { TokenSearch } from './token-search';

export function TokenPalette() {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  const [searchRevision, setSearchRevision] = useState(0);

  function show() {
    const panel = dialog.current;
    if (!panel || panel.open) return;
    previousFocus.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    panel.showModal();
    panel.querySelector('input')?.focus({ preventScroll: true });
    setOpen(true);
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.repeat || event.altKey) return;
      const command = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
      const typing = event.target instanceof Element && Boolean(
        event.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]'),
      );
      const slash = event.key === '/' && !event.ctrlKey && !event.metaKey && !typing;
      if ((!command && !slash) || document.querySelector(':modal')) return;
      event.preventDefault();
      show();
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);

  function close() {
    setOpen(false);
    setSearchRevision((revision) => revision + 1);
    const previous = previousFocus.current;
    if (previous && previous !== document.body && previous.isConnected)
      previous.focus({ preventScroll: true });
    else trigger.current?.focus({ preventScroll: true });
  }

  return (
    <>
      <button
        className="workbench-search-trigger"
        type="button"
        ref={trigger}
        aria-label="Find token"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-keyshortcuts="Control+k Meta+k /"
        onClick={show}
      >
        <Search size={17} aria-hidden="true" />
        <span>Find token</span>
        <kbd aria-hidden="true">/</kbd>
      </button>
      <dialog
        ref={dialog}
        className="workbench-palette"
        aria-labelledby="workbench-palette-title"
        onClose={close}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
      >
        <div className="workbench-palette-content">
          <header>
            <h2 id="workbench-palette-title">Find a token</h2>
            <button
              className="icon-button"
              type="button"
              aria-label="Close token search"
              onClick={() => dialog.current?.close()}
            >
              <X size={19} aria-hidden="true" />
            </button>
          </header>
          <TokenSearch
            key={searchRevision}
            landmarkLabel="Workbench token lookup"
            keyboardShortcut={false}
            palette
            onSelect={() => dialog.current?.close()}
          />
          <p className="workbench-palette-keys">
            <kbd>↑</kbd> <kbd>↓</kbd> Select <kbd>Enter</kbd> Open <kbd>Esc</kbd> Close
          </p>
        </div>
      </dialog>
    </>
  );
}
