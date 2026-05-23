import {
  createPublicClient, http, keccak256, toBytes,
  type SignableMessage, type Hex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { arcTestnet, requireEnv } from "./config.js";
import { sendFromWallet } from "./circle-client.js";

const publicClient = createPublicClient({
  chain: arcTestnet,
  transport: http(),
});

export type AgentIntent = {
  nonce: number;
  to: string;
  abiFunctionSignature: string;
  abiParameters: string[];
};

export type SignedIntent = AgentIntent & {
  sessionKeyAddress: `0x${string}`;
  signature: `0x${string}`;
};

type Signer = { address: `0x${string}`; signMessage: (params: { message: SignableMessage }) => Promise<Hex> };

let sessionSignerOverride: Signer | null = null;

export function setSessionSigner(signer: Signer) {
  sessionSignerOverride = signer;
}

function getSessionSigner(): Signer {
  if (sessionSignerOverride) return sessionSignerOverride;
  const pk = requireEnv("AGENT_SESSION_PRIVATE_KEY");
  return privateKeyToAccount(pk as `0x${string}`);
}

function hashIntent(intent: AgentIntent): `0x${string}` {
  const msg = `${intent.nonce}:${intent.to}:${intent.abiFunctionSignature}:${intent.abiParameters.join(",")}`;
  return keccak256(toBytes(msg));
}

const PERMISSIONS = new Map<string, { maxNonce: number }>();
const usedNonces = new Set<number>();

export function registerSession(sessionKey: `0x${string}`, maxNonce: number) {
  PERMISSIONS.set(sessionKey.toLowerCase(), { maxNonce });
}

export function isSessionRegistered(sessionKey: `0x${string}`): boolean {
  return PERMISSIONS.has(sessionKey.toLowerCase());
}

export async function signIntent(intent: AgentIntent): Promise<SignedIntent> {
  const signer = getSessionSigner();
  const hash = hashIntent(intent);
  const signature = await signer.signMessage({ message: { raw: hash } });
  return { ...intent, sessionKeyAddress: signer.address, signature };
}

export async function executeIntent(signed: SignedIntent): Promise<string> {
  const perm = PERMISSIONS.get(signed.sessionKeyAddress.toLowerCase());
  if (!perm) throw new Error("Session key not registered");

  if (usedNonces.has(signed.nonce)) throw new Error(`Nonce ${signed.nonce} already used`);
  if (signed.nonce > perm.maxNonce) throw new Error("Nonce exceeds max allowed");

  const hash = hashIntent(signed);
  const valid = await publicClient.verifyMessage({
    address: signed.sessionKeyAddress,
    message: { raw: hash },
    signature: signed.signature,
  });
  if (!valid) throw new Error("Invalid session key signature");

  usedNonces.add(signed.nonce);

  const walletId = requireEnv("AGENT_WALLET_ID");

  return sendFromWallet({
    walletId,
    to: signed.to,
    abiFunctionSignature: signed.abiFunctionSignature,
    abiParameters: signed.abiParameters,
  });
}
