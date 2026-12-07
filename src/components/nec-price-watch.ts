'use client';

import { useEffect, useRef, useState } from 'react';
import { priceWatchData, readLocalData, writeLocalData, type PriceWatchRule } from '../lib/local-data';
import type { TokenProfile } from '../lib/market-types';
import { marketRequest } from './use-market';

const checkInterval = 60_000;
const highlightMs = 2200;

type Quote = { price: number; source: TokenProfile['source'] };

type RuleCheck = {
  rule: PriceWatchRule;
  quote?: Quote;
  phase: 'checked' | 'unavailable';
  matched?: boolean;
};

type RuleNotice = {
  rule: PriceWatchRule;
  quote: Quote;
  highlight: boolean;
};

export function usePriceWatch() {
  const [rule, setRule] = useState<PriceWatchRule | null>(null);
  const [check, setCheck] = useState<RuleCheck>();
  const [lastAlert, setLastAlert] = useState<RuleNotice>();
  const justSaved = useRef<PriceWatchRule | null>(null);

  useEffect(() => {
    function sync() { setRule(readLocalData(priceWatchData) ?? null); }
    function change(event: StorageEvent) {
      if (event.key === null || event.key === priceWatchData.key || event.key === priceWatchData.legacyKey) sync();
    }
    sync();
    window.addEventListener('storage', change);
    return () => window.removeEventListener('storage', change);
  }, []);

  useEffect(() => {
    if (!rule) return;
    const activeRule = rule;
    let priorMatch: boolean | undefined;
    let timer = 0;
    let highlightTimer = 0;
    let controller: AbortController | undefined;

    async function readQuote() {
      const request = new AbortController();
      controller = request;
      const timeout = window.setTimeout(() => request.abort(), 15_000);
      const unavailable = () => setCheck({ rule: activeRule, phase: 'unavailable' });
      try {
        const profile = await marketRequest<TokenProfile>({ op: 'token', token: activeRule.token }, request.signal);
        if (request.signal.aborted || controller !== request || document.hidden) return;
        const price = profile.price;
        if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
          unavailable();
          return;
        }
        const quote = { price, source: profile.source };
        const matched = activeRule.direction === 'below' ? price <= activeRule.price : price >= activeRule.price;
        setCheck({ rule: activeRule, quote, phase: 'checked', matched });
        if (matched && (priorMatch === false || (priorMatch === undefined && justSaved.current === activeRule))) {
          const event = { rule: activeRule, quote, highlight: true };
          setLastAlert(event);
          window.clearTimeout(highlightTimer);
          highlightTimer = window.setTimeout(() => {
            setLastAlert((previous) => previous === event ? { ...event, highlight: false } : previous);
          }, highlightMs);
        }
        if (justSaved.current === activeRule) justSaved.current = null;
        priorMatch = matched;
      } catch {
        if (controller === request && !document.hidden) unavailable();
      } finally {
        window.clearTimeout(timeout);
        if (controller === request && !document.hidden)
          timer = window.setTimeout(readQuote, checkInterval);
      }
    }

    function syncVisibility() {
      window.clearTimeout(timer);
      const running = controller;
      controller = undefined;
      running?.abort();
      if (!document.hidden) void readQuote();
    }

    document.addEventListener('visibilitychange', syncVisibility);
    syncVisibility();
    return () => {
      document.removeEventListener('visibilitychange', syncVisibility);
      window.clearTimeout(timer);
      window.clearTimeout(highlightTimer);
      const running = controller;
      controller = undefined;
      running?.abort();
    };
  }, [rule]);

  function save(value: PriceWatchRule | null) {
    if (!writeLocalData(priceWatchData, value)) return false;
    justSaved.current = value;
    setRule(value);
    setLastAlert(undefined);
    return true;
  }

  return {
    rule,
    check: rule && check?.rule === rule ? check : undefined,
    alert: rule && lastAlert?.rule === rule ? lastAlert : undefined,
    save,
  };
}

export type PriceWatch = ReturnType<typeof usePriceWatch>;
