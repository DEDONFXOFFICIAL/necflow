import { redirect } from 'next/navigation';
import { defaultToken, workspaceUrl } from '../../lib/market-types';

export default function AppEntry() {
  redirect(workspaceUrl('migration-timeline', defaultToken));
}
