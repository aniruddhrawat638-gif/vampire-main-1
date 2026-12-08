"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  BadgeType,
  Category,
  Product,
  RegionType,
  resolveProductPriceUsd,
} from "@/lib/catalog";
import { CredentialUnitInput, useStore } from "@/components/StoreProvider";
import { uploadImageFile } from "@/lib/upload-client";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Overlays } from "@/components/Overlays";
import { ArrowLeftIcon, EyeIcon, EyeOffIcon } from "@/components/Icons";

const GAMING_PLATFORMS = [
  "Valorant",
  "CS2 Heritage",
  "Minecraft",
  "GTA VI",
  "Steam Vault",
  "League of Legends",
];

const OTT_PLATFORMS = ["Netflix 4K", "Discord Nitro", "Spotify HiFi"];

const PRESET_GALLERY = [
  { label: "Gaming Library", url: "/images/division-gaming.jpg" },
  { label: "OTT Cinema", url: "/images/division-ott.jpg" },
  { label: "Voxel Art", url: "/images/product-voxel.jpg" },
  { label: "Vice Action", url: "/images/product-vice.jpg" },
  { label: "Nitro Badge", url: "/images/product-nitro.jpg" },
  { label: "Vault Controller", url: "/images/hero-vault.jpg" },
  { label: "Vault Box", url: "/images/vault-box.jpg" },
];

function createEmptyUnit(index: number, uniqueSuffix?: string): CredentialUnitInput {
  return {
    id: uniqueSuffix ? `unit-${uniqueSuffix}-${index}` : `unit-${index}`,
    label: `Unit #${String(index).padStart(2, "0")}`,
    username: "",
    password: "",
    originalEmail: "",
    emailPasswordOrPin: "",
    backupCodes: "",
    status: "AVAILABLE",
  };
}

interface AdminAccountFormProps {
  mode: "create" | "edit";
  existingProduct?: Product | null;
  portalBasePath: string;
}

