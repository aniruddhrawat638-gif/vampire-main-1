import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDatabaseIfAvailable } from "@/lib/mongodb";
import { loadAdminSettings } from "@/lib/settings";
import {
  prepareCheckoutOrderItems,
  StoredOrderDoc,
} from "@/lib/fulfillment";

interface CreateAtlosPaymentBody {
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

  let body: CreateAtlosPaymentBody;
  try {
    body = (await req.json()) as CreateAtlosPaymentBody;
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

  const settings = await loadAdminSettings(db);
  if (!settings.atlosMerchantId || !settings.atlosApiSecret) {
    return NextResponse.json(
      {
        error:
          "ATLOS Crypto is not configured. Add Merchant ID and ApiSecret in Admin Console -> Integrations & Email.",
      },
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
  if (totalUsd <= 0) {
    return NextResponse.json(
      { error: "Crypto checkout requires an order amount greater than $0.00." },
      { status: 400 }
    );
  }

  const amountUsd = Number(totalUsd.toFixed(2)) || Number(totalUsd.toFixed(4));
  const amountInr = Number((totalUsd * settings.usdToInrRate).toFixed(2));
  const orderId = `VM-2026-${Math.floor(1000 + Math.random() * 9000)}`;
  const receiptToken = crypto.randomBytes(24).toString("hex");
  const origin = req.nextUrl.origin;
  const postbackUrl = `${origin}/api/payments/atlos/webhook`;
  const now = new Date().toISOString();
  // 15-minute window for on-chain crypto transfer & confirmations
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  const orderDoc: StoredOrderDoc = {
    id: orderId,
    date: now.slice(0, 10),
    email,
    customerName: body.customerName?.trim(),
    customerPhone: body.customerPhone?.trim(),
    items: lineItems,
    totalUsd,
    amountInr,
    paymentMethod: "ATLOS_CRYPTO",
    atlosMerchantId: settings.atlosMerchantId,
    expiresAt,
    receiptToken,
    status: "PAYMENT PENDING",
    fulfillmentState: "PENDING_FULFILLMENT",
    createdAt: now,
  };

  await db.collection<StoredOrderDoc>("orders").insertOne(orderDoc);

  return NextResponse.json(
    {
      orderId,
      paymentMethod: "ATLOS_CRYPTO",
      merchantId: settings.atlosMerchantId,
      amountUsd,
      amountInr,
      postbackUrl,
      expiresAt,
      receiptToken,
      items: lineItems,
    },
    { status: 201 }
  );
}
