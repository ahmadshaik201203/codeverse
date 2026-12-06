'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';

/**
 * Mounts the smooth-scroll layer off the critical path.
 *
 * The layer is GSAP + ScrollTrigger + Lenis: roughly 50 kB of script that no
 * first paint needs. Importing it statically from the root layout made every
 * route — including the sign-in form — download, parse and execute it before
 * the page could be considered loaded. Loading it during the browser's first
 * idle period keeps the animation identical while letting the document paint
 * and hydrate first.
 *
 * `ssr: false` is required: Lenis and ScrollTrigger touch `window` on import.
 */
const SmoothScroll = dynamic(() => import('./SmoothScroll'), { ssr: false });

export default function SmoothScrollMount() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // Safari < 15.4 and some embedded browsers lack requestIdleCallback.
    const schedule = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 200));
    const handle = schedule(() => setReady(true));
    return () => {
      if (window.cancelIdleCallback && typeof handle === 'number') {
        window.cancelIdleCallback(handle);
      } else if (typeof handle === 'number') {
        window.clearTimeout(handle);
      }
    };
  }, []);

  return ready ? <SmoothScroll /> : null;
}
