'use client';

import { useEffect, useRef, type ReactNode } from 'react';

export function LandingMain({ children }: { children: ReactNode }) {
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!main.current || typeof IntersectionObserver !== 'function') return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.setAttribute('data-landing-reveal', 'entered');
        observer.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px -12% 0px' });
    main.current.querySelectorAll('[data-landing-reveal=""]').forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  return <main className="frame" ref={main}>{children}</main>;
}
