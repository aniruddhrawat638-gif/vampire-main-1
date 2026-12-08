import { Db } from "mongodb";
import { readRuntimeConfig, writeRuntimeConfig } from "@/lib/runtime-config";
import { DEFAULT_HOME_BANNER, HomeBanner } from "@/lib/banner-types";

export { DEFAULT_HOME_BANNER };
export type { HomeBanner };

export async function loadHomeBanner(db: Db | null): Promise<HomeBanner> {
  const cfg = readRuntimeConfig();
  const runtimeBanner = cfg.homeBanner;

  if (db) {
    const doc = (await db
      .collection("store_banner")
      .findOne({ _id: "homepage" as unknown as never })) as
      | (Partial<HomeBanner> & { _id?: string })
      | null;

    if (doc) {
      return {
        heroImage: doc.heroImage || DEFAULT_HOME_BANNER.heroImage,
        heroEyebrow: doc.heroEyebrow ?? DEFAULT_HOME_BANNER.heroEyebrow,
        heroTitle: doc.heroTitle || DEFAULT_HOME_BANNER.heroTitle,
        heroCtaText: doc.heroCtaText || DEFAULT_HOME_BANNER.heroCtaText,
        heroCtaLink: doc.heroCtaLink || DEFAULT_HOME_BANNER.heroCtaLink,
        announcementEnabled: Boolean(doc.announcementEnabled),
        announcementText:
          doc.announcementText || DEFAULT_HOME_BANNER.announcementText,
        gamingDivisionImage:
          doc.gamingDivisionImage || DEFAULT_HOME_BANNER.gamingDivisionImage,
        ottDivisionImage:
          doc.ottDivisionImage || DEFAULT_HOME_BANNER.ottDivisionImage,
      };
    }
  }

  if (runtimeBanner) {
    return {
      heroImage: runtimeBanner.heroImage || DEFAULT_HOME_BANNER.heroImage,
      heroEyebrow:
        runtimeBanner.heroEyebrow ?? DEFAULT_HOME_BANNER.heroEyebrow,
      heroTitle: runtimeBanner.heroTitle || DEFAULT_HOME_BANNER.heroTitle,
      heroCtaText:
        runtimeBanner.heroCtaText || DEFAULT_HOME_BANNER.heroCtaText,
      heroCtaLink:
        runtimeBanner.heroCtaLink || DEFAULT_HOME_BANNER.heroCtaLink,
      announcementEnabled: Boolean(runtimeBanner.announcementEnabled),
      announcementText:
        runtimeBanner.announcementText ||
        DEFAULT_HOME_BANNER.announcementText,
      gamingDivisionImage:
        runtimeBanner.gamingDivisionImage ||
        DEFAULT_HOME_BANNER.gamingDivisionImage,
      ottDivisionImage:
        runtimeBanner.ottDivisionImage || DEFAULT_HOME_BANNER.ottDivisionImage,
    };
  }

  return DEFAULT_HOME_BANNER;
}

export async function saveHomeBanner(
  db: Db | null,
  input: Partial<HomeBanner>
): Promise<HomeBanner> {
  const current = await loadHomeBanner(db);

  const next: HomeBanner = {
    heroImage:
      (input.heroImage ?? current.heroImage).trim() ||
      DEFAULT_HOME_BANNER.heroImage,
    heroEyebrow: (input.heroEyebrow ?? current.heroEyebrow).trim(),
    heroTitle:
      (input.heroTitle ?? current.heroTitle).trim() ||
      DEFAULT_HOME_BANNER.heroTitle,
    heroCtaText:
      (input.heroCtaText ?? current.heroCtaText).trim() ||
      DEFAULT_HOME_BANNER.heroCtaText,
    heroCtaLink:
      (input.heroCtaLink ?? current.heroCtaLink).trim() ||
      DEFAULT_HOME_BANNER.heroCtaLink,
    announcementEnabled:
      input.announcementEnabled !== undefined
        ? Boolean(input.announcementEnabled)
        : current.announcementEnabled,
    announcementText:
      (input.announcementText ?? current.announcementText).trim() ||
      DEFAULT_HOME_BANNER.announcementText,
    gamingDivisionImage:
      (input.gamingDivisionImage ?? current.gamingDivisionImage).trim() ||
      DEFAULT_HOME_BANNER.gamingDivisionImage,
    ottDivisionImage:
      (input.ottDivisionImage ?? current.ottDivisionImage).trim() ||
      DEFAULT_HOME_BANNER.ottDivisionImage,
  };

  writeRuntimeConfig((prev) => ({
    ...prev,
    homeBanner: next,
  }));

  if (db) {
    await db
      .collection("store_banner")
      .updateOne(
        { _id: "homepage" as unknown as never },
        { $set: { ...next, updatedAt: new Date().toISOString() } },
        { upsert: true }
      );
  }

  return next;
}
