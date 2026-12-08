export interface HomeBanner {
  heroImage: string;
  heroEyebrow: string;
  heroTitle: string;
  heroCtaText: string;
  heroCtaLink: string;
  announcementEnabled: boolean;
  announcementText: string;
  gamingDivisionImage: string;
  ottDivisionImage: string;
}

export const DEFAULT_HOME_BANNER: HomeBanner = {
  heroImage: "/images/hero-vault.jpg",
  heroEyebrow: "",
  heroTitle: "The Vault",
  heroCtaText: "EXPLORE NEW DROPS",
  heroCtaLink: "#catalogue",
  announcementEnabled: false,
  announcementText:
    "VERIFIED ESCROW TRANSFER · INSTANT CREDENTIAL DISPATCH · 24/7 CONCIERGE",
  gamingDivisionImage: "/images/division-gaming.jpg",
  ottDivisionImage: "/images/division-ott.jpg",
};
