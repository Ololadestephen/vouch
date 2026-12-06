import Link from "next/link";

export default function NotFound() {
  return (
    <main>
      <section className="card">
        <p className="micro">404 / Not found</p>
        <h1>Page not found</h1>
        <p className="muted">That page does not exist.</p>
        <p>
          <Link href="/" className="chip">
            Overview
          </Link>{" "}
          <Link href="/docs" className="chip">
            Docs
          </Link>
        </p>
      </section>
    </main>
  );
}
