export type Category = "GAMING" | "OTT";

export type BadgeType =
  | "1 OF 1 ARCHIVE"
  | "INSTANT DISPATCH"
  | "VERIFIED ESCROW"
  | null;

export type RegionType = "Europe (EUW)" | "North America (NA)" | "Global";

export type CustodyType =
  | "Original (OGE)"
  | "Full Ownership"
  | "12M Warranty"
  | "Global Key";

export interface ProductMetaCell {
  label: string;
  value: string;
}

export interface Product {
  id: string;
  sku: string;
  slug: string;
  title: string;
  priceUsd: number;
  category: Category;
  badge: BadgeType;
  region: RegionType;
  custody: CustodyType;
  shortDesc: string;
  longDesc: string;
  image: string;
  gallery: string[];
  featured: boolean;
  isNewDrop?: boolean;
  stock: number;
  deliveryMethod: string;
  warranty: string;
  provenance: string;
  metaGrid: ProductMetaCell[];
  highlights: string;
  transferNote: string;
  ctaLabel: string;
  specs: string[];
  platform?: string;
  status?: "published" | "draft";
  hasEncryptedVault?: boolean;
  broadcastDiscord?: boolean;
}

export type CurrencyCode = "USD" | "EUR" | "GBP" | "INR";

export const CURRENCY_CONFIG: Record<
  CurrencyCode,
  { symbol: string; rate: number; label: string }
> = {
  USD: { symbol: "$", rate: 1, label: "EN | USD" },
  EUR: { symbol: "€", rate: 0.92, label: "EN | EUR" },
  GBP: { symbol: "£", rate: 0.79, label: "EN | GBP" },
  INR: { symbol: "₹", rate: 84.5, label: "EN | INR" },
};

export function getMinPriceUsd(): number {
  return 0;
}

export function resolveProductPriceUsd(params: {
  priceUsd?: number;
  priceInr?: number;
  fallbackUsd: number;
  usdToInrRate: number;
}): number {
  const safeRate =
    params.usdToInrRate > 0 ? params.usdToInrRate : CURRENCY_CONFIG.INR.rate;

  if (
    typeof params.priceInr === "number" &&
    Number.isFinite(params.priceInr) &&
    params.priceInr >= 0
  ) {
    return params.priceInr === 0
      ? 0
      : Number((params.priceInr / safeRate).toFixed(6));
  }

  const rawUsd = Number(params.priceUsd);
  if (Number.isFinite(rawUsd) && rawUsd >= 0) {
    return rawUsd === 0 ? 0 : Number(rawUsd.toFixed(6));
  }

  return Math.max(0, params.fallbackUsd);
}

