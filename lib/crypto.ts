import crypto from "crypto";
import { getOrCreateVaultMasterKey } from "@/lib/runtime-config";

export interface VaultCredentials {
  username: string;
  password: string;
  originalEmail: string;
  emailPasswordOrPin: string;
  backupCodes: string;
}

export interface VaultCredentialUnit extends VaultCredentials {
  id: string;
  label: string;
  status: "AVAILABLE" | "DISPATCHED";
}

export interface EncryptedVaultBlob {
  algorithm: "aes-256-gcm";
  iv: string;
  authTag: string;
  ciphertext: string;
  keyFingerprint: string;
}

function getEncryptionKey(): Buffer {
  return getOrCreateVaultMasterKey();
}

export function getKeyFingerprint(): string {
  const key = getEncryptionKey();
  return crypto.createHash("sha256").update(key).digest("hex").slice(0, 12);
}

export function encryptVaultPayload(
  credentials: VaultCredentials | { units: VaultCredentialUnit[] }
): EncryptedVaultBlob {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);

  const plaintext = JSON.stringify(credentials);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return {
    algorithm: "aes-256-gcm",
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
    ciphertext: encrypted.toString("base64"),
    keyFingerprint: getKeyFingerprint(),
  };
}

export function encryptVaultUnits(
  units: VaultCredentialUnit[]
): EncryptedVaultBlob {
  return encryptVaultPayload({ units });
}

export function decryptVaultPayload(
  blob: EncryptedVaultBlob
): VaultCredentials {
  const units = decryptVaultUnits(blob);
  const first = units[0];
  return {
    username: first?.username ?? "",
    password: first?.password ?? "",
    originalEmail: first?.originalEmail ?? "",
    emailPasswordOrPin: first?.emailPasswordOrPin ?? "",
    backupCodes: first?.backupCodes ?? "",
  };
}

export function decryptVaultUnits(
  blob: EncryptedVaultBlob
): VaultCredentialUnit[] {
  const key = getEncryptionKey();
  const iv = Buffer.from(blob.iv, "base64");
  const authTag = Buffer.from(blob.authTag, "base64");
  const ciphertext = Buffer.from(blob.ciphertext, "base64");

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);

  const parsed = JSON.parse(decrypted.toString("utf8")) as
    | { units?: VaultCredentialUnit[] }
    | VaultCredentials;

  if ("units" in parsed && Array.isArray(parsed.units)) {
    return parsed.units;
  }

  const legacy = parsed as VaultCredentials;
  return [
    {
      id: "unit-1",
      label: "Unit #01",
      username: legacy.username || "",
      password: legacy.password || "",
      originalEmail: legacy.originalEmail || "",
      emailPasswordOrPin: legacy.emailPasswordOrPin || "",
      backupCodes: legacy.backupCodes || "",
      status: "AVAILABLE",
    },
  ];
}

export function encryptSecretString(secret: string): EncryptedVaultBlob {
  const key = getEncryptionKey();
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
    keyFingerprint: getKeyFingerprint(),
  };
}

export function decryptSecretString(blob: EncryptedVaultBlob): string {
  const key = getEncryptionKey();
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
