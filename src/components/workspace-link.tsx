'use client';

import Link from 'next/link';
import type { ComponentProps } from 'react';
import { workspaceUrl, type Section } from '../lib/market-types';

export function scrollToWorkspaceStart() {
  window.scrollTo({ top: 0, behavior: 'instant' });
}

export function WorkspaceLink({
  view,
  token,
  ...props
}: Omit<ComponentProps<typeof Link>, 'href' | 'scroll' | 'onNavigate'> & {
  view: Section;
  token: string;
}) {
  return (
    <Link
      {...props}
      href={workspaceUrl(view, token)}
      scroll={false}
      onNavigate={scrollToWorkspaceStart}
    />
  );
}
