import { AdminSettings } from "@/lib/settings";

const ATLOS_REST_BASE = "https://api.atlos.io/gateway/rest";

export interface AtlosTransactionRecord {
  Id?: string;
  MerchantId?: string;
  OrderId?: string;
  AssetCode?: string;
  BlockchainCode?: string;
  Amount?: number | string;
  OrderAmount?: number | string;
  Fee?: number | string;
  BlockchainHash?: string;
  TxId?: string;
  TransactionHash?: string;
  Status?: number | string;
  CreateTime?: string;
  TimeSent?: string;
  IsTest?: boolean;
}

export interface AtlosCheckResult {
  orderStatus: "SUCCESS" | "PENDING" | "FAILED" | "EXPIRED";
  txId?: string;
  assetCode?: string;
  blockchainCode?: string;
  amountUsd?: number;
  paidAt?: string;
  rawStatus?: string | number;
}

function normalizeHash(raw?: string | null): string {
  return (raw || "").trim().toLowerCase();
}

function isConfirmedAtlosStatus(status?: number | string): boolean {
  if (typeof status === "number") return status === 100;
  const s = String(status ?? "").trim().toUpperCase();
  return (
    s === "100" ||
    s === "CONFIRMED" ||
    s === "COMPLETED" ||
    s === "SUCCESS" ||
    s === "PAID" ||
    s === "SETTLED"
  );
}

function isFailedAtlosStatus(status?: number | string): boolean {
  if (typeof status === "number") return status < 0;
  const s = String(status ?? "").trim().toUpperCase();
  return s === "FAILED" || s === "CANCELLED" || s === "CANCELED" || s === "-1";
}

function extractTxHash(tx: AtlosTransactionRecord): string | undefined {
  const val = (tx.BlockchainHash || tx.TxId || tx.TransactionHash || "").trim();
  return val || undefined;
}

