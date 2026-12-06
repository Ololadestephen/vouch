import { Sk, SkPanel, SkRow } from "../components/Skeleton";

export default function Loading() {
  return (
    <main aria-busy="true">
      <section className="card">
        <Sk height={13} width="20%" />
        <div style={{ marginTop: 16 }}>
          <Sk height={72} width="40%" />
        </div>
        <div style={{ marginTop: 24 }}>
          <Sk height={96} />
        </div>
      </section>
      <SkRow count={4} height={64} />
      <SkPanel rows={6} />
    </main>
  );
}
