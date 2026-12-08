"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useStore } from "@/components/StoreProvider";
import { uploadImageFile } from "@/lib/upload-client";

const BANNER_PRESETS = [
  { label: "The Vault Controller", url: "/images/hero-vault.jpg" },
  { label: "Gaming Archives", url: "/images/division-gaming.jpg" },
  { label: "OTT & Cinema", url: "/images/division-ott.jpg" },
  { label: "Vice Action Art", url: "/images/product-vice.jpg" },
];

export function AdminBannerPanel() {
  const { homeBanner, saveHomeBanner } = useStore();

  const [heroImage, setHeroImage] = useState(homeBanner.heroImage);
  const [heroEyebrow, setHeroEyebrow] = useState(homeBanner.heroEyebrow);
  const [heroTitle, setHeroTitle] = useState(homeBanner.heroTitle);
  const [heroCtaText, setHeroCtaText] = useState(homeBanner.heroCtaText);
  const [heroCtaLink, setHeroCtaLink] = useState(homeBanner.heroCtaLink);
  const [announcementEnabled, setAnnouncementEnabled] = useState(
    homeBanner.announcementEnabled
  );
  const [announcementText, setAnnouncementText] = useState(
    homeBanner.announcementText
  );
  const [gamingDivisionImage, setGamingDivisionImage] = useState(
    homeBanner.gamingDivisionImage
  );
  const [ottDivisionImage, setOttDivisionImage] = useState(
    homeBanner.ottDivisionImage
  );

  const [uploadingField, setUploadingField] = useState<
    "hero" | "gaming" | "ott" | null
  >(null);
  const [saving, setSaving] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleUpload = async (
    file: File | undefined,
    field: "hero" | "gaming" | "ott",
    onSuccess: (url: string) => void
  ) => {
    if (!file) return;
    setUploadingField(field);
    setBannerMsg(null);
    const res = await uploadImageFile(file);
    setUploadingField(null);
    if (!res.url) {
      setBannerMsg({
        type: "error",
        text: res.error || "Failed to upload image.",
      });
      return;
    }
    onSuccess(res.url);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setBannerMsg(null);
    const res = await saveHomeBanner({
      heroImage,
      heroEyebrow,
      heroTitle,
      heroCtaText,
      heroCtaLink,
      announcementEnabled,
      announcementText,
      gamingDivisionImage,
      ottDivisionImage,
    });
    setSaving(false);

    if (!res.ok) {
      setBannerMsg({
        type: "error",
        text: res.error || "Unable to save homepage banner.",
      });
      return;
    }

    setBannerMsg({
      type: "success",
      text: "Homepage banner and division images updated and saved. Live on / right now.",
    });
  };

  const handleReset = async () => {
    setSaving(true);
    setBannerMsg(null);
    const res = await saveHomeBanner({ reset: true });
    setSaving(false);
    if (res.ok && res.banner) {
      setHeroImage(res.banner.heroImage);
      setHeroEyebrow(res.banner.heroEyebrow);
      setHeroTitle(res.banner.heroTitle);
      setHeroCtaText(res.banner.heroCtaText);
      setHeroCtaLink(res.banner.heroCtaLink);
      setAnnouncementEnabled(res.banner.announcementEnabled);
      setAnnouncementText(res.banner.announcementText);
      setGamingDivisionImage(res.banner.gamingDivisionImage);
      setOttDivisionImage(res.banner.ottDivisionImage);
      setBannerMsg({
        type: "success",
        text: "Restored default Vampire Mart Vault banner and division images.",
      });
    }
  };

  const divisionImageFields: Array<{
    key: "gaming" | "ott";
    label: string;
    value: string;
    setter: React.Dispatch<React.SetStateAction<string>>;
    defaultUrl: string;
  }> = [
    {
      key: "gaming",
      label: "DIVISION 01 — GAMING ARCHIVES IMAGE",
      value: gamingDivisionImage,
      setter: setGamingDivisionImage,
      defaultUrl: "/images/division-gaming.jpg",
    },
    {
      key: "ott",
      label: "DIVISION 02 — OTT & CINEMA IMAGE",
      value: ottDivisionImage,
      setter: setOttDivisionImage,
      defaultUrl: "/images/division-ott.jpg",
    },
  ];

  return (
    <div className="pt-8 space-y-6">
      {bannerMsg && (
        <div
          className={`border px-5 py-3.5 flex items-center justify-between gap-4 text-xs ${
            bannerMsg.type === "success"
              ? "border-[#111111] bg-[#faf9f6] text-[#111111]"
              : "border-[#932828] bg-[#fdf8f8] text-[#932828]"
          }`}
        >
          <span>{bannerMsg.text}</span>
          {bannerMsg.type === "success" && (
            <Link
              href="/"
              className="text-[10px] uppercase tracking-[0.18em] font-semibold underline underline-offset-4 shrink-0"
            >
              VIEW HOMEPAGE
            </Link>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Live Preview */}
        <section className="lg:col-span-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#111111]">
              LIVE HOMEPAGE BANNER PREVIEW
            </h2>
            <Link
              href="/"
              className="text-[10px] uppercase tracking-[0.16em] text-[#666666] hover:text-[#111111] underline underline-offset-4"
            >
              OPEN STOREFRONT
            </Link>
          </div>

          <div className="border border-[#e5e5e3] overflow-hidden bg-white">
            {announcementEnabled && (
              <div className="w-full bg-[#0e0e0e] text-white py-1.5 px-3 text-center">
                <p className="text-[8px] uppercase tracking-[0.2em] truncate">
                  {announcementText}
                </p>
              </div>
            )}

            <div className="relative h-[300px] sm:h-[340px] bg-[#0c0c0c] overflow-hidden">
              {heroImage && (
                <Image
                  src={heroImage}
                  alt={heroTitle || "Banner preview"}
                  fill
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover object-center opacity-95"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/15" />

              <div className="relative z-10 h-full p-7 flex flex-col justify-end">
                {heroEyebrow && (
                  <p className="text-[9px] uppercase tracking-[0.2em] text-white/80 mb-1.5">
                    {heroEyebrow}
                  </p>
                )}
                <h3 className="font-editorial text-4xl font-normal text-white leading-none">
                  {heroTitle || "The Vault"}
                </h3>
                <div className="mt-4">
                  <span className="inline-block bg-white text-[#111111] px-5 py-2.5 text-[9px] font-semibold uppercase tracking-[0.2em]">
                    {heroCtaText || "EXPLORE NEW DROPS"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-2 space-y-2">
            <h3 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#111111]">
              LIVE DIVISION CARD PREVIEWS
            </h3>
            <div className="grid grid-cols-2 gap-3">
              {[
                {
                  number: "DIVISION 01",
                  title: "Gaming Archives",
                  src: gamingDivisionImage || "/images/division-gaming.jpg",
                  bg: "bg-[#141414]",
                },
                {
                  number: "DIVISION 02",
                  title: "OTT & Cinema",
                  src: ottDivisionImage || "/images/division-ott.jpg",
                  bg: "bg-[#140707]",
                },
              ].map((card) => (
                <div
                  key={card.number}
                  className={`relative aspect-[4/4.65] ${card.bg} overflow-hidden border border-[#e5e5e3]`}
                >
                  <Image
                    src={card.src}
                    alt={`${card.number} — ${card.title}`}
                    fill
                    sizes="(max-width: 1024px) 50vw, 25vw"
                    className="object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
                  <div className="relative z-10 h-full p-4 flex flex-col justify-end text-white">
                    <p className="text-[8px] uppercase tracking-[0.2em] text-white/75 mb-0.5">
                      {card.number}
                    </p>
                    <p className="font-editorial text-xl leading-none">
                      {card.title}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Banner Configuration Form */}
        <form
          onSubmit={(e) => void handleSave(e)}
          className="lg:col-span-6 border border-[#e5e5e3] bg-[#faf9f6] p-6 sm:p-8 space-y-5"
        >
          <h2 className="font-editorial text-2xl text-[#111111]">
            Customize Homepage Banner
          </h2>

          {/* Image Upload & URL */}
          <div className="space-y-2.5">
            <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666]">
              BANNER BACKGROUND IMAGE (UPLOAD OR URL)
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                required
                value={heroImage}
                onChange={(e) => setHeroImage(e.target.value)}
                placeholder="https://... or /uploads/..."
                className="flex-1 border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-[11px] text-[#111111] focus:outline-none focus:border-[#111111]"
              />
              <label className="inline-flex items-center justify-center bg-white border border-[#111111] px-4 py-2 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#111111] hover:bg-[#111111] hover:text-white transition-colors cursor-pointer shrink-0">
                {uploadingField === "hero" ? "UPLOADING..." : "UPLOAD IMAGE"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    void handleUpload(file, "hero", setHeroImage);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[9px] uppercase tracking-[0.16em] text-[#777777] mr-1">
                Presets:
              </span>
              {BANNER_PRESETS.map((p) => (
                <button
                  key={p.url}
                  type="button"
                  onClick={() => setHeroImage(p.url)}
                  className={`px-2 py-1 text-[9px] uppercase tracking-[0.12em] border cursor-pointer ${
                    heroImage === p.url
                      ? "border-[#111111] bg-[#111111] text-white"
                      : "border-[#dcdcd8] bg-white text-[#555555] hover:border-[#111111]"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
                EYEBROW LABEL (OPTIONAL)
              </label>
              <input
                type="text"
                value={heroEyebrow}
                onChange={(e) => setHeroEyebrow(e.target.value)}
                placeholder="e.g. SEASON 08 · DROP LIVE"
                className="w-full border border-[#dcdcd8] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#111111]"
              />
            </div>

            <div>
              <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
                HERO HEADLINE
              </label>
              <input
                type="text"
                required
                value={heroTitle}
                onChange={(e) => setHeroTitle(e.target.value)}
                placeholder="The Vault"
                className="w-full border border-[#dcdcd8] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#111111]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
                BUTTON TEXT
              </label>
              <input
                type="text"
                required
                value={heroCtaText}
                onChange={(e) => setHeroCtaText(e.target.value)}
                placeholder="EXPLORE NEW DROPS"
                className="w-full border border-[#dcdcd8] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#111111]"
              />
            </div>

            <div>
              <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
                BUTTON DESTINATION
              </label>
              <input
                type="text"
                required
                value={heroCtaLink}
                onChange={(e) => setHeroCtaLink(e.target.value)}
                placeholder="#catalogue or /products"
                className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-xs focus:outline-none focus:border-[#111111]"
              />
            </div>
          </div>

          {/* Division 01 & Division 02 Custom Images */}
          <div className="border-t border-[#ecece9] pt-4 space-y-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#111111]">
              HOMEPAGE DIVISION CARDS
            </p>
            {divisionImageFields.map((field) => (
              <div key={field.key} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666]">
                    {field.label}
                  </label>
                  <button
                    type="button"
                    onClick={() => field.setter(field.defaultUrl)}
                    className="text-[8.5px] uppercase tracking-[0.14em] text-[#666666] hover:text-[#111111] underline underline-offset-2 cursor-pointer"
                  >
                    Use Default
                  </button>
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    required
                    value={field.value}
                    onChange={(e) => field.setter(e.target.value)}
                    placeholder={field.defaultUrl}
                    className="flex-1 border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-[11px] text-[#111111] focus:outline-none focus:border-[#111111]"
                  />
                  <label className="inline-flex items-center justify-center bg-white border border-[#111111] px-4 py-2 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#111111] hover:bg-[#111111] hover:text-white transition-colors cursor-pointer shrink-0">
                    {uploadingField === field.key
                      ? "UPLOADING..."
                      : "UPLOAD IMAGE"}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        void handleUpload(file, field.key, field.setter);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>

          {/* Optional Top Announcement Strip */}
          <div className="border-t border-[#ecece9] pt-4 space-y-3">
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={announcementEnabled}
                onChange={(e) => setAnnouncementEnabled(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#111111]"
              />
              <span className="text-[11px] font-medium text-[#111111]">
                Show top black promo announcement bar on homepage
              </span>
            </label>

            {announcementEnabled && (
              <input
                type="text"
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                placeholder="VERIFIED ESCROW TRANSFER · INSTANT CREDENTIAL DISPATCH"
                className="w-full border border-[#dcdcd8] bg-white px-3 py-2 text-[11px] uppercase tracking-[0.14em] focus:outline-none focus:border-[#111111]"
              />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="sm:col-span-8 bg-[#111111] text-white py-3.5 px-5 text-[10px] font-semibold uppercase tracking-[0.2em] hover:bg-[#2a2a2a] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {saving ? "SAVING BANNER..." : "SAVE HOMEPAGE BANNER"}
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleReset()}
              className="sm:col-span-4 bg-white text-[#111111] border border-[#111111] py-3.5 px-4 text-[10px] font-semibold uppercase tracking-[0.2em] hover:bg-[#f2f1ed] disabled:opacity-50 transition-colors cursor-pointer"
            >
              RESET DEFAULT
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
