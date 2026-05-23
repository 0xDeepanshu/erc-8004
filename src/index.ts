import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { createAgentWallet, getWalletBalance } from "./circle-client.js";
import { registerSession, setSessionSigner } from "./executor.js";

async function main() {
  console.log("\n=== Agent Service: Setup ===\n");

  console.log("--- Step 1: Create agent execution wallet ---");
  const wallet = await createAgentWallet();

  console.log("\n--- Step 2: Generate session key ---");
  const sessionPk = generatePrivateKey();
  const sessionSigner = privateKeyToAccount(sessionPk);
  console.log(`  Session key address: ${sessionSigner.address}`);

  setSessionSigner(sessionSigner);
  registerSession(sessionSigner.address, 1000);

  console.log("\n--- Step 3: Check balance ---");
  const balances = await getWalletBalance(wallet.id);
  for (const b of balances) {
    console.log(`  ${b.token?.name}: ${b.amount} ${b.token?.symbol}`);
  }
  if (balances.length === 0) {
    console.log("  (no balances yet — wallet needs funding)");
  }

  console.log("\n--- Step 4: Agent address (receive USDC here) ---");
  console.log(`  ${wallet.address}`);

  console.log("\n=== Setup complete ===");
  console.log("Add these lines to your .env:\n");
  console.log(`AGENT_WALLET_ID=${wallet.id}`);
  console.log(`AGENT_WALLET_ADDRESS=${wallet.address}`);
  console.log(`AGENT_SESSION_PRIVATE_KEY=${sessionPk}`);
  console.log("\nThen run:");
  console.log("  npm run execute -- balance");
  console.log("  npm run execute -- mint <address> <amount>");
}

main().catch((err) => {
  console.error("\nError:", err.message ?? err);
  process.exit(1);
});
