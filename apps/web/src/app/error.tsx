"use client";

import Link from "next/link";

export default function ErrorBoundary({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main>
      <h1>Something went wrong</h1>
      <p className="muted">The page could not be rendered. The agent may be unreachable.</p>
      <p>
        <button type="button" className="verify-button" onClick={reset}>
          Try again
        </button>{" "}
        <Link href="/">Back to Overview</Link>
      </p>
    </main>
  );
}
