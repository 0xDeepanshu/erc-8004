import { initiateDeveloperControlledWalletsClient } from "@circle-fin/developer-controlled-wallets";
import { requireEnv } from "./config.js";

let _client: ReturnType<typeof initiateDeveloperControlledWalletsClient> | null = null;

export function getCircleClient() {
  if (!_client) {
    _client = initiateDeveloperControlledWalletsClient({
      apiKey: requireEnv("CIRCLE_API_KEY"),
      entitySecret: requireEnv("CIRCLE_ENTITY_SECRET"),
    });
  }
  return _client;
}

async function waitForTransaction(txId: string, label: string): Promise<string> {
  const client = getCircleClient();
  process.stdout.write(`  ${label}`);
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const { data } = await client.getTransaction({ id: txId });
    const tx = data?.transaction;
    if (tx?.state === "COMPLETE") {
      const hash = tx.txHash;
      if (!hash) throw new Error("Transaction complete but no txHash");
      console.log(` done  tx: ${hash}`);
      return hash;
    }
    if (tx?.state === "FAILED") {
      throw new Error(`${label} failed onchain`);
    }
    process.stdout.write(".");
  }
  throw new Error(`${label} timed out`);
}

export async function createAgentWallet(): Promise<{
  id: string;
  address: string;
}> {
  const client = getCircleClient();

  const walletSet = await client.createWalletSet({
    name: `Agent Wallet Set - ${Date.now()}`,
  });

  const wallets = await client.createWallets({
    blockchains: ["ARC-TESTNET"],
    count: 1,
    walletSetId: walletSet.data?.walletSet?.id ?? "",
    accountType: "SCA",
  });

  const wallet = wallets.data?.wallets?.[0];
  if (!wallet) throw new Error("Failed to create agent wallet");

  console.log(`  Wallet ID:  ${wallet.id}`);
  console.log(`  Address:    ${wallet.address}`);

  return { id: wallet.id, address: wallet.address! };
}

export async function sendFromWallet(params: {
  walletId: string;
  to: string;
  abiFunctionSignature: string;
  abiParameters: string[];
}): Promise<string> {
  const client = getCircleClient();

  const tx = await client.createContractExecutionTransaction({
    walletId: params.walletId,
    contractAddress: params.to,
    abiFunctionSignature: params.abiFunctionSignature,
    abiParameters: params.abiParameters,
    fee: { type: "level", config: { feeLevel: "MEDIUM" } },
  });

  const txId = tx.data?.id;
  if (!txId) throw new Error("Failed to create transaction");

  return waitForTransaction(txId, "tx");
}

export async function getWalletBalance(walletId: string) {
  const client = getCircleClient();
  const { data } = await client.getWalletTokenBalance({ id: walletId });
  return data?.tokenBalances ?? [];
}

export { waitForTransaction };
