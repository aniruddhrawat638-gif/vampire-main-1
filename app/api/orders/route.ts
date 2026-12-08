import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { getDatabaseIfAvailable } from "@/lib/mongodb";
import { getAuthenticatedOperator } from "@/lib/admin-auth";

export async function GET() {
  await connection();
  const auth = await getAuthenticatedOperator();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { db } = await getDatabaseIfAvailable();
  if (!db) {
    return NextResponse.json({ orders: [], dbConnected: false });
  }

  const orders = await db
    .collection("orders")
    .find({}, { projection: { _id: 0, receiptToken: 0, dispatchedCredentialsEncrypted: 0 } })
    .sort({ createdAt: -1 })
    .toArray();

  return NextResponse.json({ orders, dbConnected: true });
}

export async function POST(req: NextRequest) {
  const auth = await getAuthenticatedOperator();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json()) as {
    id: string;
    date: string;
    items: { title: string; priceUsd: number; quantity: number }[];
    totalUsd: number;
    status: string;
    email: string;
  };

  const { db } = await getDatabaseIfAvailable();
  if (db) {
    await db.collection("orders").insertOne({
      ...body,
      createdAt: new Date().toISOString(),
    });
  }

  return NextResponse.json({ saved: Boolean(db), order: body }, { status: 201 });
}
