'use client';

import {
  ArrowDown,
  ArrowDownLeft,
  ArrowUp,
  CornerDownLeft,
  Search,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { matchesToken, TokenIcon, type Token } from './tokens';

export function TokenSearch({
  onSelect,
  catalog,
}: {
  onSelect: (token: Token) => void;
  catalog: readonly Token[];
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const matches = catalog.filter((token) => matchesToken(token, query));
  const results = matches.slice(0, 8);
  const active = results[Math.min(highlight, results.length - 1)];

  function open() {
    if (!dialog.current || dialog.current.open) return;
    setQuery('');
    setHighlight(0);
    setIsOpen(true);
    dialog.current.showModal();
    input.current?.focus();
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === 'k' &&
        !document.querySelector('.timeline-shell:modal')
      ) {
        event.preventDefault();
        open();
      }
    }

    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);

  function choose(token: Token) {
    dialog.current?.close();
    trigger.current?.focus({ preventScroll: true });
    onSelect(token);
  }

  return (
    <div className="search-area">
      <button
        ref={trigger}
        className="search-trigger"
        data-component="token-search"
        type="button"
        onClick={open}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-keyshortcuts="Control+K Meta+K"
      >
        <span className="search-icon">
          <Search size={18} />
        </span>
        <span>Search Solana tokens</span>
        <kbd>Ctrl K</kbd>
        <ArrowDownLeft
          className="search-mobile-arrow"
          size={18}
          aria-hidden="true"
        />
      </button>
      <dialog
        ref={dialog}
        className="search-dialog"
        aria-labelledby="search-title"
        onClose={() => {
          setIsOpen(false);
          trigger.current?.focus({ preventScroll: true });
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div className="search-dialog-surface">
          <h2 id="search-title" className="sr-only">
            Search Solana tokens
          </h2>
          <div className="search-input-row">
            <Search size={20} aria-hidden="true" />
            <input
              ref={input}
              value={query}
              placeholder="Search by name or ticker…"
              aria-label="Search by name or ticker"
              role="combobox"
              aria-autocomplete="list"
              aria-controls="token-results"
              aria-expanded={isOpen}
              aria-activedescendant={active ? `result-${active.id}` : undefined}
              onChange={(event) => {
                setQuery(event.target.value);
                setHighlight(0);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape' || !results.length) return;
                if (event.key === 'Enter') {
                  event.preventDefault();
                  if (active) choose(active);
                }
                if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                  event.preventDefault();
                  const step = event.key === 'ArrowDown' ? 1 : -1;
                  setHighlight(
                    (current) =>
                      (current + step + results.length) % results.length,
                  );
                }
              }}
            />
            <button
              className="icon-button dialog-close"
              type="button"
              aria-label="Close search"
              onClick={() => dialog.current?.close()}
            >
              <X size={18} />
            </button>
          </div>
          <div className="search-results">
            <p className="technical-label">
              {query.trim()
                ? `${results.length} of ${matches.length} matches`
                : 'Featured and simulated tokens'}
            </p>
            <ul id="token-results" role="listbox" aria-label="Matching tokens">
              {results.map((token, index) => (
                <li
                  key={token.id}
                  id={`result-${token.id}`}
                  role="option"
                  aria-selected={index === highlight}
                  onPointerMove={(event) => {
                    if (event.pointerType === 'mouse') setHighlight(index);
                  }}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(token)}
                >
                  <TokenIcon token={token} />
                  <span>
                    <strong>{token.symbol}</strong> {token.name}
                  </span>
                  <CornerDownLeft size={15} aria-hidden="true" />
                </li>
              ))}
            </ul>
            {!results.length && (
              <p className="search-empty" role="status">
                No preview tokens match “{query.trim()}”.
              </p>
            )}
          </div>
          <div className="search-hints">
            <span>
              <ArrowUp size={13} />
              <ArrowDown size={13} /> Navigate
            </span>
            <span>
              <CornerDownLeft size={13} /> Select
            </span>
            <span>
              <kbd>Esc</kbd> Close
            </span>
          </div>
        </div>
      </dialog>
    </div>
  );
}