export function formatPrice(
  priceUsd: number,
  currency: CurrencyCode,
  withDecimals = false,
  inrRate?: number
): string {
  const cfg = CURRENCY_CONFIG[currency];
  const rate =
    currency === "INR" && inrRate && inrRate > 0 ? inrRate : cfg.rate;
  const raw = Math.max(0, priceUsd * rate);

  if (raw === 0) {
    return withDecimals
      ? `${cfg.symbol}0.00`
      : `${cfg.symbol}0`;
  }

  if (withDecimals || raw < 1) {
    const converted =
      raw < 0.01 ? Number(raw.toFixed(4)) : Number(raw.toFixed(2));
    return `${cfg.symbol}${converted.toLocaleString("en-US", {
      minimumFractionDigits: raw < 0.01 ? 2 : 2,
      maximumFractionDigits: raw < 0.01 ? 4 : 2,
    })}`;
  }

  const converted = Math.round(raw);
  return `${cfg.symbol}${converted.toLocaleString("en-US")}`;
}

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: "vm-001",
    sku: "#VM-001",
    slug: "minecraft-full-access",
    title: "Minecraft full access",
    priceUsd: 680,
    category: "GAMING",
    badge: "1 OF 1 ARCHIVE",
    region: "Global",
    custody: "Original (OGE)",
    shortDesc: "Minecraft java email access",
    longDesc:
      "Audited legacy Java & Bedrock account with clean server history, verified migration standing, and full original email custody.",
    image: "/images/product-voxel.jpg",
    gallery: [
      "/images/product-voxel.jpg",
      "/images/division-gaming.jpg",
      "/images/vault-box.jpg",
    ],
    featured: true,
    isNewDrop: true,
    stock: 1,
    deliveryMethod: "Encrypted Vault Handover (Full OGE)",
    warranty: "Lifetime Provenance Guarantee",
    provenance: "Original Email · Legacy Cape & OG Migration Verified",
    metaGrid: [
      { label: "EDITION", value: "Java & Bedrock" },
      { label: "STANDING", value: "Clean · Zero Bans" },
      { label: "EMAIL CUSTODY", value: "Original (OGE)" },
      { label: "ESCROW WINDOW", value: "72 Hours" },
    ],
    highlights:
      "Full Microsoft migration completed, OG username history verified, Hypixel clean record, all recovery keys included.",
    transferNote:
      "Instant vault release upon payment. Microsoft login, password, and original creation email credentials are transferred via encrypted handoff.",
    ctaLabel: "ACQUIRE ACCOUNT",
    specs: [
      "Full Java & Bedrock Edition entitlement",
      "Original Email (OGE) transfer included",
      "Clean server & tournament history",
      "2FA & recovery credential reset on handover",
    ],
  },
  {
    id: "vm-002",
    sku: "#VM-002",
    slug: "gta-6-archive-code",
    title: "Gta 6",
    priceUsd: 1240,
    category: "GAMING",
    badge: "VERIFIED ESCROW",
    region: "Global",
    custody: "Global Key",
    shortDesc: "Gta 6 xbox s series code",
    longDesc:
      "Single-owner collector allocation code for Xbox Series X|S with day-zero pre-load entitlement and global region-free activation.",
    image: "/images/product-vice.jpg",
    gallery: [
      "/images/product-vice.jpg",
      "/images/hero-vault.jpg",
      "/images/vault-box.jpg",
    ],
    featured: true,
    isNewDrop: true,
    stock: 3,
    deliveryMethod: "Direct Digital Key & Vault Receipt",
    warranty: "Verified Activation Guarantee",
    provenance: "Global Region-Free Edition · Concierge Pre-Allocation",
    metaGrid: [
      { label: "PLATFORM", value: "Xbox Series X|S" },
      { label: "REGION", value: "Global (Region-Free)" },
      { label: "KEY FORMAT", value: "25-Digit Cryptographic" },
      { label: "DISPATCH", value: "Instant Vault" },
    ],
    highlights:
      "Collector edition pre-allocation code, bonus online vault credits, verified single-use redemption guarantee.",
    transferNote:
      "Delivered immediately into your Vampire Mart Vault Ledger with step-by-step concierge activation verification.",
    ctaLabel: "ACQUIRE CODE",
    specs: [
      "Xbox Series X|S Collector Digital Code",
      "Day-zero pre-load & bonus vault credits",
      "Single-owner cryptographic key release",
      "24/7 Concierge activation support",
    ],
  },
  {
    id: "vm-003",
    sku: "#VM-003",
    slug: "netflix-4k-uhd-suite",
    title: "Netflix",
    priceUsd: 145,
    category: "OTT",
    badge: "INSTANT DISPATCH",
    region: "Global",
    custody: "12M Warranty",
    shortDesc: "OTT Suite · 4 UHD Screens · 12M Warranty",
    longDesc:
      "Private 12-month Ultra HD cinema suite featuring 4 concurrent Dolby Vision & Atmos streams with dedicated PIN-protected profile.",
    image: "/images/division-ott.jpg",
    gallery: [
      "/images/division-ott.jpg",
      "/images/vault-box.jpg",
      "/images/hero-vault.jpg",
    ],
    featured: true,
    isNewDrop: true,
    stock: 14,
    deliveryMethod: "Instant Automated Vault Dispatch",
    warranty: "12-Month Full Replacement Warranty",
    provenance: "Private Dedicated Suite · Dolby Vision & Atmos Enabled",
    metaGrid: [
      { label: "QUALITY", value: "4K UHD · Dolby Atmos" },
      { label: "CONCURRENCY", value: "4 Simultaneous Screens" },
      { label: "WARRANTY", value: "12 Months Full" },
      { label: "DISPATCH", value: "Instant Automated" },
    ],
    highlights:
      "Dedicated private PIN-locked profile, global zero-VPN playback, offline mobile downloads enabled.",
    transferNote:
      "Instant credential dispatch upon confirmation. Covered by our 12-Month OTT Replacement Warranty for uninterrupted streaming.",
    ctaLabel: "ACQUIRE SUITE",
    specs: [
      "4 simultaneous 4K Ultra HD streams",
      "Dedicated PIN-locked profile slot",
      "Zero region-lock worldwide access",
      "12-month uninterrupted concierge warranty",
    ],
  },
  {
    id: "vm-004",
    sku: "#VM-004",
    slug: "discord-nitro-archive",
    title: "Discord nitro",
    priceUsd: 890,
    category: "OTT",
    badge: "VERIFIED ESCROW",
    region: "Global",
    custody: "Full Ownership",
    shortDesc: "full email and pasword access",
    longDesc:
      "Legacy early-supporter Discord archive with full email and password ownership, clean billing history, and active Nitro boost privileges.",
    image: "/images/product-nitro.jpg",
    gallery: [
      "/images/product-nitro.jpg",
      "/images/vault-box.jpg",
      "/images/division-gaming.jpg",
    ],
    featured: true,
    isNewDrop: false,
    stock: 2,
    deliveryMethod: "Full Credential & Email Handover",
    warranty: "12-Month Continuity Assurance",
    provenance: "Legacy Early-Supporter Archive · Full Credential Ownership",
    metaGrid: [
      { label: "ACCESS", value: "Full Email & Password" },
      { label: "STANDING", value: "Legacy Verified" },
      { label: "EMAIL CUSTODY", value: "Full Ownership" },
      { label: "ESCROW WINDOW", value: "48 Hours" },
    ],
    highlights:
      "Active Nitro privileges, clean account standing, zero prior warnings, immediate 2FA ownership migration.",
    transferNote:
      "Complete email and password credentials released via encrypted escrow handoff with live concierge 2FA reset.",
    ctaLabel: "ACQUIRE ARCHIVE",
    specs: [
      "Full email & password credential handover",
      "Active Nitro Boost & custom tag privileges",
      "Clean billing & verified legacy standing",
      "Instant 2FA ownership migration",
    ],
  },
  {
    id: "vm-005",
    sku: "#MN-0042",
    slug: "valorant-radiant-vault",
    title: "Radiant Archive #042",
    priceUsd: 680,
    category: "GAMING",
    badge: "1 OF 1 ARCHIVE",
    region: "Europe (EUW)",
    custody: "Original (OGE)",
    shortDesc: "Valorant EU · 48 Skins · Original Email",
    longDesc:
      "Episode 8 Radiant peak profile on EUW servers. Audited 48-skin collection including Champions 2021 Vandal, Kuronami Bundle, and full original email custody.",
    image: "/images/division-gaming.jpg",
    gallery: [
      "/images/division-gaming.jpg",
      "/images/hero-vault.jpg",
      "/images/vault-box.jpg",
    ],
    featured: true,
    isNewDrop: true,
    stock: 1,
    deliveryMethod: "Escrow Concierge Handover",
    warranty: "Lifetime Recovery Protection",
    provenance: "EU / NA Transferable · Episode 1 Buddy Archive",
    metaGrid: [
      { label: "REGION", value: "Europe (EUW)" },
      { label: "PEAK RANK", value: "Radiant · 840 RR" },
      { label: "EMAIL CUSTODY", value: "Original (OGE)" },
      { label: "ESCROW WINDOW", value: "72 Hours" },
    ],
    highlights:
      "Champions 2021 Vandal, Kuronami Knives, Prelude to Chaos Operator, 240 Radianite Points, all agents unlocked.",
    transferNote:
      "Instant vault release upon payment. Riot ID, password, and original creation email credentials are transferred via encrypted handoff.",
    ctaLabel: "ACQUIRE ACCOUNT",
    specs: [
      "Peak Radiant charm & ranked gun buddies",
      "48 audited Vandal, Phantom & Knife skins",
      "Original creation email included",
      "Zero prior bans or restrictions",
    ],
  },
  {
    id: "vm-007",
    sku: "#VM-007",
    slug: "spotify-lossless-annual",
    title: "Studio 4K Suite",
    priceUsd: 95,
    category: "OTT",
    badge: "INSTANT DISPATCH",
    region: "Global",
    custody: "12M Warranty",
    shortDesc: "OTT Global · Lossless + UHD · 12M Warranty",
    longDesc:
      "Direct 12-month lossless audio and cinema suite upgrade applied cleanly with offline downloads and worldwide zero-VPN playback.",
    image: "/images/hero-vault.jpg",
    gallery: [
      "/images/hero-vault.jpg",
      "/images/division-ott.jpg",
      "/images/vault-box.jpg",
    ],
    featured: true,
    isNewDrop: true,
    stock: 20,
    deliveryMethod: "Instant Automated Vault Dispatch",
    warranty: "12-Month Full Replacement Warranty",
    provenance: "Private Dedicated Entitlement · Lossless Audio",
    metaGrid: [
      { label: "AUDIO TIER", value: "Lossless · Ad-Free" },
      { label: "COMPATIBILITY", value: "Multi-Device Global" },
      { label: "WARRANTY", value: "12 Months Full" },
      { label: "DISPATCH", value: "Instant Automated" },
    ],
    highlights:
      "Lossless audio streaming, offline sync enabled across mobile and desktop, zero interruptions for 12 months.",
    transferNote:
      "Instant private access link dispatched immediately upon checkout. Zero password sharing required.",
    ctaLabel: "ACQUIRE SUITE",
    specs: [
      "Offline lossless downloads & zero ads",
      "Global playback without VPN",
      "12-month uninterrupted guarantee",
      "24/7 concierge support",
    ],
  },
  {
    id: "vm-008",
    sku: "#VM-009",
    slug: "steam-founder-009",
    title: "Steam Founder #009",
    priceUsd: 890,
    category: "GAMING",
    badge: "VERIFIED ESCROW",
    region: "Global",
    custody: "Original (OGE)",
    shortDesc: "Global · Level 120 · 310 Titles",
    longDesc:
      "Curated founder-era Steam Vault with 310+ AAA titles, Steam Level 120 custom showcase, full purchase history ledger, and original creation email.",
    image: "/images/vault-box.jpg",
    gallery: [
      "/images/vault-box.jpg",
      "/images/division-gaming.jpg",
      "/images/hero-vault.jpg",
    ],
    featured: false,
    isNewDrop: false,
    stock: 1,
    deliveryMethod: "Concierge White-Glove Transfer",
    warranty: "Lifetime Provenance Guarantee",
    provenance: "15-Year Badge · Full Receipt Ledger Included",
    metaGrid: [
      { label: "REGION", value: "Global" },
      { label: "STEAM LEVEL", value: "Level 120 · 310 Titles" },
      { label: "EMAIL CUSTODY", value: "Original (OGE)" },
      { label: "ESCROW WINDOW", value: "72 Hours" },
    ],
    highlights:
      "310+ curated AAA & indie titles, 15-Year Service Badge, first CD-key recovery proof included.",
    transferNote:
      "White-glove Steam Guard migration with full original email and recovery receipt ledger transfer.",
    ctaLabel: "ACQUIRE ACCOUNT",
    specs: [
      "310+ curated AAA & indie titles",
      "Steam Level 120 custom showcase",
      "Full purchase history & recovery keys",
      "Zero VAC or community trade bans",
    ],
  },
  {
    id: "vm-009",
    sku: "#VM-019",
    slug: "challenger-019",
    title: "Challenger #019",
    priceUsd: 760,
    category: "GAMING",
    badge: "1 OF 1 ARCHIVE",
    region: "North America (NA)",
    custody: "Original (OGE)",
    shortDesc: "League NA · 142 Skins · Original Email",
    longDesc:
      "Peak Challenger North America archive featuring 142 legacy & mythic skins, full champion roster, and verified original creation email custody.",
    image: "/images/division-gaming.jpg",
    gallery: [
      "/images/division-gaming.jpg",
      "/images/vault-box.jpg",
      "/images/hero-vault.jpg",
    ],
    featured: false,
    isNewDrop: true,
    stock: 1,
    deliveryMethod: "Escrow Concierge Handover",
    warranty: "Lifetime Recovery Protection",
    provenance: "NA Region · Honor 5 Clean Standing",
    metaGrid: [
      { label: "REGION", value: "North America (NA)" },
      { label: "PEAK RANK", value: "Challenger · 1,120 LP" },
      { label: "EMAIL CUSTODY", value: "Original (OGE)" },
      { label: "ESCROW WINDOW", value: "72 Hours" },
    ],
    highlights:
      "142 audited skins including Prestige & Hextech exclusives, all champions unlocked, clean honor record.",
    transferNote:
      "Riot ID, password, and original email custody transferred via encrypted escrow protocol.",
    ctaLabel: "ACQUIRE ACCOUNT",
    specs: [
      "Challenger peak borders & exclusive icons",
      "142 audited skins & full champion roster",
      "Original creation email included",
      "Zero prior bans or restrictions",
    ],
  },
];
