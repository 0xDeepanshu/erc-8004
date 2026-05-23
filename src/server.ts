import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { requireEnv } from "./config.js";
import { getWalletBalance, getCircleClient, waitForTransaction } from "./circle-client.js";
import { privateKeyToAccount } from "viem/accounts";
import {
  registerSession, setSessionSigner,
  signIntent, executeIntent,
  type AgentIntent,
} from "./executor.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const walletId = requireEnv("AGENT_WALLET_ID");
const walletAddress = requireEnv("AGENT_WALLET_ADDRESS");
const sessionPk = requireEnv("AGENT_SESSION_PRIVATE_KEY");
const sessionSigner = privateKeyToAccount(sessionPk as `0x${string}`);

setSessionSigner(sessionSigner);
registerSession(sessionSigner.address, Number.MAX_SAFE_INTEGER);

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));

app.get("/api/agent", (_req, res) => {
  res.json({
    walletId,
    walletAddress,
    sessionKeyAddress: sessionSigner.address,
    contractAddress: process.env.CONTRACT_ADDRESS || "",
    agentId: process.env.AGENT_ID || "(not set)",
  });
});

app.get("/api/balance", async (_req, res) => {
  try {
    const balances = await getWalletBalance(walletId);
    res.json({ balances });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/mint", async (req, res) => {
  try {
    const { to, amount } = req.body;
    if (!to) return res.status(400).json({ error: "Missing 'to' address" });
    if (!amount) return res.status(400).json({ error: "Missing 'amount'" });

    const contractAddress = requireEnv("CONTRACT_ADDRESS");

    const intent: AgentIntent = {
      nonce: Date.now(),
      to: contractAddress,
      abiFunctionSignature: "mintTo(address,uint256)",
      abiParameters: [to, String(amount)],
    };

    const signed = await signIntent(intent);
    const txHash = await executeIntent(signed);

    res.json({
      success: true,
      txHash,
      explorerUrl: `https://testnet.arcscan.app/tx/${txHash}`,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/pay", async (req, res) => {
  try {
    const { to, amount } = req.body;
    if (!to) return res.status(400).json({ error: "Missing 'to' address" });
    if (!amount) return res.status(400).json({ error: "Missing 'amount'" });

    const client = getCircleClient();
    const tx = await client.createTransaction({
      walletAddress,
      blockchain: "ARC-TESTNET" as const,
      destinationAddress: to,
      amount: [String(amount)],
      tokenAddress: "",
      fee: { type: "level", config: { feeLevel: "MEDIUM" } },
    });

    const txId = tx.data?.id!;
    const txHash = await waitForTransaction(txId, "sending USDC");

    res.json({
      success: true,
      txHash,
      explorerUrl: `https://testnet.arcscan.app/tx/${txHash}`,
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

const PORT = parseInt(process.env.PORT || "3333", 10);
app.listen(PORT, () => {
  console.log(`\n  Agent Dashboard: http://localhost:${PORT}\n`);
});
