import { Sk, SkPanel, SkRow } from "../../../components/Skeleton";

export default function Loading() {
  return (
    <main aria-busy="true">
      <Sk height={13} width="12%" />
      <div style={{ marginTop: 16 }}>
        <Sk height={72} width="35%" />
      </div>
      <section className="card">
        <SkRow count={5} height={48} />
      </section>
      <SkPanel rows={5} />
    </main>
  );
}
