import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import {
  BadgeType,
  Category,
  CustodyType,
  Product,
  RegionType,
  resolveProductPriceUsd,
} from "@/lib/catalog";
import {
  encryptVaultUnits,
  VaultCredentials,
  VaultCredentialUnit,
} from "@/lib/crypto";
import { getDatabaseIfAvailable } from "@/lib/mongodb";
import { getAuthenticatedOperator } from "@/lib/admin-auth";
import { loadAdminSettings } from "@/lib/settings";

export async function GET(
  _req: NextRequest,
  ctx: RouteContext<"/api/products/[id]">
) {
  await connection();
  const { id } = await ctx.params;
  const { db, error } = await getDatabaseIfAvailable();

  if (!db) {
    return NextResponse.json(
      { error: `MongoDB unavailable: ${error}` },
      { status: 503 }
    );
  }

  const product = await db
    .collection<Product>("products")
    .findOne({ id }, { projection: { _id: 0 } });

  if (!product) {
    return NextResponse.json({ error: "Product not found." }, { status: 404 });
  }

  if (product.status === "draft") {
    const auth = await getAuthenticatedOperator();
    if (!auth) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }
  }

  return NextResponse.json({ product });
}

interface UpdateProductBody {
  title: string;
  category: Category;
  platform: string;
  region: RegionType;
  priceUsd: number;
  priceInr?: number;
  badge: BadgeType;
  summary: string;
  image?: string;
  gallery?: string[];
  status?: "published" | "draft";
  broadcastDiscord?: boolean;
  updateCredentials?: boolean;
  credentials?: VaultCredentials;
  credentialsList?: VaultCredentialUnit[];
}

function normalizeUnits(
  list?: VaultCredentialUnit[],
  single?: VaultCredentials
): VaultCredentialUnit[] {
  if (Array.isArray(list)) {
    return list.map((u, idx) => ({
      id: u.id || `unit-${idx + 1}`,
      label: (u.label || `Unit #${String(idx + 1).padStart(2, "0")}`).trim(),
      username: (u.username || "").trim(),
      password: u.password || "",
      originalEmail: (u.originalEmail || "").trim(),
      emailPasswordOrPin: u.emailPasswordOrPin || "",
      backupCodes: (u.backupCodes || "").trim(),
      status: u.status === "DISPATCHED" ? "DISPATCHED" : "AVAILABLE",
    }));
  }

  return [
    {
      id: "unit-1",
      label: "Unit #01",
      username: (single?.username || "").trim(),
      password: single?.password || "",
      originalEmail: (single?.originalEmail || "").trim(),
      emailPasswordOrPin: single?.emailPasswordOrPin || "",
      backupCodes: (single?.backupCodes || "").trim(),
      status: "AVAILABLE",
    },
  ];
}

