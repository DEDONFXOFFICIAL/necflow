'use client';

import Link from 'next/link';
import { ArrowUpRight, Moon, Sun } from 'lucide-react';

export function Wordmark() {
  return (
    <Link className="wordmark" href="/" aria-label="NecFlow home">
      <img
        className="wordmark-dark"
        src="/necflow-wordmark.webp"
        width={560}
        height={129}
        alt=""
      />
      <img
        className="wordmark-light"
        src="/necflow-wordmark-light.webp"
        width={560}
        height={129}
        alt=""
      />
    </Link>
  );
}

export function ThemeToggle() {
  function toggle() {
    const theme =
      document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('necflow-theme', theme);
    } catch {
      /* The current theme remains available. */
    }
  }
  return (
    <button type="button" className="icon-button theme-toggle" onClick={toggle}>
      <Sun className="sun" size={18} aria-hidden="true" />
      <Moon className="moon" size={17} aria-hidden="true" />
      <span className="sr-only to-light">Switch to light mode</span>
      <span className="sr-only to-dark">Switch to dark mode</span>
    </button>
  );
}

export function Attribution({ showSource = true }: { showSource?: boolean }) {
  return (
    <footer className="product-footer">
      <a href="https://www.coingecko.com/" target="_blank" rel="noreferrer">
        Market data by CoinGecko <ArrowUpRight size={13} />
      </a>
      {showSource && (
        <a
          href="https://github.com/DEDONFXOFFICIAL/necflow"
          target="_blank"
          rel="noreferrer"
        >
          Open source on GitHub <ArrowUpRight size={13} />
        </a>
      )}
    </footer>
  );
}
