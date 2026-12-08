import crypto from "crypto";
import { Db } from "mongodb";
import {
  decryptSecretString,
  decryptVaultUnits,
  EncryptedVaultBlob,
  encryptSecretString,
  encryptVaultUnits,
} from "@/lib/crypto";
import { loadAdminSettings } from "@/lib/settings";
import {
  DispatchedItemEmail,
  sendCredentialDispatchEmail,
} from "@/lib/mailer";
import {
  sendDiscordSalesAlert,
  sendDiscordStockAlert,
} from "@/lib/discord";
import { Product } from "@/lib/catalog";
import { ensureSeedProducts } from "@/lib/db-seed";

export interface StoredOrderDoc {
  id: string;
  date: string;
  email: string;
  customerName?: string;
  customerPhone?: string;
  items: {
    productId: string;
    sku?: string;
    title: string;
    priceUsd: number;
    quantity: number;
  }[];
  totalUsd: number;
  amountInr: number;
  famgatewayOrderId?: string;
  paymentMethod?: "FAMGATEWAY_UPI" | "ATLOS_CRYPTO" | "MANUAL";
  atlosMerchantId?: string;
  txId?: string;
  approvalMode?: "AUTO" | "MANUAL";
  approvedBy?: string;
  utr?: string;
  paidAt?: string;
  qrUrl?: string;
  checkoutUrl?: string;
  upiIntent?: string;
  expiresAt?: string;
  expiresAtIst?: string;
  receiptToken?: string;
  dispatchedCredentialsEncrypted?: EncryptedVaultBlob;
  status: "PAYMENT PENDING" | "DISPATCHED" | "HANDOVER PENDING" | "EXPIRED";
  fulfillmentState: "PENDING_FULFILLMENT" | "FULFILLING" | "FULFILLED";
  fulfillingStartedAt?: string;
  emailSent?: boolean;
  emailError?: string;
  discordNotified?: boolean;
  discordError?: string;
  dispatchedCount?: number;
  createdAt: string;
}

export function sanitizeOrderForClient(order: StoredOrderDoc) {
  const {
    receiptToken: _rt,
    dispatchedCredentialsEncrypted: _dce,
    ...rest
  } = order;
  void _rt;
  void _dce;
  return rest;
}

