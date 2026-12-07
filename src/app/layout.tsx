import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
import { WorkspaceStage } from '../components/workspace-stage';
import { getThemeRestoreScript } from '../lib/local-data';
import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import '@fontsource/dm-mono/latin-400.css';
import '@fontsource-variable/newsreader';
import './globals.css';
import './migration.css';
import './intelligence.css';
import './platform.css';
import './ledger.css';

export const metadata: Metadata = {
  title: 'NecFlow · Capital Migration Intelligence',
  description:
    'Follow what happens after a token is sold. A capital migration intelligence workspace for Solana.',
  icons: { icon: '/necflow-icon.png' },
};

const restoreTheme = getThemeRestoreScript();

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: restoreTheme }} />
      </head>
      <body>
        <Suspense><WorkspaceStage /></Suspense>
        {children}
      </body>
    </html>
  );
}
