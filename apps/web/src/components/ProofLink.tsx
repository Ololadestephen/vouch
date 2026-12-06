import Link from "next/link";

export function ProofLink({ href, children, internal }: { href: string; children: React.ReactNode; internal?: boolean }) {
  return internal ? (
    <Link href={href} className="proof-chip">
      {children}
    </Link>
  ) : (
    <a href={href} className="proof-chip">
      {children}
    </a>
  );
}
