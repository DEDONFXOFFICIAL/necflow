import { Suspense, type ReactNode } from 'react';
import { WorkspaceRoute } from '../../components/workspace';

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense>
      <WorkspaceRoute>{children}</WorkspaceRoute>
    </Suspense>
  );
}
