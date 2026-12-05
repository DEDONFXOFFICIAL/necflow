'use client';

import { useEffect, useState } from 'react';

export async function marketRequest<T>(
  query: Record<string, string>,
  signal?: AbortSignal,
) {
  const response = await fetch(`/api/market?${new URLSearchParams(query)}`, {
    signal,
  });
  const body = await response.json();
  if (!response.ok)
    throw new Error(
      typeof body.error === 'string'
        ? body.error
        : 'Market data is temporarily unavailable.',
    );
  return body as T;
}

export function useMarket<T>(params: Record<string, string> | null) {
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
    const control = new AbortController();
    marketRequest<T>(
      Object.fromEntries(new URLSearchParams(key)),
      control.signal,
    )
      .then((data) => {
        if (!control.signal.aborted) setResult({ key, data, attempt });
      })
      .catch((error: unknown) => {
        if (!control.signal.aborted)
          setResult({
            key,
            error:
              error instanceof Error
                ? error.message
                : 'Market data is temporarily unavailable.',
            attempt,
          });
      });
    return () => control.abort();
  }, [key, attempt]);
  const current =
    result?.key === key && result.attempt === attempt ? result : undefined;
  return {
    data: current?.data,
    error: current?.error,
    loading: !!key && !current,
    retry: () => setAttempt((value) => value + 1),
  };
}
