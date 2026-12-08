import { AdminSettings } from "@/lib/settings";

export interface FamGatewayCreateResponse {
  orderId: string;
  amount: string;
  payableAmount: string;
  upiId?: string;
  qrUrl?: string;
  checkoutUrl?: string;
  upiIntent?: string;
  expiresAtIst?: string;
  expiresAt?: string;
}

export interface FamGatewayStatusResponse {
  orderId: string;
  orderStatus: "SUCCESS" | "PENDING" | "EXPIRED" | "FAILED";
  utr?: string;
  paidAt?: string;
  amount?: string;
}

const DEFAULT_SESSION_TTL_MS = 5 * 60 * 1000;

function parseIstDateToIso(istString?: string): string | undefined {
  if (!istString) return undefined;
  const trimmed = istString.trim();
  // Match "DD-MM-YYYY HH:mm:ss" or "YYYY-MM-DD HH:mm:ss"
  const dmy = trimmed.match(
    /^(\d{2})-(\d{2})-(\d{4})[ T](\d{2}):(\d{2}):(\d{2})$/
  );
  if (dmy) {
    const [, dd, mm, yyyy, hh, min, ss] = dmy;
    const ms = Date.parse(`${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}+05:30`);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : undefined;
  }
  const ymd = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/
  );
  if (ymd) {
    const [, yyyy, mm, dd, hh, min, ss] = ymd;
    const ms = Date.parse(`${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}+05:30`);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : undefined;
  }
  const direct = Date.parse(trimmed);
  return Number.isFinite(direct) ? new Date(direct).toISOString() : undefined;
}

export async function createFamGatewayOrder(params: {
  settings: AdminSettings;
  amountInr: number;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  note: string;
  redirectUrl?: string;
  webhookUrl?: string;
}): Promise<FamGatewayCreateResponse> {
  const {
    settings,
    amountInr,
    customerName,
    customerEmail,
    customerPhone,
    note,
    redirectUrl,
    webhookUrl,
  } = params;

  if (!settings.famgatewayApiKey) {
    throw new Error(
      "FamGateway API Key is not configured. Add it in Admin Console -> Integrations & Email."
    );
  }

  const baseUrl = (settings.famgatewayBaseUrl || "https://famgateway.in").replace(
    /\/+$/,
    ""
  );

  const res = await fetch(`${baseUrl}/api/create-order`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Api-Key": settings.famgatewayApiKey,
      Authorization: `Bearer ${settings.famgatewayApiKey}`,
    },
    body: JSON.stringify({
      amount: amountInr.toFixed(2),
      customer_name: customerName || "Vampire Mart Collector",
      customer_email: customerEmail || undefined,
      customer_phone: customerPhone || undefined,
      note,
      redirect_url: redirectUrl,
      webhook_url: webhookUrl,
    }),
  });

  const json = (await res.json().catch(() => ({}))) as {
    status?: string;
    message?: string;
    error?: string;
    data?: {
      order_id?: string;
      amount?: string;
      payable_amount?: string;
      upi_id?: string;
      qr_url?: string;
      qr_code?: string;
      checkout_url?: string;
      payment_url?: string;
      upi_intent?: string;
      expires_at_ist?: string;
      expires_at?: string;
    };
  };

  if (!res.ok || json.status === "error" || !json.data?.order_id) {
    throw new Error(
      json.message ||
        json.error ||
        `FamGateway create-order failed (HTTP ${res.status})`
    );
  }

  const parsedExpires =
    parseIstDateToIso(json.data.expires_at) ||
    parseIstDateToIso(json.data.expires_at_ist);
  const expiresAt =
    parsedExpires && Date.parse(parsedExpires) > Date.now()
      ? parsedExpires
      : new Date(Date.now() + DEFAULT_SESSION_TTL_MS).toISOString();

  return {
    orderId: json.data.order_id,
    amount: json.data.amount || amountInr.toFixed(2),
    payableAmount: json.data.payable_amount || amountInr.toFixed(2),
    upiId: json.data.upi_id,
    qrUrl: json.data.qr_url || json.data.qr_code,
    checkoutUrl: json.data.checkout_url || json.data.payment_url,
    upiIntent: json.data.upi_intent,
    expiresAtIst: json.data.expires_at_ist,
    expiresAt,
  };
}

