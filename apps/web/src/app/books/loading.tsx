import { Sk, SkPanel, SkRow } from "../../components/Skeleton";

export default function Loading() {
  return (
    <main aria-busy="true">
      <Sk height={20} width="20%" />
      <section className="card">
        <Sk height={72} width="35%" />
        <div style={{ marginTop: 24 }}>
          <Sk height={320} />
        </div>
      </section>
      <SkPanel rows={8} />
      <SkRow count={4} height={64} />
    </main>
  );
}
