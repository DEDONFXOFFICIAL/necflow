import { notFound, redirect } from 'next/navigation';
import { isTokenRef, pickFeaturedToken, sections, workspaceUrl, type Section } from '../../../lib/market-types';

export default async function WorkspacePage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { section } = await params;
  if (!sections.includes(section as Section)) notFound();
  const { token } = await searchParams;
  if (typeof token === 'string' && !isTokenRef(token)) notFound();
  // No token chosen: open on a different well-known token each visit.
  if (token === undefined) redirect(workspaceUrl(section as Section, pickFeaturedToken()));
  return null;
}
