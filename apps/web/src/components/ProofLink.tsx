export function ProofLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} className="proof-chip">
      {children}
    </a>
  );
}
