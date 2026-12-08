import { Db } from "mongodb";
import {
  decryptSecretString,
  EncryptedVaultBlob,
  encryptSecretString,
} from "@/lib/crypto";
import {
  decryptRuntimeSecret,
  encryptRuntimeSecret,
  getConfiguredMongoDbName,
  getConfiguredMongoUri,
  readRuntimeConfig,
  writeRuntimeConfig,
} from "@/lib/runtime-config";

export interface AdminSettings {
  mongodbUri: string;
  mongodbDb: string;
  famgatewayBaseUrl: string;
  famgatewayApiKey: string;
  atlosMerchantId: string;
  atlosApiSecret: string;
  atlosApiBaseUrl: string;
  atlosWidgetUrl: string;
  usdToInrRate: number;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpEmail: string;
  smtpPassword: string;
  senderName: string;
  discordSalesWebhookUrl: string;
  discordStockWebhookUrl: string;
  discordDropsWebhookUrl: string;
  lowStockThreshold: number;
}

interface StoredAdminSettingsDoc {
  _id?: string;
  famgatewayBaseUrl?: string;
  famgatewayApiKeyEncrypted?: EncryptedVaultBlob | null;
  atlosMerchantId?: string;
  atlosApiSecretEncrypted?: EncryptedVaultBlob | null;
  atlosApiBaseUrl?: string;
  atlosWidgetUrl?: string;
  usdToInrRate?: number;
  smtpHost?: string;
  smtpPort?: number;
  smtpSecure?: boolean;
  smtpEmail?: string;
  smtpPasswordEncrypted?: EncryptedVaultBlob | null;
  senderName?: string;
  discordSalesWebhookUrl?: string;
  discordStockWebhookUrl?: string;
  discordDropsWebhookUrl?: string;
  lowStockThreshold?: number;
  updatedAt?: string;
}

export function getDefaultSettings(): AdminSettings {
  const cfg = readRuntimeConfig();

  let runtimeFamKey = "";
  if (cfg.famgatewayApiKeyEncrypted) {
    try {
      runtimeFamKey = decryptRuntimeSecret(cfg.famgatewayApiKeyEncrypted);
    } catch {
      runtimeFamKey = "";
    }
  }

  let runtimeAtlosSecret = "";
  if (cfg.atlosApiSecretEncrypted) {
    try {
      runtimeAtlosSecret = decryptRuntimeSecret(cfg.atlosApiSecretEncrypted);
    } catch {
      runtimeAtlosSecret = "";
    }
  }

  let runtimeSmtpPass = "";
  if (cfg.smtpPasswordEncrypted) {
    try {
      runtimeSmtpPass = decryptRuntimeSecret(cfg.smtpPasswordEncrypted);
    } catch {
      runtimeSmtpPass = "";
    }
  }

  return {
    mongodbUri: getConfiguredMongoUri(),
    mongodbDb: getConfiguredMongoDbName(),
    famgatewayBaseUrl:
      cfg.famgatewayBaseUrl ||
      process.env.FAMGATEWAY_BASE_URL ||
      "https://famgateway.in",
    famgatewayApiKey: runtimeFamKey || process.env.FAMGATEWAY_API_KEY || "",
    atlosMerchantId:
      cfg.atlosMerchantId || process.env.ATLOS_MERCHANT_ID || "",
    atlosApiSecret: runtimeAtlosSecret || process.env.ATLOS_API_SECRET || "",
    atlosApiBaseUrl: (
      cfg.atlosApiBaseUrl ||
      process.env.ATLOS_API_BASE_URL ||
      "https://api.atlos.io/gateway/rest"
    )
      .trim()
      .replace(/\/+$/, ""),
    atlosWidgetUrl: (
      cfg.atlosWidgetUrl ||
      process.env.ATLOS_WIDGET_URL ||
      "https://atlos.io/packages/app/atlos.js"
    ).trim(),
    usdToInrRate:
      cfg.usdToInrRate || Number(process.env.USD_TO_INR_RATE) || 84.5,
    smtpHost: cfg.smtpHost || process.env.SMTP_HOST || "smtp.gmail.com",
    smtpPort: cfg.smtpPort || Number(process.env.SMTP_PORT) || 465,
    smtpSecure:
      cfg.smtpSecure !== undefined
        ? cfg.smtpSecure
        : process.env.SMTP_SECURE !== "false",
    smtpEmail: cfg.smtpEmail ?? process.env.SMTP_EMAIL ?? "",
    smtpPassword: runtimeSmtpPass || process.env.SMTP_PASSWORD || "",
    senderName:
      cfg.senderName || process.env.SMTP_SENDER_NAME || "VAMPIRE MART",
    discordSalesWebhookUrl:
      cfg.discordSalesWebhookUrl ??
      process.env.DISCORD_SALES_WEBHOOK_URL ??
      "",
    discordStockWebhookUrl:
      cfg.discordStockWebhookUrl ??
      process.env.DISCORD_STOCK_WEBHOOK_URL ??
      "",
    discordDropsWebhookUrl:
      cfg.discordDropsWebhookUrl ??
      process.env.DISCORD_DROPS_WEBHOOK_URL ??
      "",
    lowStockThreshold:
      cfg.lowStockThreshold ??
      (Number(process.env.LOW_STOCK_THRESHOLD) || 2),
  };
}

