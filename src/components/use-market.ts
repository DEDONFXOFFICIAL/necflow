'use client';

import { useEffect, useState } from 'react';
import { traceDeepTimeoutMs, traceRangeTimeoutMs, traceTimeoutMs } from '../lib/trace-types';

export async function marketRequest<T>(
  query: Record<string, string>,
  signal?: AbortSignal,
) {
  const evidence = ['migration-evidence', 'holder-balances', 'wallet-pnl-signal', 'token-security'].includes(query.op);
  const timeout = evidence ? new AbortController() : undefined;
  const abort = () => timeout?.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort, { once: true });
  const timer = timeout ? setTimeout(abort, query.depth === 'deep' ? traceDeepTimeoutMs : query.window === '30d' ? traceRangeTimeoutMs : traceTimeoutMs) : undefined;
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

export function useMarket<T>(params: Record<string, string> | null, refresh?: number | ((data: T) => number | undefined)) {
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
    let started = false;

    function arm(delay: number) {
      nextCheck = Date.now() + delay;
      if (!document.hidden) timer = window.setTimeout(() => void load(), delay);
    }

    async function load() {
      if (disposed || active || (refresh && document.hidden)) return;
      const control = new AbortController();
      active = control;
      started = true;
      nextCheck = 0;
      let delay: number | undefined;
      try {
        const data = await marketRequest<T>(query, control.signal);
        delay = typeof refresh === 'function' ? refresh(data) : refresh;
        if (!control.signal.aborted) setResult({ key, data, attempt });
      } catch (error) {
        if (!control.signal.aborted) {
          const retryMs = error instanceof Error && 'retryMs' in error && typeof error.retryMs === 'number'
            ? error.retryMs : 0;
          if (typeof refresh === 'number') delay = Math.max(refresh * 2, retryMs);
          else if (refresh && retryMs) delay = retryMs;
          setResult((previous) => ({
            key,
            data: refresh && previous?.key === key ? previous.data : undefined,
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
        if (pending) started = false;
        pending?.abort();
      } else if (!active && (!started || nextCheck)) {
        const delay = nextCheck - Date.now();
        if (delay > 0) arm(delay);
        else void load();
      }
    }

    void load();
    if (refresh) document.addEventListener('visibilitychange', resume);
    return () => {
      disposed = true;
      active?.abort();
      window.clearTimeout(timer);
      if (refresh) document.removeEventListener('visibilitychange', resume);
    };
  }, [key, attempt, refresh]);
  const current = result?.key === key && result.attempt === attempt ? result : undefined;
  const heldData = refresh && result?.key === key ? result.data : undefined;
  return {
    data: current ? current.data : heldData,
    error: current?.error,
    loading: !!key && !current,
    retry: () => setAttempt((value) => value + 1),
  };
}
