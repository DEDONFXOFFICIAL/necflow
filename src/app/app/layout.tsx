import { Suspense, type ReactNode } from 'react';
import { WorkspaceShellSkeleton } from '../../components/workbench-loading';
import { WorkspaceRoute } from '../../components/workspace';

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<WorkspaceShellSkeleton />}>
      <WorkspaceRoute>{children}</WorkspaceRoute>
    </Suspense>
  );
}