export async function loadAdminSettings(db: Db | null): Promise<AdminSettings> {
  const defaults = getDefaultSettings();
  if (!db) return defaults;

  const doc = (await db
    .collection("admin_settings")
    .findOne({ _id: "global" as unknown as never })) as StoredAdminSettingsDoc | null;

  if (!doc) return defaults;

  let famgatewayApiKey = defaults.famgatewayApiKey;
  if (doc.famgatewayApiKeyEncrypted) {
    try {
      famgatewayApiKey = decryptSecretString(doc.famgatewayApiKeyEncrypted);
    } catch {
      famgatewayApiKey = defaults.famgatewayApiKey;
    }
  }

  let atlosApiSecret = defaults.atlosApiSecret;
  if (doc.atlosApiSecretEncrypted) {
    try {
      atlosApiSecret = decryptSecretString(doc.atlosApiSecretEncrypted);
    } catch {
      atlosApiSecret = defaults.atlosApiSecret;
    }
  }

  let smtpPassword = defaults.smtpPassword;
  if (doc.smtpPasswordEncrypted) {
    try {
      smtpPassword = decryptSecretString(doc.smtpPasswordEncrypted);
    } catch {
      smtpPassword = defaults.smtpPassword;
    }
  }

  return {
    mongodbUri: defaults.mongodbUri,
    mongodbDb: defaults.mongodbDb,
    famgatewayBaseUrl: doc.famgatewayBaseUrl || defaults.famgatewayBaseUrl,
    famgatewayApiKey,
    atlosMerchantId: doc.atlosMerchantId ?? defaults.atlosMerchantId,
    atlosApiSecret,
    atlosApiBaseUrl: (doc.atlosApiBaseUrl || defaults.atlosApiBaseUrl)
      .trim()
      .replace(/\/+$/, ""),
    atlosWidgetUrl: (doc.atlosWidgetUrl || defaults.atlosWidgetUrl).trim(),
    usdToInrRate:
      typeof doc.usdToInrRate === "number" && doc.usdToInrRate > 0
        ? doc.usdToInrRate
        : defaults.usdToInrRate,
    smtpHost: doc.smtpHost || defaults.smtpHost,
    smtpPort:
      typeof doc.smtpPort === "number" && doc.smtpPort > 0
        ? doc.smtpPort
        : defaults.smtpPort,
    smtpSecure:
      typeof doc.smtpSecure === "boolean"
        ? doc.smtpSecure
        : defaults.smtpSecure,
    smtpEmail: doc.smtpEmail ?? defaults.smtpEmail,
    smtpPassword,
    senderName: doc.senderName || defaults.senderName,
    discordSalesWebhookUrl:
      doc.discordSalesWebhookUrl ?? defaults.discordSalesWebhookUrl,
    discordStockWebhookUrl:
      doc.discordStockWebhookUrl ?? defaults.discordStockWebhookUrl,
    discordDropsWebhookUrl:
      doc.discordDropsWebhookUrl ?? defaults.discordDropsWebhookUrl,
    lowStockThreshold:
      typeof doc.lowStockThreshold === "number"
        ? doc.lowStockThreshold
        : defaults.lowStockThreshold,
  };
}

