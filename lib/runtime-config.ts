import crypto from "crypto";
import fs from "fs";
import path from "path";

export interface RuntimeEncryptedBlob {
  algorithm: "aes-256-gcm";
  iv: string;
  authTag: string;
  ciphertext: string;
}

export interface RuntimeOperatorState {
  email: string;
  passwordHash: string;
  passwordSalt: string;
  tokenVersion: number;
  totpEnabled: boolean;
  totpSecretEncrypted?: RuntimeEncryptedBlob | null;
  failedAttempts?: number;
  lockedUntil?: string | null;
  updatedAt: string;
}

export interface RuntimeConfigFile {
  vaultEncryptionKey?: string;
  adminSessionSecret?: string;
  adminPortalSlug?: string;
  mongodbUriEncrypted?: RuntimeEncryptedBlob | null;
  mongodbDb?: string;
  famgatewayBaseUrl?: string;
  famgatewayApiKeyEncrypted?: RuntimeEncryptedBlob | null;
  atlosMerchantId?: string;
  atlosApiBaseUrl?: string;
  atlosWidgetUrl?: string;
  atlosApiSecretEncrypted?: RuntimeEncryptedBlob | null;
  usdToInrRate?: number;
  smtpHost?: string;
  smtpPort?: number;
  smtpSecure?: boolean;
  smtpEmail?: string;
  smtpPasswordEncrypted?: RuntimeEncryptedBlob | null;
  senderName?: string;
  discordSalesWebhookUrl?: string;
  discordStockWebhookUrl?: string;
  discordDropsWebhookUrl?: string;
  lowStockThreshold?: number;
  operator?: RuntimeOperatorState | null;
  homeBanner?: {
    heroImage: string;
    heroEyebrow: string;
    heroTitle: string;
    heroCtaText: string;
    heroCtaLink: string;
    announcementEnabled: boolean;
    announcementText: string;
    gamingDivisionImage?: string;
    ottDivisionImage?: string;
  } | null;
  updatedAt?: string;
}

const RUNTIME_CONFIG_PATH = path.join(process.cwd(), ".vampire-runtime.json");

export function readRuntimeConfig(): RuntimeConfigFile {
  try {
    if (!fs.existsSync(RUNTIME_CONFIG_PATH)) return {};
    const raw = fs.readFileSync(RUNTIME_CONFIG_PATH, "utf8");
    const parsed = JSON.parse(raw) as RuntimeConfigFile;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function writeRuntimeConfig(
  updater: (prev: RuntimeConfigFile) => RuntimeConfigFile
): { saved: boolean; config: RuntimeConfigFile } {
  const prev = readRuntimeConfig();
  const next = updater(prev);
  next.updatedAt = new Date().toISOString();
  try {
    fs.writeFileSync(
      RUNTIME_CONFIG_PATH,
      JSON.stringify(next, null, 2),
      "utf8"
    );
    return { saved: true, config: next };
  } catch {
    // Read-only filesystem (e.g., serverless); return updated in-memory object
    return { saved: false, config: next };
  }
}

export function getOrCreateVaultMasterKey(): Buffer {
  const envKey = process.env.VAULT_ENCRYPTION_KEY?.trim();
  if (envKey) {
    if (/^[0-9a-fA-F]{64}$/.test(envKey)) {
      return Buffer.from(envKey, "hex");
    }
    return crypto.createHash("sha256").update(envKey, "utf8").digest();
  }

  const cfg = readRuntimeConfig();
  if (cfg.vaultEncryptionKey && /^[0-9a-fA-F]{64}$/.test(cfg.vaultEncryptionKey)) {
    return Buffer.from(cfg.vaultEncryptionKey, "hex");
  }

  const generated = crypto.randomBytes(32).toString("hex");
  writeRuntimeConfig((prev) => ({
    ...prev,
    vaultEncryptionKey: prev.vaultEncryptionKey || generated,
  }));
  return Buffer.from(generated, "hex");
}

export function getOrCreateSessionSecret(): string {
  const envSecret = process.env.ADMIN_SESSION_SECRET?.trim();
  if (envSecret) return envSecret;

  const cfg = readRuntimeConfig();
  if (cfg.adminSessionSecret) return cfg.adminSessionSecret;

  const generated = crypto.randomBytes(32).toString("hex");
  writeRuntimeConfig((prev) => ({
    ...prev,
    adminSessionSecret: prev.adminSessionSecret || generated,
  }));
  return generated;
}

export function encryptRuntimeSecret(secret: string): RuntimeEncryptedBlob {
  const key = getOrCreateVaultMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(secret, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return {
    algorithm: "aes-256-gcm",
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
    ciphertext: encrypted.toString("base64"),
  };
}

export function decryptRuntimeSecret(blob: RuntimeEncryptedBlob): string {
  const key = getOrCreateVaultMasterKey();
  const iv = Buffer.from(blob.iv, "base64");
  const authTag = Buffer.from(blob.authTag, "base64");
  const ciphertext = Buffer.from(blob.ciphertext, "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function getConfiguredMongoUri(): string {
  const cfg = readRuntimeConfig();
  if (cfg.mongodbUriEncrypted) {
    try {
      const decrypted = decryptRuntimeSecret(cfg.mongodbUriEncrypted).trim();
      if (decrypted) return decrypted;
    } catch {
      // fall through to env
    }
  }
  return (process.env.MONGODB_URI || "").trim();
}

export function getConfiguredMongoDbName(): string {
  const cfg = readRuntimeConfig();
  return (
    cfg.mongodbDb ||
    process.env.MONGODB_DB ||
    "vampire_mart"
  ).trim();
}

export function getConfiguredPortalSlug(): string {
  const cfg = readRuntimeConfig();
  const raw =
    cfg.adminPortalSlug ||
    process.env.ADMIN_PORTAL_SLUG ||
    "vampire-ops-portal";
  return raw.trim().replace(/^\/+|\/+$/g, "") || "vampire-ops-portal";
}
