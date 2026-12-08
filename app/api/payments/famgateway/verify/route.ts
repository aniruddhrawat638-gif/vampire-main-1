import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { getDatabaseIfAvailable } from "@/lib/mongodb";
import { getAuthenticatedOperator } from "@/lib/admin-auth";
import { loadAdminSettings } from "@/lib/settings";
import { checkFamGatewayStatus } from "@/lib/famgateway";
import {
  buildFulfilledOrderResponse,
  fulfillVerifiedOrder,
  sanitizeOrderForClient,
  StoredOrderDoc,
} from "@/lib/fulfillment";

export async function GET(req: NextRequest) {
  await connection();
  const orderId = (req.nextUrl.searchParams.get("orderId") || "").trim();
  const token = (req.nextUrl.searchParams.get("token") || "").trim();
  const forceCheck = req.nextUrl.searchParams.get("forceCheck") === "1";

  if (!orderId) {
    return NextResponse.json(
      { error: "orderId query parameter is required." },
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

  const order = await db
    .collection<StoredOrderDoc>("orders")
    .findOne(
      { $or: [{ id: orderId }, { famgatewayOrderId: orderId }] },
      { projection: { _id: 0 } }
    );

  if (!order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  if (order.fulfillmentState === "FULFILLED") {
    const adminAuth = token ? null : await getAuthenticatedOperator();
    return NextResponse.json(
      buildFulfilledOrderResponse(order, token, Boolean(adminAuth))
    );
  }

  const sessionExpiresMs = order.expiresAt
    ? Date.parse(order.expiresAt)
    : Date.parse(order.createdAt) + 5 * 60 * 1000;
  const isLocallyExpired =
    Number.isFinite(sessionExpiresMs) && Date.now() > sessionExpiresMs;

  if (order.status === "EXPIRED" && !forceCheck) {
    return NextResponse.json({
      paid: false,
      status: "EXPIRED",
      expired: true,
      expiresAt: order.expiresAt || new Date(sessionExpiresMs).toISOString(),
      order: sanitizeOrderForClient(order),
    });
  }

  if (!order.famgatewayOrderId) {
    return NextResponse.json({
      paid: false,
      status: isLocallyExpired ? "EXPIRED" : "PENDING",
      expired: isLocallyExpired,
      expiresAt: order.expiresAt,
      order: sanitizeOrderForClient(order),
    });
  }

  const settings = await loadAdminSettings(db);

  try {
    const fgStatus = await checkFamGatewayStatus({
      settings,
      famgatewayOrderId: order.famgatewayOrderId,
    });

    if (fgStatus.orderStatus === "SUCCESS") {
      const fulfilled = await fulfillVerifiedOrder({
        db,
        orderId: order.id,
        utr: fgStatus.utr,
        paidAt: fgStatus.paidAt,
      });

      if (fulfilled) {
        const adminAuth = token ? null : await getAuthenticatedOperator();
        return NextResponse.json(
          buildFulfilledOrderResponse(fulfilled, token, Boolean(adminAuth))
        );
      }
    }

    if (
      fgStatus.orderStatus === "EXPIRED" ||
      fgStatus.orderStatus === "FAILED" ||
      isLocallyExpired
    ) {
      const expiredStatus =
        fgStatus.orderStatus === "FAILED" && !isLocallyExpired
          ? "FAILED"
          : "EXPIRED";
      await db
        .collection("orders")
        .updateOne({ id: order.id }, { $set: { status: "EXPIRED" } });

      return NextResponse.json({
        paid: false,
        status: expiredStatus,
        expired: true,
        expiresAt: order.expiresAt || new Date(sessionExpiresMs).toISOString(),
        order: sanitizeOrderForClient({ ...order, status: "EXPIRED" }),
      });
    }

    return NextResponse.json({
      paid: false,
      status: fgStatus.orderStatus,
      expired: false,
      expiresAt: order.expiresAt || new Date(sessionExpiresMs).toISOString(),
      order: sanitizeOrderForClient(order),
    });
  } catch (err) {
    if (isLocallyExpired) {
      await db
        .collection("orders")
        .updateOne({ id: order.id }, { $set: { status: "EXPIRED" } });
      return NextResponse.json({
        paid: false,
        status: "EXPIRED",
        expired: true,
        expiresAt: order.expiresAt || new Date(sessionExpiresMs).toISOString(),
        order: sanitizeOrderForClient({ ...order, status: "EXPIRED" }),
      });
    }

    return NextResponse.json(
      {
        paid: false,
        status: "PENDING",
        expired: false,
        expiresAt: order.expiresAt || new Date(sessionExpiresMs).toISOString(),
        verifyWarning:
          err instanceof Error
            ? err.message
            : "Unable to verify payment with FamGateway.",
        order: sanitizeOrderForClient(order),
      },
      { status: 200 }
    );
  }
}