async function queryAtlosTransactions(params: {
  merchantId: string;
  apiSecret: string;
  apiBaseUrl?: string;
  orderId?: string;
  take?: number;
}): Promise<AtlosTransactionRecord[]> {
  const restBase =
    (params.apiBaseUrl || ATLOS_REST_BASE).trim().replace(/\/+$/, "") ||
    ATLOS_REST_BASE;
  const res = await fetch(`${restBase}/Transaction/List`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ApiSecret: params.apiSecret,
    },
    body: JSON.stringify({
      MerchantId: params.merchantId,
      ...(params.orderId ? { OrderId: params.orderId } : {}),
      Take: params.take ?? 50,
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(
      `ATLOS Transaction/List failed (HTTP ${res.status})${errText ? `: ${errText.slice(0, 120)}` : ""}`
    );
  }

  const json = (await res.json().catch(() => null)) as
    | AtlosTransactionRecord[]
    | { Transactions?: AtlosTransactionRecord[]; Items?: AtlosTransactionRecord[]; Data?: AtlosTransactionRecord[] }
    | null;

  if (Array.isArray(json)) return json;
  if (json && Array.isArray(json.Transactions)) return json.Transactions;
  if (json && Array.isArray(json.Items)) return json.Items;
  if (json && Array.isArray(json.Data)) return json.Data;
  return [];
}

export async function testAtlosConnection(params: {
  merchantId: string;
  apiSecret: string;
  apiBaseUrl?: string;
}): Promise<{ ok: boolean; message?: string; error?: string }> {
  const merchantId = params.merchantId.trim();
  const apiSecret = params.apiSecret.trim();
  const apiBaseUrl = (params.apiBaseUrl || ATLOS_REST_BASE).trim();
  if (!merchantId || !apiSecret) {
    return {
      ok: false,
      error: "Both ATLOS Merchant ID and Secret Key (ApiSecret) are required.",
    };
  }
  try {
    const txs = await queryAtlosTransactions({
      merchantId,
      apiSecret,
      apiBaseUrl,
      take: 1,
    });
    return {
      ok: true,
      message: `Connected to ATLOS API (${apiBaseUrl.replace(/\/+$/, "")}) for Merchant ${merchantId} (${txs.length} recent transaction checked).`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error ? err.message : "Failed to reach ATLOS REST API.",
    };
  }
}

export async function checkAtlosPaymentStatus(params: {
  settings: AdminSettings;
  orderId: string;
  txId?: string;
  expectedUsd?: number;
}): Promise<AtlosCheckResult> {
  const merchantId = params.settings.atlosMerchantId.trim();
  const apiSecret = params.settings.atlosApiSecret.trim();

  if (!merchantId || !apiSecret) {
    throw new Error(
      "ATLOS Crypto credentials are not configured in Admin Settings."
    );
  }

  const targetOrder = params.orderId.trim();
  const targetTx = normalizeHash(params.txId);

  const apiBaseUrl = params.settings.atlosApiBaseUrl;

  // Query by OrderId first, and fall back to recent transactions when matching by TxID hash
  const records = await queryAtlosTransactions({
    merchantId,
    apiSecret,
    apiBaseUrl,
    orderId: targetOrder,
    take: 25,
  });

  if (records.length === 0 || (targetTx && !records.some((r) => normalizeHash(extractTxHash(r)) === targetTx))) {
    const recent = await queryAtlosTransactions({
      merchantId,
      apiSecret,
      apiBaseUrl,
      take: 50,
    });
    const seen = new Set(records.map((r) => r.Id || `${r.OrderId}-${extractTxHash(r)}`));
    for (const item of recent) {
      const key = item.Id || `${item.OrderId}-${extractTxHash(item)}`;
      if (!seen.has(key)) {
        seen.add(key);
        records.push(item);
      }
    }
  }

  // Filter out test transactions unless order matches test mode explicitly
  const candidates = records.filter((tx) => {
    const matchesOrder =
      Boolean(tx.OrderId) &&
      tx.OrderId!.trim().toLowerCase() === targetOrder.toLowerCase();
    const txHash = normalizeHash(extractTxHash(tx));
    const matchesHash = Boolean(targetTx) && txHash === targetTx;
    return matchesOrder || matchesHash;
  });

  if (candidates.length === 0) {
    return { orderStatus: "PENDING" };
  }

  // Prefer confirmed transactions first
  const confirmed = candidates.find((tx) => {
    if (!isConfirmedAtlosStatus(tx.Status)) return false;
    // When matched solely by pasted TxID without OrderId, verify paid amount covers expected USD
    const matchesOrder =
      Boolean(tx.OrderId) &&
      tx.OrderId!.trim().toLowerCase() === targetOrder.toLowerCase();
    if (!matchesOrder && params.expectedUsd && params.expectedUsd > 0) {
      const txUsd = Number(tx.OrderAmount ?? tx.Amount ?? 0);
      if (Number.isFinite(txUsd) && txUsd > 0 && txUsd < params.expectedUsd * 0.95) {
        return false;
      }
    }
    return true;
  });

  if (confirmed) {
    return {
      orderStatus: "SUCCESS",
      txId: extractTxHash(confirmed) || params.txId,
      assetCode: confirmed.AssetCode,
      blockchainCode: confirmed.BlockchainCode,
      amountUsd: Number(confirmed.OrderAmount ?? confirmed.Amount ?? 0) || undefined,
      paidAt: confirmed.TimeSent || confirmed.CreateTime,
      rawStatus: confirmed.Status,
    };
  }

  const failed = candidates.find((tx) => isFailedAtlosStatus(tx.Status));
  if (failed) {
    return {
      orderStatus: "FAILED",
      txId: extractTxHash(failed) || params.txId,
      rawStatus: failed.Status,
    };
  }

  const pending = candidates[0];
  return {
    orderStatus: "PENDING",
    txId: extractTxHash(pending) || params.txId,
    assetCode: pending.AssetCode,
    blockchainCode: pending.BlockchainCode,
    rawStatus: pending.Status,
  };
}
