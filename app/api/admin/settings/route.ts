import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import {
  getDatabaseIfAvailable,
  resetMongoClientCache,
  testMongoConnection,
} from "@/lib/mongodb";
import {
  AdminSettings,
  loadAdminSettings,
  saveAdminSettings,
} from "@/lib/settings";
import {
  sendCredentialDispatchEmail,
  sendTestSmtpEmail,
  verifySmtpConnection,
} from "@/lib/mailer";
import { sendDiscordTestAlert } from "@/lib/discord";
import { checkAtlosPaymentStatus, testAtlosConnection } from "@/lib/atlos";
import {
  checkFamGatewayStatus,
  testFamGatewayConnection,
} from "@/lib/famgateway";
import { StoredOrderDoc } from "@/lib/fulfillment";
import { getAuthenticatedOperator } from "@/lib/admin-auth";
import { ensureSeedProducts } from "@/lib/db-seed";

function maskMongoUri(uri: string): string {
  if (!uri) return "";
  try {
    const schemeIdx = uri.indexOf("://");
    const atIdx = uri.indexOf("@");
    if (schemeIdx !== -1 && atIdx !== -1 && atIdx > schemeIdx) {
      const scheme = uri.slice(0, schemeIdx + 3);
      const rest = uri.slice(atIdx + 1);
      return `${scheme}••••:••••@${rest.slice(0, 36)}${rest.length > 36 ? "..." : ""}`;
    }
    return `${uri.slice(0, 20)}...`;
  } catch {
    return "configured";
  }
}

function toPublicSettings(s: AdminSettings) {
  return {
    hasMongodbUri: Boolean(s.mongodbUri),
    mongodbUriPreview: maskMongoUri(s.mongodbUri),
    mongodbDb: s.mongodbDb,
    famgatewayBaseUrl: s.famgatewayBaseUrl,
    hasFamgatewayApiKey: Boolean(s.famgatewayApiKey),
    famgatewayApiKeyPreview: s.famgatewayApiKey
      ? `${s.famgatewayApiKey.slice(0, 6)}••••${s.famgatewayApiKey.slice(-4)}`
      : "",
    atlosMerchantId: s.atlosMerchantId,
    hasAtlosApiSecret: Boolean(s.atlosApiSecret),
    atlosApiSecretPreview: s.atlosApiSecret
      ? `${s.atlosApiSecret.slice(0, 6)}••••${s.atlosApiSecret.slice(-4)}`
      : "",
    atlosApiBaseUrl: s.atlosApiBaseUrl,
    atlosWidgetUrl: s.atlosWidgetUrl,
    usdToInrRate: s.usdToInrRate,
    smtpHost: s.smtpHost,
    smtpPort: s.smtpPort,
    smtpSecure: s.smtpSecure,
    smtpEmail: s.smtpEmail,
    hasSmtpPassword: Boolean(s.smtpPassword),
    senderName: s.senderName,
    discordSalesWebhookUrl: s.discordSalesWebhookUrl,
    discordStockWebhookUrl: s.discordStockWebhookUrl,
    discordDropsWebhookUrl: s.discordDropsWebhookUrl,
    lowStockThreshold: s.lowStockThreshold,
  };
}

export async function GET() {
  await connection();
  const auth = await getAuthenticatedOperator();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { db, error } = await getDatabaseIfAvailable();
  const settings = await loadAdminSettings(db);

  return NextResponse.json({
    settings: toPublicSettings(settings),
    dbConnected: Boolean(db),
    dbError: error,
  });
}

