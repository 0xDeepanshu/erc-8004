# AI Agent with On-Chain Identity & Autonomous Wallet

## Overview

Three-layer architecture for an AI agent on **Arc Testnet**:

1. **ERC-8004 Identity** — Agent registered as an NFT on-chain (identity, reputation, validation)
2. **Circle SCA Wallet** — Execution wallet with USDC balance, gas sponsored by Circle Gas Station
3. **Agent Service** — Node.js backend with session key signing + Circle API for tx submission

---

## Contract Addresses (Arc Testnet)

| Contract | Address |
|---|---|
| Identity Registry | `0x8004A818BFB912233c491871b3d84c89A494BD9e` |
| Reputation Registry | `0x8004B663056A597Dffe9eCcC1965A193B7388713` |
| Validation Registry | `0x8004Cb1BF31DAf7788923b405b754f57acEB4272` |
| ERC-20 Token (MyToken) | `0x5aa412f8550035f00486e9798ba89c9a3942863f` |

**Chain Config:** ID `5042002`, RPC `https://rpc.testnet.arc.network`, Explorer `https://testnet.arcscan.app`, Native currency is USDC (6 decimals).

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Agent Service                         │
│  ┌──────────────┐   signs    ┌──────────────────┐       │
│  │ Session Key  │ ────────→  │  Intent (nonce,  │       │
│  │ (ECDSA EOA)  │            │  to, data, sig)  │       │
│  └──────────────┘            └────────┬─────────┘       │
│       ▲                              │                  │
│       │ validates                     │ submits via      │
│       │ permissions                   │ Circle API       │
│       │ + nonce check                 ▼                  │
│  ┌────┴─────────────┐   ┌──────────────────────┐        │
│  │  Permission Map  │   │  Circle Client        │        │
│  │  (in-memory)     │   │  (createContractExec) │        │
│  └──────────────────┘   └──────────┬───────────┘        │
└────────────────────────────────────┼────────────────────┘
                                     │
          ┌──────────────────────────▼──────────────────┐
          │              Circle Infrastructure            │
          │  ┌──────────────┐  ┌──────────────────────┐  │
          │  │ Gas Station  │  │ SCA Wallet (Agent)    │  │
          │  │ (sponsors)   │  │ 0x73ea32... (20 USDC) │  │
          │  └──────────────┘  └──────────┬───────────┘  │
          └────────────────────────────────┼──────────────┘
                                           │
          ┌────────────────────────────────▼──────────┐
          │            Arc Testnet (Chain 5042002)      │
          │  ┌──────────────────────────────────────┐  │
          │  │ ERC-8004 Identity #20006 (NFT owned  │  │
          │  │ by 0x4d6bd... → linked to agent)     │  │
          │  └──────────────────────────────────────┘  │
          └─────────────────────────────────────────────┘
```

---

## Setup Steps

### 1. Circle Account
- Get API key + entity secret from Circle Developer Console
- Format: `TEST_API_KEY:<key>:<suffix>` and `<hex_secret>`

### 2. Environment Variables (`.env`)
```env
CIRCLE_API_KEY=TEST_API_KEY:...
CIRCLE_ENTITY_SECRET=...
WALLET_ID=<dev_wallet_id>
WALLET_ADDRESS=0x...
CONTRACT_ADDRESS=0x5aa412f8550035f00486e9798ba89c9a3942863f
AGENT_WALLET_ID=<created_by_setup>
AGENT_WALLET_ADDRESS=0x...
AGENT_SESSION_PRIVATE_KEY=0x...
```

### 3. Run Setup (generates wallet + session key)
```bash
npm run start
# Creates Circle SCA wallet + ECDSA session key
# Prints 3 values to add to .env
```

### 4. Fund Agent Wallet
Send USDC to `AGENT_WALLET_ADDRESS` from any wallet.

### 5. Use CLI or Server
```bash
# CLI
npm run execute -- balance
npm run execute -- mint <address> <amount>
npm run execute -- pay <address> <amount>

# Web UI
npm run server
# → http://localhost:3333
```

---

## Code Structure

```
agent-service/
├── src/
│   ├── config.ts          # Arc chain definition, requireEnv helper
│   ├── circle-client.ts   # Circle SDK wrapper (createWallet, executeTx, balances)
│   ├── executor.ts        # Session key signing + validation + execution
│   ├── execute.ts         # CLI entry point (balance/mint/pay/whoami)
│   ├── server.ts          # Express HTTP server with API + static UI
│   ├── index.ts           # One-time setup: create wallet + session key
├── public/
│   └── index.html         # Dashboard UI (Tailwind via CDN)
├── package.json
├── tsconfig.json
└── LLM.md
```

---

## Key Implementation Details

### Session Key Flow (`executor.ts`)

```
signIntent(intent) → signs hash with ECDSA → returns SignedIntent
executeIntent(signed) → validates sig + nonce + permissions → calls Circle API
```

- **Intent hash**: `keccak256("${nonce}:${to}:${funcSig}:${params}")`
- **Permission check**: session key must be `registerSession()`'d with a maxNonce
- **Replay protection**: each nonce used once (`usedNonces` Set)
- **Signature verification**: `publicClient.verifyMessage()` with viem

### Circle API Integration (`circle-client.ts`)

```typescript
// Create wallet
client.createWallet({ blockchains: ["ARC-TESTNET"], accountType: "SCA" })

// Execute contract call
client.createContractExecutionTransaction({
  walletId, contractAddress, abiFunctionSignature, abiParameters, fee
})

// Native transfer (USDC)
client.createTransaction({
  walletAddress, blockchain: "ARC-TESTNET",
  destinationAddress, amount, tokenAddress: "", fee
})

// Query balance
client.getWalletTokenBalance({ id: walletId })

// Check tx status
client.getTransaction({ id: txId }) → state: "COMPLETE" | "FAILED"
```

### Arc Testnet Chain Config (`config.ts`)

```typescript
export const arcTestnet = defineChain({
  id: 5042002,
  name: "Arc Testnet",
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 6 },
  rpcUrls: { default: { http: ["https://rpc.testnet.arc.network"] } },
  blockExplorers: { default: { name: "ArcScan", url: "https://testnet.arcscan.app" } },
  testnet: true,
});
```

---

## How Gas Works

Circle **Gas Station** sponsors all transaction fees automatically. The agent's USDC balance is only used for on-chain **value transfers** (sending USDC to others), not for gas. To the agent, gas is invisible.

---

## ERC-8004 Integration

Agent identity was registered via Circle API calling the ERC-8004 contracts:

```typescript
// Register agent identity → mints ERC-721 NFT (token ID 20006)
IDENTITY_REGISTRY.register(metadataURI)

// Record reputation
REPUTATION_REGISTRY.giveFeedback(agentId, score, feedbackType, tag, ...)

// Request and respond to validation
VALIDATION_REGISTRY.validationRequest(validatorAddr, agentId, uri, hash)
VALIDATION_REGISTRY.validationResponse(requestHash, score, ...)
```

The agent wallet (`AGENT_WALLET_ADDRESS`) is the execution layer — it's what the agent controls and spends from. The ERC-8004 identity NFT in the owner's wallet is the proof of authenticity.

---

## Dependencies

```json
{
  "@circle-fin/developer-controlled-wallets": "^10.3.1",
  "viem": "^2.50.4",
  "express": "^4.x",
  "tsx": "^4.19.0",
  "typescript": "^6.x"
}
```