interface RawFamGatewayStatusJson {
  status?: string;
  message?: string;
  error?: string;
  order_id?: string;
  amount?: string;
  settled_amount?: string;
  actual_paid_amount?: string;
  order_status?: string;
  payment_status?: string;
  txn_status?: string;
  tx_status?: string;
  state?: string;
  utr?: string | null;
  transaction_id?: string | null;
  sender_name?: string;
  paid_at?: string;
  payment_time_ist?: string;
  data?: {
    order_id?: string;
    amount?: string;
    settled_amount?: string;
    actual_paid_amount?: string;
    order_status?: string;
    payment_status?: string;
    txn_status?: string;
    tx_status?: string;
    state?: string;
    status?: string;
    utr?: string | null;
    transaction_id?: string | null;
    sender_name?: string;
    paid_at?: string;
    payment_time_ist?: string;
  };
}

function cleanRefToken(raw?: string | null): string | undefined {
  const val = (raw ?? "").trim();
  if (!val) return undefined;
  const lower = val.toLowerCase();
  if (lower === "null" || lower === "none" || lower === "na" || lower === "undefined") {
    return undefined;
  }
  return val;
}

function normalizeStatusToken(raw?: string): FamGatewayStatusResponse["orderStatus"] | null {
  if (!raw) return null;
  const token = raw.trim().toUpperCase();
  if (!token) return null;

  if (
    token === "SUCCESS" ||
    token === "PAID" ||
    token === "COMPLETED" ||
    token === "VERIFIED" ||
    token === "SETTLED" ||
    token === "CAPTURED" ||
    token === "TRUE"
  ) {
    return "SUCCESS";
  }
  if (
    token === "EXPIRED" ||
    token === "TIMEOUT" ||
    token === "TIMED_OUT" ||
    token === "CANCELLED" ||
    token === "CANCELED"
  ) {
    return "EXPIRED";
  }
  if (
    token === "FAILED" ||
    token === "DECLINED" ||
    token === "REJECTED"
  ) {
    return "FAILED";
  }
  if (
    token === "PENDING" ||
    token === "CREATED" ||
    token === "INITIATED" ||
    token === "AWAITING" ||
    token === "PROCESSING" ||
    token === "UNPAID"
  ) {
    return "PENDING";
  }
  return null;
}

function parseFamGatewayStatusJson(
  json: RawFamGatewayStatusJson,
  fallbackOrderId: string
): FamGatewayStatusResponse | null {
  const candidates = [
    json.data?.payment_status,
    json.data?.order_status,
    json.data?.txn_status,
    json.data?.tx_status,
    json.data?.state,
    json.data?.status,
    json.payment_status,
    json.order_status,
    json.txn_status,
    json.tx_status,
    json.state,
    !json.data ? json.status : undefined,
  ];

  let orderStatus: FamGatewayStatusResponse["orderStatus"] | null = null;
  for (const candidate of candidates) {
    const normalized = normalizeStatusToken(candidate);
    if (normalized) {
      orderStatus = normalized;
      break;
    }
  }

  const validUtr = cleanRefToken(json.data?.utr) || cleanRefToken(json.utr);
  const transactionId =
    cleanRefToken(json.data?.transaction_id) ||
    cleanRefToken(json.transaction_id);
  const paymentTimestamp =
    json.data?.paid_at ||
    json.paid_at ||
    parseIstDateToIso(json.data?.payment_time_ist || json.payment_time_ist);
  const hasSettlementProof = Boolean(
    validUtr ||
      transactionId ||
      paymentTimestamp ||
      cleanRefToken(json.data?.settled_amount || json.settled_amount) ||
      cleanRefToken(json.data?.actual_paid_amount || json.actual_paid_amount)
  );

  // FamGateway verify-order.php returns status:"success" with data.transaction_id / payment_time_ist and empty utr:""
  if (!orderStatus && hasSettlementProof) {
    orderStatus = "SUCCESS";
  }

  if (!orderStatus) {
    if (json.status?.toLowerCase() === "error") {
      return null;
    }
    orderStatus = "PENDING";
  }

  return {
    orderId: json.data?.order_id || json.order_id || fallbackOrderId,
    orderStatus,
    utr: validUtr || transactionId,
    paidAt: paymentTimestamp,
    amount: json.data?.amount || json.amount,
  };
}

