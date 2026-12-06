export function Disclosure({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="card disclosure">
      <summary>{title}</summary>
      <div className="disclosure-body">{children}</div>
    </details>
  );
}
