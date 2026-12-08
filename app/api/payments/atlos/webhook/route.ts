import { NextRequest, NextResponse } from "next/server";
import { getDatabaseIfAvailable } from "@/lib/mongodb";
import { loadAdminSettings } from "@/lib/settings";
import { checkAtlosPaymentStatus } from "@/lib/atlos";
import { fulfillVerifiedOrder, StoredOrderDoc } from "@/lib/fulfillment";

interface AtlosWebhookPayload {
  OrderId?: string;
  orderId?: string;
  BlockchainHash?: string;
  TxId?: string;
  TransactionHash?: string;
  txHash?: string;
  txId?: string;
  Status?: number | string;
  status?: number | string;
}

export async function POST(req: NextRequest) {
  const { db, error } = await getDatabaseIfAvailable();
  if (!db) {
    return NextResponse.json(
      { error: `MongoDB unavailable: ${error}` },
      { status: 503 }
    );
  }

  const rawText = await req.text().catch(() => "");
  let payload: AtlosWebhookPayload = {};
  const contentType = req.headers.get("content-type") || "";
  if (contentType.includes("application/x-www-form-urlencoded")) {
    const params = new URLSearchParams(rawText);
    payload = {
      OrderId: params.get("OrderId") || params.get("orderId") || undefined,
      BlockchainHash:
        params.get("BlockchainHash") ||
        params.get("TxId") ||
        params.get("txHash") ||
        undefined,
      Status: params.get("Status") || params.get("status") || undefined,
    };
  } else {
    try {
      payload = JSON.parse(rawText || "{}") as AtlosWebhookPayload;
    } catch {
      payload = {};
    }
  }

  const orderId = (payload.OrderId || payload.orderId || "").trim();
  const txId = (
    payload.BlockchainHash ||
    payload.TxId ||
    payload.TransactionHash ||
    payload.txHash ||
    payload.txId ||
    ""
  ).trim();

  if (!orderId) {
    return NextResponse.json(
      { error: "Missing OrderId in ATLOS postback." },
      { status: 400 }
    );
  }

  const order = await db
    .collection<StoredOrderDoc>("orders")
    .findOne({ id: orderId }, { projection: { _id: 0 } });

  if (!order) {
    return NextResponse.json(
      { error: "Order not found for ATLOS postback." },
      { status: 404 }
    );
  }

  if (order.fulfillmentState === "FULFILLED") {
    return NextResponse.json({
      ok: true,
      alreadyFulfilled: true,
      orderId: order.id,
    });
  }

  const settings = await loadAdminSettings(db);
  const verified = await checkAtlosPaymentStatus({
    settings,
    orderId: order.id,
    txId: txId || order.txId,
    expectedUsd: order.totalUsd,
  });

  if (verified.orderStatus !== "SUCCESS") {
    return NextResponse.json({
      ok: false,
      status: verified.orderStatus,
      orderId: order.id,
    });
  }

  const refTx = verified.txId || txId || order.txId;
  const fulfilled = await fulfillVerifiedOrder({
    db,
    orderId: order.id,
    utr: refTx,
    txId: refTx,
    paidAt: verified.paidAt,
  });

  return NextResponse.json({
    ok: true,
    fulfilled: true,
    orderId: order.id,
    txId: refTx,
    emailSent: fulfilled?.emailSent,
    discordNotified: fulfilled?.discordNotified,
  });
}
