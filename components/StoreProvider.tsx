"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  BadgeType,
  Category,
  CurrencyCode,
  INITIAL_PRODUCTS,
  Product,
  RegionType,
} from "@/lib/catalog";
import { DEFAULT_HOME_BANNER, HomeBanner } from "@/lib/banner-types";

export interface CartItem {
  productId: string;
  quantity: number;
}

export interface OrderRecord {
  id: string;
  date: string;
  items: { title: string; priceUsd: number; quantity: number }[];
  totalUsd: number;
  amountInr?: number;
  paymentMethod?: "FAMGATEWAY_UPI" | "ATLOS_CRYPTO" | "MANUAL";
  famgatewayOrderId?: string;
  txId?: string;
  approvalMode?: "AUTO" | "MANUAL";
  approvedBy?: string;
  utr?: string;
  emailSent?: boolean;
  emailError?: string;
  discordNotified?: boolean;
  discordError?: string;
  dispatchedCount?: number;
  expiresAt?: string;
  expiresAtIst?: string;
  status: "PAYMENT PENDING" | "DISPATCHED" | "HANDOVER PENDING" | "EXPIRED";
  email: string;
}

export interface CredentialUnitInput {
  id: string;
  label: string;
  username: string;
  password: string;
  originalEmail: string;
  emailPasswordOrPin: string;
  backupCodes: string;
  status: "AVAILABLE" | "DISPATCHED";
}

export interface CreateListingPayload {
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
  status: "published" | "draft";
  broadcastDiscord: boolean;
  credentials?: {
    username: string;
    password: string;
    originalEmail: string;
    emailPasswordOrPin: string;
    backupCodes: string;
  };
  credentialsList?: CredentialUnitInput[];
}

export interface UpdateListingPayload extends CreateListingPayload {
  updateCredentials?: boolean;
}

interface PersistedState {
  products: Product[];
  cart: CartItem[];
  currency: CurrencyCode;
  orders: OrderRecord[];
  homeBanner: HomeBanner;
}

interface StoreContextValue {
  products: Product[];
  allProductsIncludingDrafts: Product[];
  homeBanner: HomeBanner;
  saveHomeBanner: (
    banner: Partial<HomeBanner> & { reset?: boolean }
  ) => Promise<{ ok: boolean; banner?: HomeBanner; error?: string }>;
  dbConnected: boolean | null;
  dbError: string | null;
  usdToInrRate: number;
  atlosEnabled: boolean;
  atlosMerchantId: string;
  atlosWidgetUrl: string;
  refreshFromDatabase: () => Promise<void>;
  loadAdminData: () => Promise<void>;
  createVaultListing: (
    payload: CreateListingPayload
  ) => Promise<{
    ok: boolean;
    product?: Product;
    algorithm?: string;
    keyFingerprint?: string;
    error?: string;
  }>;
  updateVaultListing: (
    id: string,
    payload: UpdateListingPayload
  ) => Promise<{
    ok: boolean;
    product?: Product;
    vaultUpdated?: boolean;
    algorithm?: string;
    keyFingerprint?: string;
    error?: string;
  }>;
  deleteProduct: (id: string) => Promise<void>;
  togglePublishStatus: (id: string, nextStatus: "published" | "draft") => Promise<void>;
  resetCatalog: () => void;
  cart: CartItem[];
  cartCount: number;
  cartSubtotalUsd: number;
  addToCart: (productId: string, quantity?: number) => { ok: boolean; message?: string };
  updateCartQty: (productId: string, quantity: number) => { ok: boolean; message?: string };
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  stockNotice: string | null;
  setStockNotice: (notice: string | null) => void;
  currency: CurrencyCode;
  setCurrency: (currency: CurrencyCode) => void;
  isBagOpen: boolean;
  setIsBagOpen: (open: boolean) => void;
  isSearchOpen: boolean;
  setIsSearchOpen: (open: boolean) => void;
  isAccountOpen: boolean;
  setIsAccountOpen: (open: boolean) => void;
  selectedProduct: Product | null;
  setSelectedProduct: (product: Product | null) => void;
  infoModalKey: string | null;
  setInfoModalKey: (key: string | null) => void;
  orders: OrderRecord[];
  placeOrder: (email: string) => OrderRecord;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const DEFAULT_CART: CartItem[] = [];

const DEFAULT_ORDERS: OrderRecord[] = [];

const DEFAULT_STATE: PersistedState = {
  products: INITIAL_PRODUCTS,
  cart: DEFAULT_CART,
  currency: "USD",
  orders: DEFAULT_ORDERS,
  homeBanner: DEFAULT_HOME_BANNER,
};

const STORAGE_KEY = "vampire_mart_store_v7";

const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedSnapshot: PersistedState = DEFAULT_STATE;

function getSnapshot(): PersistedState {
  if (typeof window === "undefined") return DEFAULT_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === cachedRaw) return cachedSnapshot;
    cachedRaw = raw;
    if (!raw) {
      cachedSnapshot = DEFAULT_STATE;
      return cachedSnapshot;
    }
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    cachedSnapshot = {
      products:
        Array.isArray(parsed.products) && parsed.products.length > 0
          ? parsed.products
          : DEFAULT_STATE.products,
      cart: Array.isArray(parsed.cart) ? parsed.cart : DEFAULT_STATE.cart,
      currency:
        parsed.currency && ["USD", "EUR", "GBP", "INR"].includes(parsed.currency)
          ? parsed.currency
          : DEFAULT_STATE.currency,
      orders: Array.isArray(parsed.orders) ? parsed.orders : DEFAULT_STATE.orders,
      homeBanner: parsed.homeBanner
        ? { ...DEFAULT_HOME_BANNER, ...parsed.homeBanner }
        : DEFAULT_HOME_BANNER,
    };
    return cachedSnapshot;
  } catch {
    return DEFAULT_STATE;
  }
}

