import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { getDatabaseIfAvailable } from "@/lib/mongodb";
import { getAuthenticatedOperator } from "@/lib/admin-auth";
import { loadAdminSettings } from "@/lib/settings";
import { checkAtlosPaymentStatus } from "@/lib/atlos";
import {
  buildFulfilledOrderResponse,
  fulfillVerifiedOrder,
  sanitizeOrderForClient,
  StoredOrderDoc,
} from "@/lib/fulfillment";

async function handleAtlosVerify(params: {
  orderId: string;
  txId: string;
  token: string;
  forceCheck: boolean;
}) {
  const { orderId, txId, token, forceCheck } = params;

  if (!orderId) {
    return NextResponse.json(
      { error: "orderId is required." },
      { status: 400 }
    );
  }

  const { db, error } = await getDatabaseIfAvailable();
  if (!db) {
    return NextResponse.json(
      { error: `MongoDB unavailable: ${error}` },
      { status: 503 }
    );
  }

  const ordersCol = db.collection<StoredOrderDoc>("orders");
  const order = await ordersCol.findOne(
    { id: orderId },
    { projection: { _id: 0 } }
  );

  if (!order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  if (txId && txId !== order.txId) {
    await ordersCol.updateOne({ id: order.id }, { $set: { txId } });
    order.txId = txId;
  }

  if (order.fulfillmentState === "FULFILLED") {
    const adminAuth = token ? null : await getAuthenticatedOperator();
    return NextResponse.json(
      buildFulfilledOrderResponse(order, token, Boolean(adminAuth))
    );
  }

  const sessionExpiresMs = order.expiresAt
    ? Date.parse(order.expiresAt)
    : Date.parse(order.createdAt) + 15 * 60 * 1000;
  const isLocallyExpired =
    Number.isFinite(sessionExpiresMs) && Date.now() > sessionExpiresMs;

  if (order.status === "EXPIRED" && !forceCheck && !txId) {
    return NextResponse.json({
      paid: false,
      status: "EXPIRED",
      expired: true,
      expiresAt: order.expiresAt || new Date(sessionExpiresMs).toISOString(),
      order: sanitizeOrderForClient(order),
    });
  }

  const settings = await loadAdminSettings(db);
  const effectiveTxId = txId || order.txId;

  try {
    const result = await checkAtlosPaymentStatus({
      settings,
      orderId: order.id,
      txId: effectiveTxId,
      expectedUsd: order.totalUsd,
    });

    if (result.orderStatus === "SUCCESS") {
      const refTx = result.txId || effectiveTxId;
      const fulfilled = await fulfillVerifiedOrder({
        db,
        orderId: order.id,
        utr: refTx,
        txId: refTx,
        paidAt: result.paidAt,
      });

      if (fulfilled) {
        const adminAuth = token ? null : await getAuthenticatedOperator();
        return NextResponse.json(
          buildFulfilledOrderResponse(fulfilled, token, Boolean(adminAuth))
        );
      }
    }

    if (result.orderStatus === "FAILED" || (isLocallyExpired && !effectiveTxId)) {
      await ordersCol.updateOne(
        { id: order.id },
        { $set: { status: "EXPIRED" } }
      );
      return NextResponse.json({
        paid: false,
        status: result.orderStatus === "FAILED" ? "FAILED" : "EXPIRED",
        expired: true,
        expiresAt: order.expiresAt || new Date(sessionExpiresMs).toISOString(),
        order: sanitizeOrderForClient({ ...order, status: "EXPIRED" }),
      });
    }

    return NextResponse.json({
      paid: false,
      status: result.orderStatus,
      txId: result.txId || effectiveTxId,
      expired: false,
      expiresAt: order.expiresAt || new Date(sessionExpiresMs).toISOString(),
      order: sanitizeOrderForClient(order),
    });
  } catch (err) {
    return NextResponse.json(
      {
        paid: false,
        status: "PENDING",
        expired: false,
        txId: effectiveTxId,
        expiresAt: order.expiresAt || new Date(sessionExpiresMs).toISOString(),
        verifyWarning:
          err instanceof Error
            ? err.message
            : "Unable to verify crypto transaction with ATLOS.",
        order: sanitizeOrderForClient(order),
      },
      { status: 200 }
    );
  }
}

export async function GET(req: NextRequest) {
  await connection();
  return handleAtlosVerify({
    orderId: (req.nextUrl.searchParams.get("orderId") || "").trim(),
    txId: (req.nextUrl.searchParams.get("txId") || "").trim(),
    token: (req.nextUrl.searchParams.get("token") || "").trim(),
    forceCheck: req.nextUrl.searchParams.get("forceCheck") === "1",
  });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    orderId?: string;
    txId?: string;
    token?: string;
    forceCheck?: boolean;
  };
  return handleAtlosVerify({
    orderId: (body.orderId || "").trim(),
    txId: (body.txId || "").trim(),
    token: (body.token || "").trim(),
    forceCheck: Boolean(body.forceCheck ?? true),
  });
}
