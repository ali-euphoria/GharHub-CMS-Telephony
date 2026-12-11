"use client";

import { useEffect, useState } from "react";

/** Re-renders every `ms` while `active` is true. */
export function useNow(active = true, ms = 1000): number {
  // Starts at 0 so nothing time-dependent runs during prerender; the first tick fills it in.
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!active) return;
    const first = window.setTimeout(() => setNow(Date.now()), 0);
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [active, ms]);
  return now;
}
