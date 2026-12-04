import Link from "next/link";

export default function NotFound() {
  return (
    <main>
      <h1>Page not found</h1>
      <p className="muted">That page does not exist.</p>
      <p>
        <Link href="/">Overview</Link> · <Link href="/docs">Docs</Link>
      </p>
    </main>
  );
}