export function AdminAccountForm({
  mode,
  existingProduct = null,
  portalBasePath,
}: AdminAccountFormProps) {
  const {
    createVaultListing,
    updateVaultListing,
    dbConnected,
    dbError,
    usdToInrRate,
    allProductsIncludingDrafts,
    loadAdminData,
  } = useStore();

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const nextSkuNumber = useMemo(() => {
    if (mode === "edit" && existingProduct) {
      return existingProduct.sku;
    }
    const base = 43 + allProductsIncludingDrafts.length;
    return `#MN-${String(base).padStart(4, "0")}`;
  }, [mode, existingProduct, allProductsIncludingDrafts.length]);

  const initialCategory: Category = existingProduct?.category ?? "GAMING";
  const initialPlatform =
    existingProduct?.platform ||
    (initialCategory === "OTT" ? OTT_PLATFORMS[0] : GAMING_PLATFORMS[0]);

  const [title, setTitle] = useState(existingProduct?.title ?? "");
  const [category, setCategory] = useState<Category>(initialCategory);
  const [platform, setPlatform] = useState(initialPlatform);
  const [region, setRegion] = useState<RegionType>(
    existingProduct?.region ?? "Europe (EUW)"
  );
  const [priceUsd, setPriceUsd] = useState(() => {
    if (!existingProduct) return "680.00";
    if (existingProduct.priceUsd === 0) return "0";
    return existingProduct.priceUsd < 1
      ? existingProduct.priceUsd.toFixed(4)
      : existingProduct.priceUsd.toFixed(2);
  });
  const [priceInr, setPriceInr] = useState(() => {
    const baseUsd = existingProduct ? existingProduct.priceUsd : 680;
    const rawInr = baseUsd * usdToInrRate;
    if (rawInr === 0) return "0";
    return rawInr < 1 ? rawInr.toFixed(2) : String(Math.round(rawInr));
  });
  const [activePriceInput, setActivePriceInput] = useState<"usd" | "inr">("usd");
  const [badge, setBadge] = useState<BadgeType>(
    existingProduct ? existingProduct.badge : "1 OF 1 ARCHIVE"
  );
  const [summary, setSummary] = useState(
    existingProduct?.longDesc ?? existingProduct?.shortDesc ?? ""
  );

  // Custom images: 3 gallery slots (slot 0 = primary cover)
  const [gallerySlots, setGallerySlots] = useState<[string, string, string]>(() => {
    if (existingProduct) {
      const g = existingProduct.gallery?.length
        ? existingProduct.gallery
        : [existingProduct.image];
      return [
        g[0] || existingProduct.image,
        g[1] || "/images/hero-vault.jpg",
        g[2] || "/images/vault-box.jpg",
      ];
    }
    return [
      "/images/division-gaming.jpg",
      "/images/hero-vault.jpg",
      "/images/vault-box.jpg",
    ];
  });
  const [activeImageSlot, setActiveImageSlot] = useState<0 | 1 | 2>(0);
  const [uploadingSlot, setUploadingSlot] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Multi-unit encrypted credentials list
  const [credentialUnits, setCredentialUnits] = useState<CredentialUnitInput[]>([
    createEmptyUnit(1),
  ]);
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>(
    {}
  );
  const [broadcastDiscord, setBroadcastDiscord] = useState(
    existingProduct?.broadcastDiscord ?? true
  );
  const [rotateCredentials, setRotateCredentials] = useState(mode === "create");
  const [loadingCredentials, setLoadingCredentials] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [resultBanner, setResultBanner] = useState<{
    type: "success" | "error";
    message: string;
    slug?: string;
    meta?: string;
  } | null>(null);

  // Load existing decrypted credential units when editing
  useEffect(() => {
    if (mode !== "edit" || !existingProduct) return;
    let active = true;
    const loadCreds = async () => {
      setLoadingCredentials(true);
      try {
        const res = await fetch(
          `/api/products/${encodeURIComponent(existingProduct.id)}/credentials`,
          { method: "POST" }
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          units?: CredentialUnitInput[];
          decrypted?: {
            username?: string;
            password?: string;
            originalEmail?: string;
            emailPasswordOrPin?: string;
            backupCodes?: string;
          };
        };
        if (!active) return;
        if (Array.isArray(data.units)) {
          setCredentialUnits(data.units);
        } else if (data.decrypted) {
          setCredentialUnits([
            {
              id: "unit-1",
              label: "Unit #01",
              username: data.decrypted.username || "",
              password: data.decrypted.password || "",
              originalEmail: data.decrypted.originalEmail || "",
              emailPasswordOrPin: data.decrypted.emailPasswordOrPin || "",
              backupCodes: data.decrypted.backupCodes || "",
              status: "AVAILABLE",
            },
          ]);
        }
      } catch {
        // ignore if vault does not exist yet
      } finally {
        if (active) setLoadingCredentials(false);
      }
    };
    void loadCreds();
    return () => {
      active = false;
    };
  }, [mode, existingProduct]);

  const platformOptions = useMemo(() => {
    const base = category === "GAMING" ? GAMING_PLATFORMS : OTT_PLATFORMS;
    return base.includes(platform) ? base : [platform, ...base];
  }, [category, platform]);

  const handleDivisionChange = (nextCategory: Category) => {
    setCategory(nextCategory);
    const nextPlatform =
      nextCategory === "GAMING" ? GAMING_PLATFORMS[0] : OTT_PLATFORMS[0];
    setPlatform(nextPlatform);
    if (mode === "create") {
      if (nextCategory === "OTT") {
        setRegion("Global");
        setBadge("INSTANT DISPATCH");
        setGallerySlots((prev) => [
          "/images/division-ott.jpg",
          prev[1],
          prev[2],
        ]);
      } else {
        setBadge("1 OF 1 ARCHIVE");
        setGallerySlots((prev) => [
          "/images/division-gaming.jpg",
          prev[1],
          prev[2],
        ]);
      }
    }
  };

  const setSlotUrl = (slot: 0 | 1 | 2, url: string) => {
    setGallerySlots((prev) => {
      const next: [string, string, string] = [...prev] as [string, string, string];
      next[slot] = url;
      return next;
    });
  };

  const handleFileUpload = async (
    slot: 0 | 1 | 2,
    file: File | undefined
  ) => {
    if (!file) return;
    setUploadingSlot(slot);
    setUploadError(null);
    const res = await uploadImageFile(file);
    setUploadingSlot(null);
    if (!res.url) {
      setUploadError(res.error || "Image upload failed.");
      return;
    }
    setSlotUrl(slot, res.url);
  };

  const updateUnitField = <K extends keyof CredentialUnitInput>(
    unitId: string,
    field: K,
    value: CredentialUnitInput[K]
  ) => {
    setCredentialUnits((prev) =>
      prev.map((u) => (u.id === unitId ? { ...u, [field]: value } : u))
    );
  };

  const addCredentialUnit = () => {
    setCredentialUnits((prev) => [
      ...prev,
      createEmptyUnit(prev.length + 1, String(Date.now())),
    ]);
  };

  const removeCredentialUnit = (unitId: string) => {
    setCredentialUnits((prev) => prev.filter((u) => u.id !== unitId));
  };

  const clearAllCredentialUnits = () => {
    setCredentialUnits([]);
  };

  const toggleUnitPassword = (unitId: string) => {
    setVisiblePasswords((prev) => ({ ...prev, [unitId]: !prev[unitId] }));
  };

  const availableUnitsCount = credentialUnits.filter(
    (u) => u.status === "AVAILABLE"
  ).length;

  const handleSubmit = async (status: "published" | "draft") => {
    if (!title.trim() || !summary.trim()) {
      setResultBanner({
        type: "error",
        message:
          "Please provide both an Account Title and Editorial Summary before saving.",
      });
      return;
    }

    setSubmitting(true);
    setResultBanner(null);

    const cleanedGallery = gallerySlots.map((u) => u.trim()).filter(Boolean);
    const primaryImage = cleanedGallery[0] || "/images/division-gaming.jpg";

    const parsedInr = Number(priceInr);
    const parsedUsd = Number(priceUsd);
    const resolvedPriceInr =
      activePriceInput === "inr" && Number.isFinite(parsedInr) && parsedInr >= 0
        ? parsedInr
        : undefined;
    const resolvedPriceUsd = resolveProductPriceUsd({
      priceUsd: parsedUsd,
      priceInr: resolvedPriceInr,
      fallbackUsd: existingProduct?.priceUsd ?? 100,
      usdToInrRate,
    });

    if (
      (activePriceInput === "inr" && (!Number.isFinite(parsedInr) || parsedInr < 0)) ||
      (activePriceInput === "usd" && (!Number.isFinite(parsedUsd) || parsedUsd < 0))
    ) {
      setResultBanner({
        type: "error",
        message: "Price cannot be negative.",
      });
      setSubmitting(false);
      return;
    }

    if (mode === "edit" && existingProduct) {
      const res = await updateVaultListing(existingProduct.id, {
        title: title.trim(),
        category,
        platform,
        region,
        priceUsd: resolvedPriceUsd,
        priceInr: resolvedPriceInr,
        badge,
        summary: summary.trim(),
        image: primaryImage,
        gallery: cleanedGallery,
        status,
        broadcastDiscord,
        updateCredentials: rotateCredentials,
        credentialsList: credentialUnits,
      });

      setSubmitting(false);

      if (!res.ok) {
        setResultBanner({
          type: "error",
          message: res.error || "Unable to update listing in MongoDB.",
        });
        return;
      }

      setResultBanner({
        type: "success",
        message: `Updated "${res.product?.title}" in MongoDB${
          res.vaultUpdated
            ? ` (${credentialUnits.length} encrypted credential unit${
                credentialUnits.length === 1 ? "" : "s"
              })`
            : ""
        }.`,
        slug: res.product?.slug,
        meta: res.vaultUpdated
          ? `Algorithm: ${res.algorithm ?? "aes-256-gcm"} · Key Fingerprint: ${res.keyFingerprint ?? "active"}`
          : "Listing metadata and custom gallery saved.",
      });
      return;
    }

    const res = await createVaultListing({
      title: title.trim(),
      category,
      platform,
      region,
      priceUsd: resolvedPriceUsd,
      priceInr: resolvedPriceInr,
      badge,
      summary: summary.trim(),
      image: primaryImage,
      gallery: cleanedGallery,
      status,
      broadcastDiscord,
      credentialsList: credentialUnits,
    });

    setSubmitting(false);

    if (!res.ok) {
      setResultBanner({
        type: "error",
        message: res.error || "Unable to persist listing to MongoDB.",
      });
      return;
    }

    setResultBanner({
      type: "success",
      message:
        status === "draft"
          ? `Saved "${res.product?.title}" as draft with ${credentialUnits.length} encrypted credential unit${
              credentialUnits.length === 1 ? "" : "s"
            } in MongoDB.`
          : `Published "${res.product?.title}" to Vampire Mart with ${credentialUnits.length} AES-256-GCM encrypted credential unit${
              credentialUnits.length === 1 ? "" : "s"
            } in MongoDB.`,
      slug: res.product?.slug,
      meta: `Algorithm: ${res.algorithm ?? "aes-256-gcm"} · Key Fingerprint: ${res.keyFingerprint ?? "active"}`,
    });

    setTitle("");
    setSummary("");
    setCredentialUnits([createEmptyUnit(1)]);
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#111111]">
      <Header
        activeNav="ADMIN"
        showAnnouncementBar
        portalBasePath={portalBasePath}
        announcementText={
          mode === "edit"
            ? "ADMIN VAULT · EDIT ARCHIVE & ROTATE CREDENTIALS · VAMPIRE MART"
            : "ADMIN VAULT · ENCRYPTED CREDENTIAL INGESTION · VAMPIRE MART"
        }
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 md:px-10 pt-8 pb-20">
        <Link
          href={portalBasePath}
          className="inline-flex items-center gap-2 text-[9.5px] font-medium uppercase tracking-[0.18em] text-[#666666] hover:text-[#111111] transition-colors"
        >
          <ArrowLeftIcon size={12} />
          <span>BACK TO ADMIN CONSOLE</span>
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 pb-6 border-b border-[#e5e5e3]">
          <h1 className="font-editorial text-[34px] sm:text-[42px] font-normal text-[#111111] leading-none">
            {mode === "edit" ? (
              <>
                Edit Account <span className="italic">&amp;</span> Credentials
              </>
            ) : (
              <>
                List New Account <span className="italic">&amp;</span> Credentials
              </>
            )}
          </h1>

          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`px-3 py-1.5 text-[9px] font-semibold uppercase tracking-[0.16em] border ${
                dbConnected
                  ? "border-[#111111] bg-white text-[#111111]"
                  : "border-[#932828]/40 bg-[#faf5f5] text-[#932828]"
              }`}
            >
              {dbConnected === null
                ? "CHECKING MONGODB..."
                : dbConnected
                  ? "MONGODB CONNECTED"
                  : "MONGODB OFFLINE"}
            </span>
            <span className="px-3.5 py-1.5 text-[9px] font-semibold uppercase tracking-[0.16em] bg-[#f5f4f1] border border-[#dcdcd8] text-[#444444]">
              AES-256 VAULT ACTIVE
            </span>
          </div>
        </div>

        {dbConnected === false && (
          <div className="mt-6 border border-[#932828]/40 bg-[#fdf8f8] px-4 py-3 text-[11px] text-[#7a2020]">
            MongoDB connection unavailable ({dbError || "connection refused"}).
            Start local MongoDB or update{" "}
            <code className="font-mono bg-white px-1.5 py-0.5 border border-[#e5e5e3]">
              MONGODB_URI
            </code>{" "}
            in{" "}
            <code className="font-mono bg-white px-1.5 py-0.5 border border-[#e5e5e3]">
              .env.local
            </code>{" "}
            to enable encrypted database writes.
          </div>
        )}

        {resultBanner && (
          <div
            className={`mt-6 border px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              resultBanner.type === "success"
                ? "border-[#111111] bg-[#faf9f6] text-[#111111]"
                : "border-[#932828] bg-[#fdf8f8] text-[#932828]"
            }`}
          >
            <div>
              <p className="text-xs font-medium">{resultBanner.message}</p>
              {resultBanner.meta && (
                <p className="font-mono text-[10px] text-[#666666] mt-1">
                  {resultBanner.meta}
                </p>
              )}
            </div>
            {resultBanner.slug && (
              <Link
                href={`/product/${resultBanner.slug}`}
                className="text-[10px] uppercase tracking-[0.18em] font-semibold underline underline-offset-4 shrink-0"
              >
                VIEW LIVE LISTING
              </Link>
            )}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSubmit("published");
          }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-10 pt-8 items-start"
        >
          {/* Left Column: I. Public Archive Listing + Custom Images */}
          <section className="lg:col-span-6 space-y-5">
            <h2 className="font-editorial text-[26px] font-normal text-[#111111]">
              I. Public Archive Listing
            </h2>

            <div>
              <label
                htmlFor="account-title"
                className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-2"
              >
                ACCOUNT TITLE
              </label>
              <input
                id="account-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Radiant Archive #043"
                className="w-full border border-[#dcdcd8] bg-white px-3.5 py-2.5 text-xs text-[#111111] placeholder:text-[#a0a0a0] focus:outline-none focus:border-[#111111]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="account-division"
                  className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-2"
                >
                  DIVISION
                </label>
                <select
                  id="account-division"
                  value={category}
                  onChange={(e) =>
                    handleDivisionChange(e.target.value as Category)
                  }
                  className="w-full border border-[#dcdcd8] bg-white px-3.5 py-2.5 text-xs text-[#111111] focus:outline-none focus:border-[#111111]"
                >
                  <option value="GAMING">Gaming</option>
                  <option value="OTT">OTT &amp; Streaming</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="account-platform"
                  className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-2"
                >
                  PLATFORM / TITLE
                </label>
                <select
                  id="account-platform"
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value)}
                  className="w-full border border-[#dcdcd8] bg-white px-3.5 py-2.5 text-xs text-[#111111] focus:outline-none focus:border-[#111111]"
                >
                  {platformOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="account-region"
                  className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-2"
                >
                  REGION
                </label>
                <select
                  id="account-region"
                  value={region}
                  onChange={(e) => setRegion(e.target.value as RegionType)}
                  className="w-full border border-[#dcdcd8] bg-white px-3.5 py-2.5 text-xs text-[#111111] focus:outline-none focus:border-[#111111]"
                >
                  <option value="Europe (EUW)">Europe (EUW)</option>
                  <option value="North America (NA)">North America (NA)</option>
                  <option value="Global">Global</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="account-badge"
                  className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-2"
                >
                  BADGE
                </label>
                <select
                  id="account-badge"
                  value={badge ?? ""}
                  onChange={(e) =>
                    setBadge(
                      e.target.value === ""
                        ? null
                        : (e.target.value as BadgeType)
                    )
                  }
                  className="w-full border border-[#dcdcd8] bg-white px-3.5 py-2.5 text-xs text-[#111111] focus:outline-none focus:border-[#111111]"
                >
                  <option value="1 OF 1 ARCHIVE">1 of 1 Archive</option>
                  <option value="VERIFIED ESCROW">Verified Escrow</option>
                  <option value="INSTANT DISPATCH">Instant Dispatch</option>
                  <option value="">None</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <label
                      htmlFor="account-price-inr"
                      className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666]"
                    >
                      PRICE (INR &#8377;)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setActivePriceInput("inr");
                        setPriceInr("0");
                        setPriceUsd("0");
                      }}
                      className="text-[8.5px] uppercase tracking-[0.14em] text-[#666666] hover:text-[#111111] underline underline-offset-2 cursor-pointer"
                    >
                      Set &#8377;0
                    </button>
                  </div>
                  <input
                    id="account-price-inr"
                    type="number"
                    step="any"
                    min={0}
                    required
                    value={priceInr}
                    onChange={(e) => {
                      const val = e.target.value;
                      setActivePriceInput("inr");
                      setPriceInr(val);
                      const num = Number(val);
                      if (Number.isFinite(num) && num >= 0) {
                        setPriceUsd(num === 0 ? "0" : (num / usdToInrRate).toFixed(4));
                      }
                    }}
                    className="w-full border border-[#dcdcd8] bg-white px-3.5 py-2.5 font-mono text-xs text-[#111111] focus:outline-none focus:border-[#111111]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="account-price"
                    className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-2"
                  >
                    PRICE (USD $)
                  </label>
                  <input
                    id="account-price"
                    type="number"
                    step="any"
                    min={0}
                    required
                    value={priceUsd}
                    onChange={(e) => {
                      const val = e.target.value;
                      setActivePriceInput("usd");
                      setPriceUsd(val);
                      const num = Number(val);
                      if (Number.isFinite(num) && num >= 0) {
                        const rawInr = num * usdToInrRate;
                        setPriceInr(
                          num === 0
                            ? "0"
                            : rawInr < 1
                              ? rawInr.toFixed(2)
                              : String(Math.round(rawInr))
                        );
                      }
                    }}
                    className="w-full border border-[#dcdcd8] bg-white px-3.5 py-2.5 font-mono text-xs text-[#111111] focus:outline-none focus:border-[#111111]"
                  />
                </div>
              </div>
              <p className="text-[10px] text-[#777777]">
                FamGateway UPI Checkout:{" "}
                <strong className="text-[#111111] font-mono">
                  &#8377;
                  {Math.max(0, Number(priceInr) || 0).toLocaleString("en-IN", {
                    maximumFractionDigits: 2,
                  })}
                </strong>{" "}
                (No minimum price · Rate: $1 = &#8377;{usdToInrRate})
              </p>
            </div>

            <div>
              <label
                htmlFor="account-summary"
                className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-2"
              >
                EDITORIAL SUMMARY &amp; INVENTORY HIGHLIGHTS
              </label>
              <textarea
                id="account-summary"
                rows={3}
                required
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Describe peak rank, rare skins, service medals, or 4K OTT screen allocation..."
                className="w-full border border-[#dcdcd8] bg-white px-3.5 py-3 text-xs text-[#111111] placeholder:text-[#a0a0a0] leading-relaxed focus:outline-none focus:border-[#111111] resize-y"
              />
            </div>

            {/* Custom Images & 3-Slot Gallery Manager */}
            <div className="border border-[#dcdcd8] bg-[#faf9f6] p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-[#111111]">
                    CUSTOM ARCHIVE IMAGES
                  </p>
                  <p className="text-[10.5px] text-[#777777] mt-0.5">
                    Upload local files or paste any image URL for the cover &amp; gallery.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {([0, 1, 2] as const).map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setActiveImageSlot(slot)}
                      className={`px-2.5 py-1 text-[9px] uppercase tracking-[0.16em] cursor-pointer transition-colors ${
                        activeImageSlot === slot
                          ? "bg-[#111111] text-white font-semibold"
                          : "bg-white border border-[#dcdcd8] text-[#555555] hover:border-[#111111]"
                      }`}
                    >
                      {slot === 0 ? "COVER" : `IMG ${slot + 1}`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                {gallerySlots.map((slotUrl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImageSlot(idx as 0 | 1 | 2)}
                    className={`relative aspect-[3/3.5] bg-[#ededeb] overflow-hidden cursor-pointer border ${
                      activeImageSlot === idx
                        ? "border-[#111111]"
                        : "border-[#dcdcd8] opacity-75 hover:opacity-100"
                    }`}
                  >
                    {slotUrl ? (
                      <Image
                        src={slotUrl}
                        alt={`Slot ${idx + 1}`}
                        fill
                        sizes="140px"
                        className="object-cover"
                      />
                    ) : null}
                    <span className="absolute bottom-1.5 left-1.5 bg-white/95 px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-[0.14em] text-[#111111]">
                      {idx === 0 ? "PRIMARY" : `SLOT ${idx + 1}`}
                    </span>
                  </button>
                ))}
              </div>

              <div className="space-y-3 pt-1">
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={gallerySlots[activeImageSlot]}
                    onChange={(e) => setSlotUrl(activeImageSlot, e.target.value)}
                    placeholder="https://... or /uploads/..."
                    className="flex-1 border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-[11px] text-[#111111] focus:outline-none focus:border-[#111111]"
                  />

                  <label className="inline-flex items-center justify-center bg-white border border-[#111111] px-4 py-2 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#111111] hover:bg-[#111111] hover:text-white transition-colors cursor-pointer shrink-0">
                    {uploadingSlot === activeImageSlot
                      ? "UPLOADING..."
                      : "UPLOAD FILE"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        void handleFileUpload(activeImageSlot, file);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>

                {uploadError && (
                  <p className="text-[10.5px] text-[#932828]">{uploadError}</p>
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[9px] uppercase tracking-[0.16em] text-[#777777] mr-1">
                    Presets:
                  </span>
                  {PRESET_GALLERY.map((preset) => (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => setSlotUrl(activeImageSlot, preset.url)}
                      className={`px-2 py-1 text-[9px] uppercase tracking-[0.12em] border cursor-pointer ${
                        gallerySlots[activeImageSlot] === preset.url
                          ? "border-[#111111] bg-[#111111] text-white"
                          : "border-[#dcdcd8] bg-white text-[#555555] hover:border-[#111111]"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Right Column: II. Encrypted Credential Vault (Multiple Credential Units) */}
          <section className="lg:col-span-6 border border-[#e5e5e3] bg-[#faf9f6] p-6 sm:p-8 space-y-5">
            <div className="flex items-baseline justify-between gap-4">
              <div>
                <h2 className="font-editorial text-[26px] font-normal text-[#111111]">
                  II. Encrypted Credential Vault
                </h2>
                <p className="font-mono text-[10px] text-[#666666] mt-1">
                  {credentialUnits.length} UNIT
                  {credentialUnits.length === 1 ? "" : "S"} CONFIGURED &middot;{" "}
                  {availableUnitsCount} AVAILABLE STOCK
                </p>
              </div>
              <span className="font-mono text-[11px] font-medium text-[#932828]">
                {nextSkuNumber}
              </span>
            </div>

            <p className="text-[11px] text-[#777777] leading-relaxed">
              Add one or multiple credential sets below. Every unit is encrypted
              with AES-256-GCM in MongoDB until buyer payment clears escrow or
              instant OTT dispatch triggers.
            </p>

            {mode === "edit" && (
              <div className="border border-[#dcdcd8] bg-white p-3 flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rotateCredentials}
                    onChange={(e) => setRotateCredentials(e.target.checked)}
                    className="w-3.5 h-3.5 accent-[#111111]"
                  />
                  <span className="text-[11px] font-medium text-[#111111]">
                    Re-encrypt &amp; update credential units in MongoDB vault
                  </span>
                </label>
                <div className="flex items-center gap-3">
                  {loadingCredentials && (
                    <span className="font-mono text-[9.5px] text-[#777777]">
                      DECRYPTING...
                    </span>
                  )}
                  {credentialUnits.length > 0 && (
                    <button
                      type="button"
                      disabled={!rotateCredentials}
                      onClick={clearAllCredentialUnits}
                      className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[#932828] hover:underline disabled:opacity-40 cursor-pointer"
                    >
                      DELETE ALL STOCK CREDENTIALS
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Dynamic List of Credential Units */}
            <div className="space-y-4">
              {credentialUnits.length === 0 ? (
                <div className="border border-dashed border-[#dcdcd8] bg-white p-5 text-center space-y-1.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#932828]">
                    OUT OF STOCK (0 CREDENTIAL UNITS)
                  </p>
                  <p className="text-xs text-[#666666]">
                    Saving with 0 units clears all vault credentials and marks this product OUT OF STOCK on the storefront.
                  </p>
                </div>
              ) : null}
              {credentialUnits.map((unit, idx) => {
                const isDisabled = mode === "edit" && !rotateCredentials;
                const isPassVisible = Boolean(visiblePasswords[unit.id]);
                return (
                  <div
                    key={unit.id}
                    className="border border-[#dcdcd8] bg-white p-4 space-y-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#ecece9]">
                      <div className="flex items-center gap-2.5">
                        <input
                          type="text"
                          disabled={isDisabled}
                          value={unit.label}
                          onChange={(e) =>
                            updateUnitField(unit.id, "label", e.target.value)
                          }
                          aria-label={`Credential unit ${idx + 1} label`}
                          className="w-28 border border-[#dcdcd8] px-2 py-1 font-mono text-[10.5px] font-semibold text-[#111111] disabled:bg-[#f2f1ed] focus:outline-none focus:border-[#111111]"
                        />
                        <select
                          disabled={isDisabled}
                          value={unit.status}
                          onChange={(e) =>
                            updateUnitField(
                              unit.id,
                              "status",
                              e.target.value as "AVAILABLE" | "DISPATCHED"
                            )
                          }
                          className="border border-[#dcdcd8] bg-white px-2 py-1 text-[9.5px] uppercase tracking-[0.14em] text-[#111111] disabled:bg-[#f2f1ed] focus:outline-none focus:border-[#111111]"
                        >
                          <option value="AVAILABLE">AVAILABLE</option>
                          <option value="DISPATCHED">DISPATCHED</option>
                        </select>
                      </div>

                      <button
                        type="button"
                        disabled={isDisabled}
                        onClick={() => removeCredentialUnit(unit.id)}
                        className="text-[9.5px] uppercase tracking-[0.16em] text-[#932828] hover:underline disabled:opacity-40 cursor-pointer"
                      >
                        DELETE CREDENTIAL
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
                          ACCOUNT USERNAME / LOGIN
                        </label>
                        <input
                          type="text"
                          required={mode === "create" || rotateCredentials}
                          disabled={isDisabled}
                          value={unit.username}
                          onChange={(e) =>
                            updateUnitField(unit.id, "username", e.target.value)
                          }
                          placeholder={`vault_user_${String(idx + 1).padStart(2, "0")}`}
                          className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-xs text-[#111111] placeholder:text-[#a0a0a0] disabled:bg-[#f2f1ed] disabled:text-[#888888] focus:outline-none focus:border-[#111111]"
                        />
                      </div>

                      <div>
                        <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
                          ACCOUNT PASSWORD
                        </label>
                        <div className="relative flex items-center border border-[#dcdcd8] bg-white focus-within:border-[#111111]">
                          <input
                            type={isPassVisible ? "text" : "password"}
                            required={mode === "create" || rotateCredentials}
                            disabled={isDisabled}
                            value={unit.password}
                            onChange={(e) =>
                              updateUnitField(unit.id, "password", e.target.value)
                            }
                            placeholder="••••••••••••••"
                            className="w-full px-3 py-2 font-mono text-xs text-[#111111] placeholder:text-[#a0a0a0] disabled:bg-[#f2f1ed] disabled:text-[#888888] bg-transparent focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => toggleUnitPassword(unit.id)}
                            className="px-2.5 text-[#666666] hover:text-[#111111] cursor-pointer"
                            aria-label={
                              isPassVisible ? "Hide password" : "Show password"
                            }
                          >
                            {isPassVisible ? (
                              <EyeOffIcon size={14} />
                            ) : (
                              <EyeIcon size={14} />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
                          ORIGINAL EMAIL (OGE)
                        </label>
                        <input
                          type="text"
                          disabled={isDisabled}
                          value={unit.originalEmail}
                          onChange={(e) =>
                            updateUnitField(
                              unit.id,
                              "originalEmail",
                              e.target.value
                            )
                          }
                          placeholder={`oge-${String(idx + 1).padStart(2, "0")}@proton.me`}
                          className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-xs text-[#111111] placeholder:text-[#a0a0a0] disabled:bg-[#f2f1ed] disabled:text-[#888888] focus:outline-none focus:border-[#111111]"
                        />
                      </div>

                      <div>
                        <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
                          EMAIL PASSWORD / OTT PIN
                        </label>
                        <input
                          type={isPassVisible ? "text" : "password"}
                          disabled={isDisabled}
                          value={unit.emailPasswordOrPin}
                          onChange={(e) =>
                            updateUnitField(
                              unit.id,
                              "emailPasswordOrPin",
                              e.target.value
                            )
                          }
                          placeholder="••••••••••••"
                          className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-xs text-[#111111] placeholder:text-[#a0a0a0] disabled:bg-[#f2f1ed] disabled:text-[#888888] focus:outline-none focus:border-[#111111]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
                        2FA BACKUP CODES / TRANSFER NOTES
                      </label>
                      <textarea
                        rows={2}
                        disabled={isDisabled}
                        value={unit.backupCodes}
                        onChange={(e) =>
                          updateUnitField(unit.id, "backupCodes", e.target.value)
                        }
                        placeholder="Paste one-time recovery codes or profile slot instructions..."
                        className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-[11px] text-[#111111] placeholder:text-[#a0a0a0] disabled:bg-[#f2f1ed] disabled:text-[#888888] leading-relaxed focus:outline-none focus:border-[#111111] resize-y"
                      />
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                disabled={mode === "edit" && !rotateCredentials}
                onClick={addCredentialUnit}
                className="w-full border border-dashed border-[#111111] bg-white py-2.5 px-4 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#111111] hover:bg-[#111111] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                + ADD ANOTHER CREDENTIAL UNIT
              </button>
            </div>

            <label className="flex items-center gap-2.5 cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={broadcastDiscord}
                onChange={(e) => setBroadcastDiscord(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#111111]"
              />
              <span className="text-[11px] text-[#444444]">
                Broadcast new archive drop to Discord{" "}
                <code className="font-mono text-[10.5px]">#vault-drops</code>{" "}
                upon publish
              </span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="sm:col-span-8 bg-[#0e0e0e] text-white py-3.5 px-5 text-[10px] font-semibold uppercase tracking-[0.2em] hover:bg-[#2a2a2a] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {submitting
                  ? "ENCRYPTING & SAVING..."
                  : mode === "edit"
                    ? "SAVE CHANGES TO VAMPIRE MART"
                    : "PUBLISH TO VAMPIRE MART"}
              </button>

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit("draft")}
                className="sm:col-span-4 bg-white text-[#111111] border border-[#111111] py-3.5 px-4 text-[10px] font-semibold uppercase tracking-[0.2em] hover:bg-[#f2f1ed] disabled:opacity-50 transition-colors cursor-pointer"
              >
                SAVE DRAFT
              </button>
            </div>
          </section>
        </form>
      </main>

      <Footer />
      <Overlays />
    </div>
  );
}
