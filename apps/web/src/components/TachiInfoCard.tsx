import type { TachiBooks } from "../lib/tachi-types";

export function TachiInfoCard({ tachi, variant }: { tachi: TachiBooks; variant: "docs" | "agent" }) {
  const link = (address: string | null) => (address ? <a href={`${tachi.explorerBase}/address/${address}`}>{address}</a> : "n/a");
  return (
    <section className="card">
      <h2>{variant === "docs" ? "Tachi (Bitcoin Signet)" : "Tachi Signet"}</h2>
      <dl className="proof">
        <dt>VouchBilling</dt>
        <dd className="mono">{link(tachi.billingAddress)}</dd>
        <dt>VouchTestUSD (tUSDC)</dt>
        <dd className="mono">{link(tachi.tokenAddress)}</dd>
      </dl>
      {variant === "docs" ? (
        <>
          <p className="muted">
            Buy on Signet with test tokens: call <code>setDailyCap</code> and <code>approve</code> once, then for each request take the challenge from the
            402, call <code>payForCall(challengeId, amount, receiptHash)</code> on VouchBilling, and retry with the headers{" "}
            <code>X-Tachi-Payment-Tx</code> and <code>X-Tachi-Challenge-Id</code>.
          </p>
          <pre className="mono">{`GET /v1/risk?asset=BTC\nGET /v1/price?pair=BTC-USD&chain=tachi`}</pre>
          <p className="muted">The Signet charges are test tokens and never count in Vouch&apos;s Hedera books.</p>
        </>
      ) : (
        <p className="muted">
          Each buyer sets its own daily cap in VouchBilling. Once a day&apos;s cap is used up the contract rejects further payments with{" "}
          <code>DailyCapExceeded</code>, and the cap resets the next day.
        </p>
      )}
    </section>
  );
}
