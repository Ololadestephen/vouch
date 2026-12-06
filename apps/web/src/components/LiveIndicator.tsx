"use client";

import { useEffect, useState } from "react";
import { timeAgo } from "../lib/time-ago";

const REFRESH_MS = 30_000;

export function LiveIndicator({ sequence, url, lastAnswerAt }: { sequence: number; url: string; lastAnswerAt: string }) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), REFRESH_MS);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="live">
      <span className="live-dot" aria-hidden="true" />
      <span className="micro">Live</span>
      <a href={url} className="proof-chip">
        HCS #{sequence}
      </a>
      {now === null ? null : <span className="muted mono">{timeAgo(lastAnswerAt, now)}</span>}
    </div>
  );
}
