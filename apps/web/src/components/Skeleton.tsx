export function Sk({ height = 16, width }: { height?: number; width?: number | string }) {
  return <span className="sk" style={{ height, width }} aria-hidden="true" />;
}

export function SkRow({ count, height = 16 }: { count: number; height?: number }) {
  return (
    <div className="sk-row" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <Sk key={`cell-${index}`} height={height} />
      ))}
    </div>
  );
}

export function SkPanel({ rows = 4, title = true }: { rows?: number; title?: boolean }) {
  return (
    <section className="card" aria-busy="true">
      {title ? <Sk height={20} width="30%" /> : null}
      {Array.from({ length: rows }, (_, index) => (
        <SkRow key={`row-${index}`} count={4} />
      ))}
    </section>
  );
}