export function decryptOrderCredentials(
  order: StoredOrderDoc
): DispatchedItemEmail[] {
  if (!order.dispatchedCredentialsEncrypted) return [];
  try {
    const raw = decryptSecretString(order.dispatchedCredentialsEncrypted);
    const parsed = JSON.parse(raw) as DispatchedItemEmail[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function isAuthorizedReceiptToken(
  providedToken: string,
  expectedToken?: string
): boolean {
  if (!providedToken || !expectedToken) return false;
  const a = Buffer.from(providedToken, "utf8");
  const b = Buffer.from(expectedToken, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function buildFulfilledOrderResponse(
  order: StoredOrderDoc,
  providedToken: string,
  isAdminOperator = false
) {
  const authorized =
    isAdminOperator || isAuthorizedReceiptToken(providedToken, order.receiptToken);
  const credentials = authorized ? decryptOrderCredentials(order) : [];

  return {
    paid: true,
    status: "SUCCESS",
    orderId: order.id,
    paymentMethod: order.paymentMethod || "FAMGATEWAY_UPI",
    famgatewayOrderId: order.famgatewayOrderId,
    txId: order.txId,
    utr: order.utr,
    approvalMode: order.approvalMode || "AUTO",
    approvedBy: order.approvedBy,
    emailSent: order.emailSent,
    emailError: order.emailError,
    discordNotified: order.discordNotified,
    discordError: order.discordError,
    dispatchedCount: order.dispatchedCount ?? credentials.length,
    credentialsAuthorized: authorized,
    credentials,
    order: sanitizeOrderForClient(order),
  };
}

export async function prepareCheckoutOrderItems(
  db: Db,
  items: { productId: string; quantity: number }[]
): Promise<
  | { ok: true; lineItems: StoredOrderDoc["items"]; totalUsd: number }
  | { ok: false; status: number; error: string }
> {
  await ensureSeedProducts(db);

  const productsCol = db.collection<Product>("products");
  const lineItems: StoredOrderDoc["items"] = [];
  let totalUsd = 0;

  for (const reqItem of items) {
    const qty = Math.max(1, Math.floor(Number(reqItem.quantity) || 1));
    const product = await productsCol.findOne(
      { $or: [{ id: reqItem.productId }, { slug: reqItem.productId }] },
      { projection: { _id: 0 } }
    );
    if (!product) {
      return {
        ok: false,
        status: 404,
        error: `Product ${reqItem.productId} not found in archive.`,
      };
    }
    if (product.stock <= 0) {
      return {
        ok: false,
        status: 409,
        error: `Out of stock: "${product.title}" is currently unavailable.`,
      };
    }
    if (product.stock < qty) {
      return {
        ok: false,
        status: 409,
        error: `Limited stock: only ${product.stock} unit(s) available for "${product.title}".`,
      };
    }
    lineItems.push({
      productId: product.id,
      sku: product.sku,
      title: product.title,
      priceUsd: product.priceUsd,
      quantity: qty,
    });
    totalUsd += product.priceUsd * qty;
  }

  return { ok: true, lineItems, totalUsd };
}

interface VaultDoc {
  productId: string;
  sku: string;
  unitCount?: number;
  encrypted: EncryptedVaultBlob;
  createdAt: string;
}

export async function fulfillVerifiedOrder(params: {
  db: Db;
  orderId: string;
  utr?: string;
  txId?: string;
  paidAt?: string;
  manualApprove?: { adminEmail: string };
}): Promise<StoredOrderDoc | null> {
  const { db, orderId, utr, txId, paidAt, manualApprove } = params;
  const ordersCol = db.collection<StoredOrderDoc>("orders");

  const staleLockIso = new Date(Date.now() - 30_000).toISOString();
  const stateFilter = manualApprove
    ? [
        { fulfillmentState: "PENDING_FULFILLMENT" as const },
        {
          fulfillmentState: "FULFILLING" as const,
          fulfillingStartedAt: { $lt: staleLockIso },
        },
        { fulfillmentState: { $exists: false } },
      ]
    : [
        { fulfillmentState: "PENDING_FULFILLMENT" as const },
        {
          fulfillmentState: "FULFILLING" as const,
          fulfillingStartedAt: { $lt: staleLockIso },
        },
      ];

  // Atomically claim fulfillment lock to prevent duplicate email / double credential removal
  const locked = await ordersCol.findOneAndUpdate(
    {
      $or: [{ id: orderId }, { famgatewayOrderId: orderId }],
      fulfillmentState: { $ne: "FULFILLED" },
      $and: [{ $or: stateFilter }],
    },
    {
      $set: {
        fulfillmentState: "FULFILLING",
        fulfillingStartedAt: new Date().toISOString(),
        ...(utr ? { utr } : {}),
        ...(txId ? { txId } : {}),
        paidAt: paidAt || new Date().toISOString(),
      },
    },
    { returnDocument: "after", projection: { _id: 0 } }
  );

  if (!locked) {
    // Already fulfilling or fulfilled; return current document
    return ordersCol.findOne(
      { $or: [{ id: orderId }, { famgatewayOrderId: orderId }] },
      { projection: { _id: 0 } }
    );
  }

  try {
    const settings = await loadAdminSettings(db);
    const vaultsCol = db.collection<VaultDoc>("credential_vaults");
    const productsCol = db.collection<Product>("products");

    const dispatchedForEmail: DispatchedItemEmail[] = [];
    const stockAlerts: { title: string; sku: string; remaining: number }[] = [];

    for (const line of locked.items) {
      const product = await productsCol.findOne(
        { id: line.productId },
        { projection: { _id: 0 } }
      );
      const vaultDoc = await vaultsCol.findOne(
        { productId: line.productId },
        { projection: { _id: 0 } }
      );

      let remainingStock = Math.max(
        0,
        (product?.stock ?? line.quantity) - line.quantity
      );

      if (vaultDoc) {
        try {
          const units = decryptVaultUnits(vaultDoc.encrypted);
          const availableUnits = units.filter((u) => u.status === "AVAILABLE");
          const toClaim = availableUnits.slice(0, line.quantity);
          const claimedIds = new Set(toClaim.map((u) => u.id));

          for (const unit of toClaim) {
            dispatchedForEmail.push({
              productTitle: line.title,
              sku: product?.sku || line.sku || line.productId,
              unit,
            });
          }

          // Remove purchased credentials from the encrypted vault
          const remainingUnits = units.filter((u) => !claimedIds.has(u.id));
          const reEncrypted = encryptVaultUnits(remainingUnits);
          const vaultRemaining = remainingUnits.filter(
            (u) => u.status === "AVAILABLE"
          ).length;

          await vaultsCol.updateOne(
            { productId: line.productId },
            {
              $set: {
                unitCount: remainingUnits.length,
                encrypted: reEncrypted,
                updatedAt: new Date().toISOString(),
              },
            }
          );

          if (units.length > 0) {
            remainingStock = vaultRemaining;
          }
        } catch {
          // Fall back to decrementing product.stock directly below
        }
      }

      await productsCol.updateOne(
        { id: line.productId },
        { $set: { stock: remainingStock } }
      );

      if (remainingStock <= settings.lowStockThreshold) {
        stockAlerts.push({
          title: line.title,
          sku: product?.sku || line.sku || line.productId,
          remaining: remainingStock,
        });
      }
    }

    // Send credential email to buyer via configured Admin SMTP + Discord alerts concurrently
    const itemsSummary = locked.items
      .map((i) => `${i.title} ×${i.quantity}`)
      .join(", ");

    const refCode = utr || txId || locked.txId || locked.utr;
    const emailResult = await sendCredentialDispatchEmail({
      settings,
      toEmail: locked.email,
      orderId: locked.id,
      famgatewayOrderId:
        locked.paymentMethod === "ATLOS_CRYPTO"
          ? "ATLOS CRYPTO"
          : manualApprove
            ? `MANUAL (${manualApprove.adminEmail})`
            : locked.famgatewayOrderId,
      utr: refCode,
      amountInr: locked.amountInr,
      amountUsd: locked.totalUsd,
      items: dispatchedForEmail,
    });

    const [salesAlert] = await Promise.all([
      sendDiscordSalesAlert({
        settings,
        orderId: locked.id,
        famgatewayOrderId:
          locked.paymentMethod === "ATLOS_CRYPTO"
            ? "ATLOS Crypto"
            : manualApprove
              ? `Manual Approval (${manualApprove.adminEmail})`
              : locked.famgatewayOrderId,
        utr: refCode,
        buyerEmail: locked.email,
        amountInr: locked.amountInr,
        amountUsd: locked.totalUsd,
        itemsSummary,
        emailSent: emailResult.sent,
        unitsRemoved: dispatchedForEmail.length,
      }),
      ...stockAlerts.map((alert) =>
        sendDiscordStockAlert({
          settings,
          productTitle: alert.title,
          sku: alert.sku,
          remainingStock: alert.remaining,
        })
      ),
    ]);

    const finalStatus =
      dispatchedForEmail.length > 0 && emailResult.sent
        ? "DISPATCHED"
        : dispatchedForEmail.length > 0
          ? "DISPATCHED"
          : "HANDOVER PENDING";

    const dispatchedCredentialsEncrypted =
      dispatchedForEmail.length > 0
        ? encryptSecretString(JSON.stringify(dispatchedForEmail))
        : undefined;

    const finalized = await ordersCol.findOneAndUpdate(
      { id: locked.id },
      {
        $set: {
          status: finalStatus,
          fulfillmentState: "FULFILLED",
          utr: refCode,
          ...(txId || locked.txId ? { txId: txId || locked.txId } : {}),
          approvalMode: manualApprove ? "MANUAL" : "AUTO",
          ...(manualApprove ? { approvedBy: manualApprove.adminEmail } : {}),
          paidAt: paidAt || locked.paidAt || new Date().toISOString(),
          emailSent: emailResult.sent,
          emailError: emailResult.error,
          discordNotified: salesAlert.ok,
          discordError: salesAlert.error,
          dispatchedCount: dispatchedForEmail.length,
          ...(dispatchedCredentialsEncrypted
            ? { dispatchedCredentialsEncrypted }
            : {}),
        },
      },
      { returnDocument: "after", projection: { _id: 0 } }
    );

    return finalized;
  } catch (err) {
    await ordersCol.updateOne(
      { id: locked.id, fulfillmentState: "FULFILLING" },
      { $set: { fulfillmentState: "PENDING_FULFILLMENT" } }
    );
    throw err;
  }
}
