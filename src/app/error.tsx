'use client';

import { RecoveryPanel } from './recovery-panel';

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  return <RecoveryPanel error={error} retry={retry} />;
}
