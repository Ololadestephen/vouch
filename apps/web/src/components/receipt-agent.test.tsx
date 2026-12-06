import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { identity, mainnetReceipt, priceReceipt, signalReceipt, tachi, books } from "../test-support/fixtures";
import { DirectoriesCard } from "./agent/DirectoriesCard";
import { HealthCard } from "./agent/HealthCard";
import { IdentityCard } from "./agent/IdentityCard";
import { MainnetCard } from "./agent/MainnetCard";
import { PolicyCard } from "./agent/PolicyCard";
import { chainSteps } from "./receipt/ChainSteps";
import { PriceSources } from "./receipt/PriceSources";
import { ProofBox } from "./receipt/ProofBox";
import { ProofChain } from "./receipt/ProofChain";
import { Headlines, VotesTable } from "./receipt/SignalPanels";
import { TachiInfoCard } from "./TachiInfoCard";
import type { Health } from "../lib/identity-types";

const render = (node: React.ReactElement) => renderToStaticMarkup(node);
const text = (steps: ReturnType<typeof chainSteps>) => steps.map((s) => `${s.label}:${renderToStaticMarkup(<>{s.body}</>)}`).join("|");

describe("chainSteps", () => {
  it("describes a price answer step by step", () => {
    const out = text(chainSteps(priceReceipt));
    expect(out).toContain("Sources:");
    expect(out).toContain("1 in quorum · 1 outlier · 1 failed");
    expect(out).toContain("Median:");
    expect(out).toContain("0.04835");
    expect(out).toContain("spread 0.207%");
    expect(out).toContain("tolerance 0.500%");
    expect(out).toContain("Signature:");
    expect(out).toContain("0x17a3be…e35a45");
    expect(out).toContain('href="https://hashscan.io/testnet/topic/0.0.11726423"');
    expect(out).toContain("0.0.11726423 #12");
  });

  it("describes a signal answer by feeds, majority and confidence", () => {
    const out = text(chainSteps(signalReceipt));
    expect(out).toContain("1 feed · 1 headline");
    expect(out).toContain("Majority:");
    expect(out).toContain("neutral 3/3");
    expect(out).toContain("72%");
    expect(out).toContain("not anchored");
  });
});

describe("ProofChain", () => {
  const input = {
    receiptId: "price-1", payloadJson: "{}", payloadHash: priceReceipt.payloadHash, signature: priceReceipt.signature,
    signerAddress: priceReceipt.signerAddress, hcs: { topicId: "0.0.11726423", sequenceNumber: 12, mirrorMessageUrl: "https://mirror.test/12" },
  };

  it("starts idle with five numbered steps and an unchecked verdict", () => {
    const out = render(<ProofChain input={input} steps={chainSteps(priceReceipt)} />);
    expect(out.match(/class="chain-step idle"/g)).toHaveLength(5);
    expect(out).toContain("Not checked yet");
    expect(out).toContain("Verify in browser");
    expect(out).toContain(">01<");
    expect(out).toContain(">05<");
    expect(out).not.toContain("VERIFIED");
    expect(out).not.toContain('class="checks"');
  });
});

describe("price sources and raw proof", () => {
  it("marks outliers and quorum rows and lists failed sources", () => {
    const out = render(<PriceSources sources={priceReceipt.sources} failed={priceReceipt.failedSources} />);
    expect(out).toContain("IN QUORUM");
    expect(out).toContain("OUTLIER");
    expect(out).toContain('class="outlier"');
    expect(out).toContain("0.078%");
    expect(out).toContain("3.400%");
    expect(out).toContain("Failed sources: saucerswap (timeout)");
    expect(out).not.toContain("Source hash");
  });

  it("keeps every proof link inside the closed raw proof disclosure", () => {
    const out = render(<ProofBox receipt={priceReceipt} />);
    expect(out).toContain("Raw proof");
    expect(out).toContain('href="https://hashscan.io/testnet/transaction/hcs12"');
    expect(out).toContain('href="https://mirror.test/messages/12"');
    expect(out).toContain('href="https://hashscan.io/testnet/transaction/pay"');
    expect(out).toContain('href="https://hashscan.io/testnet/account/0.0.11726409"');
    expect(out).toContain("0.005000 USDC");
    expect(out).toContain("Fetched at");
    expect(out).toContain("0xa5c1b7…03d74f");
  });

  it("uses mainnet HashScan links for mainnet receipts and states missing proof", () => {
    const main = render(<ProofBox receipt={mainnetReceipt} />);
    expect(main).toContain("https://hashscan.io/mainnet/account/0x17a3bed8ba42065714abd54634c8682b59e35a45");
    const bare = render(<ProofBox receipt={signalReceipt} />);
    expect(bare).toContain("not anchored");
    expect(bare).toContain("not paid yet");
  });
});

describe("signal panels", () => {
  it("shows the vote table with costs and probability fallbacks", () => {
    const out = render(<VotesTable receipt={signalReceipt} />);
    expect(out).toContain("3 of 3 agree on neutral; confidence from TypeSafe Jev probability.");
    expect(out).toContain("jev-1.14.0");
    expect(out).toContain("$0.000028");
    expect(out).toContain("0.72");
    expect(out).toContain("n/a");
    expect(out).toContain("675 / 41");
  });

  it("describes vote-ratio confidence and counts headlines in a closed disclosure", () => {
    expect(render(<VotesTable receipt={{ ...signalReceipt, confidenceSource: "ratio" }} />)).toContain("confidence from vote ratio");
    const out = render(<Headlines headlines={signalReceipt.headlines} feeds={signalReceipt.feeds} />);
    expect(out).toContain("Headlines (1)");
    expect(out).toContain('href="https://news.test/a"');
    expect(out).toContain("0xfeed0");
    expect(render(<Headlines headlines={[{ ...signalReceipt.headlines![0]!, publishedAt: null }]} feeds={[]} />)).toContain("n/a");
  });
});

