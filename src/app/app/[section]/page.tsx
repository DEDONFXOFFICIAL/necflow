import { notFound } from 'next/navigation';
import { Workspace } from '../../../components/workspace';
import {
  defaultToken,
  isTokenRef,
  sections,
  type Section,
} from '../../../lib/market-types';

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
  return (
    <Workspace
      section={section as Section}
      tokenRef={typeof token === 'string' ? token : defaultToken}
    />
  );
}
