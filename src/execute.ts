import { arcTestnet, requireEnv } from "./config.js";
import { getWalletBalance, getCircleClient, waitForTransaction } from "./circle-client.js";
import { registerSession, signIntent, executeIntent, type AgentIntent } from "./executor.js";
import { privateKeyToAccount } from "viem/accounts";

async function main() {
  const action = process.argv[2] || "whoami";

  const walletId = requireEnv("AGENT_WALLET_ID");
  const walletAddress = requireEnv("AGENT_WALLET_ADDRESS");
  const sessionPk = requireEnv("AGENT_SESSION_PRIVATE_KEY");
  const sessionSigner = privateKeyToAccount(sessionPk as `0x${string}`);
  let nonceCounter = 0;
  registerSession(sessionSigner.address, Number.MAX_SAFE_INTEGER);

  if (action === "whoami") {
    console.log(`\n  Agent Wallet: ${walletAddress} (${walletId})`);
    console.log(`  Session Key:  ${sessionSigner.address}`);
    const agentId = process.env.AGENT_ID || "(not registered)";
    console.log(`  ERC-8004 ID:  ${agentId}`);
    return;
  }

  if (action === "balance") {
    const balances = await getWalletBalance(walletId);
    for (const b of balances) {
      console.log(`  ${b.token?.name}: ${b.amount} ${b.token?.symbol}`);
    }
    return;
  }

  if (action === "mint") {
    const to = process.argv[3] || sessionSigner.address;
    const amount = process.argv[4] || "1000";
    const contractAddress = requireEnv("CONTRACT_ADDRESS");

    const intent: AgentIntent = {
      nonce: ++nonceCounter,
      to: contractAddress,
      abiFunctionSignature: "mintTo(address,uint256)",
      abiParameters: [to, amount],
    };

    const signed = await signIntent(intent);
    const txHash = await executeIntent(signed);
    console.log(`\n  Minted ${amount} tokens to ${to}`);
    console.log(`  Tx: ${arcTestnet.blockExplorers.default.url}/tx/${txHash}`);
    return;
  }

  if (action === "pay") {
    const to = process.argv[3] || "";
    const amount = process.argv[4] || "1";
    if (!to) {
      console.error("Usage: npm run execute -- pay <address> <amount>");
      process.exit(1);
    }

    const client = getCircleClient();
    const tx = await client.createTransaction({
      walletAddress,
      blockchain: "ARC-TESTNET" as const,
      destinationAddress: to,
      amount: [amount],
      tokenAddress: "",
      fee: { type: "level", config: { feeLevel: "MEDIUM" } },
    });
    const txId = tx.data?.id!;
    const txHash = await waitForTransaction(txId, "sending USDC");
    console.log(`\n  Sent ${amount} USDC to ${to}`);
    console.log(`  Tx: ${arcTestnet.blockExplorers.default.url}/tx/${txHash}`);
    return;
  }

  console.error(`Unknown action: ${action}`);
  console.error("Available: whoami, balance, mint <to> <amount>, pay <to> <amount>");
  process.exit(1);
}

main().catch((err) => {
  console.error("\nError:", err.message ?? err);
  process.exit(1);
});
