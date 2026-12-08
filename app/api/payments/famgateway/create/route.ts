import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDatabaseIfAvailable } from "@/lib/mongodb";
import { loadAdminSettings } from "@/lib/settings";
import { createFamGatewayOrder } from "@/lib/famgateway";
import {
  prepareCheckoutOrderItems,
  StoredOrderDoc,
} from "@/lib/fulfillment";

interface CreatePaymentBody {
  email: string;
  customerName?: string;
  customerPhone?: string;
  items: { productId: string; quantity: number }[];
}

export async function POST(req: NextRequest) {
  const { db, error } = await getDatabaseIfAvailable();
  if (!db) {
    return NextResponse.json(
      {
        error: `MongoDB unavailable (${error}). Start MongoDB or configure MONGODB_URI in .env.local.`,
      },
      { status: 503 }
    );
  }

  let body: CreatePaymentBody;
  try {
    body = (await req.json()) as CreatePaymentBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const email = (body.email || "").trim();
  if (!email || !email.includes("@")) {
    return NextResponse.json(
      { error: "A valid delivery email is required for credential dispatch." },
      { status: 400 }
    );
  }

  if (!Array.isArray(body.items) || body.items.length === 0) {
    return NextResponse.json(
      { error: "Your acquisition bag is empty." },
      { status: 400 }
    );
  }

  const prepared = await prepareCheckoutOrderItems(db, body.items);
  if (!prepared.ok) {
    return NextResponse.json(
      { error: prepared.error },
      { status: prepared.status }
    );
  }
  const { lineItems, totalUsd } = prepared;

  const settings = await loadAdminSettings(db);
  const amountInr = Number((totalUsd * settings.usdToInrRate).toFixed(2));
  if (amountInr <= 0) {
    return NextResponse.json(
      { error: "Order total is ₹0.00. UPI payment requires a payable amount greater than ₹0." },
      { status: 400 }
    );
  }

  const orderId = `VM-2026-${Math.floor(1000 + Math.random() * 9000)}`;
  const receiptToken = crypto.randomBytes(24).toString("hex");
  const origin = req.nextUrl.origin;
  const webhookUrl = `${origin}/api/payments/famgateway/webhook`;

  let fgOrder;
  try {
    fgOrder = await createFamGatewayOrder({
      settings,
      amountInr,
      customerName: (body.customerName || email.split("@")[0] || "Collector").trim(),
      customerEmail: email,
      customerPhone: body.customerPhone?.trim(),
      note: `Vampire Mart ${orderId}`,
      redirectUrl: `${origin}/?order=${encodeURIComponent(orderId)}&token=${encodeURIComponent(receiptToken)}`,
      webhookUrl,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to initialize FamGateway UPI payment.",
      },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const expiresAt =
    fgOrder.expiresAt || new Date(Date.now() + 5 * 60 * 1000).toISOString();

  const orderDoc: StoredOrderDoc = {
    id: orderId,
    date: now.slice(0, 10),
    email,
    customerName: body.customerName?.trim(),
    customerPhone: body.customerPhone?.trim(),
    items: lineItems,
    totalUsd,
    amountInr,
    paymentMethod: "FAMGATEWAY_UPI",
    famgatewayOrderId: fgOrder.orderId,
    qrUrl: fgOrder.qrUrl,
    checkoutUrl: fgOrder.checkoutUrl,
    upiIntent: fgOrder.upiIntent,
    expiresAt,
    expiresAtIst: fgOrder.expiresAtIst,
    receiptToken,
    status: "PAYMENT PENDING",
    fulfillmentState: "PENDING_FULFILLMENT",
    createdAt: now,
  };

  await db.collection<StoredOrderDoc>("orders").insertOne(orderDoc);

  return NextResponse.json(
    {
      orderId,
      famgatewayOrderId: fgOrder.orderId,
      amountInr,
      amountUsd: totalUsd,
      upiId: fgOrder.upiId,
      qrUrl: fgOrder.qrUrl,
      checkoutUrl: fgOrder.checkoutUrl,
      upiIntent: fgOrder.upiIntent,
      expiresAt,
      expiresAtIst: fgOrder.expiresAtIst,
      receiptToken,
      items: lineItems,
    },
    { status: 201 }
  );
}
