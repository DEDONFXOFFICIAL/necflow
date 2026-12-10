'use client';

import { useEffect } from 'react';

/** Hands the scan straight to NecTrader: an Android intent, or the app's own link elsewhere. */
export function OpenInApp({ intent, scheme }: { intent: string; scheme: string }) {
  useEffect(() => {
    const agent = navigator.userAgent;
    if (/android/i.test(agent)) window.location.href = intent;
    else if (/iphone|ipad|ipod/i.test(agent)) window.location.href = scheme;
  }, [intent, scheme]);
  return null;
}
