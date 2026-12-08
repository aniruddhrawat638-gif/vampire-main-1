import crypto from "crypto";
import { cookies } from "next/headers";
import { Db } from "mongodb";
import { EncryptedVaultBlob } from "@/lib/crypto";
import { getDatabaseIfAvailable } from "@/lib/mongodb";
import {
  encryptRuntimeSecret,
  getConfiguredPortalSlug,
  getOrCreateSessionSecret,
  readRuntimeConfig,
  writeRuntimeConfig,
} from "@/lib/runtime-config";

export const ADMIN_SESSION_COOKIE = "vmp_op_session";
export const INTERNAL_ADMIN_ROUTE = "/vmp-terminal-9x4k";

export interface OperatorDoc {
  _id?: string;
  email: string;
  passwordHash: string;
  passwordSalt: string;
  tokenVersion: number;
  totpEnabled: boolean;
  totpSecretEncrypted?: EncryptedVaultBlob | null;
  failedAttempts?: number;
  lockedUntil?: string | null;
  updatedAt: string;
}

export interface SessionPayload {
  sub: string;
  email: string;
  ver: number;
  iat: number;
  exp: number;
}

export function getAdminPortalSlug(): string {
  return getConfiguredPortalSlug();
}

function getSessionSecret(): string {
  return getOrCreateSessionSecret();
}

export function hashPassword(password: string, existingSalt?: string): {
  salt: string;
  hash: string;
} {
  const salt = existingSalt || crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash };
}

export function verifyPassword(
  password: string,
  salt: string,
  expectedHash: string
): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function signSessionToken(payload: SessionPayload): string {
  const data = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(data)
    .digest("base64url");
  return `${data}.${sig}`;
}

export function verifySessionTokenFormat(token: string): SessionPayload | null {
  if (!token || !token.includes(".")) return null;
  const [data, sig] = token.split(".");
  if (!data || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(data)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(data, "base64url").toString("utf8")
    ) as SessionPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function getInitialOperatorSeed(): OperatorDoc {
  const cfg = readRuntimeConfig();
  if (cfg.operator) {
    return {
      _id: "primary",
      email: cfg.operator.email,
      passwordHash: cfg.operator.passwordHash,
      passwordSalt: cfg.operator.passwordSalt,
      tokenVersion: cfg.operator.tokenVersion,
      totpEnabled: cfg.operator.totpEnabled,
      totpSecretEncrypted: cfg.operator.totpSecretEncrypted
        ? { ...cfg.operator.totpSecretEncrypted, keyFingerprint: "runtime" }
        : null,
      failedAttempts: cfg.operator.failedAttempts || 0,
      lockedUntil: cfg.operator.lockedUntil || null,
      updatedAt: cfg.operator.updatedAt,
    };
  }

  const email = (
    process.env.ADMIN_INITIAL_EMAIL || "admin@vampiremart.io"
  )
    .trim()
    .toLowerCase();
  const initialPassword =
    process.env.ADMIN_INITIAL_PASSWORD || "VampireVault#2026";
  const { salt, hash } = hashPassword(initialPassword);
  const now = new Date().toISOString();

  writeRuntimeConfig((prev) => ({
    ...prev,
    operator: {
      email,
      passwordHash: hash,
      passwordSalt: salt,
      tokenVersion: 1,
      totpEnabled: false,
      totpSecretEncrypted: null,
      failedAttempts: 0,
      lockedUntil: null,
      updatedAt: now,
    },
  }));

  return {
    _id: "primary",
    email,
    passwordHash: hash,
    passwordSalt: salt,
    tokenVersion: 1,
    totpEnabled: false,
    totpSecretEncrypted: null,
    failedAttempts: 0,
    lockedUntil: null,
    updatedAt: now,
  };
}

export async function ensureOperatorSeed(db: Db | null): Promise<OperatorDoc> {
  if (!db) {
    return getInitialOperatorSeed();
  }

  const col = db.collection("admin_operators");
  const existing = (await col.findOne({
    _id: "primary" as unknown as never,
  })) as OperatorDoc | null;

  if (existing) return existing;

  const seed = getInitialOperatorSeed();
  await col.insertOne(seed as unknown as Record<string, unknown>);
  return seed;
}

export async function saveOperatorUpdate(params: {
  db: Db | null;
  updates: Partial<OperatorDoc>;
  totpSecretPlain?: string | null;
}): Promise<void> {
  const { db, updates, totpSecretPlain } = params;

  writeRuntimeConfig((prev) => {
    const baseOp = prev.operator || {
      email: (process.env.ADMIN_INITIAL_EMAIL || "admin@vampiremart.io")
        .trim()
        .toLowerCase(),
      passwordHash: "",
      passwordSalt: "",
      tokenVersion: 1,
      totpEnabled: false,
      updatedAt: new Date().toISOString(),
    };

    const nextOp = {
      ...baseOp,
      ...(updates.email !== undefined ? { email: updates.email } : {}),
      ...(updates.passwordHash !== undefined
        ? { passwordHash: updates.passwordHash }
        : {}),
      ...(updates.passwordSalt !== undefined
        ? { passwordSalt: updates.passwordSalt }
        : {}),
      ...(updates.tokenVersion !== undefined
        ? { tokenVersion: updates.tokenVersion }
        : {}),
      ...(updates.totpEnabled !== undefined
        ? { totpEnabled: updates.totpEnabled }
        : {}),
      ...(totpSecretPlain !== undefined
        ? {
            totpSecretEncrypted: totpSecretPlain
              ? encryptRuntimeSecret(totpSecretPlain)
              : null,
          }
        : {}),
      ...(updates.failedAttempts !== undefined
        ? { failedAttempts: updates.failedAttempts }
        : {}),
      ...(updates.lockedUntil !== undefined
        ? { lockedUntil: updates.lockedUntil }
        : {}),
      updatedAt: new Date().toISOString(),
    };

    return {
      ...prev,
      operator: nextOp,
    };
  });

  if (db) {
    await db
      .collection("admin_operators")
      .updateOne(
        { _id: "primary" as unknown as never },
        { $set: { ...updates, updatedAt: new Date().toISOString() } },
        { upsert: true }
      );
  }
}

export async function getAuthenticatedOperator(): Promise<{
  operator: OperatorDoc;
  session: SessionPayload;
  db: Db | null;
} | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  if (!token) return null;

  const payload = verifySessionTokenFormat(token);
  if (!payload) return null;

  const { db } = await getDatabaseIfAvailable();
  const op = await ensureOperatorSeed(db);
  if (op.tokenVersion !== payload.ver) return null;
  if (op.email.toLowerCase() !== payload.email.toLowerCase()) return null;

  return { operator: op, session: payload, db };
}
