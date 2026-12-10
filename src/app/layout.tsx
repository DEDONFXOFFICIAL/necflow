import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { getThemeRestoreScript } from '../lib/local-data';
import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import './globals.css';
import './migration.css';
import './intelligence.css';
import '../agent/agent.css';
import './platform.css';

export const metadata: Metadata = {
  title: 'NecFlow · Community Migration Intelligence',
  description:
    'When a token dies, where does its community go next? Follow sellers to the next Solana token they buy.',
  icons: { icon: '/necflow-icon.png' },
};

const restoreTheme = getThemeRestoreScript();

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: restoreTheme }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
