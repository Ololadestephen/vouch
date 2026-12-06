import { Sk, SkPanel } from "../../components/Skeleton";

export default function Loading() {
  return (
    <main aria-busy="true">
      <Sk height={20} width="20%" />
      <SkPanel rows={4} />
      <SkPanel rows={6} />
    </main>
  );
}
