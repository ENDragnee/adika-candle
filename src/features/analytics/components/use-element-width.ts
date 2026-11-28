"use client";

import { useEffect, useRef, useState } from "react";

// Width of an element, kept current with a ResizeObserver — for layouts
// that need real pixels (the treemap's squarified tiles depend on the
// box's aspect ratio). `fallback` until the first measurement.
export function useElementWidth<T extends HTMLElement>(fallback = 600) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    setWidth(element.clientWidth || fallback);
    const observer = new ResizeObserver(([entry]) => {
      setWidth(entry.contentRect.width || fallback);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [fallback]);

  return { ref, width };
}
