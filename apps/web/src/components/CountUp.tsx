"use client";

import { useEffect, useState } from "react";
import { COUNT_UP_MS, type CountKind, countUpFrame, formatCount } from "../lib/countup";

export function CountUp({ value, kind }: { value: number; kind: CountKind }) {
  const [text, setText] = useState(() => formatCount(kind, value));

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setText(formatCount(kind, value));
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / COUNT_UP_MS);
      setText(countUpFrame(kind, value, progress));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [kind, value]);

  return <>{text}</>;
}
