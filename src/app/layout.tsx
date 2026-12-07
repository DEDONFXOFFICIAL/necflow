import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { Suspense, type ReactNode } from 'react';
import { WorkspaceStage } from '../components/workspace-stage';
import { getThemeRestoreScript } from '../lib/local-data';
import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import './tokens.css';
import './globals.css';
import './migration.css';
import './intelligence.css';
import './platform.css';
import './ledger.css';
import './ledger-story.css';

const dmMono = localFont({
  src: '../../node_modules/@fontsource/dm-mono/files/dm-mono-latin-400-normal.woff2',
  variable: '--font-dm-mono',
  weight: '400',
  display: 'swap',
  adjustFontFallback: false,
});

const dmMonoDigits = localFont({
  src: '../../node_modules/@fontsource/dm-mono/files/dm-mono-latin-400-normal.woff2',
  variable: '--font-dm-mono-digits',
  weight: '400',
  display: 'swap',
  adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'U+0030-0039' }],
});

const newsreader = localFont({
  src: '../../node_modules/@fontsource-variable/newsreader/files/newsreader-latin-wght-normal.woff2',
  variable: '--font-newsreader',
  weight: '200 800',
  display: 'swap',
  preload: false,
  adjustFontFallback: 'Times New Roman',
});

export const metadata: Metadata = {
  title: 'NecFlow · Capital migration intelligence',
  description:
    'Trace modeled Solana token flows and compare them with observed market activity.',
  icons: { icon: '/necflow-icon.png' },
};

const restoreTheme = getThemeRestoreScript();

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${dmMono.variable} ${dmMonoDigits.variable} ${newsreader.variable}`}
      suppressHydrationWarning
    >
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