export async function checkFamGatewayStatus(params: {
  settings: AdminSettings;
  famgatewayOrderId: string;
}): Promise<FamGatewayStatusResponse> {
  const { settings, famgatewayOrderId } = params;

  if (!settings.famgatewayApiKey) {
    throw new Error("FamGateway API Key is not configured.");
  }

  const baseUrl = (settings.famgatewayBaseUrl || "https://famgateway.in").replace(
    /\/+$/,
    ""
  );

  const endpoints = [
    `${baseUrl}/api/verify-order.php?order_id=${encodeURIComponent(famgatewayOrderId)}`,
    `${baseUrl}/api/checkout-status.php?order_id=${encodeURIComponent(famgatewayOrderId)}`,
    `${baseUrl}/api/verify-order?order_id=${encodeURIComponent(famgatewayOrderId)}`,
  ];

  let lastError = "Unable to verify FamGateway order status.";

  for (const url of endpoints) {
    try {
      const headers = {
        "X-Api-Key": settings.famgatewayApiKey,
        Authorization: `Bearer ${settings.famgatewayApiKey}`,
      };

      let res = await fetch(url, {
        method: "GET",
        headers,
        cache: "no-store",
      });

      if (res.status === 405) {
        res = await fetch(url.split("?")[0], {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify({ order_id: famgatewayOrderId }),
          cache: "no-store",
        });
      }

      if (res.status === 404) continue;

      if (res.status === 408) {
        return {
          orderId: famgatewayOrderId,
          orderStatus: "EXPIRED",
        };
      }

      const json = (await res.json().catch(() => ({}))) as RawFamGatewayStatusJson;

      if (!res.ok) {
        const msgToken = normalizeStatusToken(json.status || json.message);
        if (msgToken === "EXPIRED") {
          return { orderId: famgatewayOrderId, orderStatus: "EXPIRED" };
        }
        lastError =
          json.message || json.error || `FamGateway returned HTTP ${res.status}`;
        continue;
      }

      const parsed = parseFamGatewayStatusJson(json, famgatewayOrderId);
      if (!parsed) {
        lastError = json.message || json.error || "FamGateway returned error status";
        continue;
      }

      return parsed;
    } catch (err) {
      lastError = err instanceof Error ? err.message : lastError;
    }
  }

  throw new Error(lastError);
}

export async function testFamGatewayConnection(params: {
  baseUrl?: string;
  apiKey: string;
}): Promise<{ ok: boolean; message?: string; error?: string }> {
  const apiKey = (params.apiKey || "").trim();
  const baseUrl = (params.baseUrl || "https://famgateway.in").replace(/\/+$/, "");

  if (!apiKey) {
    return {
      ok: false,
      error: "FamGateway API Key is not configured.",
    };
  }

  try {
    const res = await fetch(
      `${baseUrl}/api/verify-order.php?order_id=fg_test_probe_000`,
      {
        method: "GET",
        headers: {
          "X-Api-Key": apiKey,
          Authorization: `Bearer ${apiKey}`,
        },
        cache: "no-store",
      }
    );

    const json = (await res.json().catch(() => ({}))) as {
      status?: string;
      message?: string;
      error?: string;
    };

    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        error:
          json.message ||
          json.error ||
          `FamGateway rejected API key (HTTP ${res.status}).`,
      };
    }

    // FamGateway returns 404 {"status":"not_found"} when the API key IS valid
    if (res.status === 404 || res.ok) {
      return {
        ok: true,
        message: `Connected to FamGateway (${baseUrl}) — API key authenticated & verify-order.php reachable.`,
      };
    }

    return {
      ok: false,
      error:
        json.message ||
        json.error ||
        `FamGateway returned HTTP ${res.status}.`,
    };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to reach FamGateway verify endpoint.",
    };
  }
}
