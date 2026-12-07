'use client';

import './tokens.css';

import { RecoveryPanel } from './recovery-panel';

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0 }}>
        <title>NecFlow · Page unavailable</title>
        <RecoveryPanel error={error} retry={retry} />
      </body>
    </html>
  );
}
