import { NextRequest, NextResponse } from "next/server";
import { getDatabaseIfAvailable } from "@/lib/mongodb";
import { getAuthenticatedOperator } from "@/lib/admin-auth";
import { loadAdminSettings } from "@/lib/settings";
import { checkFamGatewayStatus } from "@/lib/famgateway";
import { checkAtlosPaymentStatus } from "@/lib/atlos";
import {
  buildFulfilledOrderResponse,
  fulfillVerifiedOrder,
  sanitizeOrderForClient,
  StoredOrderDoc,
} from "@/lib/fulfillment";

export async function POST(
  req: NextRequest,
  ctx: RouteContext<"/api/orders/[id]/action">
) {
  const auth = await getAuthenticatedOperator();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as {
    action?: "verify" | "approve" | "expire";
    txId?: string;
    note?: string;
  };

  const { db, error } = await getDatabaseIfAvailable();
  if (!db) {
    return NextResponse.json(
      { error: `MongoDB unavailable: ${error}` },
      { status: 503 }
    );
  }

  const ordersCol = db.collection<StoredOrderDoc>("orders");
  const order = await ordersCol.findOne(
    { id },
    { projection: { _id: 0 } }
  );

  if (!order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  const suppliedRef = (body.txId || body.note || "").trim();
  if (suppliedRef && suppliedRef !== order.txId) {
    await ordersCol.updateOne(
      { id: order.id },
      { $set: { txId: suppliedRef } }
    );
    order.txId = suppliedRef;
  }

  if (body.action === "expire") {
    if (order.fulfillmentState === "FULFILLED") {
      return NextResponse.json(
        { error: "Cannot expire an already fulfilled order." },
        { status: 409 }
      );
    }
    await ordersCol.updateOne(
      { id: order.id },
      { $set: { status: "EXPIRED" } }
    );
    return NextResponse.json({
      ok: true,
      status: "EXPIRED",
      order: sanitizeOrderForClient({ ...order, status: "EXPIRED" }),
    });
  }

  if (order.fulfillmentState === "FULFILLED") {
    return NextResponse.json({
      ok: true,
      alreadyFulfilled: true,
      ...buildFulfilledOrderResponse(order, "", true),
    });
  }

  if (body.action === "approve") {
    const manualRef =
      suppliedRef ||
      order.txId ||
      order.utr ||
      `MANUAL-${auth.operator.email.split("@")[0].toUpperCase()}`;

    const fulfilled = await fulfillVerifiedOrder({
      db,
      orderId: order.id,
      utr: manualRef,
      txId: order.paymentMethod === "ATLOS_CRYPTO" ? manualRef : order.txId,
      paidAt: new Date().toISOString(),
      manualApprove: { adminEmail: auth.operator.email },
    });

    if (!fulfilled) {
      return NextResponse.json(
        { error: "Failed to manually approve and fulfill order." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      approvedManually: true,
      ...buildFulfilledOrderResponse(fulfilled, "", true),
    });
  }

  if (body.action === "verify") {
    const settings = await loadAdminSettings(db);

    if (
      order.paymentMethod === "ATLOS_CRYPTO" ||
      (!order.famgatewayOrderId && Boolean(suppliedRef || order.txId))
    ) {
      try {
        const atlos = await checkAtlosPaymentStatus({
          settings,
          orderId: order.id,
          txId: suppliedRef || order.txId,
          expectedUsd: order.totalUsd,
        });

        if (atlos.orderStatus === "SUCCESS") {
          const refTx = atlos.txId || suppliedRef || order.txId;
          const fulfilled = await fulfillVerifiedOrder({
            db,
            orderId: order.id,
            utr: refTx,
            txId: refTx,
            paidAt: atlos.paidAt,
          });
          if (fulfilled) {
            return NextResponse.json({
              ok: true,
              ...buildFulfilledOrderResponse(fulfilled, "", true),
            });
          }
        }

        return NextResponse.json({
          ok: true,
          paid: false,
          status: atlos.orderStatus,
          txId: atlos.txId || suppliedRef || order.txId,
          order: sanitizeOrderForClient(order),
        });
      } catch (err) {
        return NextResponse.json(
          {
            error:
              err instanceof Error
                ? err.message
                : "Failed to verify ATLOS crypto payment.",
          },
          { status: 400 }
        );
      }
    }

    if (!order.famgatewayOrderId) {
      return NextResponse.json(
        {
          error:
            "Order has no FamGateway ID or ATLOS payment reference. Use Manual Approve instead.",
        },
        { status: 400 }
      );
    }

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
          return NextResponse.json({
            ok: true,
            ...buildFulfilledOrderResponse(fulfilled, "", true),
          });
        }
      }

      if (
        fgStatus.orderStatus === "EXPIRED" ||
        fgStatus.orderStatus === "FAILED"
      ) {
        await ordersCol.updateOne(
          { id: order.id },
          { $set: { status: "EXPIRED" } }
        );
        return NextResponse.json({
          ok: true,
          paid: false,
          expired: true,
          status: "EXPIRED",
          order: sanitizeOrderForClient({ ...order, status: "EXPIRED" }),
        });
      }

      return NextResponse.json({
        ok: true,
        paid: false,
        status: fgStatus.orderStatus,
        order: sanitizeOrderForClient(order),
      });
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : "Failed to verify FamGateway UPI payment.",
        },
        { status: 400 }
      );
    }
  }

  return NextResponse.json({ error: "Unknown order action." }, { status: 400 });
}
