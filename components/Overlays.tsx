"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import gsap from "gsap";
import { Draggable } from "gsap/Draggable";
import { formatPrice } from "@/lib/catalog";
import { useStore } from "@/components/StoreProvider";
import { CloseIcon, EyeIcon, EyeOffIcon, SearchIcon } from "@/components/Icons";

interface RevealedCredentialItem {
  productTitle: string;
  sku: string;
  unit: {
    id: string;
    label: string;
    username: string;
    password: string;
    originalEmail: string;
    emailPasswordOrPin: string;
    backupCodes: string;
  };
}

interface AtlosWidgetWindow extends Window {
  atlos?: {
    Pay: (opts: {
      merchantId: string;
      orderId: string;
      orderAmount: number;
      orderCurrency?: string;
      postbackUrl?: string;
      onSuccess?: () => void;
      onCompleted?: () => void;
    }) => void;
  };
}

interface PendingUpiSession {
  orderId: string;
  paymentMethod?: "FAMGATEWAY_UPI" | "ATLOS_CRYPTO";
  famgatewayOrderId: string;
  merchantId?: string;
  postbackUrl?: string;
  txId?: string;
  receiptToken?: string;
  amountInr: number;
  amountUsd: number;
  upiId?: string;
  qrUrl?: string;
  checkoutUrl?: string;
  upiIntent?: string;
  expiresAt: string;
  expiresAtIst?: string;
  email?: string;
}

interface VerifiedOrderReceipt {
  orderId: string;
  paymentMethod?: "FAMGATEWAY_UPI" | "ATLOS_CRYPTO" | "MANUAL";
  famgatewayOrderId?: string;
  txId?: string;
  merchantId?: string;
  postbackUrl?: string;
  status?: "PAYMENT PENDING" | "DISPATCHED" | "EXPIRED";
  utr?: string;
  amountInr?: number;
  amountUsd?: number;
  email?: string;
  date?: string;
  itemsSummary?: string;
  emailSent?: boolean;
  emailError?: string;
  discordNotified?: boolean;
  discordError?: string;
  credentialsAuthorized?: boolean;
  credentials?: RevealedCredentialItem[];
  upiId?: string;
  qrUrl?: string;
  checkoutUrl?: string;
  upiIntent?: string;
  expiresAt?: string;
  expiresAtIst?: string;
  receiptToken?: string;
}

const PENDING_UPI_KEY = "vampire_pending_upi_v1";
const VERIFIED_RECEIPTS_KEY = "vampire_verified_receipts_v1";
const CLIENT_ORDERS_KEY = "vampire_client_orders_v1";
const ORDER_TOKENS_KEY = "vampire_order_tokens_v1";

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function readStoredToken(orderId: string): string | undefined {
  try {
    const raw = window.localStorage.getItem(ORDER_TOKENS_KEY);
    if (!raw) return undefined;
    const map = JSON.parse(raw) as Record<string, string>;
    return map[orderId];
  } catch {
    return undefined;
  }
}