describe("IdentityCard", () => {
  it("shows ENS chips, three numbered-by-list payment entries and raw records in a disclosure", () => {
    const out = render(<IdentityCard identity={identity} />);
    expect(out).toContain("vouch.eth");
    expect(out).toContain("RESOLVED");
    expect(out).toContain("ENSIP-25 VERIFIED");
    expect(out).toContain("EAC DELEGATED");
    expect(out).toContain("Hedera testnet (chain 296) · USDC 0.0.429274");
    expect(out).toContain("Hedera testnet (chain 296) · native HBAR");
    expect(out).toContain("Hedera mainnet (chain 295) · USDC 0.0.456858");
    expect(out).not.toContain("1. Hedera");
    expect(out).toContain("Hedera testnet account");
    expect(out).toContain("Raw ENS records");
    expect(out).toContain("agent-context");
    expect(out).toContain("#248");
    expect(out).toContain('href="https://hashscan.io/testnet/transaction/0x99"');
  });

  it("greys unresolved chips and handles a missing ENS name", () => {
    const off = { ...identity, ens: { ...identity.ens!, resolved: false, ensip25Verified: false, eacDelegatedToAgent: false } };
    expect(render(<IdentityCard identity={off} />)).toContain('class="chip off"');
    const none = render(<IdentityCard identity={{ ...identity, ens: null, erc8004: { ...identity.erc8004, agentId: null, hashScanTxUrl: null }, hcs14: { uaid: null, registryUrl: null } }} />);
    expect(none).toContain("No ENS name is configured.");
    expect(none).toContain("not registered");
    expect(none).not.toContain("Raw ENS records");
  });
});

describe("agent cards", () => {
  it("links the mainnet account, topics and books", () => {
    const out = render(<MainnetCard mainnet={identity.mainnet!} />);
    expect(out).toContain('href="https://hashscan.io/mainnet/account/0.0.10976861"');
    expect(out).toContain('href="https://hashscan.io/mainnet/topic/0.0.10976865"');
    expect(out).toContain("0.0.456858");
    expect(out).toContain("feePayer 0.0.10571514");
    expect(out).toContain("/v1/books?network=mainnet");
    expect(render(<MainnetCard mainnet={{ ...identity.mainnet!, hcsAnswersTopicId: null }} />)).toContain("n/a");
  });

  it("reports health and the unreachable case with a failure mark", () => {
    const health: Health = {
      status: "ok", milestone: "m", network: "hedera:testnet", supportedPairs: [], supportedSignalAssets: [], signalConfigured: { jev: true, nearai: false },
      currentBasePriceAtomic: "3000", paidInputsPaused: false, agentAccountId: "0.0.1", hcsAnswersTopicId: "0.0.11726423", hcsLedgerTopicId: null, ensName: null, erc8004AgentId: null, hcs14Uaid: null,
    };
    const ok = render(<HealthCard health={health} lastReceipt={undefined} />);
    expect(ok).toContain("OK");
    expect(ok).toContain("TypeSafe Jev: configured · NEAR AI: not configured");
    expect(ok).toContain("none yet");
    expect(ok).toContain('href="https://hashscan.io/testnet/topic/0.0.11726423"');
    expect(render(<HealthCard health={{ ...health, status: "degraded" }} lastReceipt={undefined} />)).toContain("✗ degraded");
    expect(render(<HealthCard health={null} lastReceipt={undefined} />)).toContain("✗ UNREACHABLE");
  });

  it("labels testnet entries and adds the mainnet directories", () => {
    const out = render(<DirectoriesCard directories={identity.directories} />);
    expect(out).toContain("Blocky402 Bazaar (testnet)");
    expect(out).toContain("Blocky402 Bazaar (mainnet)");
    expect(out).toContain("https://api.blocky402.com/discovery/resources");
    expect(out).toContain("Hashgraph Online (mainnet)");
    expect(out).toContain(encodeURIComponent("uaid:aid:7npMzDdyJFGzq4uh9bNGKzybSzc7SSEp6SgUZPcoMJSYAYhxRakpErLfBJfDsp1FaD;uid=vouch-mainnet;registry=hashgraph-online;proto=a2a;nativeId=vouch-mainnet"));
    expect(render(<DirectoriesCard directories={null} />)).toContain("The directory list is unavailable right now.");
  });

  it("keeps the pricing sentence visible and paid inputs closed", () => {
    const out = render(<PolicyCard books={books} />);
    expect(out).toContain("Current base price 0.003 USDC, disputed answers 50% off, paid inputs active.");
    expect(out).toContain("Paid inputs");
    expect(out).toContain("oracle7.lien.eth");
    expect(render(<PolicyCard books={null} />)).toContain("The live pricing rule is unavailable right now.");
  });

  it("documents Tachi differently for docs and agent", () => {
    expect(render(<TachiInfoCard tachi={tachi} variant="docs" />)).toContain("payForCall");
    const agent = render(<TachiInfoCard tachi={tachi} variant="agent" />);
    expect(agent).toContain("DailyCapExceeded");
    expect(agent).toContain('href="https://explorer.test/address/0xbilling"');
    expect(render(<TachiInfoCard tachi={{ ...tachi, billingAddress: null }} variant="agent" />)).toContain("n/a");
  });
});
