# AI Agent with Its Own Wallet on Arc Testnet

## The Big Picture

Your AI agent has three parts that work together:

```
Your Wallet (0x4d6bd...)
   │
   ├── Owns → Agent Identity #20006 (ERC-721 NFT)
   │          Proves "this agent is real and registered"
   │
   └── Funds → Agent Wallet (0x73ea32...)
               The agent's own Circle account with 20 USDC
               Can spend money, mint tokens, pay people
               Gas is FREE (Circle pays it)
```

## What Everything Does

| Thing | What it is | Why it matters |
|---|---|---|
| **Agent #20006** | An NFT in your wallet that says "this is an AI agent" | Without this, nobody knows the wallet belongs to a verified agent |
| **Agent Wallet** | A Circle smart wallet the agent controls | The agent can hold and spend USDC, mint tokens, call contracts |
| **Session Key** | A secret key the agent uses to sign its intentions | Proves the agent really meant to do something (not a hacker) |
| **Agent Service** | The Node.js backend running on your server | Listens to the agent, validates its signatures, submits transactions |

## How Money Works

- **Agent gets paid**: Anyone sends USDC to `0x73ea32...`
- **Agent pays**: Calls `mintTo` (creates tokens) or `transfer` (sends USDC)
- **Gas (transaction fees)**: **Free** — Circle's Gas Station pays it, not the agent

So the agent's 20 USDC is pure spending power, none of it gets burned on fees.

## The Full Flow Step-by-Step

### Step 1: Agent is Born
You ran `register-agent.mts` which:
- Created two Circle wallets (owner + validator)
- Called the ERC-8004 contract to register agent #20006
- Assigned a reputation score of 95 and tag "verified_agent"
- Completed a KYC validation (score 100)
- Result: **Agent #20006 exists on-chain, owned by your wallet**

### Step 2: Agent Gets a Wallet
You ran `npm run start` in `agent-service/` which:
- Created a new Circle SCA wallet for the agent
- Generated a session key (like a password the agent uses to sign things)
- Result: **Agent has wallet `0x73ea32...` and a session key**

### Step 3: Agent Gets Funds
You sent USDC from your dev wallet to `0x73ea32...`
- Result: **Agent has 20 USDC to spend**

### Step 4: Agent Acts
When you run a command:
```
npm run execute -- mint 0x4d6bd... 1000
```

Here's what happens internally:
1. The session key signs the intent: "I want to call mintTo on contract X"
2. The backend checks: is this signature valid? Has this nonce been used? Is this session key allowed?
3. ✅ All good → backend calls Circle's API: "please execute this transaction"
4. Circle submits to Arc Testnet, pays the gas fee
5. ✅ Tokens are minted! Transaction visible on explorer

## Commands to Control the Agent

```bash
# Check what the agent owns
npm run execute -- balance

# Create new tokens (only works for your deployed ERC-20)
npm run execute -- mint 0x<address> <amount>

# Send USDC from agent to someone
npm run execute -- pay 0x<address> <amount>

# Web dashboard
npm run server    # → http://localhost:3333
```

## What You Built

A complete system where an AI agent:
- ✅ Has an on-chain identity (ERC-8004 NFT)
- ✅ Has its own wallet with real money (20 USDC)
- ✅ Can execute transactions autonomously
- ✅ Pays zero gas fees (Circle sponsors everything)
- ✅ Can be verified by anyone (identity is public on-chain)
- ✅ Has scoped permissions (session key limits what it can do)