function getServerSnapshot(): PersistedState {
  return DEFAULT_STATE;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function updatePersistedState(updater: (prev: PersistedState) => PersistedState) {
  const next = updater(getSnapshot());
  try {
    const raw = JSON.stringify(next);
    cachedRaw = raw;
    cachedSnapshot = next;
    window.localStorage.setItem(STORAGE_KEY, raw);
  } catch {
    cachedSnapshot = next;
  }
  listeners.forEach((listener) => listener());
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const [dbConnected, setDbConnected] = useState<boolean | null>(null);
  const [dbError, setDbError] = useState<string | null>(null);
  const [usdToInrRate, setUsdToInrRate] = useState<number>(84.5);
  const [atlosEnabled, setAtlosEnabled] = useState<boolean>(false);
  const [atlosMerchantId, setAtlosMerchantId] = useState<string>("");
  const [atlosWidgetUrl, setAtlosWidgetUrl] = useState<string>(
    "https://atlos.io/packages/app/atlos.js"
  );

  const [isBagOpen, setIsBagOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [infoModalKey, setInfoModalKey] = useState<string | null>(null);
  const [stockNotice, setStockNotice] = useState<string | null>(null);

  const refreshFromDatabase = useCallback(async () => {
    try {
      const [prodRes, bannerRes] = await Promise.all([
        fetch("/api/products", { cache: "no-store" }),
        fetch("/api/banner", { cache: "no-store" }),
      ]);

      let nextBanner: HomeBanner | null = null;
      if (bannerRes.ok) {
        const bData = (await bannerRes.json()) as { banner?: HomeBanner };
        if (bData.banner) {
          nextBanner = bData.banner;
        }
      }

      if (prodRes.ok) {
        const data = (await prodRes.json()) as {
          products?: Product[];
          usdToInrRate?: number;
          atlosEnabled?: boolean;
          atlosMerchantId?: string;
          atlosWidgetUrl?: string;
          dbConnected?: boolean;
          dbError?: string | null;
        };
        setDbConnected(Boolean(data.dbConnected));
        setDbError(data.dbError ?? null);
        if (typeof data.usdToInrRate === "number" && data.usdToInrRate > 0) {
          setUsdToInrRate(data.usdToInrRate);
        }
        if (typeof data.atlosEnabled === "boolean") {
          setAtlosEnabled(data.atlosEnabled);
        }
        if (typeof data.atlosMerchantId === "string") {
          setAtlosMerchantId(data.atlosMerchantId);
        }
        if (typeof data.atlosWidgetUrl === "string" && data.atlosWidgetUrl) {
          setAtlosWidgetUrl(data.atlosWidgetUrl);
        }
        if (data.dbConnected && Array.isArray(data.products) && data.products.length > 0) {
          const liveProducts = data.products as Product[];
          const liveIds = new Set(liveProducts.map((p) => p.id));
          updatePersistedState((prev) => ({
            ...prev,
            products: liveProducts,
            cart: prev.cart.filter((c) => liveIds.has(c.productId)),
            ...(nextBanner ? { homeBanner: nextBanner } : {}),
          }));
          return;
        }
      }

      if (nextBanner) {
        updatePersistedState((prev) => ({
          ...prev,
          homeBanner: nextBanner as HomeBanner,
        }));
      }
    } catch {
      setDbConnected(false);
      setDbError("Failed to contact /api/products");
    }
  }, []);

  const loadAdminData = useCallback(async () => {
    try {
      const [prodRes, ordRes] = await Promise.all([
        fetch("/api/products?includeDrafts=1", { cache: "no-store" }),
        fetch("/api/orders", { cache: "no-store" }),
      ]);

      if (prodRes.ok) {
        const data = (await prodRes.json()) as {
          products?: Product[];
          usdToInrRate?: number;
          atlosEnabled?: boolean;
          atlosMerchantId?: string;
          atlosWidgetUrl?: string;
          dbConnected?: boolean;
          dbError?: string | null;
        };
        setDbConnected(Boolean(data.dbConnected));
        setDbError(data.dbError ?? null);
        if (typeof data.usdToInrRate === "number" && data.usdToInrRate > 0) {
          setUsdToInrRate(data.usdToInrRate);
        }
        if (typeof data.atlosEnabled === "boolean") {
          setAtlosEnabled(data.atlosEnabled);
        }
        if (typeof data.atlosMerchantId === "string") {
          setAtlosMerchantId(data.atlosMerchantId);
        }
        if (typeof data.atlosWidgetUrl === "string" && data.atlosWidgetUrl) {
          setAtlosWidgetUrl(data.atlosWidgetUrl);
        }
        if (data.dbConnected && Array.isArray(data.products) && data.products.length > 0) {
          const liveProducts = data.products as Product[];
          updatePersistedState((prev) => ({
            ...prev,
            products: liveProducts,
          }));
        }
      }

      if (ordRes.ok) {
        const ordData = (await ordRes.json()) as {
          orders?: OrderRecord[];
          dbConnected?: boolean;
        };
        if (ordData.dbConnected && Array.isArray(ordData.orders)) {
          updatePersistedState((prev) => ({
            ...prev,
            orders: ordData.orders as OrderRecord[],
          }));
        }
      }
    } catch {
      // ignore if unauthenticated
    }
  }, []);

  useEffect(() => {
    let active = true;
    let lastRefreshAt = 0;

    const load = async () => {
      if (!active) return;
      lastRefreshAt = Date.now();
      await refreshFromDatabase();
    };
    void load();

    const handleVisibleRefresh = () => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastRefreshAt > 5000
      ) {
        void load();
      }
    };
    document.addEventListener("visibilitychange", handleVisibleRefresh);

    return () => {
      active = false;
      document.removeEventListener("visibilitychange", handleVisibleRefresh);
    };
  }, [refreshFromDatabase]);

  const setCurrency = (next: CurrencyCode) => {
    updatePersistedState((prev) => ({ ...prev, currency: next }));
  };

  const createVaultListing = async (payload: CreateListingPayload) => {
    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        product?: Product;
        algorithm?: string;
        keyFingerprint?: string;
        error?: string;
      };

      if (!res.ok || !data.product) {
        return {
          ok: false,
          error: data.error || "Failed to save encrypted listing to MongoDB.",
        };
      }

      updatePersistedState((prev) => ({
        ...prev,
        products: [data.product as Product, ...prev.products],
      }));
      setDbConnected(true);
      setDbError(null);

      return {
        ok: true,
        product: data.product,
        algorithm: data.algorithm,
        keyFingerprint: data.keyFingerprint,
      };
    } catch {
      return {
        ok: false,
        error: "Network error while saving to MongoDB.",
      };
    }
  };

  const updateVaultListing = async (
    id: string,
    payload: UpdateListingPayload
  ) => {
    try {
      const res = await fetch(`/api/products/${encodeURIComponent(id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        product?: Product;
        vaultUpdated?: boolean;
        algorithm?: string;
        keyFingerprint?: string;
        error?: string;
      };

      if (!res.ok || !data.product) {
        return {
          ok: false,
          error: data.error || "Failed to update encrypted listing in MongoDB.",
        };
      }

      updatePersistedState((prev) => ({
        ...prev,
        products: prev.products.map((p) =>
          p.id === id ? (data.product as Product) : p
        ),
      }));
      setDbConnected(true);
      setDbError(null);

      return {
        ok: true,
        product: data.product,
        vaultUpdated: data.vaultUpdated,
        algorithm: data.algorithm,
        keyFingerprint: data.keyFingerprint,
      };
    } catch {
      return {
        ok: false,
        error: "Network error while updating in MongoDB.",
      };
    }
  };

  const deleteProduct = async (id: string) => {
    if (dbConnected) {
      await fetch(`/api/products/${encodeURIComponent(id)}`, {
        method: "DELETE",
      }).catch(() => {});
    }
    updatePersistedState((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== id),
      cart: prev.cart.filter((c) => c.productId !== id),
    }));
  };

  const togglePublishStatus = async (
    id: string,
    nextStatus: "published" | "draft"
  ) => {
    if (dbConnected) {
      await fetch(`/api/products/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      }).catch(() => {});
    }
    updatePersistedState((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === id
          ? { ...p, status: nextStatus, featured: nextStatus === "published" }
          : p
      ),
    }));
  };

  const resetCatalog = () => {
    updatePersistedState((prev) => ({
      ...prev,
      products: INITIAL_PRODUCTS,
    }));
  };

  const saveHomeBanner = async (
    banner: Partial<HomeBanner> & { reset?: boolean }
  ) => {
    try {
      const res = await fetch("/api/banner", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(banner),
      });
      const data = (await res.json()) as {
        saved?: boolean;
        banner?: HomeBanner;
        error?: string;
      };
      if (!res.ok || !data.banner) {
        return {
          ok: false,
          error: data.error || "Failed to save homepage banner.",
        };
      }
      updatePersistedState((prev) => ({
        ...prev,
        homeBanner: data.banner as HomeBanner,
      }));
      return { ok: true, banner: data.banner };
    } catch {
      return { ok: false, error: "Network error saving homepage banner." };
    }
  };

  const addToCart = (
    productId: string,
    quantity = 1
  ): { ok: boolean; message?: string } => {
    const product = state.products.find((p) => p.id === productId);
    if (!product) {
      const msg = "Product is no longer available in archive.";
      setStockNotice(msg);
      return { ok: false, message: msg };
    }
    if (product.stock <= 0) {
      const msg = `Out of stock: "${product.title}" is currently unavailable.`;
      setStockNotice(msg);
      return { ok: false, message: msg };
    }

    const existing = state.cart.find((item) => item.productId === productId);
    const currentQty = existing?.quantity ?? 0;
    const requestedQty = currentQty + quantity;

    if (requestedQty > product.stock) {
      const msg = `Out of stock: only ${product.stock} unit(s) available for "${product.title}".`;
      setStockNotice(msg);
      return { ok: false, message: msg };
    }

    setStockNotice(null);
    updatePersistedState((prev) => {
      const found = prev.cart.find((item) => item.productId === productId);
      const nextCart = found
        ? prev.cart.map((item) =>
            item.productId === productId
              ? { ...item, quantity: item.quantity + quantity }
              : item
          )
        : [...prev.cart, { productId, quantity }];
      return { ...prev, cart: nextCart };
    });
    return { ok: true };
  };

  const updateCartQty = (
    productId: string,
    quantity: number
  ): { ok: boolean; message?: string } => {
    if (quantity <= 0) {
      removeFromCart(productId);
      setStockNotice(null);
      return { ok: true };
    }

    const product = state.products.find((p) => p.id === productId);
    if (!product || product.stock <= 0) {
      const msg = `Out of stock: "${product?.title ?? productId}" is currently unavailable.`;
      setStockNotice(msg);
      return { ok: false, message: msg };
    }

    if (quantity > product.stock) {
      const msg = `Out of stock: only ${product.stock} unit(s) available for "${product.title}".`;
      setStockNotice(msg);
      updatePersistedState((prev) => ({
        ...prev,
        cart: prev.cart.map((item) =>
          item.productId === productId ? { ...item, quantity: product.stock } : item
        ),
      }));
      return { ok: false, message: msg };
    }

    setStockNotice(null);
    updatePersistedState((prev) => ({
      ...prev,
      cart: prev.cart.map((item) =>
        item.productId === productId ? { ...item, quantity } : item
      ),
    }));
    return { ok: true };
  };

  const removeFromCart = (productId: string) => {
    updatePersistedState((prev) => ({
      ...prev,
      cart: prev.cart.filter((item) => item.productId !== productId),
    }));
  };

  const clearCart = () => {
    updatePersistedState((prev) => ({ ...prev, cart: [] }));
  };

  const placeOrder = (email: string): OrderRecord => {
    const lineItems = state.cart
      .map((item) => {
        const product = state.products.find((p) => p.id === item.productId);
        if (!product) return null;
        return {
          title: product.title,
          priceUsd: product.priceUsd,
          quantity: item.quantity,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const totalUsd = lineItems.reduce(
      (sum, item) => sum + item.priceUsd * item.quantity,
      0
    );

    const record: OrderRecord = {
      id: `VM-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      date: new Date().toISOString().slice(0, 10),
      items: lineItems,
      totalUsd,
      status: "DISPATCHED",
      email,
    };

    updatePersistedState((prev) => ({
      ...prev,
      orders: [record, ...prev.orders],
      cart: [],
    }));

    void fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(record),
    }).catch(() => {});

    return record;
  };

  const publishedProducts = useMemo(
    () => state.products.filter((p) => p.status !== "draft"),
    [state.products]
  );

  const cartCount = useMemo(
    () => state.cart.reduce((acc, item) => acc + item.quantity, 0),
    [state.cart]
  );

  const cartSubtotalUsd = useMemo(() => {
    return state.cart.reduce((sum, item) => {
      const product = state.products.find((p) => p.id === item.productId);
      return sum + (product ? product.priceUsd * item.quantity : 0);
    }, 0);
  }, [state.cart, state.products]);

  const value: StoreContextValue = {
    products: publishedProducts,
    allProductsIncludingDrafts: state.products,
    homeBanner: state.homeBanner,
    saveHomeBanner,
    dbConnected,
    dbError,
    usdToInrRate,
    atlosEnabled,
    atlosMerchantId,
    atlosWidgetUrl,
    refreshFromDatabase,
    loadAdminData,
    createVaultListing,
    updateVaultListing,
    deleteProduct,
    togglePublishStatus,
    resetCatalog,
    cart: state.cart,
    cartCount,
    cartSubtotalUsd,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    stockNotice,
    setStockNotice,
    currency: state.currency,
    setCurrency,
    isBagOpen,
    setIsBagOpen,
    isSearchOpen,
    setIsSearchOpen,
    isAccountOpen,
    setIsAccountOpen,
    selectedProduct,
    setSelectedProduct,
    infoModalKey,
    setInfoModalKey,
    orders: state.orders,
    placeOrder,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error("useStore must be used inside StoreProvider");
  }
  return ctx;
}
