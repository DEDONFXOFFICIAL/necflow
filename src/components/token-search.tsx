'use client';

import { ArrowUpRight, Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { isMint, workspaceUrl, type Asset } from '../lib/market-types';
import { marketRequest, useMarket } from './use-market';
import { TokenIcon } from './tokens';
import { WorkbenchSkeleton } from './workbench-loading';
import { scrollToWorkspaceStart } from './workspace-link';

export function TokenSearch({
  prominent = false,
  mintOnly = false,
  descriptionId,
  landmarkLabel,
  keyboardShortcut = true,
  palette = false,
  onSelect,
}: {
  prominent?: boolean;
  mintOnly?: boolean;
  descriptionId?: string;
  landmarkLabel?: string;
  keyboardShortcut?: boolean;
  palette?: boolean;
  onSelect?: () => void;
}) {
  const router = useRouter();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const submit = useRef<AbortController | null>(null);
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [immediate, setImmediate] = useState<{
    query: string;
    results?: Asset[];
    error?: string;
  }>();
  const [pending, setPending] = useState(false);
  const term = query.trim();
  const validMint = isMint(term);
  const invalidMint = mintOnly && !!term && !validMint;
  const search = useMarket<Asset[]>(
    open &&
      debounced.length >= 2 &&
      (!mintOnly || (validMint && debounced === term))
      ? { op: 'search', q: debounced }
      : null,
  );
  const results =
    immediate?.query === term && immediate.results
      ? immediate.results
      : debounced === term
        ? search.data
        : undefined;
  const error =
    immediate?.query === term
      ? immediate.error
      : debounced === term
        ? search.error
        : undefined;
  const expanded = open && !!term;

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebounced(term),
      validMint ? 0 : 420,
    );
    return () => window.clearTimeout(timer);
  }, [term, validMint]);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === 'k' &&
        !document.querySelector(':modal')
      ) {
        event.preventDefault();
        input.current?.focus();
      }
    }
    if (keyboardShortcut) window.addEventListener('keydown', shortcut);
    return () => {
      window.removeEventListener('keydown', shortcut);
      submit.current?.abort();
    };
  }, [keyboardShortcut]);

  useEffect(() => {
    const container = list.current;
    if (!palette || !expanded || !results?.length || !container) return;
    const option = document.getElementById(`${id}-${results[Math.min(active, results.length - 1)].id}`);
    if (!option) return;
    const item = option.getBoundingClientRect();
    const bounds = container.getBoundingClientRect();
    if (item.bottom > bounds.bottom) container.scrollTop += item.bottom - bounds.bottom;
    else if (item.top < bounds.top) container.scrollTop += item.top - bounds.top;
  }, [active, expanded, id, palette, results]);

  function select(asset: Asset) {
    setOpen(false);
    setQuery('');
    onSelect?.();
    scrollToWorkspaceStart();
    router.push(workspaceUrl('overview', asset.id), { scroll: false });
  }

  async function searchNow(event: FormEvent) {
    event.preventDefault();
    if (!term) {
      input.current?.focus();
      return;
    }
    if (invalidMint) {
      setOpen(true);
      input.current?.focus();
      return;
    }
    if (results?.length) {
      select(results[Math.min(active, results.length - 1)]);
      return;
    }
    submit.current?.abort();
    const control = new AbortController();
    submit.current = control;
    setOpen(true);
    setPending(true);
    try {
      const found = await marketRequest<Asset[]>(
        { op: 'search', q: term },
        control.signal,
      );
      if (control.signal.aborted) return;
      if (found.length === 1) select(found[0]);
      else setImmediate({ query: term, results: found });
    } catch (error) {
      if (!control.signal.aborted)
        setImmediate({
          query: term,
          error:
            error instanceof Error
              ? error.message
              : 'Search failed. Try again.',
        });
    } finally {
      if (!control.signal.aborted) setPending(false);
    }
  }

  return (
    <form
      className={`live-search${prominent ? ' live-search-prominent' : ''}`}
      role="search"
      aria-label={landmarkLabel}
      onSubmit={searchNow}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <div className="live-search-field">
        <Search size={20} aria-hidden="true" />
        <input
          ref={input}
          value={query}
          role="combobox"
          aria-label={mintOnly ? 'Solana mint address' : 'Search Solana tokens'}
          aria-expanded={expanded}
          aria-autocomplete="list"
          aria-describedby={descriptionId}
          aria-controls={
            expanded && results?.length ? `${id}-results` : undefined
          }
          aria-activedescendant={
            expanded && results?.length
              ? `${id}-${results[Math.min(active, results.length - 1)].id}`
              : undefined
          }
          placeholder={
            mintOnly ? 'Paste a mint address' : 'Name, symbol or Solana address'
          }
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={100}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            submit.current?.abort();
            setPending(false);
            setQuery(event.target.value);
            setActive(0);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setOpen(false);
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              setOpen(true);
              if (results?.length) {
                event.preventDefault();
                setActive(
                  (index) =>
                    (index +
                      (event.key === 'ArrowDown' ? 1 : -1) +
                      results.length) %
                    results.length,
                );
              }
            }
          }}
        />
        <button type="submit" aria-label="Find token" title="Find token">
          <ArrowUpRight size={20} aria-hidden="true" />
        </button>
      </div>
      {expanded && (
        <div className="live-results" ref={list}>
          {results?.length ? (
            <ul
              id={`${id}-results`}
              role="listbox"
              aria-label="Matching Solana tokens"
            >
              {results.map((asset, index) => (
                <li
                  role="option"
                  aria-selected={index === active}
                  id={`${id}-${asset.id}`}
                  key={asset.id}
                  onMouseDown={(event) => event.preventDefault()}
                  onPointerMove={(event) => {
                    if (event.pointerType === 'mouse') setActive(index);
                  }}
                  onClick={() => select(asset)}
                >
                  <TokenIcon token={asset} />
                  <span>
                    <strong>{asset.symbol}</strong>
                    <small>{asset.name}</small>
                  </span>
                  {asset.address && (
                    <code title={asset.address}>
                      {asset.address.slice(0, 4)}…{asset.address.slice(-4)}
                    </code>
                  )}
                  <ArrowUpRight size={15} aria-hidden="true" />
                </li>
              ))}
            </ul>
          ) : palette && !invalidMint && !error && (pending || search.loading || (!results && term.length >= 2)) ? (
            <WorkbenchSkeleton kind="copy" label="Searching CoinGecko" />
          ) : (
            <p role="status">
              {invalidMint
                ? 'Paste the full Solana mint address.'
                : (error ??
                  (term.length < 2 && !pending && !results
                    ? 'Press Enter or type another character.'
                    : pending || search.loading || !results
                      ? 'Searching CoinGecko…'
                      : validMint
                        ? 'CoinGecko has no coverage for this Solana mint yet.'
                        : 'No matching Solana token. Try its mint address.'))}
            </p>
          )}
        </div>
      )}
    </form>
  );
}
