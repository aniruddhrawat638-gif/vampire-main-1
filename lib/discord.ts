import { AdminSettings } from "@/lib/settings";

async function postDiscordWebhook(
  webhookUrl: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; error?: string }> {
  const cleanUrl = (webhookUrl || "").trim();
  if (!cleanUrl) {
    return { ok: false, error: "Webhook URL not configured." };
  }
  try {
    const res = await fetch(cleanUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return {
        ok: false,
        error: `Discord returned HTTP ${res.status}${text ? `: ${text.slice(0, 120)}` : ""}`,
      };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to reach Discord.",
    };
  }
}

export async function sendDiscordSalesAlert(params: {
  settings: AdminSettings;
  orderId: string;
  famgatewayOrderId?: string;
  utr?: string;
  buyerEmail: string;
  amountInr: number;
  amountUsd: number;
  itemsSummary: string;
  emailSent: boolean;
  unitsRemoved: number;
}): Promise<{ ok: boolean; error?: string }> {
  const url = params.settings.discordSalesWebhookUrl;
  if (!url) return { ok: false, error: "Sales webhook URL not configured." };

  const usdFormatted =
    params.amountUsd > 0 && params.amountUsd < 1
      ? Math.max(0.01, params.amountUsd).toFixed(2)
      : params.amountUsd.toLocaleString("en-US");

  return postDiscordWebhook(url, {
    username: "Vampire Mart Vault",
    embeds: [
      {
        title: `Verified UPI Sale · ${params.orderId}`,
        color: 0x111111,
        fields: [
          { name: "Buyer Email", value: params.buyerEmail || "Collector", inline: true },
          {
            name: "Amount Paid",
            value: `₹${params.amountInr.toLocaleString("en-IN")} ($${usdFormatted})`,
            inline: true,
          },
          {
            name: "Items",
            value: params.itemsSummary || "Digital Archive",
            inline: false,
          },
          {
            name: "FamGateway Order",
            value: params.famgatewayOrderId || "Direct",
            inline: true,
          },
          { name: "UPI UTR", value: params.utr || "Verified", inline: true },
          {
            name: "Fulfillment",
            value: `${params.unitsRemoved} unit(s) removed from vault · Email ${
              params.emailSent ? "Sent" : "Failed"
            }`,
            inline: false,
          },
        ],
        timestamp: new Date().toISOString(),
      },
    ],
  });
}

export async function sendDiscordStockAlert(params: {
  settings: AdminSettings;
  productTitle: string;
  sku: string;
  remainingStock: number;
}): Promise<{ ok: boolean; error?: string }> {
  const url =
    params.settings.discordStockWebhookUrl ||
    params.settings.discordSalesWebhookUrl;
  if (!url) return { ok: false, error: "Stock webhook URL not configured." };

  const isOut = params.remainingStock <= 0;

  return postDiscordWebhook(url, {
    username: "Vampire Mart Inventory",
    embeds: [
      {
        title: isOut
          ? `OUT OF STOCK · ${params.productTitle || "Archive"}`
          : `LOW STOCK ALERT · ${params.productTitle || "Archive"}`,
        color: isOut ? 0x932828 : 0xb45309,
        fields: [
          { name: "SKU", value: params.sku || "ARCHIVE", inline: true },
          {
            name: "Remaining Stock",
            value: `${params.remainingStock} unit(s)`,
            inline: true,
          },
          {
            name: "Action Needed",
            value: isOut
              ? "Add new encrypted credential units in /admin to restock."
              : "Stock is at or below threshold.",
            inline: false,
          },
        ],
        timestamp: new Date().toISOString(),
      },
    ],
  });
}

export async function sendDiscordDropAlert(params: {
  settings: AdminSettings;
  title: string;
  sku: string;
  category: string;
  priceUsd: number;
  stock: number;
}): Promise<{ ok: boolean; error?: string }> {
  const url =
    params.settings.discordDropsWebhookUrl ||
    params.settings.discordSalesWebhookUrl;
  if (!url) return { ok: false, error: "Drops webhook URL not configured." };

  const inr = Math.max(
    1,
    Math.round(params.priceUsd * params.settings.usdToInrRate)
  );
  const usdFormatted =
    params.priceUsd < 1
      ? Math.max(0.01, params.priceUsd).toFixed(2)
      : params.priceUsd.toLocaleString("en-US");

  return postDiscordWebhook(url, {
    username: "Vampire Mart Drops",
    embeds: [
      {
        title: `New Archive Drop · ${params.title}`,
        color: 0x111111,
        fields: [
          { name: "SKU", value: params.sku, inline: true },
          { name: "Division", value: params.category, inline: true },
          {
            name: "Price",
            value: `$${usdFormatted} (₹${inr.toLocaleString("en-IN")})`,
            inline: true,
          },
          { name: "Vault Stock", value: `${params.stock} unit(s)`, inline: true },
        ],
        timestamp: new Date().toISOString(),
      },
    ],
  });
}

export async function sendDiscordTestAlert(
  webhookUrl: string
): Promise<{ ok: boolean; error?: string }> {
  return postDiscordWebhook(webhookUrl, {
    username: "Vampire Mart",
    embeds: [
      {
        title: "Webhook Connection Verified",
        description:
          "Vampire Mart Sales & Stock Alert webhook integration is active.",
        color: 0x111111,
        timestamp: new Date().toISOString(),
      },
    ],
  });
}
