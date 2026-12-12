import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SwapToast } from '../components/swap-toast';
import { getThemeRestoreScript } from '../lib/local-data';
import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import './globals.css';
import './migration.css';
import './intelligence.css';
import '../agent/agent.css';
import './platform.css';
import './landing.css';

export const metadata: Metadata = {
  metadataBase: new URL('https://www.necflow.xyz'),
  title: 'NecFlow · Community Migration Intelligence',
  description:
    'When a token dies, where does its community go next? Follow the community to the next Solana token it buys.',
  icons: { icon: '/necflow-icon.png' },
};

const restoreTheme = getThemeRestoreScript();

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: restoreTheme }} />
      </head>
      <body>{children}<SwapToast /></body>
    </html>
  );
}
