import nodemailer from "nodemailer";
import { AdminSettings } from "@/lib/settings";
import { VaultCredentialUnit } from "@/lib/crypto";

export interface DispatchedItemEmail {
  productTitle: string;
  sku: string;
  unit: VaultCredentialUnit;
}

function formatUsdAmount(amountUsd: number): string {
  return amountUsd > 0 && amountUsd < 1
    ? Math.max(0.01, amountUsd).toFixed(2)
    : amountUsd.toLocaleString("en-US");
}

function createSmtpTransport(settings: AdminSettings) {
  const port = Number(settings.smtpPort) || 465;
  const secure =
    port === 465 ? true : port === 587 ? false : Boolean(settings.smtpSecure);
  return nodemailer.createTransport({
    host: (settings.smtpHost || "smtp.gmail.com").trim(),
    port,
    secure,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    auth: {
      user: settings.smtpEmail.trim(),
      pass: settings.smtpPassword,
    },
  });
}

export async function sendCredentialDispatchEmail(params: {
  settings: AdminSettings;
  toEmail: string;
  orderId: string;
  famgatewayOrderId?: string;
  utr?: string;
  amountInr: number;
  amountUsd: number;
  items: DispatchedItemEmail[];
}): Promise<{ sent: boolean; error?: string }> {
  const { settings, toEmail, orderId, famgatewayOrderId, utr, amountInr, amountUsd, items } =
    params;

  if (!settings.smtpEmail || !settings.smtpPassword) {
    return {
      sent: false,
      error: "SMTP sender email or password is not configured in Admin Settings.",
    };
  }

  try {
    const transporter = createSmtpTransport(settings);
    const usdLabel = formatUsdAmount(amountUsd);

    const textLines = [
      `VAMPIRE MART — VERIFIED ARCHIVE DISPATCH`,
      `Order ID: ${orderId}`,
      famgatewayOrderId ? `FamGateway Order ID: ${famgatewayOrderId}` : "",
      utr ? `UPI UTR: ${utr}` : "",
      `Amount Paid: ₹${amountInr.toLocaleString("en-IN")} ($${usdLabel})`,
      ``,
      `DISPATCHED CREDENTIALS:`,
      ...(items.length > 0
        ? items.map((entry, idx) =>
            [
              `--- [${idx + 1}] ${entry.productTitle} (${entry.sku} · ${entry.unit.label}) ---`,
              `Username / Login: ${entry.unit.username || "—"}`,
              `Password: ${entry.unit.password || "—"}`,
              `Original Email (OGE): ${entry.unit.originalEmail || "—"}`,
              `Email Pass / OTT PIN: ${entry.unit.emailPasswordOrPin || "—"}`,
              `Backup Codes / Notes: ${entry.unit.backupCodes || "—"}`,
            ].join("\n")
          )
        : [
            `Automated vault unit assignment is pending manual concierge handover. Reference Order ID ${orderId}.`,
          ]),
      ``,
      `Please change your recovery details and enable 2FA immediately upon handover.`,
    ].filter(Boolean);

    const htmlRows = items
      .map(
        (entry, idx) => `
        <div style="border:1px solid #e5e5e3;padding:16px;margin-bottom:14px;background:#faf9f6;">
          <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#932828;font-weight:600;">
            [${idx + 1}] ${escapeHtml(entry.productTitle)} &middot; ${escapeHtml(entry.sku)} (${escapeHtml(entry.unit.label)})
          </div>
          <table style="width:100%;margin-top:10px;font-family:monospace;font-size:12px;border-collapse:collapse;">
            <tr><td style="padding:4px 0;color:#777;">Username / Login:</td><td style="padding:4px 0;color:#111;font-weight:600;">${escapeHtml(entry.unit.username || "—")}</td></tr>
            <tr><td style="padding:4px 0;color:#777;">Password:</td><td style="padding:4px 0;color:#111;font-weight:600;">${escapeHtml(entry.unit.password || "—")}</td></tr>
            <tr><td style="padding:4px 0;color:#777;">Original Email (OGE):</td><td style="padding:4px 0;color:#111;">${escapeHtml(entry.unit.originalEmail || "—")}</td></tr>
            <tr><td style="padding:4px 0;color:#777;">Email Pass / PIN:</td><td style="padding:4px 0;color:#111;">${escapeHtml(entry.unit.emailPasswordOrPin || "—")}</td></tr>
            <tr><td style="padding:4px 0;color:#777;">Backup / Notes:</td><td style="padding:4px 0;color:#111;">${escapeHtml(entry.unit.backupCodes || "—")}</td></tr>
          </table>
        </div>`
      )
      .join("");

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#111;background:#fff;border:1px solid #e5e5e3;padding:28px;">
        <div style="font-size:10px;letter-spacing:0.2em;text-transform:uppercase;color:#777;">VAMPIRE MART DIGITAL ARCHIVE HOUSE</div>
        <h1 style="font-family:Georgia,serif;font-weight:400;font-size:28px;margin:8px 0 4px;">Credential Vault Handover</h1>
        <p style="font-size:12px;color:#555;margin:0 0 18px;">
          Order <strong>${escapeHtml(orderId)}</strong>
          ${famgatewayOrderId ? `&middot; FamGateway <strong>${escapeHtml(famgatewayOrderId)}</strong>` : ""}
          ${utr ? `&middot; UTR <strong>${escapeHtml(utr)}</strong>` : ""}
        </p>
        ${htmlRows}
        <p style="font-size:11px;color:#777;margin-top:18px;border-top:1px solid #ecece9;padding-top:12px;">
          Paid: ₹${amountInr.toLocaleString("en-IN")} ($${usdLabel}). Please update 2FA and recovery credentials immediately.
        </p>
      </div>
    `;

    await transporter.sendMail({
      from: `"${settings.senderName}" <${settings.smtpEmail}>`,
      to: toEmail,
      subject: `[Vampire Mart] Credential Vault Dispatch — ${orderId}`,
      text: textLines.join("\n"),
      html,
    });

    return { sent: true };
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error ? err.message : "Failed to send SMTP email.",
    };
  }
}

export async function sendTestSmtpEmail(
  settings: AdminSettings,
  toEmail: string
): Promise<{ sent: boolean; error?: string }> {
  if (!settings.smtpEmail || !settings.smtpPassword) {
    return {
      sent: false,
      error: "Save both Sender Email and SMTP App Password first.",
    };
  }

  try {
    const transporter = createSmtpTransport(settings);

    await transporter.sendMail({
      from: `"${settings.senderName}" <${settings.smtpEmail}>`,
      to: toEmail,
      subject: "[Vampire Mart] SMTP Integration Test",
      text: "Your Vampire Mart Admin SMTP credential dispatch configuration is active.",
    });

    return { sent: true };
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error ? err.message : "SMTP connection failed.",
    };
  }
}

export async function verifySmtpConnection(
  settings: AdminSettings
): Promise<{ ok: boolean; error?: string }> {
  if (!settings.smtpEmail || !settings.smtpPassword) {
    return {
      ok: false,
      error: "SMTP sender email or password is not configured.",
    };
  }
  try {
    const transporter = createSmtpTransport(settings);
    await transporter.verify();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "SMTP authentication failed.",
    };
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