export async function saveAdminSettings(
  db: Db | null,
  input: Partial<AdminSettings>
): Promise<AdminSettings> {
  const current = await loadAdminSettings(db);

  const nextMongoUri =
    input.mongodbUri !== undefined && input.mongodbUri.trim() !== ""
      ? input.mongodbUri.trim()
      : current.mongodbUri;

  const nextMongoDb =
    input.mongodbDb !== undefined && input.mongodbDb.trim() !== ""
      ? input.mongodbDb.trim()
      : current.mongodbDb;

  const nextFamKey =
    input.famgatewayApiKey !== undefined && input.famgatewayApiKey.trim() !== ""
      ? input.famgatewayApiKey.trim()
      : current.famgatewayApiKey;

  const nextAtlosMerchantId =
    input.atlosMerchantId !== undefined
      ? input.atlosMerchantId.trim()
      : current.atlosMerchantId;

  const nextAtlosSecret =
    input.atlosApiSecret !== undefined && input.atlosApiSecret.trim() !== ""
      ? input.atlosApiSecret.trim()
      : current.atlosApiSecret;

  const nextAtlosApiBaseUrl =
    (input.atlosApiBaseUrl ?? current.atlosApiBaseUrl)
      .trim()
      .replace(/\/+$/, "") || "https://api.atlos.io/gateway/rest";

  const nextAtlosWidgetUrl =
    (input.atlosWidgetUrl ?? current.atlosWidgetUrl).trim() ||
    "https://atlos.io/packages/app/atlos.js";

  const nextSmtpPass =
    input.smtpPassword !== undefined && input.smtpPassword.trim() !== ""
      ? input.smtpPassword.trim()
      : current.smtpPassword;

  const nextBaseUrl = (
    input.famgatewayBaseUrl ?? current.famgatewayBaseUrl
  ).replace(/\/+$/, "");
  const nextRate = Math.max(
    1,
    Number(input.usdToInrRate ?? current.usdToInrRate)
  );
  const nextSmtpHost = (input.smtpHost ?? current.smtpHost).trim();
  const nextSmtpPort = Math.max(1, Number(input.smtpPort ?? current.smtpPort));
  const nextSmtpSecure =
    input.smtpSecure !== undefined ? input.smtpSecure : current.smtpSecure;
  const nextSmtpEmail = (input.smtpEmail ?? current.smtpEmail).trim();
  const nextSenderName =
    (input.senderName ?? current.senderName).trim() || "VAMPIRE MART";
  const nextSalesHook = (
    input.discordSalesWebhookUrl ?? current.discordSalesWebhookUrl
  ).trim();
  const nextStockHook = (
    input.discordStockWebhookUrl ?? current.discordStockWebhookUrl
  ).trim();
  const nextDropsHook = (
    input.discordDropsWebhookUrl ?? current.discordDropsWebhookUrl
  ).trim();
  const nextThreshold = Math.max(
    0,
    Number(input.lowStockThreshold ?? current.lowStockThreshold)
  );

  // Always persist locally in encrypted .vampire-runtime.json so MongoDB & keys survive fresh repo copies
  writeRuntimeConfig((prev) => ({
    ...prev,
    mongodbUriEncrypted: nextMongoUri
      ? encryptRuntimeSecret(nextMongoUri)
      : null,
    mongodbDb: nextMongoDb,
    famgatewayBaseUrl: nextBaseUrl,
    famgatewayApiKeyEncrypted: nextFamKey
      ? encryptRuntimeSecret(nextFamKey)
      : null,
    atlosMerchantId: nextAtlosMerchantId,
    atlosApiSecretEncrypted: nextAtlosSecret
      ? encryptRuntimeSecret(nextAtlosSecret)
      : null,
    atlosApiBaseUrl: nextAtlosApiBaseUrl,
    atlosWidgetUrl: nextAtlosWidgetUrl,
    usdToInrRate: nextRate,
    smtpHost: nextSmtpHost,
    smtpPort: nextSmtpPort,
    smtpSecure: nextSmtpSecure,
    smtpEmail: nextSmtpEmail,
    smtpPasswordEncrypted: nextSmtpPass
      ? encryptRuntimeSecret(nextSmtpPass)
      : null,
    senderName: nextSenderName,
    discordSalesWebhookUrl: nextSalesHook,
    discordStockWebhookUrl: nextStockHook,
    discordDropsWebhookUrl: nextDropsHook,
    lowStockThreshold: nextThreshold,
  }));

  if (db) {
    const doc: StoredAdminSettingsDoc = {
      famgatewayBaseUrl: nextBaseUrl,
      famgatewayApiKeyEncrypted: nextFamKey
        ? encryptSecretString(nextFamKey)
        : null,
      atlosMerchantId: nextAtlosMerchantId,
      atlosApiSecretEncrypted: nextAtlosSecret
        ? encryptSecretString(nextAtlosSecret)
        : null,
      atlosApiBaseUrl: nextAtlosApiBaseUrl,
      atlosWidgetUrl: nextAtlosWidgetUrl,
      usdToInrRate: nextRate,
      smtpHost: nextSmtpHost,
      smtpPort: nextSmtpPort,
      smtpSecure: nextSmtpSecure,
      smtpEmail: nextSmtpEmail,
      smtpPasswordEncrypted: nextSmtpPass
        ? encryptSecretString(nextSmtpPass)
        : null,
      senderName: nextSenderName,
      discordSalesWebhookUrl: nextSalesHook,
      discordStockWebhookUrl: nextStockHook,
      discordDropsWebhookUrl: nextDropsHook,
      lowStockThreshold: nextThreshold,
      updatedAt: new Date().toISOString(),
    };

    await db
      .collection("admin_settings")
      .updateOne(
        { _id: "global" as unknown as never },
        { $set: doc },
        { upsert: true }
      );
  }

  return loadAdminSettings(db);
}
