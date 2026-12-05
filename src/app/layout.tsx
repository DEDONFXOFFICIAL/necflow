import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import './globals.css';
import './migration.css';
import './intelligence.css';
import './platform.css';

export const metadata: Metadata = {
  title: 'NecFlow · Capital Migration Intelligence',
  description:
    'Follow what happens after a token is sold. A capital migration intelligence workspace for Solana.',
  icons: { icon: '/necflow-icon.png' },
};

const restoreTheme = `try{if(localStorage.getItem('necflow-theme')==='light'){document.documentElement.dataset.theme='light'}}catch{}`;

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