export async function PUT(
  req: NextRequest,
  ctx: RouteContext<"/api/products/[id]">
) {
  const auth = await getAuthenticatedOperator();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { id } = await ctx.params;
  const { db, error } = await getDatabaseIfAvailable();

  if (!db) {
    return NextResponse.json(
      {
        error: `MongoDB is not reachable (${error}). Start MongoDB or set MONGODB_URI in .env.local.`,
      },
      { status: 503 }
    );
  }

  let body: UpdateProductBody;
  try {
    body = (await req.json()) as UpdateProductBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const existing = await db
    .collection<Product>("products")
    .findOne({ id }, { projection: { _id: 0 } });

  if (!existing) {
    return NextResponse.json({ error: "Product not found." }, { status: 404 });
  }

  const title = (body.title || existing.title).trim();
  const summary = (body.summary || existing.longDesc).trim();
  const category: Category = body.category === "OTT" ? "OTT" : "GAMING";
  const region: RegionType = body.region || existing.region;
  const platform = (body.platform || existing.platform || "Valorant").trim();
  const settings = await loadAdminSettings(db);
  const priceUsd = resolveProductPriceUsd({
    priceUsd: body.priceUsd,
    priceInr: body.priceInr,
    fallbackUsd: existing.priceUsd,
    usdToInrRate: settings.usdToInrRate,
  });
  const badge: BadgeType = body.badge === undefined ? existing.badge : body.badge;
  const status = body.status === "draft" ? "draft" : "published";

  const image = (body.image || "").trim() || existing.image;
  const cleanedGallery = Array.isArray(body.gallery)
    ? body.gallery.map((g) => g.trim()).filter(Boolean)
    : [];
  const gallery =
    cleanedGallery.length > 0
      ? cleanedGallery
      : existing.gallery?.length
        ? [image, ...existing.gallery.slice(1)]
        : [image, "/images/hero-vault.jpg", "/images/vault-box.jpg"];

  const units =
    body.updateCredentials &&
    (Array.isArray(body.credentialsList) || body.credentials)
      ? normalizeUnits(body.credentialsList, body.credentials)
      : null;

  const availableCount = units
    ? units.filter((u) => u.status === "AVAILABLE").length
    : existing.stock;

  const hasAnyOge = units
    ? units.some((u) => Boolean(u.originalEmail))
    : Boolean(body.credentials?.originalEmail);

  const custody: CustodyType =
    category === "OTT"
      ? "12M Warranty"
      : hasAnyOge
        ? "Original (OGE)"
        : existing.custody;

  const updatedProduct: Product = {
    ...existing,
    title,
    priceUsd,
    category,
    badge,
    region,
    custody,
    platform,
    status,
    stock: Math.max(0, availableCount),
    featured: status === "published",
    broadcastDiscord: Boolean(body.broadcastDiscord),
    shortDesc: `${platform} · ${region} · ${custody}`,
    longDesc: summary,
    image,
    gallery,
    deliveryMethod:
      badge === "INSTANT DISPATCH"
        ? "Instant Automated Vault Dispatch"
        : "Escrow Concierge Handover",
    warranty:
      category === "OTT"
        ? "12-Month Full Replacement Warranty"
        : "Lifetime Provenance Guarantee",
    provenance: `${platform} · ${region} · AES-256 Encrypted Custody`,
    metaGrid: [
      { label: "REGION", value: region },
      { label: "PLATFORM", value: platform },
      { label: "EMAIL CUSTODY", value: custody },
      {
        label: "ESCROW WINDOW",
        value: badge === "INSTANT DISPATCH" ? "Instant" : "72 Hours",
      },
    ],
    highlights: summary,
    ctaLabel: category === "OTT" ? "ACQUIRE SUITE" : "ACQUIRE ACCOUNT",
    specs: [
      `${platform} (${region})`,
      `Custody: ${custody}`,
      "AES-256-GCM Encrypted Credential Vault",
      "Verified Escrow Protection",
    ],
  };

  await db
    .collection("products")
    .updateOne({ id }, { $set: updatedProduct });

  let vaultUpdated = false;
  let algorithm: string | undefined;
  let keyFingerprint: string | undefined;

  if (units) {
    const encrypted = encryptVaultUnits(units);
    await db.collection("credential_vaults").updateOne(
      { productId: id },
      {
        $set: {
          productId: id,
          sku: existing.sku,
          unitCount: units.length,
          encrypted,
          updatedAt: new Date().toISOString(),
        },
        $setOnInsert: {
          createdAt: new Date().toISOString(),
        },
      },
      { upsert: true }
    );
    vaultUpdated = true;
    algorithm = encrypted.algorithm;
    keyFingerprint = encrypted.keyFingerprint;
  }

  return NextResponse.json({
    product: updatedProduct,
    vaultUpdated,
    unitCount: units?.length,
    algorithm,
    keyFingerprint,
  });
}

export async function DELETE(
  _req: NextRequest,
  ctx: RouteContext<"/api/products/[id]">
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

  await db.collection("products").deleteOne({ id });
  await db.collection("credential_vaults").deleteOne({ productId: id });

  return NextResponse.json({ deleted: true, id });
}

export async function PATCH(
  req: NextRequest,
  ctx: RouteContext<"/api/products/[id]">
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

  const body = (await req.json()) as { status?: "published" | "draft" };
  const status = body.status === "draft" ? "draft" : "published";

  await db
    .collection("products")
    .updateOne({ id }, { $set: { status, featured: status === "published" } });

  return NextResponse.json({ updated: true, id, status });
}
