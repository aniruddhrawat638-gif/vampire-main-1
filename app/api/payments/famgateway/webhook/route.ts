import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDatabaseIfAvailable } from "@/lib/mongodb";
import { loadAdminSettings } from "@/lib/settings";
import { checkFamGatewayStatus } from "@/lib/famgateway";
import { fulfillVerifiedOrder, StoredOrderDoc } from "@/lib/fulfillment";

interface WebhookPayload {
  order_id?: string;
  event?: string;
  status?: string;
  payment_status?: string;
  order_status?: string;
  utr?: string;
  transaction_id?: string;
  paid_at?: string;
  data?: {
    order_id?: string;
    status?: string;
    payment_status?: string;
    order_status?: string;
    utr?: string;
    transaction_id?: string;
    paid_at?: string;
  };
}

async function parseWebhookBody(req: NextRequest): Promise<{
  rawText: string;
  payload: WebhookPayload;
}> {
  const rawText = await req.text().catch(() => "");
  const contentType = req.headers.get("content-type") || "";

  if (contentType.includes("application/x-www-form-urlencoded")) {
    const params = new URLSearchParams(rawText);
    return {
      rawText,
      payload: {
        order_id: params.get("order_id") || undefined,
        event: params.get("event") || undefined,
        status: params.get("status") || undefined,
        payment_status: params.get("payment_status") || undefined,
        order_status: params.get("order_status") || undefined,
        utr: params.get("utr") || params.get("transaction_id") || undefined,
        paid_at: params.get("paid_at") || undefined,
      },
    };
  }

  try {
    const parsed = JSON.parse(rawText || "{}") as WebhookPayload;
    return { rawText, payload: parsed };
  } catch {
    return { rawText, payload: {} };
  }
}

function hasValidWebhookSignature(
  req: NextRequest,
  rawText: string,
  apiKey: string
): boolean {
  if (!apiKey || !rawText) return false;
  const sigHeader = (
    req.headers.get("x-famgateway-signature") ||
    req.headers.get("x-webhook-signature") ||
    ""
  ).trim();
  if (!sigHeader) return false;
  const cleanSig = sigHeader.replace(/^sha256=/i, "");
  const expected = crypto
    .createHmac("sha256", apiKey)
    .update(rawText)
    .digest("hex");
  const a = Buffer.from(cleanSig, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  const { db, error } = await getDatabaseIfAvailable();
  if (!db) {
    return NextResponse.json(
      { error: `MongoDB unavailable: ${error}` },
      { status: 503 }
    );
  }

  const { rawText, payload } = await parseWebhookBody(req);

  const famgatewayOrderId = (
    payload.order_id ||
    payload.data?.order_id ||
    req.nextUrl.searchParams.get("order_id") ||
    ""
  ).trim();

  if (!famgatewayOrderId) {
    return NextResponse.json(
      { error: "Missing order_id in FamGateway webhook payload." },
      { status: 400 }
    );
  }

  const order = await db
    .collection<StoredOrderDoc>("orders")
    .findOne(
      { $or: [{ famgatewayOrderId }, { id: famgatewayOrderId }] },
      { projection: { _id: 0 } }
    );

  if (!order) {
    return NextResponse.json(
      { error: "Order matching FamGateway order_id not found." },
      { status: 404 }
    );
  }

  if (order.fulfillmentState === "FULFILLED") {
    return NextResponse.json({ ok: true, alreadyFulfilled: true, orderId: order.id });
  }

  const settings = await loadAdminSettings(db);
  const sigVerified = hasValidWebhookSignature(
    req,
    rawText,
    settings.famgatewayApiKey
  );

  // Cross-verify directly against FamGateway API (or honor HMAC-signed success payload if API check fails transiently)
  let verifiedStatus: "SUCCESS" | "PENDING" | "EXPIRED" | "FAILED" = "PENDING";
  let utr =
    payload.utr ||
    payload.data?.utr ||
    payload.transaction_id ||
    payload.data?.transaction_id;
  let paidAt = payload.paid_at || payload.data?.paid_at;

  try {
    const verified = await checkFamGatewayStatus({
      settings,
      famgatewayOrderId: order.famgatewayOrderId || famgatewayOrderId,
    });
    verifiedStatus = verified.orderStatus;
    utr = verified.utr || utr;
    paidAt = verified.paidAt || paidAt;
  } catch {
    if (sigVerified) {
      const hookStatus = (
        payload.data?.payment_status ||
        payload.data?.order_status ||
        payload.data?.status ||
        payload.payment_status ||
        payload.order_status ||
        payload.status ||
        payload.event ||
        ""
      ).toUpperCase();
      if (
        hookStatus.includes("SUCCESS") ||
        hookStatus.includes("PAID") ||
        hookStatus.includes("COMPLETED")
      ) {
        verifiedStatus = "SUCCESS";
      } else if (hookStatus.includes("EXPIRED")) {
        verifiedStatus = "EXPIRED";
      } else if (hookStatus.includes("FAILED")) {
        verifiedStatus = "FAILED";
      }
    }
  }

  if (verifiedStatus === "EXPIRED" || verifiedStatus === "FAILED") {
    await db
      .collection("orders")
      .updateOne({ id: order.id }, { $set: { status: "EXPIRED" } });
    return NextResponse.json({
      ok: false,
      status: verifiedStatus,
      orderId: order.id,
    });
  }

  if (verifiedStatus !== "SUCCESS") {
    return NextResponse.json({
      ok: false,
      status: verifiedStatus,
      orderId: order.id,
    });
  }

  const fulfilled = await fulfillVerifiedOrder({
    db,
    orderId: order.id,
    utr,
    paidAt,
  });

  return NextResponse.json({
    ok: true,
    fulfilled: true,
    orderId: order.id,
    emailSent: fulfilled?.emailSent,
    discordNotified: fulfilled?.discordNotified,
  });
}
