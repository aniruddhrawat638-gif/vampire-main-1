import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import type { Filter } from "mongodb";
import {
  BadgeType,
  Category,
  CustodyType,
  INITIAL_PRODUCTS,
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
import { ensureSeedProducts } from "@/lib/db-seed";
import { loadAdminSettings } from "@/lib/settings";
import { sendDiscordDropAlert } from "@/lib/discord";
import { getAuthenticatedOperator } from "@/lib/admin-auth";

const PLATFORM_IMAGE_MAP: Record<string, string> = {
  Valorant: "/images/division-gaming.jpg",
  "CS2 Heritage": "/images/hero-vault.jpg",
  Minecraft: "/images/product-voxel.jpg",
  "GTA VI": "/images/product-vice.jpg",
  "Steam Vault": "/images/vault-box.jpg",
  "League of Legends": "/images/division-gaming.jpg",
  "Netflix 4K": "/images/division-ott.jpg",
  "Discord Nitro": "/images/product-nitro.jpg",
  "Spotify HiFi": "/images/hero-vault.jpg",
};

export async function GET(req: NextRequest) {
  await connection();

  const wantsDrafts = req.nextUrl.searchParams.get("includeDrafts") === "1";
  const auth = wantsDrafts ? await getAuthenticatedOperator() : null;
  const includeDrafts = Boolean(wantsDrafts && auth);
  const { db, error } = await getDatabaseIfAvailable();

  if (!db) {
    const settings = await loadAdminSettings(null);
    return NextResponse.json({
      products: INITIAL_PRODUCTS.map((p) => ({
        ...p,
        status: "published" as const,
        hasEncryptedVault: true,
      })),
      usdToInrRate: settings.usdToInrRate,
      atlosEnabled: Boolean(settings.atlosMerchantId && settings.atlosApiSecret),
      atlosMerchantId: settings.atlosMerchantId || "",
      atlosWidgetUrl:
        settings.atlosWidgetUrl || "https://atlos.io/packages/app/atlos.js",
      dbConnected: false,
      dbError: error,
    });
  }

  await ensureSeedProducts(db);
  const settings = await loadAdminSettings(db);

  const filter: Filter<Product> = includeDrafts
    ? {}
    : { $or: [{ status: "published" as const }, { status: { $exists: false } }] };

  const docs = await db
    .collection<Product>("products")
    .find(filter, { projection: { _id: 0 } })
    .sort({ createdAt: -1 })
    .toArray();

  return NextResponse.json({
    products: docs,
    usdToInrRate: settings.usdToInrRate,
    atlosEnabled: Boolean(settings.atlosMerchantId && settings.atlosApiSecret),
    atlosMerchantId: settings.atlosMerchantId || "",
    atlosWidgetUrl:
      settings.atlosWidgetUrl || "https://atlos.io/packages/app/atlos.js",
    dbConnected: true,
    dbError: null,
  });
}

interface CreateProductBody {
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

export async function POST(req: NextRequest) {
  const auth = await getAuthenticatedOperator();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: CreateProductBody;
  try {
    body = (await req.json()) as CreateProductBody;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body" },
      { status: 400 }
    );
  }

  const title = (body.title || "").trim();
  const summary = (body.summary || "").trim();
  if (!title || !summary) {
    return NextResponse.json(
      { error: "Account title and editorial summary are required." },
      { status: 400 }
    );
  }

  const { db, error } = await getDatabaseIfAvailable();
  if (!db) {
    return NextResponse.json(
      {
        error: `MongoDB is not reachable (${error}). Start MongoDB or set MONGODB_URI in .env.local.`,
      },
      { status: 503 }
    );
  }

  const num = Date.now().toString().slice(-4);
  const id = `vm-${num}`;
  const sku = `#MN-${num}`;
  const slug = `${title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")}-${num}`;

  const category: Category = body.category === "OTT" ? "OTT" : "GAMING";
  const region: RegionType = body.region || "Global";
  const platform = (
    body.platform || (category === "OTT" ? "Netflix 4K" : "Valorant")
  ).trim();
  const fallbackImage =
    PLATFORM_IMAGE_MAP[platform] ||
    (category === "OTT" ? "/images/division-ott.jpg" : "/images/division-gaming.jpg");
  const customImage = (body.image || "").trim();
  const image = customImage || fallbackImage;

  const cleanedGallery = Array.isArray(body.gallery)
    ? body.gallery.map((g) => g.trim()).filter(Boolean)
    : [];
  const gallery =
    cleanedGallery.length > 0
      ? cleanedGallery
      : [image, "/images/hero-vault.jpg", "/images/vault-box.jpg"];

  const units = normalizeUnits(body.credentialsList, body.credentials);
  const availableCount = units.filter((u) => u.status === "AVAILABLE").length;
  const hasAnyOge = units.some((u) => Boolean(u.originalEmail));

  const custody: CustodyType =
    category === "OTT"
      ? "12M Warranty"
      : hasAnyOge
        ? "Original (OGE)"
        : "Full Ownership";

  const settings = await loadAdminSettings(db);
  const priceUsd = resolveProductPriceUsd({
    priceUsd: body.priceUsd,
    priceInr: body.priceInr,
    fallbackUsd: 100,
    usdToInrRate: settings.usdToInrRate,
  });
  const badge: BadgeType = body.badge ?? null;
  const status = body.status === "draft" ? "draft" : "published";
  const now = new Date().toISOString();

  const productDoc: Product & { createdAt: string } = {
    id,
    sku,
    slug,
    title,
    priceUsd,
    category,
    badge,
    region,
    custody,
    platform,
    status,
    hasEncryptedVault: true,
    broadcastDiscord: Boolean(body.broadcastDiscord),
    shortDesc: `${platform} · ${region} · ${custody}`,
    longDesc: summary,
    image,
    gallery,
    featured: status === "published",
    isNewDrop: true,
    stock: Math.max(0, availableCount),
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
    transferNote:
      "Credentials remain encrypted with AES-256-GCM inside the Vampire Mart MongoDB Vault until buyer acquisition clears escrow.",
    ctaLabel: category === "OTT" ? "ACQUIRE SUITE" : "ACQUIRE ACCOUNT",
    specs: [
      `${platform} (${region})`,
      `Custody: ${custody}`,
      `${units.length} Encrypted Vault Unit${units.length === 1 ? "" : "s"}`,
      "Verified Escrow Protection",
    ],
    createdAt: now,
  };

  const encrypted = encryptVaultUnits(units);

  await db.collection("products").insertOne(productDoc);
  await db.collection("credential_vaults").insertOne({
    productId: id,
    sku,
    unitCount: units.length,
    encrypted,
    createdAt: now,
  });

  if (status === "published" && body.broadcastDiscord) {
    await sendDiscordDropAlert({
      settings,
      title: productDoc.title,
      sku: productDoc.sku,
      category: productDoc.category,
      priceUsd: productDoc.priceUsd,
      stock: productDoc.stock,
    });
  }

  return NextResponse.json(
    {
      product: productDoc,
      vaultStored: true,
      unitCount: units.length,
      algorithm: encrypted.algorithm,
      keyFingerprint: encrypted.keyFingerprint,
      sku,
    },
    { status: 201 }
  );
}
