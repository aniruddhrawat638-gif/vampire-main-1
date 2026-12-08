import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import {
  decryptVaultUnits,
  EncryptedVaultBlob,
  encryptVaultUnits,
} from "@/lib/crypto";
import { getDatabaseIfAvailable } from "@/lib/mongodb";
import { getAuthenticatedOperator } from "@/lib/admin-auth";

interface VaultDoc {
  productId: string;
  sku: string;
  unitCount?: number;
  encrypted: EncryptedVaultBlob;
  createdAt: string;
}

export async function GET(
  _req: NextRequest,
  ctx: RouteContext<"/api/products/[id]/credentials">
) {
  await connection();
  const auth = await getAuthenticatedOperator();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await ctx.params;
  const { db, error } = await getDatabaseIfAvailable();

  if (!db) {
    return NextResponse.json(
      { error: `MongoDB unavailable: ${error}` },
      { status: 503 }
    );
  }

  const doc = await db
    .collection<VaultDoc>("credential_vaults")
    .findOne({ productId: id }, { projection: { _id: 0 } });

  if (!doc) {
    return NextResponse.json(
      { error: "Encrypted vault record not found." },
      { status: 404 }
    );
  }

  return NextResponse.json({
    productId: doc.productId,
    sku: doc.sku,
    unitCount: doc.unitCount ?? 1,
    algorithm: doc.encrypted.algorithm,
    iv: doc.encrypted.iv,
    authTag: doc.encrypted.authTag,
    ciphertextPreview: `${doc.encrypted.ciphertext.slice(0, 44)}...`,
    keyFingerprint: doc.encrypted.keyFingerprint,
    createdAt: doc.createdAt,
  });
}

export async function POST(
  _req: NextRequest,
  ctx: RouteContext<"/api/products/[id]/credentials">
) {
  const auth = await getAuthenticatedOperator();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await ctx.params;
  const { db, error } = await getDatabaseIfAvailable();

  if (!db) {
    return NextResponse.json(
      { error: `MongoDB unavailable: ${error}` },
      { status: 503 }
    );
  }

  const doc = await db
    .collection<VaultDoc>("credential_vaults")
    .findOne({ productId: id }, { projection: { _id: 0 } });

  if (!doc) {
    return NextResponse.json(
      { error: "Encrypted vault record not found." },
      { status: 404 }
    );
  }

  try {
    const units = decryptVaultUnits(doc.encrypted);
    return NextResponse.json({
      productId: doc.productId,
      sku: doc.sku,
      unitCount: units.length,
      algorithm: doc.encrypted.algorithm,
      keyFingerprint: doc.encrypted.keyFingerprint,
      units,
      decrypted: units[0] ?? null,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to decrypt vault payload. Verify VAULT_ENCRYPTION_KEY." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  ctx: RouteContext<"/api/products/[id]/credentials">
) {
  const auth = await getAuthenticatedOperator();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await ctx.params;
  const unitId = (req.nextUrl.searchParams.get("unitId") || "").trim();
  const clearAll = req.nextUrl.searchParams.get("clearAll") === "1";

  const { db, error } = await getDatabaseIfAvailable();
  if (!db) {
    return NextResponse.json(
      { error: `MongoDB unavailable: ${error}` },
      { status: 503 }
    );
  }

  const vaultsCol = db.collection<VaultDoc>("credential_vaults");
  const productsCol = db.collection("products");

  const doc = await vaultsCol.findOne(
    { productId: id },
    { projection: { _id: 0 } }
  );

  if (!doc) {
    await productsCol.updateOne({ id }, { $set: { stock: 0 } });
    return NextResponse.json({
      ok: true,
      productId: id,
      units: [],
      unitCount: 0,
      remainingStock: 0,
    });
  }

  let nextUnits: ReturnType<typeof decryptVaultUnits> = [];
  if (!clearAll) {
    try {
      const current = decryptVaultUnits(doc.encrypted);
      nextUnits = unitId
        ? current.filter((u) => u.id !== unitId)
        : current;
    } catch {
      return NextResponse.json(
        { error: "Failed to decrypt vault payload before updating units." },
        { status: 500 }
      );
    }
  }

  const reEncrypted = encryptVaultUnits(nextUnits);
  const remainingStock = nextUnits.filter(
    (u) => u.status === "AVAILABLE"
  ).length;

  await vaultsCol.updateOne(
    { productId: id },
    {
      $set: {
        unitCount: nextUnits.length,
        encrypted: reEncrypted,
        updatedAt: new Date().toISOString(),
      },
    }
  );

  await productsCol.updateOne({ id }, { $set: { stock: remainingStock } });

  return NextResponse.json({
    ok: true,
    productId: id,
    units: nextUnits,
    unitCount: nextUnits.length,
    remainingStock,
    algorithm: reEncrypted.algorithm,
    keyFingerprint: reEncrypted.keyFingerprint,
  });
}
