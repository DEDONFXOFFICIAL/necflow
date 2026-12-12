import { redirect } from 'next/navigation';
import { workspaceUrl } from '../../lib/market-types';

// The section page picks the token, so each visit opens on a different one.
export default function AppEntry() {
  redirect(workspaceUrl('migration-timeline'));
}
