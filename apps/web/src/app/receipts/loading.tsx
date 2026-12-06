import { Sk, SkPanel } from "../../components/Skeleton";

export default function Loading() {
  return (
    <main aria-busy="true">
      <Sk height={20} width="20%" />
      <SkPanel rows={2} title={false} />
      <SkPanel rows={10} />
    </main>
  );
}
