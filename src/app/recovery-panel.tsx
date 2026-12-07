'use client';

import { useState } from 'react';
import { resetLocalData } from '../lib/local-data';
import styles from './recovery.module.css';

export function RecoveryPanel({ error, retry }: {
  error: unknown;
  retry: () => void;
}) {
  const [resetFailed, setResetFailed] = useState(false);
  const reference =
    error instanceof Error && 'digest' in error && typeof error.digest === 'string'
      ? error.digest
      : null;

  function reset() {
    if (resetLocalData()) {
      window.location.reload();
    } else {
      setResetFailed(true);
    }
  }

  return (
    <main className={styles.page} aria-labelledby="recovery-title">
      <section className={styles.panel}>
        <h1 id="recovery-title">NecFlow couldn’t load this page</h1>
        <p>
          Try loading the page again. Reset clears this browser’s saved theme, sidebar preference, watchlist, and price rule.
        </p>
        <div className={styles.actions}>
          <button type="button" onClick={retry}>Try again</button>
          <button type="button" onClick={reset}>Reset local data</button>
        </div>
        {resetFailed && (
          <p role="status">
            This browser blocked access to local data. Try loading the page again.
          </p>
        )}
        {reference && <p>Reference {reference}</p>}
      </section>
    </main>
  );
}
