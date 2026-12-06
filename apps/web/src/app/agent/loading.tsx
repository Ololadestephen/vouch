import { Sk, SkPanel } from "../../components/Skeleton";

export default function Loading() {
  return (
    <main aria-busy="true">
      <Sk height={72} width="30%" />
      <SkPanel rows={5} />
      <SkPanel rows={3} />
    </main>
  );
}