function saveStoredToken(orderId: string, token?: string) {
  if (!token) return;
  try {
    const raw = window.localStorage.getItem(ORDER_TOKENS_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[orderId] = token;
    window.localStorage.setItem(ORDER_TOKENS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function readStoredReceipts(): VerifiedOrderReceipt[] {
  try {
    const raw = window.localStorage.getItem(VERIFIED_RECEIPTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as VerifiedOrderReceipt[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function appendStoredReceipt(receipt: VerifiedOrderReceipt): VerifiedOrderReceipt[] {
  const normalized: VerifiedOrderReceipt = {
    ...receipt,
    status: receipt.status || "DISPATCHED",
  };
  const existing = readStoredReceipts().filter(
    (r) => r.orderId !== normalized.orderId
  );
  const next = [normalized, ...existing].slice(0, 20);
  try {
    window.localStorage.setItem(VERIFIED_RECEIPTS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

function readStoredClientOrders(): VerifiedOrderReceipt[] {
  const legacy = readStoredReceipts().map((r) => ({
    ...r,
    status: (r.status || "DISPATCHED") as "PAYMENT PENDING" | "DISPATCHED" | "EXPIRED",
  }));
  try {
    const raw = window.localStorage.getItem(CLIENT_ORDERS_KEY);
    if (!raw) return legacy;
    const parsed = JSON.parse(raw) as VerifiedOrderReceipt[];
    if (!Array.isArray(parsed)) return legacy;
    const byId = new Map<string, VerifiedOrderReceipt>();
    for (const item of parsed) {
      byId.set(item.orderId, item);
    }
    for (const item of legacy) {
      if (!byId.has(item.orderId)) byId.set(item.orderId, item);
    }
    return Array.from(byId.values());
  } catch {
    return legacy;
  }
}

function upsertClientOrder(entry: VerifiedOrderReceipt): VerifiedOrderReceipt[] {
  const existing = readStoredClientOrders();
  const prev = existing.find((e) => e.orderId === entry.orderId);
  const merged: VerifiedOrderReceipt = { ...prev, ...entry };
  const next = [merged, ...existing.filter((e) => e.orderId !== entry.orderId)].slice(
    0,
    30
  );
  try {
    window.localStorage.setItem(CLIENT_ORDERS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

const INFO_CONTENT: Record<
  string,
  { eyebrow: string; title: string; paragraphs: string[] }
> = {
  escrow: {
    eyebrow: "CLIENT SERVICES · ESCROW TERMS",
    title: "Verified Escrow Protection",
    paragraphs: [
      "Funds for 1-of-1 Archive acquisitions remain held inside a 48–72 hour verification escrow window while our concierge confirms full email custody (OGE), recovery key rotation, and clean account standing.",
      "Once credential migration is confirmed by the acquirer, escrow clears and lifetime provenance protection activates automatically.",
    ],
  },
  handover: {
    eyebrow: "CLIENT SERVICES",
    title: "Credential Handover Protocol",
    paragraphs: [
      "Every 1-of-1 Gaming Archive undergoes a three-point ownership audit prior to listing. Upon acquisition, credentials—including original creation email (OGE) where specified—are transferred through a single-use encrypted vault link.",
      "Our concierge team remains on standby during your initial sign-in to verify two-factor authentication migration, recovery email reassignment, and region lock clearance.",
    ],
  },
  warranty: {
    eyebrow: "CLIENT SERVICES",
    title: "12-Month OTT Warranty",
    paragraphs: [
      "All private OTT & Cinema suites include a continuous 12-month uptime guarantee. Should any suite experience unexpected credential desynchronization or profile interruption, a fresh replacement is issued automatically.",
      "Warranty coverage activates at the moment of instant dispatch and is tied directly to your Vampire Mart acquisition ID.",
    ],
  },
  concierge: {
    eyebrow: "CLIENT SERVICES",
    title: "Contact Concierge",
    paragraphs: [
      "Dedicated vault specialists are available daily from 08:00 to 02:00 UTC for custom archive sourcing, bulk studio allocations, and white-glove escrow transfers.",
      "Direct desk: concierge@vampiremart.archive · Priority SLA under 15 minutes for active vault holders.",
    ],
  },
  terms: {
    eyebrow: "LEGAL & PROVENANCE",
    title: "Terms of Acquisition",
    paragraphs: [
      "All digital archives, legacy medals, and studio passes listed by Vampire Mart Digital Archive House are curated for private collector and personal entertainment use.",
      "This interface runs as a frontend showcase demonstration without a live payment backend; checkout actions generate local simulation receipts only.",
    ],
  },
  privacy: {
    eyebrow: "LEGAL & PROVENANCE",
    title: "Privacy Policy",
    paragraphs: [
      "Vampire Mart operates on a minimal-retention principle. Acquisition receipts and bag state in this UI preview remain solely inside your local browser session.",
      "Zero external tracking cookies or third-party telemetry brokers are attached to vault transactions.",
    ],
  },
  verification: {
    eyebrow: "LEGAL & PROVENANCE",
    title: "Seller Verification",
    paragraphs: [
      "Only verified archive curators with documented provenance ledgers are permitted to consign high-ELO vaults and legacy Steam collections into the Vampire Mart catalogue.",
      "Each lot carries an internal provenance hash verifying original registration era and clean account standing.",
    ],
  },
  disputes: {
    eyebrow: "ADMINISTRATION",
    title: "Escrow Disputes Desk",
    paragraphs: [
      "If any credential discrepancy occurs during the escrow window, submit your acquisition ID through the Escrow Disputes desk for an immediate concierge audit and full replacement or refund resolution.",
      "Dispute reviews are handled directly by senior archive curators within 2 hours.",
    ],
  },
};

export function Overlays() {
  const {
    products,
    cart,
    cartSubtotalUsd,
    currency,
    isBagOpen,
    setIsBagOpen,
    updateCartQty,
    removeFromCart,
    clearCart,
    addToCart,
    isSearchOpen,
    setIsSearchOpen,
    isAccountOpen,
    setIsAccountOpen,
    selectedProduct,
    setSelectedProduct,
    infoModalKey,
    setInfoModalKey,
    orders,
    refreshFromDatabase,
    stockNotice,
    setStockNotice,
    usdToInrRate,
    atlosEnabled,
    atlosMerchantId,
    atlosWidgetUrl,
  } = useStore();

  const [searchQuery, setSearchQuery] = useState("");
  const [checkoutEmail, setCheckoutEmail] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [checkoutMethod, setCheckoutMethod] = useState<
    "FAMGATEWAY_UPI" | "ATLOS_CRYPTO"
  >("FAMGATEWAY_UPI");
  const [txIdInput, setTxIdInput] = useState("");
  const [openingAtlosWidget, setOpeningAtlosWidget] = useState(false);
  const [creatingPayment, setCreatingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [verifyWarning, setVerifyWarning] = useState<string | null>(null);
  const [pendingUpi, setPendingUpi] = useState<PendingUpiSession | null>(null);
  const [expiredSession, setExpiredSession] = useState<PendingUpiSession | null>(
    null
  );
  const [secondsLeft, setSecondsLeft] = useState<number>(300);
  const [verifiedReceipt, setVerifiedReceipt] =
    useState<VerifiedOrderReceipt | null>(null);
  const [savedReceipts, setSavedReceipts] = useState<VerifiedOrderReceipt[]>(
    []
  );
  const [clientOrders, setClientOrders] = useState<VerifiedOrderReceipt[]>([]);
  const [portalLedgerFilter, setPortalLedgerFilter] = useState<
    "ALL" | "PAYMENT PENDING" | "DISPATCHED" | "EXPIRED"
  >("ALL");
  const [verifyingNow, setVerifyingNow] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [hiddenSecretIds, setHiddenSecretIds] = useState<
    Record<string, boolean>
  >({});
  const [expandedPortalOrderId, setExpandedPortalOrderId] = useState<
    string | null
  >(null);
  const bagDrawerRef = useRef<HTMLElement | null>(null);

  const copyValue = (key: string, value: string) => {
    if (!value) return;
    void navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const toggleSecret = (key: string) => {
    setHiddenSecretIds((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  useEffect(() => {
    if (!isBagOpen || !bagDrawerRef.current) return;
    gsap.registerPlugin(Draggable);

    const drawer = bagDrawerRef.current;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        drawer,
        { x: 420, opacity: 0.6 },
        { x: 0, opacity: 1, duration: 0.42, ease: "power3.out" }
      );
    }, drawer);

    const [drag] = Draggable.create(drawer, {
      type: "x",
      bounds: { minX: 0, maxX: 480 },
      minimumMovement: 10,
      allowNativeTouchScrolling: true,
      onDragEnd() {
        if (this.x > 110) {
          gsap.to(drawer, {
            x: 480,
            opacity: 0,
            duration: 0.28,
            ease: "power2.in",
            onComplete: () => {
              setIsBagOpen(false);
            },
          });
        } else {
          gsap.to(drawer, { x: 0, duration: 0.35, ease: "power3.out" });
        }
      },
    });

    return () => {
      drag?.kill();
      ctx.revert();
    };
  }, [isBagOpen, setIsBagOpen]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return products.slice(0, 6);
    return products.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.shortDesc.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [products, searchQuery]);

  const verifyPaymentOrder = React.useCallback(
    async (
      orderId: string,
      tokenOverride?: string,
      forceCheck = false,
      methodOverride?: "FAMGATEWAY_UPI" | "ATLOS_CRYPTO",
      txIdOverride?: string
    ) => {
      setVerifyingNow(true);
      setVerifyWarning(null);
      try {
        const token = tokenOverride || readStoredToken(orderId) || "";
        const savedOrder = readStoredClientOrders().find(
          (o) => o.orderId === orderId
        );
        let storedPending: PendingUpiSession | null = null;
        try {
          const raw = window.localStorage.getItem(PENDING_UPI_KEY);
          if (raw) storedPending = JSON.parse(raw) as PendingUpiSession;
        } catch {
          storedPending = null;
        }
        const method =
          methodOverride ||
          (storedPending?.orderId === orderId
            ? storedPending.paymentMethod
            : undefined) ||
          (savedOrder?.paymentMethod === "ATLOS_CRYPTO"
            ? "ATLOS_CRYPTO"
            : "FAMGATEWAY_UPI");
        const activeTxId = (
          txIdOverride ??
          (storedPending?.orderId === orderId ? storedPending.txId : undefined) ??
          savedOrder?.txId ??
          ""
        ).trim();

        const params = new URLSearchParams({ orderId });
        if (token) params.set("token", token);
        if (forceCheck) params.set("forceCheck", "1");
        if (method === "ATLOS_CRYPTO" && activeTxId) {
          params.set("txId", activeTxId);
        }

        const verifyPath =
          method === "ATLOS_CRYPTO"
            ? "/api/payments/atlos/verify"
            : "/api/payments/famgateway/verify";

        const res = await fetch(`${verifyPath}?${params.toString()}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          paid?: boolean;
          status?: string;
          expired?: boolean;
          expiresAt?: string;
          orderId?: string;
          paymentMethod?: "FAMGATEWAY_UPI" | "ATLOS_CRYPTO" | "MANUAL";
          famgatewayOrderId?: string;
          txId?: string;
          utr?: string;
          emailSent?: boolean;
          emailError?: string;
          discordNotified?: boolean;
          discordError?: string;
          verifyWarning?: string;
          credentialsAuthorized?: boolean;
          credentials?: RevealedCredentialItem[];
          error?: string;
          order?: {
            id?: string;
            date?: string;
            email?: string;
            amountInr?: number;
            totalUsd?: number;
            paymentMethod?: "FAMGATEWAY_UPI" | "ATLOS_CRYPTO" | "MANUAL";
            famgatewayOrderId?: string;
            txId?: string;
            qrUrl?: string;
            checkoutUrl?: string;
            upiIntent?: string;
            expiresAt?: string;
            expiresAtIst?: string;
            items?: { title: string; quantity: number }[];
          };
        };

        if (data.paid) {
          const itemsSummary = data.order?.items
            ?.map((i) => `${i.title} ×${i.quantity}`)
            .join(", ");
          const receipt: VerifiedOrderReceipt = {
            orderId: data.orderId || data.order?.id || orderId,
            paymentMethod:
              data.paymentMethod || data.order?.paymentMethod || method,
            famgatewayOrderId:
              data.famgatewayOrderId || data.order?.famgatewayOrderId,
            txId: data.txId || data.order?.txId || activeTxId || undefined,
            status: "DISPATCHED",
            utr: data.utr,
            amountInr: data.order?.amountInr,
            amountUsd: data.order?.totalUsd,
            email: data.order?.email,
            date: data.order?.date || new Date().toISOString().slice(0, 10),
            itemsSummary,
            emailSent: data.emailSent,
            emailError: data.emailError,
            discordNotified: data.discordNotified,
            discordError: data.discordError,
            credentialsAuthorized: data.credentialsAuthorized,
            credentials: Array.isArray(data.credentials) ? data.credentials : [],
          };

          window.localStorage.removeItem(PENDING_UPI_KEY);
          const nextReceipts = appendStoredReceipt(receipt);
          setSavedReceipts(nextReceipts);
          setClientOrders(upsertClientOrder(receipt));
          setPendingUpi(null);
          setExpiredSession(null);
          setVerifiedReceipt(receipt);
          setExpandedPortalOrderId(receipt.orderId);
          clearCart();
          await refreshFromDatabase();
        } else if (
          data.expired ||
          data.status === "EXPIRED" ||
          data.status === "FAILED"
        ) {
          window.localStorage.removeItem(PENDING_UPI_KEY);
          setClientOrders(
            upsertClientOrder({
              orderId: data.order?.id || orderId,
              famgatewayOrderId: data.order?.famgatewayOrderId,
              status: "EXPIRED",
              amountInr: data.order?.amountInr,
              amountUsd: data.order?.totalUsd,
              email: data.order?.email,
              date: data.order?.date || new Date().toISOString().slice(0, 10),
              itemsSummary: data.order?.items
                ?.map((i) => `${i.title} ×${i.quantity}`)
                .join(", "),
            })
          );
          setPendingUpi((prev) => {
            const snapshot: PendingUpiSession = prev || {
              orderId: data.order?.id || orderId,
              famgatewayOrderId: data.order?.famgatewayOrderId || "",
              receiptToken: token || undefined,
              amountInr: data.order?.amountInr || 0,
              amountUsd: data.order?.totalUsd || 0,
              qrUrl: data.order?.qrUrl,
              checkoutUrl: data.order?.checkoutUrl,
              upiIntent: data.order?.upiIntent,
              expiresAt:
                data.expiresAt ||
                data.order?.expiresAt ||
                new Date().toISOString(),
              expiresAtIst: data.order?.expiresAtIst,
              email: data.order?.email,
            };
            setExpiredSession(snapshot);
            return null;
          });
          setPaymentError(
            data.status === "FAILED"
              ? "UPI payment failed. Generate a fresh session to retry."
              : "UPI payment session expired after 5 minutes."
          );
        } else if (data.verifyWarning) {
          setVerifyWarning(data.verifyWarning);
        } else if (!res.ok && data.error) {
          setVerifyWarning(data.error);
        }
      } catch {
        setVerifyWarning("Checking gateway status — retrying automatically...");
      } finally {
        setVerifyingNow(false);
      }
    },
    [clearCart, refreshFromDatabase]
  );

  // Resume saved pending/verified UPI session or ?order= redirect URL on mount
  useEffect(() => {
    let active = true;
    const resume = async () => {
      await Promise.resolve();
      if (!active) return;

      const receipts = readStoredReceipts();
      setSavedReceipts(receipts);
      setClientOrders(readStoredClientOrders());

      const urlParams = new URLSearchParams(window.location.search);
      const urlOrderId = (urlParams.get("order") || "").trim();
      const urlToken = (urlParams.get("token") || "").trim();

      if (urlOrderId && urlToken) {
        saveStoredToken(urlOrderId, urlToken);
        const cleanUrl = `${window.location.pathname}?order=${encodeURIComponent(urlOrderId)}`;
        window.history.replaceState(null, "", cleanUrl);
      }

      let savedPending: PendingUpiSession | null = null;
      try {
        const rawPending = window.localStorage.getItem(PENDING_UPI_KEY);
        if (rawPending) {
          savedPending = JSON.parse(rawPending) as PendingUpiSession;
        }
      } catch {
        savedPending = null;
      }

      if (urlOrderId) {
        const matchedReceipt = receipts.find((r) => r.orderId === urlOrderId);
        setIsBagOpen(true);
        const token =
          urlToken ||
          (savedPending?.orderId === urlOrderId
            ? savedPending.receiptToken
            : undefined) ||
          readStoredToken(urlOrderId);
        if (
          matchedReceipt &&
          matchedReceipt.credentials &&
          matchedReceipt.credentials.length > 0
        ) {
          setVerifiedReceipt(matchedReceipt);
          return;
        }
        if (savedPending?.orderId === urlOrderId) {
          setPendingUpi(savedPending);
          const diff = Math.max(
            0,
            Math.floor((Date.parse(savedPending.expiresAt) - Date.now()) / 1000)
          );
          setSecondsLeft(diff);
        }
        await verifyPaymentOrder(urlOrderId, token, true);
        return;
      }

      if (savedPending) {
        setPendingUpi(savedPending);
        const diff = Math.max(
          0,
          Math.floor((Date.parse(savedPending.expiresAt) - Date.now()) / 1000)
        );
        setSecondsLeft(diff);
        await verifyPaymentOrder(
          savedPending.orderId,
          savedPending.receiptToken
        );
      }
    };

    void resume();
    return () => {
      active = false;
    };
  }, [setIsBagOpen, verifyPaymentOrder]);

  // Countdown timer for active UPI session (1s tick) + expiry trigger
  useEffect(() => {
    if (!pendingUpi) return;

    const timer = window.setInterval(() => {
      const remaining = Math.max(
        0,
        Math.floor((Date.parse(pendingUpi.expiresAt) - Date.now()) / 1000)
      );
      setSecondsLeft(remaining);
      if (remaining <= 0) {
        window.clearInterval(timer);
        void verifyPaymentOrder(
          pendingUpi.orderId,
          pendingUpi.receiptToken,
          true
        );
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [pendingUpi, verifyPaymentOrder]);

  // Auto-verify UPI payment every 3 seconds + immediately when returning from UPI app/tab
  useEffect(() => {
    if (!pendingUpi) return;

    const poll = window.setInterval(() => {
      void verifyPaymentOrder(pendingUpi.orderId, pendingUpi.receiptToken);
    }, 3000);

    const handleResumeCheck = () => {
      if (document.visibilityState === "visible") {
        void verifyPaymentOrder(pendingUpi.orderId, pendingUpi.receiptToken);
      }
    };

    window.addEventListener("focus", handleResumeCheck);
    document.addEventListener("visibilitychange", handleResumeCheck);

    return () => {
      window.clearInterval(poll);
      window.removeEventListener("focus", handleResumeCheck);
      document.removeEventListener("visibilitychange", handleResumeCheck);
    };
  }, [pendingUpi, verifyPaymentOrder]);

  const startCheckoutSession = async (
    emailOverride?: string,
    methodOverride?: "FAMGATEWAY_UPI" | "ATLOS_CRYPTO"
  ) => {
    if (cart.length === 0) return;

    const targetEmail = (emailOverride ?? checkoutEmail).trim();
    const method = methodOverride ?? checkoutMethod;
    if (!targetEmail || !targetEmail.includes("@")) {
      setPaymentError("Enter a valid credential delivery email first.");
      return;
    }

    setCreatingPayment(true);
    setPaymentError(null);
    setVerifyWarning(null);
    setExpiredSession(null);
    setVerifiedReceipt(null);
    setTxIdInput("");

    try {
      const endpoint =
        method === "ATLOS_CRYPTO"
          ? "/api/payments/atlos/create"
          : "/api/payments/famgateway/create";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: targetEmail,
          customerName: customerName.trim() || undefined,
          customerPhone: customerPhone.trim() || undefined,
          items: cart,
        }),
      });
      const data = (await res.json()) as {
        orderId?: string;
        paymentMethod?: "FAMGATEWAY_UPI" | "ATLOS_CRYPTO";
        famgatewayOrderId?: string;
        merchantId?: string;
        postbackUrl?: string;
        receiptToken?: string;
        amountInr?: number;
        amountUsd?: number;
        upiId?: string;
        qrUrl?: string;
        checkoutUrl?: string;
        upiIntent?: string;
        expiresAt?: string;
        expiresAtIst?: string;
        error?: string;
      };

      if (
        !res.ok ||
        !data.orderId ||
        (method === "FAMGATEWAY_UPI" && !data.famgatewayOrderId)
      ) {
        setPaymentError(
          data.error ||
            (method === "ATLOS_CRYPTO"
              ? "Unable to create ATLOS Crypto order."
              : "Unable to create FamGateway UPI order.")
        );
        return;
      }

      const defaultTtl = method === "ATLOS_CRYPTO" ? 15 * 60 * 1000 : 5 * 60 * 1000;
      const expiresAt =
        data.expiresAt || new Date(Date.now() + defaultTtl).toISOString();

      const session: PendingUpiSession = {
        orderId: data.orderId,
        paymentMethod: method,
        famgatewayOrderId: data.famgatewayOrderId || "",
        merchantId: data.merchantId || atlosMerchantId,
        postbackUrl: data.postbackUrl,
        receiptToken: data.receiptToken,
        amountInr: data.amountInr || 0,
        amountUsd: data.amountUsd || cartSubtotalUsd,
        upiId: data.upiId,
        qrUrl: data.qrUrl,
        checkoutUrl: data.checkoutUrl,
        upiIntent: data.upiIntent,
        expiresAt,
        expiresAtIst: data.expiresAtIst,
        email: targetEmail,
      };

      const itemsSummary = cart
        .map((c) => {
          const p = products.find((item) => item.id === c.productId);
          return `${p?.title || c.productId} ×${c.quantity}`;
        })
        .join(", ");

      saveStoredToken(session.orderId, session.receiptToken);
      window.localStorage.setItem(PENDING_UPI_KEY, JSON.stringify(session));
      setClientOrders(
        upsertClientOrder({
          orderId: session.orderId,
          paymentMethod: method,
          famgatewayOrderId: session.famgatewayOrderId || undefined,
          merchantId: session.merchantId,
          postbackUrl: session.postbackUrl,
          receiptToken: session.receiptToken,
          status: "PAYMENT PENDING",
          amountInr: session.amountInr,
          amountUsd: session.amountUsd,
          email: targetEmail,
          date: new Date().toISOString().slice(0, 10),
          itemsSummary,
          upiId: session.upiId,
          qrUrl: session.qrUrl,
          checkoutUrl: session.checkoutUrl,
          upiIntent: session.upiIntent,
          expiresAt: session.expiresAt,
          expiresAtIst: session.expiresAtIst,
        })
      );

      setSecondsLeft(
        Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000))
      );
      setPendingUpi(session);
    } catch {
      setPaymentError("Network error while initializing payment session.");
    } finally {
      setCreatingPayment(false);
    }
  };

  const launchAtlosWidget = async (session: PendingUpiSession) => {
    const win = window as AtlosWidgetWindow;
    setOpeningAtlosWidget(true);
    setVerifyWarning(null);
    const widgetScriptUrl =
      atlosWidgetUrl || "https://atlos.io/packages/app/atlos.js";
    try {
      if (!win.atlos?.Pay) {
        await new Promise<void>((resolve, reject) => {
          const existing = Array.from(document.scripts).find(
            (s) => s.src === widgetScriptUrl
          );
          if (existing) {
            if (win.atlos?.Pay) {
              resolve();
              return;
            }
            existing.addEventListener("load", () => resolve(), { once: true });
            existing.addEventListener(
              "error",
              () => reject(new Error("Failed to load ATLOS widget script.")),
              { once: true }
            );
            return;
          }
          const script = document.createElement("script");
          script.src = widgetScriptUrl;
          script.async = true;
          script.onload = () => resolve();
          script.onerror = () =>
            reject(new Error("Failed to load ATLOS widget script."));
          document.body.appendChild(script);
        });
      }

      const merchantId = session.merchantId || atlosMerchantId;
      if (!merchantId || !win.atlos?.Pay) {
        setVerifyWarning(
          "ATLOS widget could not initialize. Use TxID verification below once transferred."
        );
        return;
      }

      win.atlos.Pay({
        merchantId,
        orderId: session.orderId,
        orderAmount: Number(session.amountUsd.toFixed(2)) || session.amountUsd,
        orderCurrency: "USD",
        postbackUrl: session.postbackUrl,
        onSuccess: () => {
          void verifyPaymentOrder(
            session.orderId,
            session.receiptToken,
            true,
            "ATLOS_CRYPTO"
          );
        },
        onCompleted: () => {
          void verifyPaymentOrder(
            session.orderId,
            session.receiptToken,
            true,
            "ATLOS_CRYPTO"
          );
        },
      });
    } catch (err) {
      setVerifyWarning(
        err instanceof Error
          ? err.message
          : "Unable to open ATLOS modal. Paste TxID below to verify."
      );
    } finally {
      setOpeningAtlosWidget(false);
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    await startCheckoutSession();
  };

  return (
    <>
      {/* 1. Search Overlay */}
      {isSearchOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex flex-col">
          <div className="bg-white border-b border-[#e5e5e3] w-full">
            <div className="max-w-[1440px] mx-auto px-6 md:px-10 py-6">
              <div className="flex items-center gap-4 border-b border-[#111111] pb-3">
                <SearchIcon size={17} className="text-[#111111]" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="SEARCH ARCHIVES, GAMING VAULTS, OR 4K OTT SUITES..."
                  className="w-full text-xs tracking-[0.12em] uppercase text-[#111111] placeholder:text-[#999999] focus:outline-none bg-transparent"
                />
                <button
                  type="button"
                  onClick={() => setIsSearchOpen(false)}
                  className="p-1 text-[#111111] hover:opacity-60 cursor-pointer"
                  aria-label="Close search"
                >
                  <CloseIcon size={18} />
                </button>
              </div>

              <div className="mt-6">
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#777777] mb-4">
                  {searchQuery.trim() ? `RESULTS (${searchResults.length})` : "FEATURED RELEASES"}
                </p>
                {searchResults.length === 0 ? (
                  <p className="text-xs text-[#666666] py-6">
                    No matching archives found for &ldquo;{searchQuery}&rdquo;.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 max-h-[55vh] overflow-y-auto pb-2">
                    {searchResults.map((item) => (
                      <Link
                        key={item.id}
                        href={`/product/${item.slug}`}
                        onClick={() => setIsSearchOpen(false)}
                        className="flex items-center gap-4 p-3 border border-[#ecece9] hover:border-[#111111] transition-colors text-left cursor-pointer"
                      >
                        <div className="relative w-14 h-16 shrink-0 bg-[#f5f4f1] overflow-hidden">
                          <Image
                            src={item.image}
                            alt={item.title}
                            fill
                            sizes="56px"
                            className="object-cover"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#111111] truncate">
                              {item.title}
                            </span>
                            <span className="text-xs font-medium text-[#111111] tabular-nums">
                              {formatPrice(item.priceUsd, currency, false, usdToInrRate)}
                            </span>
                          </div>
                          <p className="text-[10px] text-[#777777] mt-1 truncate">
                            {item.shortDesc}
                          </p>
                          <div className="flex items-center gap-2 mt-1.5">
                            <span className="text-[9px] uppercase tracking-[0.16em] text-[#555555]">
                              {item.category}
                            </span>
                            {item.stock <= 0 && (
                              <span className="px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-[0.14em] bg-[#932828] text-white">
                                OUT OF STOCK
                              </span>
                            )}
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="flex-1" onClick={() => setIsSearchOpen(false)} />
        </div>
      )}

      {/* 2. Shopping Bag Drawer */}
      {isBagOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]">
          <div className="flex-1" onClick={() => setIsBagOpen(false)} />
          <aside
            ref={bagDrawerRef}
            className="w-full max-w-md bg-white h-full flex flex-col border-l border-[#e5e5e3] will-change-transform"
          >
            <div className="px-6 py-5 border-b border-[#ecece9] flex items-center justify-between">
              <div>
                <p className="text-[9px] uppercase tracking-[0.2em] text-[#777777]">
                  VAMPIRE MART
                </p>
                <h2 className="font-editorial text-2xl font-normal text-[#111111]">
                  Acquisition Bag
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsBagOpen(false);
                  setVerifiedReceipt(null);
                }}
                className="p-1.5 text-[#111111] hover:opacity-60 cursor-pointer"
                aria-label="Close bag"
              >
                <CloseIcon size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-5">
              {stockNotice && (
                <div className="border border-[#932828]/50 bg-[#fdf8f8] px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-[11px] font-medium text-[#932828]">
                    {stockNotice}
                  </span>
                  <button
                    type="button"
                    onClick={() => setStockNotice(null)}
                    className="text-[9px] uppercase tracking-[0.16em] text-[#932828] underline cursor-pointer shrink-0"
                  >
                    DISMISS
                  </button>
                </div>
              )}

              {pendingUpi ? (
                <div className="border border-[#111111] p-5 bg-[#faf9f6] space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[9.5px] uppercase tracking-[0.18em] font-semibold text-[#932828]">
                      {pendingUpi.paymentMethod === "ATLOS_CRYPTO"
                        ? "ATLOS CRYPTO PAYMENT · TXID AUTO-VERIFY"
                        : "AUTO UPI PAYMENT · FAMGATEWAY"}
                    </span>
                    <span
                      className={`font-mono text-[10px] font-semibold px-2 py-0.5 border ${
                        secondsLeft <= 60
                          ? "border-[#932828] text-[#932828] bg-[#fdf8f8]"
                          : "border-[#111111] text-[#111111] bg-white"
                      }`}
                    >
                      EXPIRES {formatCountdown(secondsLeft)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 border border-[#e5e5e3] bg-white px-3 py-2">
                    <div>
                      <p className="text-[8.5px] uppercase tracking-[0.18em] text-[#777777]">
                        ORDER ID
                      </p>
                      <p className="font-mono text-xs font-semibold text-[#111111]">
                        {pendingUpi.orderId}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        copyValue("pending-order", pendingUpi.orderId)
                      }
                      className="text-[9px] uppercase tracking-[0.16em] border border-[#dcdcd8] px-2.5 py-1 hover:border-[#111111] cursor-pointer"
                    >
                      {copiedKey === "pending-order" ? "COPIED" : "COPY ID"}
                    </button>
                  </div>

                  <div>
                    <p className="font-editorial text-3xl text-[#111111]">
                      {pendingUpi.paymentMethod === "ATLOS_CRYPTO"
                        ? `$${pendingUpi.amountUsd.toLocaleString("en-US", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 4,
                          })} USD`
                        : `₹${pendingUpi.amountInr.toLocaleString("en-IN")}`}
                    </p>
                    {pendingUpi.famgatewayOrderId && (
                      <p className="text-[11px] text-[#666666] mt-0.5">
                        FamGateway ID:{" "}
                        <code className="font-mono text-[#111111]">
                          {pendingUpi.famgatewayOrderId}
                        </code>
                      </p>
                    )}
                    {pendingUpi.merchantId && (
                      <p className="text-[11px] text-[#666666] mt-0.5">
                        ATLOS Merchant:{" "}
                        <code className="font-mono text-[#111111]">
                          {pendingUpi.merchantId}
                        </code>
                      </p>
                    )}
                    {pendingUpi.upiId && (
                      <p className="text-[11px] text-[#666666]">
                        UPI ID:{" "}
                        <code className="font-mono text-[#111111]">
                          {pendingUpi.upiId}
                        </code>
                      </p>
                    )}
                    {pendingUpi.email && (
                      <p className="text-[11px] text-[#666666]">
                        Delivery Email:{" "}
                        <span className="font-mono text-[#111111]">
                          {pendingUpi.email}
                        </span>
                      </p>
                    )}
                  </div>

                  {pendingUpi.paymentMethod === "ATLOS_CRYPTO" ? (
                    <div className="space-y-3">
                      <button
                        type="button"
                        disabled={openingAtlosWidget}
                        onClick={() => void launchAtlosWidget(pendingUpi)}
                        className="w-full bg-[#111111] text-white py-3 text-[10px] font-semibold uppercase tracking-[0.18em] hover:bg-[#2a2a2a] disabled:opacity-50 cursor-pointer"
                      >
                        {openingAtlosWidget
                          ? "LOADING ATLOS CHECKOUT..."
                          : "OPEN ATLOS CRYPTO CHECKOUT"}
                      </button>

                      <div className="border border-[#e5e5e3] bg-white p-3.5 space-y-2">
                        <label
                          htmlFor="atlos-txid-input"
                          className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666]"
                        >
                          PASTE TXID / BLOCKCHAIN HASH FOR AUTO-VERIFY
                        </label>
                        <div className="flex gap-2">
                          <input
                            id="atlos-txid-input"
                            type="text"
                            value={txIdInput || pendingUpi.txId || ""}
                            onChange={(e) => setTxIdInput(e.target.value)}
                            placeholder="0x... or blockchain TxID"
                            className="flex-1 border border-[#dcdcd8] px-2.5 py-1.5 font-mono text-[11px] text-[#111111] focus:outline-none focus:border-[#111111]"
                          />
                          <button
                            type="button"
                            disabled={verifyingNow}
                            onClick={() => {
                              const submitted = txIdInput.trim();
                              const updated: PendingUpiSession = {
                                ...pendingUpi,
                                txId: submitted || pendingUpi.txId,
                              };
                              window.localStorage.setItem(
                                PENDING_UPI_KEY,
                                JSON.stringify(updated)
                              );
                              setPendingUpi(updated);
                              void verifyPaymentOrder(
                                pendingUpi.orderId,
                                pendingUpi.receiptToken,
                                true,
                                "ATLOS_CRYPTO",
                                updated.txId
                              );
                            }}
                            className="bg-[#111111] text-white px-3 py-1.5 text-[9.5px] font-semibold uppercase tracking-[0.16em] hover:bg-[#2a2a2a] disabled:opacity-50 cursor-pointer shrink-0"
                          >
                            {verifyingNow ? "CHECKING..." : "VERIFY TXID"}
                          </button>
                        </div>
                        <p className="text-[10px] text-[#777777]">
                          We automatically match your Order ID or submitted TxID against ATLOS confirmed transactions every 3 seconds.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <>
                      {pendingUpi.qrUrl && (
                        <div className="bg-white border border-[#e5e5e3] p-4 flex justify-center">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={pendingUpi.qrUrl}
                            alt="FamGateway UPI QR Code"
                            className="w-48 h-48 object-contain"
                          />
                        </div>
                      )}

                      <div className="space-y-2">
                        {pendingUpi.upiIntent && (
                          <a
                            href={pendingUpi.upiIntent}
                            className="block w-full text-center bg-[#111111] text-white py-3 text-[10px] font-semibold uppercase tracking-[0.18em] hover:bg-[#2a2a2a]"
                          >
                            OPEN UPI APP
                          </a>
                        )}
                        {pendingUpi.checkoutUrl && (
                          <a
                            href={pendingUpi.checkoutUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block w-full text-center bg-white border border-[#111111] text-[#111111] py-2.5 text-[10px] font-semibold uppercase tracking-[0.18em] hover:bg-[#f2f1ed]"
                          >
                            OPEN FAMGATEWAY CHECKOUT
                          </a>
                        )}
                      </div>
                    </>
                  )}

                  {verifyWarning && (
                    <p className="font-mono text-[10px] text-[#932828] bg-white border border-[#932828]/30 px-3 py-2">
                      {verifyWarning}
                    </p>
                  )}

                  <div className="pt-2 border-t border-[#e5e5e3] flex items-center justify-between gap-3">
                    <span className="text-[10px] uppercase tracking-[0.14em] text-[#555555]">
                      {verifyingNow
                        ? pendingUpi.paymentMethod === "ATLOS_CRYPTO"
                          ? "VERIFYING WITH ATLOS..."
                          : "VERIFYING WITH FAMGATEWAY..."
                        : "AUTO-VERIFYING EVERY 3S..."}
                    </span>
                    <button
                      type="button"
                      disabled={verifyingNow}
                      onClick={() =>
                        void verifyPaymentOrder(
                          pendingUpi.orderId,
                          pendingUpi.receiptToken,
                          true,
                          pendingUpi.paymentMethod,
                          txIdInput.trim() || pendingUpi.txId
                        )
                      }
                      className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#111111] underline underline-offset-4 cursor-pointer"
                    >
                      VERIFY NOW
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      window.localStorage.removeItem(PENDING_UPI_KEY);
                      setPendingUpi(null);
                    }}
                    className="text-[10px] uppercase tracking-[0.16em] text-[#777777] hover:text-[#111111] underline underline-offset-4 cursor-pointer"
                  >
                    CANCEL &amp; EDIT BAG
                  </button>
                </div>
              ) : expiredSession ? (
                <div className="border border-[#932828] p-5 bg-[#fdf8f8] space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[9.5px] uppercase tracking-[0.18em] font-semibold text-[#932828]">
                      PAYMENT SESSION EXPIRED
                    </span>
                    <span className="font-mono text-[10px] text-[#932828]">
                      00:00
                    </span>
                  </div>

                  <div>
                    <p className="font-editorial text-2xl text-[#111111]">
                      Order {expiredSession.orderId}
                    </p>
                    <p className="text-xs text-[#555555] mt-1 leading-relaxed">
                      The 5-minute UPI payment window elapsed before confirmation. Do not pay on the old QR code—generate a fresh UPI session or check once more if you already transferred.
                    </p>
                  </div>

                  <div className="space-y-2">
                    {cart.length > 0 && (
                      <button
                        type="button"
                        disabled={creatingPayment}
                        onClick={() =>
                          void startCheckoutSession(
                            expiredSession.email,
                            expiredSession.paymentMethod
                          )
                        }
                        className="w-full bg-[#111111] text-white py-3 text-[10px] font-semibold uppercase tracking-[0.18em] hover:bg-[#2a2a2a] disabled:opacity-50 cursor-pointer"
                      >
                        {creatingPayment
                          ? "GENERATING NEW SESSION..."
                          : expiredSession.paymentMethod === "ATLOS_CRYPTO"
                            ? "GENERATE NEW CRYPTO SESSION"
                            : "GENERATE NEW UPI SESSION"}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={verifyingNow}
                      onClick={() =>
                        void verifyPaymentOrder(
                          expiredSession.orderId,
                          expiredSession.receiptToken,
                          true,
                          expiredSession.paymentMethod,
                          expiredSession.txId
                        )
                      }
                      className="w-full bg-white border border-[#111111] text-[#111111] py-2.5 text-[10px] font-semibold uppercase tracking-[0.18em] hover:bg-[#f2f1ed] disabled:opacity-50 cursor-pointer"
                    >
                      {verifyingNow
                        ? "CHECKING GATEWAY..."
                        : "ALREADY PAID? CHECK STATUS AGAIN"}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setExpiredSession(null);
                        setPaymentError(null);
                      }}
                      className="text-[10px] uppercase tracking-[0.16em] text-[#777777] hover:text-[#111111] underline underline-offset-4 cursor-pointer"
                    >
                      BACK TO BAG
                    </button>
                  </div>
                </div>
              ) : verifiedReceipt ? (
                <div className="border border-[#111111] p-5 bg-[#faf9f6] space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] uppercase tracking-[0.18em] text-[#111111] font-semibold">
                      PAYMENT VERIFIED &amp; DISPATCHED
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        copyValue("receipt-order", verifiedReceipt.orderId)
                      }
                      className="text-[9px] uppercase tracking-[0.16em] border border-[#111111] bg-white px-2.5 py-1 hover:bg-[#111111] hover:text-white transition-colors cursor-pointer"
                    >
                      {copiedKey === "receipt-order" ? "COPIED ID" : "COPY ORDER ID"}
                    </button>
                  </div>

                  <div>
                    <p className="text-[9px] uppercase tracking-[0.18em] text-[#777777]">
                      ORDER ID
                    </p>
                    <p className="font-editorial text-2xl text-[#111111]">
                      #{verifiedReceipt.orderId}
                    </p>
                  </div>

                  <div className="font-mono text-[11px] text-[#555555] space-y-1 border-t border-b border-[#e5e5e3] py-3">
                    {verifiedReceipt.amountInr !== undefined && (
                      <p>
                        Amount Paid: &#8377;
                        {verifiedReceipt.amountInr.toLocaleString("en-IN")}
                      </p>
                    )}
                    {verifiedReceipt.utr && <p>UTR: {verifiedReceipt.utr}</p>}
                    {verifiedReceipt.famgatewayOrderId && (
                      <p>FamGateway: {verifiedReceipt.famgatewayOrderId}</p>
                    )}
                    <p>
                      Auto Email:{" "}
                      <span
                        className={
                          verifiedReceipt.emailSent
                            ? "text-[#111111] font-semibold"
                            : "text-[#932828]"
                        }
                      >
                        {verifiedReceipt.emailSent
                          ? `Sent to ${verifiedReceipt.email || "your inbox"}`
                          : `Pending (${verifiedReceipt.emailError || "check SMTP settings"})`}
                      </span>
                    </p>
                    <p>
                      Discord Sales Alert:{" "}
                      <span
                        className={
                          verifiedReceipt.discordNotified
                            ? "text-[#111111] font-semibold"
                            : "text-[#777777]"
                        }
                      >
                        {verifiedReceipt.discordNotified
                          ? "Sent"
                          : `Skipped (${verifiedReceipt.discordError || "webhook not set"})`}
                      </span>
                    </p>
                  </div>

                  {/* Revealed Credentials Section */}
                  <div className="space-y-3">
                    <p className="text-[9.5px] uppercase tracking-[0.18em] font-semibold text-[#932828]">
                      REVEALED ACCOUNT CREDENTIALS
                    </p>
                    {verifiedReceipt.credentials &&
                    verifiedReceipt.credentials.length > 0 ? (
                      verifiedReceipt.credentials.map((entry, idx) => {
                        const passKey = `receipt-${entry.unit.id}-${idx}-pass`;
                        const pinKey = `receipt-${entry.unit.id}-${idx}-pin`;
                        return (
                          <div
                            key={`${entry.unit.id}-${idx}`}
                            className="bg-white border border-[#111111] p-3.5 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2 border-b border-[#ecece9] pb-1.5">
                              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#111111]">
                                {entry.productTitle}
                              </span>
                              <span className="font-mono text-[9.5px] text-[#777777]">
                                {entry.sku} &middot; {entry.unit.label}
                              </span>
                            </div>

                            <div className="space-y-1.5 font-mono text-[11px]">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[#777777]">Login:</span>
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="text-[#111111] truncate">
                                    {entry.unit.username || "—"}
                                  </span>
                                  {entry.unit.username && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        copyValue(
                                          `u-${idx}`,
                                          entry.unit.username
                                        )
                                      }
                                      className="text-[9px] underline cursor-pointer shrink-0"
                                    >
                                      {copiedKey === `u-${idx}` ? "OK" : "COPY"}
                                    </button>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[#777777]">Password:</span>
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="text-[#111111]">
                                    {!hiddenSecretIds[passKey]
                                      ? entry.unit.password || "—"
                                      : "••••••••••••"}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => toggleSecret(passKey)}
                                    className="text-[#555555] hover:text-[#111111] cursor-pointer"
                                    aria-label="Toggle password visibility"
                                  >
                                    {!hiddenSecretIds[passKey] ? (
                                      <EyeOffIcon size={13} />
                                    ) : (
                                      <EyeIcon size={13} />
                                    )}
                                  </button>
                                  {entry.unit.password && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        copyValue(
                                          `p-${idx}`,
                                          entry.unit.password
                                        )
                                      }
                                      className="text-[9px] underline cursor-pointer shrink-0"
                                    >
                                      {copiedKey === `p-${idx}` ? "OK" : "COPY"}
                                    </button>
                                  )}
                                </div>
                              </div>

                              {entry.unit.originalEmail && (
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[#777777]">OGE Email:</span>
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="text-[#111111] truncate">
                                      {entry.unit.originalEmail}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        copyValue(
                                          `oge-${idx}`,
                                          entry.unit.originalEmail
                                        )
                                      }
                                      className="text-[9px] underline cursor-pointer shrink-0"
                                    >
                                      {copiedKey === `oge-${idx}` ? "OK" : "COPY"}
                                    </button>
                                  </div>
                                </div>
                              )}

                              {entry.unit.emailPasswordOrPin && (
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[#777777]">
                                    Email Pass / PIN:
                                  </span>
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="text-[#111111]">
                                      {!hiddenSecretIds[pinKey]
                                        ? entry.unit.emailPasswordOrPin
                                        : "••••••••"}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => toggleSecret(pinKey)}
                                      className="text-[#555555] hover:text-[#111111] cursor-pointer"
                                      aria-label="Toggle PIN visibility"
                                    >
                                      {!hiddenSecretIds[pinKey] ? (
                                        <EyeOffIcon size={13} />
                                      ) : (
                                        <EyeIcon size={13} />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        copyValue(
                                          `pin-${idx}`,
                                          entry.unit.emailPasswordOrPin
                                        )
                                      }
                                      className="text-[9px] underline cursor-pointer shrink-0"
                                    >
                                      {copiedKey === `pin-${idx}` ? "OK" : "COPY"}
                                    </button>
                                  </div>
                                </div>
                              )}

                              {entry.unit.backupCodes && (
                                <div className="pt-1 border-t border-[#f0f0ec]">
                                  <span className="text-[#777777] block text-[9.5px]">
                                    Backup / Recovery Notes:
                                  </span>
                                  <span className="text-[#111111] break-words">
                                    {entry.unit.backupCodes}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="bg-white border border-[#e5e5e3] p-3 text-xs text-[#555555]">
                        {verifiedReceipt.credentialsAuthorized === false &&
                        verifiedReceipt.emailSent ? (
                          <>
                            Credentials were dispatched to{" "}
                            <strong className="font-mono text-[#111111]">
                              {verifiedReceipt.email || "your delivery email"}
                            </strong>
                            . For on-screen reveal, open this order from your
                            original checkout browser or redirect link.
                          </>
                        ) : (
                          <>
                            Vault handover queued for manual concierge release.
                            Quote Order ID{" "}
                            <strong className="font-mono text-[#111111]">
                              {verifiedReceipt.orderId}
                            </strong>{" "}
                            if needed.
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setVerifiedReceipt(null);
                        setIsBagOpen(false);
                        setIsAccountOpen(true);
                      }}
                      className="bg-[#111111] text-white px-5 py-2.5 text-[10px] uppercase tracking-[0.18em] cursor-pointer"
                    >
                      VIEW IN CLIENT PORTAL
                    </button>
                    <button
                      type="button"
                      onClick={() => setVerifiedReceipt(null)}
                      className="text-[10px] uppercase tracking-[0.16em] text-[#666666] hover:text-[#111111] underline underline-offset-4 cursor-pointer"
                    >
                      CLOSE RECEIPT
                    </button>
                  </div>
                </div>
              ) : cart.length === 0 ? (
                <div className="py-16 text-center space-y-3">
                  <p className="font-editorial text-2xl text-[#111111]">
                    Your bag is empty
                  </p>
                  <p className="text-xs text-[#777777]">
                    Select a release from Gaming Archives or OTT &amp; Cinema to reserve it.
                  </p>
                </div>
              ) : (
                cart.map((item) => {
                  const product = products.find((p) => p.id === item.productId);
                  if (!product) return null;
                  const outOfStock = product.stock <= 0;
                  const exceedsStock = item.quantity > product.stock;
                  const atMaxStock = product.stock > 0 && item.quantity >= product.stock;
                  return (
                    <div
                      key={item.productId}
                      className="flex gap-4 pb-5 border-b border-[#ecece9]"
                    >
                      <div className="relative w-20 h-24 bg-[#f5f4f1] shrink-0 overflow-hidden border border-[#ecece9]">
                        <Image
                          src={product.image}
                          alt={product.title}
                          fill
                          sizes="80px"
                          className="object-cover"
                        />
                      </div>
                      <div className="flex-1 flex flex-col justify-between min-w-0">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-xs font-semibold text-[#111111] truncate">
                              {product.title}
                            </h3>
                            <span className="text-xs font-medium text-[#111111] tabular-nums">
                              {formatPrice(product.priceUsd * item.quantity, currency, false, usdToInrRate)}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#777777] mt-0.5 truncate">
                            {product.shortDesc}
                          </p>
                          {(outOfStock || exceedsStock || atMaxStock) && (
                            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#932828] mt-1">
                              {outOfStock
                                ? "OUT OF STOCK"
                                : exceedsStock
                                  ? `OUT OF STOCK — ONLY ${product.stock} AVAILABLE`
                                  : `MAX STOCK (${product.stock} AVAILABLE)`}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center justify-between mt-3">
                          <div className="inline-flex items-center border border-[#dcdcd8]">
                            <button
                              type="button"
                              onClick={() => updateCartQty(item.productId, item.quantity - 1)}
                              className="w-7 h-7 text-xs text-[#111111] hover:bg-[#f5f4f1] cursor-pointer"
                              aria-label="Decrease quantity"
                            >
                              -
                            </button>
                            <span className="w-7 text-center text-[11px] tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateCartQty(item.productId, item.quantity + 1)}
                              className={`w-7 h-7 text-xs cursor-pointer ${
                                outOfStock || atMaxStock
                                  ? "text-[#aaaaaa] bg-[#faf9f6]"
                                  : "text-[#111111] hover:bg-[#f5f4f1]"
                              }`}
                              aria-label="Increase quantity"
                            >
                              +
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => removeFromCart(item.productId)}
                            className="text-[10px] uppercase tracking-[0.16em] text-[#777777] hover:text-[#111111] underline underline-offset-4 cursor-pointer"
                          >
                            REMOVE
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {cart.length > 0 && !pendingUpi && (
              <form
                onSubmit={(e) => void handleCheckout(e)}
                className="border-t border-[#e5e5e3] px-6 py-5 bg-[#faf9f6] space-y-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase tracking-[0.18em] text-[#666666]">
                    SUBTOTAL
                  </span>
                  <span className="text-sm font-semibold text-[#111111] tabular-nums">
                    {formatPrice(cartSubtotalUsd, currency, false, usdToInrRate)}
                  </span>
                </div>

                <div>
                  <label className="block text-[9px] uppercase tracking-[0.18em] text-[#666666] mb-1">
                    CREDENTIAL DELIVERY EMAIL
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="you@domain.com"
                    value={checkoutEmail}
                    onChange={(e) => setCheckoutEmail(e.target.value)}
                    className="w-full border border-[#d6d6d2] bg-white px-3 py-2 text-xs text-[#111111] focus:outline-none focus:border-[#111111]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[9px] uppercase tracking-[0.18em] text-[#666666] mb-1">
                      NAME (OPTIONAL)
                    </label>
                    <input
                      type="text"
                      placeholder="Collector"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full border border-[#d6d6d2] bg-white px-3 py-2 text-xs text-[#111111] focus:outline-none focus:border-[#111111]"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] uppercase tracking-[0.18em] text-[#666666] mb-1">
                      PHONE (OPTIONAL)
                    </label>
                    <input
                      type="tel"
                      placeholder="9876543210"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="w-full border border-[#d6d6d2] bg-white px-3 py-2 text-xs text-[#111111] focus:outline-none focus:border-[#111111]"
                    />
                  </div>
                </div>

                {paymentError && (
                  <p className="text-[11px] text-[#932828] bg-white border border-[#932828]/40 px-3 py-2">
                    {paymentError}
                  </p>
                )}

                <div className="space-y-1.5">
                  <span className="block text-[9px] uppercase tracking-[0.18em] text-[#666666]">
                    PAYMENT METHOD
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setCheckoutMethod("FAMGATEWAY_UPI")}
                      className={`py-2 px-2.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] border cursor-pointer transition-colors ${
                        checkoutMethod === "FAMGATEWAY_UPI"
                          ? "border-[#111111] bg-[#111111] text-white"
                          : "border-[#dcdcd8] bg-white text-[#555555] hover:border-[#111111]"
                      }`}
                    >
                      UPI (FAMGATEWAY)
                    </button>
                    <button
                      type="button"
                      onClick={() => setCheckoutMethod("ATLOS_CRYPTO")}
                      className={`py-2 px-2.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] border cursor-pointer transition-colors ${
                        checkoutMethod === "ATLOS_CRYPTO"
                          ? "border-[#111111] bg-[#111111] text-white"
                          : "border-[#dcdcd8] bg-white text-[#555555] hover:border-[#111111]"
                      }`}
                    >
                      CRYPTO (ATLOS)
                    </button>
                  </div>
                  {checkoutMethod === "ATLOS_CRYPTO" && !atlosEnabled && (
                    <p className="text-[10px] text-[#932828]">
                      ATLOS Merchant ID / ApiSecret must be saved in Admin Console.
                    </p>
                  )}
                </div>

                {(() => {
                  const hasStockIssue = cart.some((c) => {
                    const p = products.find((x) => x.id === c.productId);
                    return !p || p.stock <= 0 || c.quantity > p.stock;
                  });
                  return (
                    <button
                      type="submit"
                      disabled={creatingPayment || hasStockIssue}
                      className={`w-full py-3.5 text-[10px] font-semibold uppercase tracking-[0.2em] transition-colors ${
                        hasStockIssue
                          ? "bg-[#932828] text-white cursor-not-allowed"
                          : "bg-[#111111] text-white hover:bg-[#2a2a2a] disabled:opacity-50 cursor-pointer"
                      }`}
                    >
                      {hasStockIssue
                        ? "OUT OF STOCK — REMOVE UNAVAILABLE ITEMS"
                        : creatingPayment
                          ? checkoutMethod === "ATLOS_CRYPTO"
                            ? "INITIALIZING ATLOS CRYPTO..."
                            : "GENERATING AUTO UPI..."
                          : checkoutMethod === "ATLOS_CRYPTO"
                            ? "PAY WITH CRYPTO (ATLOS · TXID)"
                            : "PAY VIA AUTO UPI (FAMGATEWAY)"}
                    </button>
                  );
                })()}
              </form>
            )}
          </aside>
        </div>
      )}

      {/* 3. Product Quick-View / Detail Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6">
          <div className="bg-white w-full max-w-3xl border border-[#e5e5e3] grid grid-cols-1 md:grid-cols-2 overflow-hidden max-h-[90vh]">
            <div className="relative aspect-[3/4] bg-[#f5f4f1] min-h-[280px]">
              <Image
                src={selectedProduct.image}
                alt={selectedProduct.title}
                fill
                sizes="(max-width: 768px) 100vw, 380px"
                className={`object-cover ${
                  selectedProduct.stock <= 0 ? "opacity-55 grayscale-[40%]" : ""
                }`}
              />
              {selectedProduct.stock <= 0 ? (
                <span className="absolute top-3 left-3 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.16em] bg-[#932828] text-white">
                  OUT OF STOCK
                </span>
              ) : selectedProduct.badge ? (
                <span
                  className={`absolute top-3 left-3 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.16em] ${
                    selectedProduct.badge === "1 OF 1 ARCHIVE"
                      ? "bg-[#111111] text-white"
                      : "bg-white text-[#111111]"
                  }`}
                >
                  {selectedProduct.badge}
                </span>
              ) : null}
            </div>

            <div className="p-6 sm:p-8 flex flex-col justify-between overflow-y-auto">
              <div>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[9px] uppercase tracking-[0.2em] text-[#777777]">
                      {selectedProduct.category} ARCHIVE
                    </p>
                    <h2 className="font-editorial text-3xl font-normal text-[#111111] mt-1">
                      {selectedProduct.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedProduct(null)}
                    className="p-1 text-[#111111] hover:opacity-60 cursor-pointer"
                    aria-label="Close product modal"
                  >
                    <CloseIcon size={18} />
                  </button>
                </div>

                <p className="text-lg font-medium text-[#111111] mt-3 tabular-nums">
                  {formatPrice(selectedProduct.priceUsd, currency, false, usdToInrRate)}
                </p>

                <p className="text-xs text-[#555555] mt-2 leading-relaxed">
                  {selectedProduct.shortDesc}
                </p>

                <div className="mt-6 pt-5 border-t border-[#ecece9] space-y-3 text-xs">
                  <div>
                    <span className="block text-[9px] uppercase tracking-[0.18em] text-[#888888]">
                      PROVENANCE
                    </span>
                    <span className="text-[#111111]">{selectedProduct.provenance}</span>
                  </div>
                  <div>
                    <span className="block text-[9px] uppercase tracking-[0.18em] text-[#888888]">
                      DELIVERY PROTOCOL
                    </span>
                    <span className="text-[#111111]">{selectedProduct.deliveryMethod}</span>
                  </div>
                  <div>
                    <span className="block text-[9px] uppercase tracking-[0.18em] text-[#888888]">
                      WARRANTY
                    </span>
                    <span className="text-[#111111]">{selectedProduct.warranty}</span>
                  </div>
                </div>

                <ul className="mt-5 pt-4 border-t border-[#ecece9] space-y-1.5">
                  {selectedProduct.specs.map((spec, idx) => (
                    <li
                      key={idx}
                      className="text-[11px] text-[#555555] flex items-start gap-2"
                    >
                      <span className="text-[#111111]">—</span>
                      <span>{spec}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-7 pt-4 border-t border-[#ecece9] flex items-center gap-3">
                <button
                  type="button"
                  disabled={selectedProduct.stock <= 0}
                  onClick={() => {
                    const res = addToCart(selectedProduct.id, 1);
                    if (res.ok) {
                      setSelectedProduct(null);
                      setIsBagOpen(true);
                    }
                  }}
                  className={`flex-1 py-3.5 text-[10px] font-semibold uppercase tracking-[0.2em] transition-colors ${
                    selectedProduct.stock <= 0
                      ? "bg-[#932828] text-white cursor-not-allowed"
                      : "bg-[#111111] text-white hover:bg-[#2a2a2a] cursor-pointer"
                  }`}
                >
                  {selectedProduct.stock <= 0
                    ? "OUT OF STOCK — UNAVAILABLE"
                    : "ADD TO BAG"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. Client Account / Vault Ledger Modal */}
      {isAccountOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-xl border border-[#e5e5e3] p-6 sm:p-8 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-[#ecece9] pb-4">
              <div>
                <p className="text-[9px] uppercase tracking-[0.2em] text-[#777777]">
                  CLIENT PORTAL
                </p>
                <h2 className="font-editorial text-3xl text-[#111111] mt-0.5">
                  Vault Ledger
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsAccountOpen(false)}
                className="p-1 text-[#111111] hover:opacity-60 cursor-pointer"
                aria-label="Close client portal"
              >
                <CloseIcon size={18} />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div className="bg-[#faf9f6] border border-[#ecece9] p-4 flex items-center justify-between">
                <div>
                  <p className="text-[9px] uppercase tracking-[0.18em] text-[#777777]">
                    VERIFIED MEMBER
                  </p>
                  <p className="text-xs font-medium text-[#111111] mt-1">
                    archive.member@vampiremart.house
                  </p>
                </div>
                <span className="px-2.5 py-1 bg-[#111111] text-white text-[9px] uppercase tracking-[0.16em]">
                  TIER I VAULT
                </span>
              </div>

              {(() => {
                const portalEntries: VerifiedOrderReceipt[] =
                  clientOrders.length > 0
                    ? clientOrders
                    : savedReceipts.length > 0
                      ? savedReceipts
                      : orders.map((ord) => ({
                          orderId: ord.id,
                          famgatewayOrderId: ord.famgatewayOrderId,
                          status:
                            ord.status === "PAYMENT PENDING"
                              ? "PAYMENT PENDING"
                              : ord.status === "EXPIRED"
                                ? "EXPIRED"
                                : "DISPATCHED",
                          utr: ord.utr,
                          amountInr: ord.amountInr,
                          amountUsd: ord.totalUsd,
                          email: ord.email,
                          date: ord.date,
                          itemsSummary: ord.items
                            .map((i) => `${i.title} ×${i.quantity}`)
                            .join(", "),
                        }));

                const pendingCount = portalEntries.filter(
                  (e) => e.status === "PAYMENT PENDING"
                ).length;
                const dispatchedCount = portalEntries.filter(
                  (e) => !e.status || e.status === "DISPATCHED"
                ).length;
                const expiredCount = portalEntries.filter(
                  (e) => e.status === "EXPIRED"
                ).length;
                const visibleEntries = portalEntries.filter((e) => {
                  const st = e.status || "DISPATCHED";
                  if (portalLedgerFilter === "ALL") return true;
                  return st === portalLedgerFilter;
                });

                return (
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <h3 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#111111]">
                        ORDER &amp; PENDING LEDGER ({portalEntries.length})
                      </h3>
                    </div>

                    {portalEntries.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-3">
                        {[
                          { key: "ALL" as const, label: `ALL (${portalEntries.length})` },
                          {
                            key: "PAYMENT PENDING" as const,
                            label: `PENDING (${pendingCount})`,
                          },
                          {
                            key: "DISPATCHED" as const,
                            label: `DISPATCHED (${dispatchedCount})`,
                          },
                          {
                            key: "EXPIRED" as const,
                            label: `EXPIRED (${expiredCount})`,
                          },
                        ].map((tabItem) => (
                          <button
                            key={tabItem.key}
                            type="button"
                            onClick={() => setPortalLedgerFilter(tabItem.key)}
                            className={`px-2.5 py-1 text-[8.5px] font-semibold uppercase tracking-[0.14em] border cursor-pointer ${
                              portalLedgerFilter === tabItem.key
                                ? tabItem.key === "PAYMENT PENDING"
                                  ? "border-[#932828] bg-[#932828] text-white"
                                  : "border-[#111111] bg-[#111111] text-white"
                                : "border-[#dcdcd8] bg-white text-[#666666] hover:border-[#111111]"
                            }`}
                          >
                            {tabItem.label}
                          </button>
                        ))}
                      </div>
                    )}

                    {visibleEntries.length > 0 ? (
                      <div className="space-y-3">
                        {visibleEntries.map((rec) => {
                          const st = rec.status || "DISPATCHED";
                          const isExpanded = expandedPortalOrderId === rec.orderId;
                          return (
                            <div
                              key={rec.orderId}
                              className="border border-[#ecece9] p-4 text-xs space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[11px] font-semibold text-[#111111]">
                                  #{rec.orderId}
                                </span>
                                <span
                                  className={`text-[9px] uppercase tracking-[0.16em] px-2 py-0.5 ${
                                    st === "DISPATCHED"
                                      ? "bg-[#111111] text-white"
                                      : st === "PAYMENT PENDING"
                                        ? "border border-[#932828] text-[#932828]"
                                        : "bg-[#f2f1ed] text-[#666666]"
                                  }`}
                                >
                                  {st}
                                </span>
                              </div>
                              {rec.itemsSummary && (
                                <div className="text-[11px] text-[#666666]">
                                  {rec.itemsSummary}
                                </div>
                              )}
                              <div className="flex items-center justify-between pt-1 text-[11px] text-[#777777]">
                                <span>
                                  {rec.date}
                                  {rec.famgatewayOrderId
                                    ? ` · ${rec.famgatewayOrderId}`
                                    : ""}
                                  {rec.utr ? ` · UTR: ${rec.utr}` : ""}
                                </span>
                                <span className="font-medium text-[#111111] tabular-nums">
                                  {rec.amountInr !== undefined
                                    ? `₹${rec.amountInr.toLocaleString("en-IN")}`
                                    : rec.amountUsd !== undefined
                                      ? formatPrice(
                                          rec.amountUsd,
                                          currency,
                                          false,
                                          usdToInrRate
                                        )
                                      : ""}
                                </span>
                              </div>

                              {st === "PAYMENT PENDING" && (
                                <div className="pt-2 border-t border-[#f0f0ec] flex flex-wrap items-center gap-3">
                                  <button
                                    type="button"
                                    disabled={verifyingNow}
                                    onClick={() => {
                                      setIsAccountOpen(false);
                                      setIsBagOpen(true);
                                      void verifyPaymentOrder(
                                        rec.orderId,
                                        rec.receiptToken,
                                        true,
                                        rec.paymentMethod === "ATLOS_CRYPTO"
                                          ? "ATLOS_CRYPTO"
                                          : "FAMGATEWAY_UPI",
                                        rec.txId
                                      );
                                    }}
                                    className="text-[9.5px] uppercase tracking-[0.16em] font-semibold text-[#111111] underline underline-offset-4 cursor-pointer"
                                  >
                                    VERIFY PAYMENT &amp; REVEAL
                                  </button>
                                  {(rec.qrUrl || rec.paymentMethod === "ATLOS_CRYPTO") &&
                                    rec.expiresAt && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const resumed: PendingUpiSession = {
                                          orderId: rec.orderId,
                                          paymentMethod:
                                            rec.paymentMethod === "ATLOS_CRYPTO"
                                              ? "ATLOS_CRYPTO"
                                              : "FAMGATEWAY_UPI",
                                          famgatewayOrderId:
                                            rec.famgatewayOrderId || "",
                                          merchantId: rec.merchantId,
                                          postbackUrl: rec.postbackUrl,
                                          txId: rec.txId,
                                          receiptToken: rec.receiptToken,
                                          amountInr: rec.amountInr || 0,
                                          amountUsd: rec.amountUsd || 0,
                                          upiId: rec.upiId,
                                          qrUrl: rec.qrUrl,
                                          checkoutUrl: rec.checkoutUrl,
                                          upiIntent: rec.upiIntent,
                                          expiresAt: rec.expiresAt as string,
                                          expiresAtIst: rec.expiresAtIst,
                                          email: rec.email,
                                        };
                                        window.localStorage.setItem(
                                          PENDING_UPI_KEY,
                                          JSON.stringify(resumed)
                                        );
                                        setPendingUpi(resumed);
                                        setSecondsLeft(
                                          Math.max(
                                            0,
                                            Math.floor(
                                              (Date.parse(resumed.expiresAt) -
                                                Date.now()) /
                                                1000
                                            )
                                          )
                                        );
                                        setIsAccountOpen(false);
                                        setIsBagOpen(true);
                                      }}
                                      className="text-[9.5px] uppercase tracking-[0.16em] text-[#932828] underline underline-offset-4 cursor-pointer"
                                    >
                                      {rec.paymentMethod === "ATLOS_CRYPTO"
                                        ? "OPEN ATLOS / TXID"
                                        : "OPEN PAYMENT QR"}
                                    </button>
                                  )}
                                </div>
                              )}

                              {rec.credentials && rec.credentials.length > 0 && (
                                <div className="pt-2 border-t border-[#f0f0ec]">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedPortalOrderId(
                                        isExpanded ? null : rec.orderId
                                      )
                                    }
                                    className="text-[9.5px] uppercase tracking-[0.16em] font-semibold text-[#932828] underline underline-offset-4 cursor-pointer"
                                  >
                                    {isExpanded
                                      ? "HIDE CREDENTIALS"
                                      : `REVEAL CREDENTIALS (${rec.credentials.length})`}
                                  </button>
                                  {isExpanded && (
                                    <div className="mt-2.5 space-y-2">
                                      {rec.credentials.map((entry, idx) => (
                                        <div
                                          key={`${rec.orderId}-${idx}`}
                                          className="bg-[#faf9f6] border border-[#e5e5e3] p-3 font-mono text-[10.5px] space-y-1"
                                        >
                                          <p className="font-sans font-semibold text-[10px] uppercase tracking-[0.14em] text-[#111111]">
                                            {entry.productTitle} ({entry.unit.label})
                                          </p>
                                          <p>Login: {entry.unit.username || "—"}</p>
                                          <p>Password: {entry.unit.password || "—"}</p>
                                          {entry.unit.originalEmail && (
                                            <p>OGE: {entry.unit.originalEmail}</p>
                                          )}
                                          {entry.unit.emailPasswordOrPin && (
                                            <p>
                                              PIN / Pass:{" "}
                                              {entry.unit.emailPasswordOrPin}
                                            </p>
                                          )}
                                          {entry.unit.backupCodes && (
                                            <p>Notes: {entry.unit.backupCodes}</p>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-[#777777]">
                        No orders recorded in this ledger view yet.
                      </p>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* 5. Editorial Info Modal */}
      {infoModalKey && INFO_CONTENT[infoModalKey] && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg border border-[#e5e5e3] p-6 sm:p-8">
            <div className="flex items-start justify-between border-b border-[#ecece9] pb-4">
              <div>
                <p className="text-[9px] uppercase tracking-[0.2em] text-[#777777]">
                  {INFO_CONTENT[infoModalKey].eyebrow}
                </p>
                <h2 className="font-editorial text-3xl text-[#111111] mt-1">
                  {INFO_CONTENT[infoModalKey].title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInfoModalKey(null)}
                className="p-1 text-[#111111] hover:opacity-60 cursor-pointer"
                aria-label="Close modal"
              >
                <CloseIcon size={18} />
              </button>
            </div>
            <div className="mt-5 space-y-4">
              {INFO_CONTENT[infoModalKey].paragraphs.map((p, idx) => (
                <p key={idx} className="text-xs text-[#555555] leading-relaxed">
                  {p}
                </p>
              ))}
            </div>
            <div className="mt-6 pt-4 border-t border-[#ecece9] flex justify-end">
              <button
                type="button"
                onClick={() => setInfoModalKey(null)}
                className="bg-[#111111] text-white px-6 py-2.5 text-[10px] uppercase tracking-[0.18em] cursor-pointer"
              >
                CLOSE
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
