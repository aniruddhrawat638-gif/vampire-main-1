"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { formatPrice, Product } from "@/lib/catalog";
import { useStore } from "@/components/StoreProvider";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Overlays } from "@/components/Overlays";
import { AdminSettingsPanel } from "@/components/AdminSettingsPanel";
import { AdminSecurityPanel } from "@/components/AdminSecurityPanel";
import { AdminBannerPanel } from "@/components/AdminBannerPanel";
import { CloseIcon } from "@/components/Icons";

interface VaultMetadata {
  productId: string;
  sku: string;
  unitCount?: number;
  algorithm: string;
  iv: string;
  authTag: string;
  ciphertextPreview: string;
  keyFingerprint: string;
  createdAt: string;
}

interface DecryptedVaultUnit {
  id: string;
  label: string;
  username: string;
  password: string;
  originalEmail: string;
  emailPasswordOrPin: string;
  backupCodes: string;
  status: "AVAILABLE" | "DISPATCHED";
}

export function AdminConsoleView({
  portalBasePath,
  operatorEmail,
}: {
  portalBasePath: string;
  operatorEmail: string;
}) {
  const {
    allProductsIncludingDrafts,
    deleteProduct,
    togglePublishStatus,
    currency,
    orders,
    dbConnected,
    dbError,
    usdToInrRate,
    loadAdminData,
  } = useStore();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab =
    searchParams.get("tab") === "ledger"
      ? "ledger"
      : searchParams.get("tab") === "integrations"
        ? "integrations"
        : searchParams.get("tab") === "security"
          ? "security"
          : searchParams.get("tab") === "banner"
            ? "banner"
            : "console";

  const [tab, setTab] = useState<
    "console" | "banner" | "ledger" | "integrations" | "security"
  >(initialTab);
  const [ledgerFilter, setLedgerFilter] = useState<
    "ALL" | "PAYMENT PENDING" | "DISPATCHED" | "EXPIRED"
  >("ALL");
  const [verifyingOrderId, setVerifyingOrderId] = useState<string | null>(null);
  const [approvingOrderId, setApprovingOrderId] = useState<string | null>(null);
  const [orderRefInputs, setOrderRefInputs] = useState<Record<string, string>>({});
  const [syncingPending, setSyncingPending] = useState(false);
  const [ledgerNotice, setLedgerNotice] = useState<string | null>(null);
  const [inspectProduct, setInspectProduct] = useState<Product | null>(null);
  const [vaultMeta, setVaultMeta] = useState<VaultMetadata | null>(null);
  const [decryptedUnits, setDecryptedUnits] = useState<
    DecryptedVaultUnit[] | null
  >(null);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [vaultLoading, setVaultLoading] = useState(false);
  const [deletingUnitId, setDeletingUnitId] = useState<string | null>(null);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const handleSignOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace(`${portalBasePath}/login`);
    router.refresh();
  };

  const handleOrderAction = async (
    orderId: string,
    action: "verify" | "approve"
  ) => {
    if (action === "approve") {
      setApprovingOrderId(orderId);
    } else {
      setVerifyingOrderId(orderId);
    }
    setLedgerNotice(null);
    try {
      const txId = orderRefInputs[orderId]?.trim() || undefined;
      const res = await fetch(
        `/api/orders/${encodeURIComponent(orderId)}/action`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, txId }),
        }
      );
      const data = (await res.json()) as {
        paid?: boolean;
        approvedManually?: boolean;
        status?: string;
        expired?: boolean;
        emailSent?: boolean;
        emailError?: string;
        discordNotified?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setLedgerNotice(data.error || `Failed to ${action} order ${orderId}.`);
      } else if (data.paid || data.approvedManually) {
        setLedgerNotice(
          `Order ${orderId} ${
            data.approvedManually ? "manually approved" : "verified"
          } & fulfilled (Email: ${
            data.emailSent ? "Sent" : data.emailError || "Pending"
          } · Discord: ${data.discordNotified ? "Sent" : "Skipped"}).`
        );
      } else if (data.expired || data.status === "EXPIRED") {
        setLedgerNotice(`Order ${orderId} marked EXPIRED.`);
      } else {
        setLedgerNotice(
          `Order ${orderId} status checked: ${data.status || "PENDING"}.`
        );
      }
      await loadAdminData();
    } catch {
      setLedgerNotice(`Failed to ${action} order ${orderId}.`);
    } finally {
      setVerifyingOrderId(null);
      setApprovingOrderId(null);
    }
  };

  const handleSyncAllPendingOrders = async () => {
    const pendingList = orders.filter((o) => o.status === "PAYMENT PENDING");
    if (pendingList.length === 0) return;
    setSyncingPending(true);
    setLedgerNotice(null);
    let verifiedCount = 0;
    let expiredCount = 0;

    for (const ord of pendingList) {
      try {
        const res = await fetch(
          `/api/orders/${encodeURIComponent(ord.id)}/action`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "verify" }),
          }
        );
        const data = (await res.json()) as {
          paid?: boolean;
          expired?: boolean;
          status?: string;
        };
        if (data.paid) verifiedCount += 1;
        else if (data.expired || data.status === "EXPIRED") expiredCount += 1;
      } catch {
        // continue syncing next order
      }
    }

    await loadAdminData();
    setSyncingPending(false);
    setLedgerNotice(
      `Synced ${pendingList.length} pending order(s): ${verifiedCount} verified & fulfilled, ${expiredCount} expired.`
    );
  };

  const pendingOrdersCount = orders.filter(
    (o) => o.status === "PAYMENT PENDING"
  ).length;
  const dispatchedOrdersCount = orders.filter(
    (o) => o.status === "DISPATCHED" || o.status === "HANDOVER PENDING"
  ).length;
  const expiredOrdersCount = orders.filter(
    (o) => o.status === "EXPIRED"
  ).length;
  const filteredLedgerOrders = orders.filter((o) => {
    if (ledgerFilter === "ALL") return true;
    if (ledgerFilter === "DISPATCHED") {
      return o.status === "DISPATCHED" || o.status === "HANDOVER PENDING";
    }
    return o.status === ledgerFilter;
  });

  const openVaultInspector = async (product: Product) => {
    setInspectProduct(product);
    setVaultMeta(null);
    setDecryptedUnits(null);
    setVaultError(null);
    setVaultLoading(true);

    try {
      const res = await fetch(
        `/api/products/${encodeURIComponent(product.id)}/credentials`
      );
      const data = (await res.json()) as VaultMetadata & { error?: string };
      if (!res.ok) {
        setVaultError(data.error || "No encrypted vault entry found.");
      } else {
        setVaultMeta(data);
      }
    } catch {
      setVaultError("Unable to fetch encrypted vault metadata.");
    } finally {
      setVaultLoading(false);
    }
  };

  const handleDecryptVault = async () => {
    if (!inspectProduct) return;
    setVaultLoading(true);
    setVaultError(null);

    try {
      const res = await fetch(
        `/api/products/${encodeURIComponent(inspectProduct.id)}/credentials`,
        { method: "POST" }
      );
      const data = (await res.json()) as {
        units?: DecryptedVaultUnit[];
        decrypted?: Omit<DecryptedVaultUnit, "id" | "label" | "status">;
        error?: string;
      };
      if (!res.ok) {
        setVaultError(data.error || "Failed to decrypt vault payload.");
      } else if (Array.isArray(data.units)) {
        setDecryptedUnits(data.units);
        setVaultMeta((prev) =>
          prev ? { ...prev, unitCount: data.units?.length ?? 0 } : prev
        );
      } else if (data.decrypted) {
        setDecryptedUnits([
          {
            id: "unit-1",
            label: "Unit #01",
            status: "AVAILABLE",
            ...data.decrypted,
          },
        ]);
      } else {
        setVaultError("No credential units found.");
      }
    } catch {
      setVaultError("Network error during decryption.");
    } finally {
      setVaultLoading(false);
    }
  };

  const handleDeleteVaultUnits = async (opts: {
    unitId?: string;
    clearAll?: boolean;
  }) => {
    if (!inspectProduct) return;
    setDeletingUnitId(opts.clearAll ? "ALL" : opts.unitId || "ALL");
    setVaultError(null);
    try {
      const params = new URLSearchParams();
      if (opts.clearAll) params.set("clearAll", "1");
      else if (opts.unitId) params.set("unitId", opts.unitId);

      const res = await fetch(
        `/api/products/${encodeURIComponent(inspectProduct.id)}/credentials?${params.toString()}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        units?: DecryptedVaultUnit[];
        unitCount?: number;
        remainingStock?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setVaultError(data.error || "Failed to delete vault credentials.");
        return;
      }
      const nextUnits = Array.isArray(data.units) ? data.units : [];
      setDecryptedUnits((prev) => (prev !== null ? nextUnits : null));
      setVaultMeta((prev) =>
        prev ? { ...prev, unitCount: nextUnits.length } : prev
      );
      setInspectProduct((prev) =>
        prev ? { ...prev, stock: data.remainingStock ?? 0 } : prev
      );
      await loadAdminData();
    } catch {
      setVaultError("Network error while deleting vault credentials.");
    } finally {
      setDeletingUnitId(null);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#111111]">
      <Header
        activeNav="ADMIN"
        showAnnouncementBar
        portalBasePath={portalBasePath}
        onSignOut={() => void handleSignOut()}
        announcementText={`OPERATOR SESSION: ${operatorEmail.toUpperCase()} · MONGODB + AES-256-GCM VAULT`}
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 md:px-10 py-12">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-[#e5e5e3]">
          <div>
            <p className="text-[9px] uppercase tracking-[0.22em] text-[#888888]">
              ISOLATED OPERATOR CONSOLE &middot; {operatorEmail}
            </p>
            <h1 className="font-editorial text-4xl font-normal text-[#111111] mt-1.5">
              Archive Management
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:gap-5">
            <span
              className={`px-3 py-1.5 text-[9px] font-semibold uppercase tracking-[0.16em] border ${
                dbConnected
                  ? "border-[#111111] bg-white text-[#111111]"
                  : "border-[#932828]/40 bg-[#faf5f5] text-[#932828]"
              }`}
            >
              {dbConnected === null
                ? "CHECKING DB..."
                : dbConnected
                  ? "MONGODB CONNECTED"
                  : "MONGODB OFFLINE"}
            </span>

            <button
              type="button"
              onClick={() => setTab("console")}
              className={`text-[10px] uppercase tracking-[0.18em] cursor-pointer ${
                tab === "console"
                  ? "text-[#111111] font-semibold underline underline-offset-8"
                  : "text-[#777777] hover:text-[#111111]"
              }`}
            >
              INVENTORY ({allProductsIncludingDrafts.length})
            </button>

            <button
              type="button"
              onClick={() => setTab("banner")}
              className={`text-[10px] uppercase tracking-[0.18em] cursor-pointer ${
                tab === "banner"
                  ? "text-[#111111] font-semibold underline underline-offset-8"
                  : "text-[#777777] hover:text-[#111111]"
              }`}
            >
              HOME BANNER
            </button>

            <button
              type="button"
              onClick={() => setTab("ledger")}
              className={`text-[10px] uppercase tracking-[0.18em] cursor-pointer ${
                tab === "ledger"
                  ? "text-[#111111] font-semibold underline underline-offset-8"
                  : "text-[#777777] hover:text-[#111111]"
              }`}
            >
              ORDER LEDGER ({orders.length}
              {pendingOrdersCount > 0 ? ` · ${pendingOrdersCount} PENDING` : ""})
            </button>

            <button
              type="button"
              onClick={() => setTab("integrations")}
              className={`text-[10px] uppercase tracking-[0.18em] cursor-pointer ${
                tab === "integrations"
                  ? "text-[#111111] font-semibold underline underline-offset-8"
                  : "text-[#777777] hover:text-[#111111]"
              }`}
            >
              INTEGRATIONS &amp; EMAIL
            </button>

            <button
              type="button"
              onClick={() => setTab("security")}
              className={`text-[10px] uppercase tracking-[0.18em] cursor-pointer ${
                tab === "security"
                  ? "text-[#111111] font-semibold underline underline-offset-8"
                  : "text-[#777777] hover:text-[#111111]"
              }`}
            >
              OPERATOR &amp; SECURITY
            </button>

            <Link
              href={`${portalBasePath}/new`}
              className="text-[10px] font-semibold uppercase tracking-[0.18em] bg-[#111111] text-white px-5 py-2.5 hover:bg-[#2a2a2a] transition-colors"
            >
              + LIST NEW ACCOUNT
            </Link>
          </div>
        </div>

        {dbConnected === false && (
          <div className="mt-6 border border-[#932828]/40 bg-[#fdf8f8] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[11px] text-[#7a2020]">
            <span>
              MongoDB is offline ({dbError || "unable to connect"}). Configure{" "}
              <code className="font-mono bg-white px-1.5 py-0.5 border border-[#e5e5e3]">
                MONGODB_URI
              </code>{" "}
              in{" "}
              <code className="font-mono bg-white px-1.5 py-0.5 border border-[#e5e5e3]">
                .env.local
              </code>
              .
            </span>
            <button
              type="button"
              onClick={() => void loadAdminData()}
              className="text-[10px] uppercase tracking-[0.18em] font-semibold underline underline-offset-4 cursor-pointer shrink-0"
            >
              RETRY CONNECTION
            </button>
          </div>
        )}

        {tab === "console" ? (
          <div className="pt-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#111111]">
                ACTIVE ARCHIVE LOTS &amp; ENCRYPTED VAULTS
              </h2>
              <Link
                href="/products"
                className="text-[10px] uppercase tracking-[0.16em] text-[#666666] hover:text-[#111111] underline underline-offset-4"
              >
                VIEW PUBLIC ARCHIVE
              </Link>
            </div>

            <div className="border border-[#e5e5e3] divide-y divide-[#ecece9]">
              {allProductsIncludingDrafts.map((item) => (
                <div
                  key={item.id}
                  className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#faf9f6] transition-colors"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="relative w-12 h-14 bg-[#f5f4f1] shrink-0 border border-[#ecece9] overflow-hidden">
                      <Image
                        src={item.image}
                        alt={item.title}
                        fill
                        sizes="48px"
                        className="object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[10px] text-[#777777]">
                          {item.sku}
                        </span>
                        <span className="text-xs font-semibold text-[#111111]">
                          {item.title}
                        </span>
                        <span className="text-[9px] uppercase tracking-[0.16em] px-2 py-0.5 bg-[#f2f1ed] text-[#444444]">
                          {item.category}
                        </span>
                        {item.status === "draft" ? (
                          <span className="text-[9px] uppercase tracking-[0.16em] px-2 py-0.5 border border-[#888888] text-[#666666]">
                            DRAFT
                          </span>
                        ) : (
                          <span className="text-[9px] uppercase tracking-[0.16em] px-2 py-0.5 bg-[#111111] text-white">
                            PUBLISHED
                          </span>
                        )}
                        <span
                          className={`text-[9px] uppercase tracking-[0.16em] px-2 py-0.5 border ${
                            item.stock <= 0
                              ? "border-[#932828] bg-[#fdf8f8] text-[#932828] font-semibold"
                              : "border-[#dcdcd8] text-[#444444]"
                          }`}
                        >
                          {item.stock <= 0
                            ? "OUT OF STOCK (0 UNITS)"
                            : `AES-256 VAULT · ${item.stock} STOCK`}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#777777] mt-1 truncate">
                        {item.shortDesc}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 shrink-0">
                    <span className="font-mono text-xs font-medium text-[#111111] tabular-nums">
                      {formatPrice(item.priceUsd, currency, false, usdToInrRate)}
                    </span>

                    <Link
                      href={`${portalBasePath}/edit/${encodeURIComponent(item.id)}`}
                      className="text-[10px] uppercase tracking-[0.16em] border border-[#dcdcd8] px-3 py-1.5 text-[#111111] hover:border-[#111111] transition-colors"
                    >
                      EDIT
                    </Link>

                    <button
                      type="button"
                      onClick={() => void openVaultInspector(item)}
                      className="text-[10px] uppercase tracking-[0.16em] border border-[#111111] px-3 py-1.5 text-[#111111] hover:bg-[#111111] hover:text-white transition-colors cursor-pointer"
                    >
                      INSPECT VAULT
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void togglePublishStatus(
                          item.id,
                          item.status === "draft" ? "published" : "draft"
                        )
                      }
                      className="text-[10px] uppercase tracking-[0.16em] text-[#555555] hover:text-[#111111] underline underline-offset-4 cursor-pointer"
                    >
                      {item.status === "draft" ? "PUBLISH" : "UNPUBLISH"}
                    </button>

                    <button
                      type="button"
                      onClick={() => void deleteProduct(item.id)}
                      className="text-[10px] uppercase tracking-[0.16em] text-[#932828] hover:underline underline-offset-4 cursor-pointer"
                    >
                      REMOVE
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : tab === "banner" ? (
          <AdminBannerPanel />
        ) : tab === "integrations" ? (
          <AdminSettingsPanel onSaved={() => void loadAdminData()} />
        ) : tab === "security" ? (
          <AdminSecurityPanel />
        ) : (
          <div className="pt-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#111111]">
                  ORDER &amp; PENDING PAYMENT LEDGER (MONGODB)
                </h2>
                <p className="text-[11px] text-[#777777] mt-1">
                  Track pending UPI checkouts, fulfilled credential dispatches, and expired payment sessions.
                </p>
              </div>
              {pendingOrdersCount > 0 && (
                <button
                  type="button"
                  disabled={syncingPending}
                  onClick={() => void handleSyncAllPendingOrders()}
                  className="bg-[#111111] text-white px-4 py-2 text-[9.5px] font-semibold uppercase tracking-[0.18em] hover:bg-[#2a2a2a] disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {syncingPending
                    ? "SYNCING PENDING..."
                    : `SYNC ALL PENDING (${pendingOrdersCount})`}
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-b border-[#ecece9] pb-4">
              {[
                { key: "ALL" as const, label: `ALL (${orders.length})` },
                {
                  key: "PAYMENT PENDING" as const,
                  label: `PENDING (${pendingOrdersCount})`,
                },
                {
                  key: "DISPATCHED" as const,
                  label: `DISPATCHED (${dispatchedOrdersCount})`,
                },
                {
                  key: "EXPIRED" as const,
                  label: `EXPIRED (${expiredOrdersCount})`,
                },
              ].map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setLedgerFilter(pill.key)}
                  className={`px-3 py-1.5 text-[9.5px] font-semibold uppercase tracking-[0.16em] border cursor-pointer transition-colors ${
                    ledgerFilter === pill.key
                      ? pill.key === "PAYMENT PENDING"
                        ? "border-[#932828] bg-[#932828] text-white"
                        : "border-[#111111] bg-[#111111] text-white"
                      : "border-[#dcdcd8] bg-white text-[#555555] hover:border-[#111111]"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            {ledgerNotice && (
              <div className="border border-[#111111] bg-[#faf9f6] px-4 py-2.5 text-xs text-[#111111] flex items-center justify-between gap-4">
                <span>{ledgerNotice}</span>
                <button
                  type="button"
                  onClick={() => setLedgerNotice(null)}
                  className="text-[9px] uppercase tracking-[0.16em] underline cursor-pointer shrink-0"
                >
                  DISMISS
                </button>
              </div>
            )}

            {filteredLedgerOrders.length === 0 ? (
              <div className="border border-[#e5e5e3] p-8 text-center text-xs text-[#777777]">
                No orders match this ledger filter.
              </div>
            ) : (
              <div className="border border-[#e5e5e3] divide-y divide-[#ecece9]">
                {filteredLedgerOrders.map((ord) => (
                  <div
                    key={ord.id}
                    className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono text-xs font-semibold text-[#111111]">
                          {ord.id}
                        </span>
                        <span
                          className={`text-[9px] uppercase tracking-[0.16em] px-2 py-0.5 ${
                            ord.status === "DISPATCHED"
                              ? "bg-[#111111] text-white"
                              : ord.status === "PAYMENT PENDING"
                                ? "border border-[#932828] text-[#932828]"
                                : "bg-[#f2f1ed] text-[#444444]"
                          }`}
                        >
                          {ord.status}
                        </span>
                        <span className="text-[8.5px] uppercase tracking-[0.14em] px-2 py-0.5 border border-[#dcdcd8] text-[#444444]">
                          {ord.paymentMethod === "ATLOS_CRYPTO"
                            ? "ATLOS CRYPTO"
                            : "FAMGATEWAY UPI"}
                        </span>
                        {ord.approvalMode === "MANUAL" && (
                          <span className="text-[8.5px] uppercase tracking-[0.14em] px-2 py-0.5 bg-[#f2f1ed] border border-[#111111]/30 text-[#111111]">
                            MANUAL APPROVED
                          </span>
                        )}
                        {ord.emailSent && (
                          <span className="text-[8.5px] uppercase tracking-[0.14em] px-2 py-0.5 border border-[#dcdcd8] text-[#444444]">
                            EMAIL SENT
                          </span>
                        )}
                        {ord.emailSent === false && ord.emailError && (
                          <span className="text-[8.5px] uppercase tracking-[0.14em] px-2 py-0.5 border border-[#932828]/40 text-[#932828]">
                            EMAIL FAILED
                          </span>
                        )}
                        {ord.discordNotified && (
                          <span className="text-[8.5px] uppercase tracking-[0.14em] px-2 py-0.5 border border-[#dcdcd8] text-[#444444]">
                            DISCORD ALERTED
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#555555] mt-1.5">
                        {ord.items
                          .map((i) => `${i.title} ×${i.quantity}`)
                          .join(" · ")}
                      </p>
                      <p className="font-mono text-[10px] text-[#888888] mt-1">
                        {ord.email} &middot; {ord.date}
                        {ord.famgatewayOrderId ? ` · FG: ${ord.famgatewayOrderId}` : ""}
                        {ord.txId ? ` · TxID: ${ord.txId}` : ""}
                        {ord.utr && ord.utr !== ord.txId ? ` · Ref: ${ord.utr}` : ""}
                      </p>
                      {ord.approvedBy && (
                        <p className="font-mono text-[10px] text-[#555555] mt-0.5">
                          Approved by: {ord.approvedBy}
                        </p>
                      )}
                      {ord.emailError && (
                        <p className="font-mono text-[10px] text-[#932828] mt-1">
                          SMTP Note: {ord.emailError}
                        </p>
                      )}
                    </div>
                    <div className="flex sm:flex-col items-end justify-between gap-2 shrink-0">
                      <div className="text-right">
                        <div className="font-mono text-sm font-semibold text-[#111111] tabular-nums">
                          {formatPrice(ord.totalUsd, currency, false, usdToInrRate)}
                        </div>
                        {typeof ord.amountInr === "number" && (
                          <div className="font-mono text-[10px] text-[#777777] mt-0.5">
                            &#8377;{ord.amountInr.toLocaleString("en-IN")}
                          </div>
                        )}
                      </div>
                      {(ord.status === "PAYMENT PENDING" ||
                        ord.status === "EXPIRED") && (
                        <div className="flex flex-col items-end gap-2">
                          <input
                            type="text"
                            value={orderRefInputs[ord.id] ?? ord.txId ?? ""}
                            onChange={(e) =>
                              setOrderRefInputs((prev) => ({
                                ...prev,
                                [ord.id]: e.target.value,
                              }))
                            }
                            placeholder="Optional TxID / UTR..."
                            className="w-48 border border-[#dcdcd8] bg-white px-2.5 py-1 font-mono text-[10px] text-[#111111] focus:outline-none focus:border-[#111111]"
                          />
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <button
                              type="button"
                              disabled={
                                verifyingOrderId === ord.id ||
                                approvingOrderId === ord.id ||
                                syncingPending
                              }
                              onClick={() => void handleOrderAction(ord.id, "verify")}
                              className="border border-[#111111] bg-white px-3 py-1.5 text-[9px] font-semibold uppercase tracking-[0.16em] text-[#111111] hover:bg-[#111111] hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
                            >
                              {verifyingOrderId === ord.id
                                ? "VERIFYING..."
                                : "VERIFY PAYMENT"}
                            </button>
                            <button
                              type="button"
                              disabled={
                                verifyingOrderId === ord.id ||
                                approvingOrderId === ord.id ||
                                syncingPending
                              }
                              onClick={() => void handleOrderAction(ord.id, "approve")}
                              className="bg-[#111111] text-white px-3 py-1.5 text-[9px] font-semibold uppercase tracking-[0.16em] hover:bg-[#932828] disabled:opacity-50 transition-colors cursor-pointer"
                            >
                              {approvingOrderId === ord.id
                                ? "APPROVING..."
                                : "APPROVE MANUALLY"}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {inspectProduct && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg border border-[#e5e5e3] p-6 sm:p-8 max-h-[88vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-[#ecece9] pb-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#932828]">
                  {inspectProduct.sku} &middot; AES-256-GCM VAULT
                </p>
                <h2 className="font-editorial text-3xl text-[#111111] mt-1">
                  {inspectProduct.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInspectProduct(null)}
                className="p-1 text-[#111111] hover:opacity-60 cursor-pointer"
                aria-label="Close vault inspector"
              >
                <CloseIcon size={18} />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              {vaultLoading && (
                <p className="text-xs text-[#666666]">
                  Accessing encrypted MongoDB vault...
                </p>
              )}

              {vaultError && (
                <div className="border border-[#932828] bg-[#fdf8f8] p-4 text-xs text-[#932828]">
                  {vaultError}
                </div>
              )}

              {vaultMeta && (
                <div className="border border-[#e5e5e3] bg-[#faf9f6] p-4 space-y-2.5">
                  <p className="text-[9.5px] font-semibold uppercase tracking-[0.18em] text-[#111111]">
                    STORED CIPHERTEXT METADATA (MONGODB)
                  </p>
                  <div className="font-mono text-[10.5px] text-[#555555] space-y-1 break-all">
                    <p>
                      <span className="text-[#111111]">Credential Units:</span>{" "}
                      {vaultMeta.unitCount ?? 1}
                    </p>
                    <p>
                      <span className="text-[#111111]">Algorithm:</span>{" "}
                      {vaultMeta.algorithm}
                    </p>
                    <p>
                      <span className="text-[#111111]">Key Fingerprint:</span>{" "}
                      {vaultMeta.keyFingerprint}
                    </p>
                    <p>
                      <span className="text-[#111111]">IV:</span> {vaultMeta.iv}
                    </p>
                    <p>
                      <span className="text-[#111111]">Auth Tag:</span>{" "}
                      {vaultMeta.authTag}
                    </p>
                    <p>
                      <span className="text-[#111111]">Ciphertext:</span>{" "}
                      {vaultMeta.ciphertextPreview}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-2">
                    {!decryptedUnits && (
                      <button
                        type="button"
                        onClick={() => void handleDecryptVault()}
                        disabled={vaultLoading || Boolean(deletingUnitId)}
                        className="bg-[#111111] text-white px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.18em] hover:bg-[#2a2a2a] cursor-pointer"
                      >
                        DECRYPT ALL UNITS ({vaultMeta.unitCount ?? 1})
                      </button>
                    )}
                    {(vaultMeta.unitCount ?? 0) > 0 && (
                      <button
                        type="button"
                        disabled={vaultLoading || Boolean(deletingUnitId)}
                        onClick={() =>
                          void handleDeleteVaultUnits({ clearAll: true })
                        }
                        className="border border-[#932828] bg-white text-[#932828] px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.18em] hover:bg-[#932828] hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        {deletingUnitId === "ALL"
                          ? "CLEARING STOCK..."
                          : "DELETE ALL STOCK CREDENTIALS"}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {decryptedUnits && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[9.5px] font-semibold uppercase tracking-[0.18em] text-[#932828]">
                      DECRYPTED VAULT UNITS ({decryptedUnits.length})
                    </p>
                    {decryptedUnits.length === 0 && (
                      <span className="text-[9px] uppercase tracking-[0.14em] px-2 py-0.5 bg-[#932828] text-white">
                        OUT OF STOCK (0 UNITS)
                      </span>
                    )}
                  </div>
                  {decryptedUnits.length === 0 ? (
                    <div className="border border-[#e5e5e3] bg-[#faf9f6] p-4 text-xs text-[#666666]">
                      All credential units have been deleted or delivered. This product now displays as OUT OF STOCK on the storefront.
                    </div>
                  ) : (
                    decryptedUnits.map((unit) => (
                      <div
                        key={unit.id}
                        className="border border-[#111111] bg-white p-4 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#ecece9]">
                          <span className="font-mono text-[11px] font-semibold text-[#111111]">
                            {unit.label}
                          </span>
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`text-[8.5px] uppercase tracking-[0.16em] px-2 py-0.5 ${
                                unit.status === "AVAILABLE"
                                  ? "bg-[#111111] text-white"
                                  : "bg-[#f2f1ed] text-[#666666]"
                              }`}
                            >
                              {unit.status}
                            </span>
                            <button
                              type="button"
                              disabled={Boolean(deletingUnitId)}
                              onClick={() =>
                                void handleDeleteVaultUnits({ unitId: unit.id })
                              }
                              className="text-[9px] font-semibold uppercase tracking-[0.14em] text-[#932828] hover:underline disabled:opacity-40 cursor-pointer"
                            >
                              {deletingUnitId === unit.id
                                ? "DELETING..."
                                : "DELETE CREDENTIAL"}
                            </button>
                          </div>
                        </div>
                        <div className="font-mono text-[11px] space-y-1 text-[#111111]">
                          <p>
                            <span className="text-[#777777]">Username:</span>{" "}
                            {unit.username || "—"}
                          </p>
                          <p>
                            <span className="text-[#777777]">Password:</span>{" "}
                            {unit.password || "—"}
                          </p>
                          <p>
                            <span className="text-[#777777]">Original Email:</span>{" "}
                            {unit.originalEmail || "—"}
                          </p>
                          <p>
                            <span className="text-[#777777]">Email Pass / PIN:</span>{" "}
                            {unit.emailPasswordOrPin || "—"}
                          </p>
                          <p>
                            <span className="text-[#777777]">Backup / Notes:</span>{" "}
                            {unit.backupCodes || "—"}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <Footer />
      <Overlays />
    </div>
  );
}
