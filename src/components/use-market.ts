'use client';

import { useEffect, useState } from 'react';
import { traceTimeoutMs } from '../lib/trace-types';

export async function marketRequest<T>(
  query: Record<string, string>,
  signal?: AbortSignal,
) {
  const evidence = ['migration-evidence', 'holder-balances', 'wallet-pnl-signal', 'token-security'].includes(query.op);
  const timeout = evidence ? new AbortController() : undefined;
  const abort = () => timeout?.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timer = timeout ? setTimeout(abort, traceTimeoutMs) : undefined;
  try {
    return await fetchMarket<T>(query, timeout?.signal ?? signal);
  } catch (error) {
    if (timeout?.signal.aborted && !signal?.aborted) throw new Error('The evidence lookup timed out. Try again.');
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

async function fetchMarket<T>(query: Record<string, string>, signal?: AbortSignal) {
  const response = await fetch(`/api/market?${new URLSearchParams(query)}`, { signal });
  const body = await response.json();
  if (!response.ok) {
    const retryAfter = response.headers.get('Retry-After');
    const retryMs = retryAfter && /^\d+$/.test(retryAfter)
      ? Number(retryAfter) * 1_000
      : 0;
    throw Object.assign(new Error(
      typeof body.error === 'string'
        ? body.error
        : 'Market data is temporarily unavailable.',
    ), { retryMs });
  }
  return body as T;
}

export function useMarket<T>(params: Record<string, string> | null, refreshMs?: number) {
  const key = params ? new URLSearchParams(params).toString() : '';
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    data?: T;
    error?: string;
    attempt: number;
  }>();
  useEffect(() => {
    if (!key) return;
    const query = Object.fromEntries(new URLSearchParams(key));
    let active: AbortController | undefined;
    let timer: number | undefined;
    let disposed = false;
    let nextCheck = 0;

    function arm(delay: number) {
      nextCheck = Date.now() + delay;
      if (!document.hidden) timer = window.setTimeout(() => void load(), delay);
    }

    async function load() {
      if (disposed || active || (refreshMs && document.hidden)) return;
      const control = new AbortController();
      active = control;
      let delay = refreshMs;
      try {
        const data = await marketRequest<T>(query, control.signal);
        if (!control.signal.aborted) setResult({ key, data, attempt });
      } catch (error) {
        if (!control.signal.aborted) {
          const retryMs = error instanceof Error && 'retryMs' in error && typeof error.retryMs === 'number'
            ? error.retryMs : 0;
          if (refreshMs) delay = Math.max(refreshMs * 2, retryMs);
          setResult((previous) => ({
            key,
            data: refreshMs && previous?.key === key ? previous.data : undefined,
            error:
              error instanceof Error
                ? error.message
                : 'Market data is temporarily unavailable.',
            attempt,
          }));
        }
      } finally {
        if (active === control) {
          active = undefined;
          if (!disposed && delay) arm(delay);
        }
      }
    }

    function resume() {
      window.clearTimeout(timer);
      if (document.hidden) {
        const pending = active;
        active = undefined;
        pending?.abort();
      } else if (!active) {
        const delay = nextCheck - Date.now();
        if (delay > 0) arm(delay);
        else void load();
      }
    }

    void load();
    if (refreshMs) document.addEventListener('visibilitychange', resume);
    return () => {
      disposed = true;
      active?.abort();
      window.clearTimeout(timer);
      if (refreshMs) document.removeEventListener('visibilitychange', resume);
    };
  }, [key, attempt, refreshMs]);
  const current = result?.key === key && result.attempt === attempt ? result : undefined;
  const heldData = refreshMs && result?.key === key ? result.data : undefined;
  return {
    data: current ? current.data : heldData,
    error: current?.error,
    loading: !!key && !current,
    retry: () => setAttempt((value) => value + 1),
  };
}