export async function PUT(req: NextRequest) {
  const auth = await getAuthenticatedOperator();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: Partial<AdminSettings>;
  try {
    body = (await req.json()) as Partial<AdminSettings>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  // Save locally first so updated MONGODB_URI takes effect immediately
  const preSaved = await saveAdminSettings(null, body);
  if (body.mongodbUri || body.mongodbDb) {
    resetMongoClientCache();
  }

  const { db, error } = await getDatabaseIfAvailable();
  let finalSettings = preSaved;

  if (db) {
    finalSettings = await saveAdminSettings(db, body);
    await ensureSeedProducts(db);
  }

  return NextResponse.json({
    saved: true,
    dbConnected: Boolean(db),
    dbError: error,
    settings: toPublicSettings(finalSettings),
  });
}

export async function POST(req: NextRequest) {
  const auth = await getAuthenticatedOperator();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { db } = await getDatabaseIfAvailable();
  const settings = await loadAdminSettings(db);

  const body = (await req.json().catch(() => ({}))) as {
    action?:
      | "test-email"
      | "test-discord"
      | "test-mongodb"
      | "test-famgateway"
      | "test-atlos"
      | "check-payment-pipeline";
    testRecipient?: string;
    webhookUrl?: string;
    mongodbUri?: string;
    mongodbDb?: string;
    famgatewayBaseUrl?: string;
    famgatewayApiKey?: string;
    atlosMerchantId?: string;
    atlosApiSecret?: string;
    atlosApiBaseUrl?: string;
    sendSampleEmail?: boolean;
    lookupQuery?: string;
  };

  if (body.action === "test-mongodb") {
    const uri = (body.mongodbUri || settings.mongodbUri || "").trim();
    const dbName = (body.mongodbDb || settings.mongodbDb || "vampire_mart").trim();
    if (!uri) {
      return NextResponse.json(
        { error: "Paste your MongoDB URI first to test connection." },
        { status: 400 }
      );
    }
    const check = await testMongoConnection(uri, dbName);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }
    return NextResponse.json({
      ok: true,
      message: `Connected to MongoDB database "${dbName}" successfully.`,
    });
  }

  if (body.action === "test-email") {
    const target = (body.testRecipient || settings.smtpEmail || "").trim();
    if (!target) {
      return NextResponse.json(
        { error: "Provide a recipient email address to send the test email." },
        { status: 400 }
      );
    }
    const res = await sendTestSmtpEmail(settings, target);
    if (!res.sent) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json({
      ok: true,
      message: `Test email sent to ${target}`,
    });
  }

  if (body.action === "test-discord") {
    const targetUrl = (
      body.webhookUrl ||
      settings.discordSalesWebhookUrl ||
      settings.discordStockWebhookUrl ||
      ""
    ).trim();
    const res = await sendDiscordTestAlert(targetUrl);
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json({
      ok: true,
      message: "Test Discord alert delivered.",
    });
  }

  if (body.action === "test-famgateway") {
    const baseUrl = (
      body.famgatewayBaseUrl ||
      settings.famgatewayBaseUrl ||
      "https://famgateway.in"
    ).trim();
    const apiKey = (
      body.famgatewayApiKey ||
      settings.famgatewayApiKey ||
      ""
    ).trim();
    const check = await testFamGatewayConnection({ baseUrl, apiKey });
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }
    return NextResponse.json({
      ok: true,
      message: check.message || "FamGateway API check passed.",
    });
  }

  if (body.action === "test-atlos") {
    const merchantId = (body.atlosMerchantId || settings.atlosMerchantId || "").trim();
    const apiSecret = (body.atlosApiSecret || settings.atlosApiSecret || "").trim();
    const apiBaseUrl = (
      body.atlosApiBaseUrl ||
      settings.atlosApiBaseUrl ||
      "https://api.atlos.io/gateway/rest"
    ).trim();
    const check = await testAtlosConnection({
      merchantId,
      apiSecret,
      apiBaseUrl,
    });
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: 400 });
    }
    return NextResponse.json({
      ok: true,
      message: check.message || "Connected to ATLOS Crypto API successfully.",
    });
  }

  if (body.action === "check-payment-pipeline") {
    const famBaseUrl = (
      body.famgatewayBaseUrl ||
      settings.famgatewayBaseUrl ||
      "https://famgateway.in"
    ).trim();
    const famKey = (
      body.famgatewayApiKey ||
      settings.famgatewayApiKey ||
      ""
    ).trim();
    const atlosMerchant = (
      body.atlosMerchantId ||
      settings.atlosMerchantId ||
      ""
    ).trim();
    const atlosSecret = (
      body.atlosApiSecret ||
      settings.atlosApiSecret ||
      ""
    ).trim();
    const atlosApiBaseUrl = (
      body.atlosApiBaseUrl ||
      settings.atlosApiBaseUrl ||
      "https://api.atlos.io/gateway/rest"
    ).trim();

    const salesHook = (settings.discordSalesWebhookUrl || "").trim();

    const [famCheck, atlosCheck, smtpCheck, discordCheck] = await Promise.all([
      testFamGatewayConnection({ baseUrl: famBaseUrl, apiKey: famKey }),
      testAtlosConnection({
        merchantId: atlosMerchant,
        apiSecret: atlosSecret,
        apiBaseUrl: atlosApiBaseUrl,
      }),
      verifySmtpConnection(settings),
      (async () => {
        if (!salesHook) {
          return { ok: false, detail: "Sales Discord webhook URL not configured." };
        }
        try {
          const r = await fetch(salesHook, { cache: "no-store" });
          const j = (await r.json().catch(() => ({}))) as { name?: string };
          return r.ok
            ? { ok: true, detail: `Webhook active (${j.name || "Discord"})` }
            : { ok: false, detail: `Discord returned HTTP ${r.status}` };
        } catch (err) {
          return {
            ok: false,
            detail:
              err instanceof Error ? err.message : "Failed to reach Discord.",
          };
        }
      })(),
    ]);

    let sampleEmailResult: { sent: boolean; target?: string; error?: string } | null =
      null;
    const recipient = (body.testRecipient || settings.smtpEmail || "").trim();
    if (body.sendSampleEmail && recipient) {
      const sentRes = await sendCredentialDispatchEmail({
        settings,
        toEmail: recipient,
        orderId: "VM-SAMPLE-CHECK",
        famgatewayOrderId: "DIAGNOSTIC-TEST",
        utr: "AUTO-VERIFY-CHECK",
        amountInr: 1,
        amountUsd: 0.01,
        items: [
          {
            productTitle: "Auto-Email Pipeline Verification",
            sku: "#VM-CHECK",
            unit: {
              id: "sample-1",
              label: "Diagnostic Sample",
              username: "sample_collector",
              password: "SAMPLE-VERIFY-OK",
              originalEmail: recipient,
              emailPasswordOrPin: "0000",
              backupCodes: "Generated by Admin Payment & Auto-Email Diagnostics",
              status: "AVAILABLE",
            },
          },
        ],
      });
      sampleEmailResult = {
        sent: sentRes.sent,
        target: recipient,
        error: sentRes.error,
      };
    }

    let orderStats: {
      total: number;
      pending: number;
      dispatched: number;
      expired: number;
      emailSentCount: number;
      emailFailedCount: number;
    } | null = null;

    let lookupResult: {
      query: string;
      foundInDb: boolean;
      orderId?: string;
      paymentMethod?: string;
      dbStatus?: string;
      fulfillmentState?: string;
      emailSent?: boolean;
      emailError?: string;
      discordNotified?: boolean;
      gatewayStatus?: string;
      gatewayRef?: string;
      gatewayError?: string;
    } | null = null;

    if (db) {
      const ordersCol = db.collection<StoredOrderDoc>("orders");
      const allOrders = await ordersCol
        .find({}, { projection: { _id: 0, receiptToken: 0, dispatchedCredentialsEncrypted: 0 } })
        .sort({ createdAt: -1 })
        .limit(100)
        .toArray();

      orderStats = {
        total: allOrders.length,
        pending: allOrders.filter((o) => o.status === "PAYMENT PENDING").length,
        dispatched: allOrders.filter(
          (o) => o.status === "DISPATCHED" || o.status === "HANDOVER PENDING"
        ).length,
        expired: allOrders.filter((o) => o.status === "EXPIRED").length,
        emailSentCount: allOrders.filter((o) => o.emailSent === true).length,
        emailFailedCount: allOrders.filter((o) => o.emailSent === false).length,
      };

      const q = (body.lookupQuery || "").trim();
      if (q) {
        const matched = await ordersCol.findOne(
          {
            $or: [{ id: q }, { famgatewayOrderId: q }, { txId: q }, { utr: q }],
          },
          { projection: { _id: 0, receiptToken: 0, dispatchedCredentialsEncrypted: 0 } }
        );

        let gatewayStatus: string | undefined;
        let gatewayRef: string | undefined;
        let gatewayError: string | undefined;

        const effectiveMethod =
          matched?.paymentMethod ||
          (q.startsWith("fg_") ? "FAMGATEWAY_UPI" : q.startsWith("0x") || q.length >= 24 ? "ATLOS_CRYPTO" : undefined);

        if (effectiveMethod === "ATLOS_CRYPTO" || (matched && !matched.famgatewayOrderId)) {
          try {
            const res = await checkAtlosPaymentStatus({
              settings: { ...settings, atlosMerchantId: atlosMerchant, atlosApiSecret: atlosSecret },
              orderId: matched?.id || q,
              txId: matched?.txId || (q !== matched?.id ? q : undefined),
              expectedUsd: matched?.totalUsd,
            });
            gatewayStatus = res.orderStatus;
            gatewayRef = res.txId;
          } catch (err) {
            gatewayError = err instanceof Error ? err.message : "ATLOS lookup error";
          }
        } else if (matched?.famgatewayOrderId || q.startsWith("fg_")) {
          try {
            const res = await checkFamGatewayStatus({
              settings: { ...settings, famgatewayBaseUrl: famBaseUrl, famgatewayApiKey: famKey },
              famgatewayOrderId: matched?.famgatewayOrderId || q,
            });
            gatewayStatus = res.orderStatus;
            gatewayRef = res.utr;
          } catch (err) {
            gatewayError = err instanceof Error ? err.message : "FamGateway lookup error";
          }
        }

        lookupResult = {
          query: q,
          foundInDb: Boolean(matched),
          orderId: matched?.id,
          paymentMethod: matched?.paymentMethod || effectiveMethod,
          dbStatus: matched?.status,
          fulfillmentState: matched?.fulfillmentState,
          emailSent: matched?.emailSent,
          emailError: matched?.emailError,
          discordNotified: matched?.discordNotified,
          gatewayStatus,
          gatewayRef,
          gatewayError,
        };
      }
    }

    return NextResponse.json({
      ok: true,
      report: {
        famgateway: famCheck,
        atlos: atlosCheck,
        smtp: smtpCheck,
        discord: discordCheck,
        sampleEmailResult,
        orderStats,
        lookupResult,
      },
    });
  }

  return NextResponse.json({ error: "Unknown test action." }, { status: 400 });
}
