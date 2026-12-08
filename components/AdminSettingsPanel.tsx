"use client";

import React, { useEffect, useState } from "react";
import { EyeIcon, EyeOffIcon } from "@/components/Icons";

interface PublicSettings {
  hasMongodbUri: boolean;
  mongodbUriPreview: string;
  mongodbDb: string;
  famgatewayBaseUrl: string;
  hasFamgatewayApiKey: boolean;
  famgatewayApiKeyPreview: string;
  atlosMerchantId: string;
  hasAtlosApiSecret: boolean;
  atlosApiSecretPreview: string;
  atlosApiBaseUrl: string;
  atlosWidgetUrl: string;
  usdToInrRate: number;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpEmail: string;
  hasSmtpPassword: boolean;
  senderName: string;
  discordSalesWebhookUrl: string;
  discordStockWebhookUrl: string;
  discordDropsWebhookUrl: string;
  lowStockThreshold: number;
}

interface PipelineReport {
  famgateway: { ok: boolean; message?: string; error?: string };
  atlos: { ok: boolean; message?: string; error?: string };
  smtp: { ok: boolean; error?: string };
  discord: { ok: boolean; detail: string };
  sampleEmailResult?: { sent: boolean; target?: string; error?: string } | null;
  orderStats?: {
    total: number;
    pending: number;
    dispatched: number;
    expired: number;
    emailSentCount: number;
    emailFailedCount: number;
  } | null;
  lookupResult?: {
    query: string;
    foundInDb: boolean;
    orderId?: string;
    paymentMethod?: string;
    dbStatus?: string;
    fulfillmentState?: string;
    emailSent?: boolean;
    emailError?: string;
    discordNotified?: boolean;
    gatewayStatus?: string;
    gatewayRef?: string;
    gatewayError?: string;
  } | null;
}

export function AdminSettingsPanel({
  onSaved,
}: {
  onSaved?: () => void;
}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingMongo, setTestingMongo] = useState(false);
  const [testingEmail, setTestingEmail] = useState(false);
  const [testingDiscord, setTestingDiscord] = useState(false);
  const [testingFamgateway, setTestingFamgateway] = useState(false);
  const [testingAtlos, setTestingAtlos] = useState(false);
  const [checkingPipeline, setCheckingPipeline] = useState(false);
  const [sendSampleEmail, setSendSampleEmail] = useState(false);
  const [lookupQuery, setLookupQuery] = useState("");
  const [pipelineReport, setPipelineReport] = useState<PipelineReport | null>(
    null
  );

  const [mongodbUri, setMongodbUri] = useState("");
  const [hasMongoUri, setHasMongoUri] = useState(false);
  const [mongoPreview, setMongoPreview] = useState("");
  const [showMongoUri, setShowMongoUri] = useState(false);
  const [mongodbDb, setMongodbDb] = useState("vampire_mart");

  const [famgatewayBaseUrl, setFamgatewayBaseUrl] = useState("https://famgateway.in");
  const [famgatewayApiKey, setFamgatewayApiKey] = useState("");
  const [hasFamKey, setHasFamKey] = useState(false);
  const [famKeyPreview, setFamKeyPreview] = useState("");
  const [showFamKey, setShowFamKey] = useState(false);
  const [atlosMerchantId, setAtlosMerchantId] = useState("");
  const [atlosApiSecret, setAtlosApiSecret] = useState("");
  const [hasAtlosSecret, setHasAtlosSecret] = useState(false);
  const [atlosSecretPreview, setAtlosSecretPreview] = useState("");
  const [showAtlosSecret, setShowAtlosSecret] = useState(false);
  const [atlosApiBaseUrl, setAtlosApiBaseUrl] = useState(
    "https://api.atlos.io/gateway/rest"
  );
  const [atlosWidgetUrl, setAtlosWidgetUrl] = useState(
    "https://atlos.io/packages/app/atlos.js"
  );
  const [usdToInrRate, setUsdToInrRate] = useState("84.5");

  const [smtpHost, setSmtpHost] = useState("smtp.gmail.com");
  const [smtpPort, setSmtpPort] = useState("465");
  const [smtpSecure, setSmtpSecure] = useState(true);
  const [smtpEmail, setSmtpEmail] = useState("");
  const [smtpPassword, setSmtpPassword] = useState("");
  const [hasSmtpPass, setHasSmtpPass] = useState(false);
  const [showSmtpPass, setShowSmtpPass] = useState(false);
  const [senderName, setSenderName] = useState("VAMPIRE MART");
  const [testEmailTarget, setTestEmailTarget] = useState("");

  const [discordSalesWebhookUrl, setDiscordSalesWebhookUrl] = useState("");
  const [discordStockWebhookUrl, setDiscordStockWebhookUrl] = useState("");
  const [discordDropsWebhookUrl, setDiscordDropsWebhookUrl] = useState("");
  const [lowStockThreshold, setLowStockThreshold] = useState("2");

  const [banner, setBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const webhookCallbackUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/payments/famgateway/webhook`
      : "/api/payments/famgateway/webhook";

  const atlosPostbackUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/payments/atlos/webhook`
      : "/api/payments/atlos/webhook";

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch("/api/admin/settings", { cache: "no-store" });
        const data = (await res.json()) as { settings?: PublicSettings };
        if (!active || !data.settings) return;
        const s = data.settings;
        setHasMongoUri(s.hasMongodbUri);
        setMongoPreview(s.mongodbUriPreview);
        setMongodbDb(s.mongodbDb);
        setFamgatewayBaseUrl(s.famgatewayBaseUrl);
        setHasFamKey(s.hasFamgatewayApiKey);
        setFamKeyPreview(s.famgatewayApiKeyPreview);
        setAtlosMerchantId(s.atlosMerchantId || "");
        setHasAtlosSecret(Boolean(s.hasAtlosApiSecret));
        setAtlosSecretPreview(s.atlosApiSecretPreview || "");
        setAtlosApiBaseUrl(
          s.atlosApiBaseUrl || "https://api.atlos.io/gateway/rest"
        );
        setAtlosWidgetUrl(
          s.atlosWidgetUrl || "https://atlos.io/packages/app/atlos.js"
        );
        setUsdToInrRate(String(s.usdToInrRate));
        setSmtpHost(s.smtpHost);
        setSmtpPort(String(s.smtpPort));
        setSmtpSecure(s.smtpSecure);
        setSmtpEmail(s.smtpEmail);
        setHasSmtpPass(s.hasSmtpPassword);
        setSenderName(s.senderName);
        setTestEmailTarget(s.smtpEmail);
        setDiscordSalesWebhookUrl(s.discordSalesWebhookUrl);
        setDiscordStockWebhookUrl(s.discordStockWebhookUrl);
        setDiscordDropsWebhookUrl(s.discordDropsWebhookUrl);
        setLowStockThreshold(String(s.lowStockThreshold));
      } catch {
        // ignore
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setBanner(null);

    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mongodbUri: mongodbUri.trim() || undefined,
          mongodbDb: mongodbDb.trim() || "vampire_mart",
          famgatewayBaseUrl,
          famgatewayApiKey: famgatewayApiKey.trim() || undefined,
          atlosMerchantId: atlosMerchantId.trim(),
          atlosApiSecret: atlosApiSecret.trim() || undefined,
          atlosApiBaseUrl:
            atlosApiBaseUrl.trim() || "https://api.atlos.io/gateway/rest",
          atlosWidgetUrl:
            atlosWidgetUrl.trim() || "https://atlos.io/packages/app/atlos.js",
          usdToInrRate: Number(usdToInrRate) || 84.5,
          smtpHost,
          smtpPort: Number(smtpPort) || 465,
          smtpSecure,
          smtpEmail,
          smtpPassword: smtpPassword.trim() || undefined,
          senderName,
          discordSalesWebhookUrl,
          discordStockWebhookUrl,
          discordDropsWebhookUrl,
          lowStockThreshold: Number(lowStockThreshold) || 2,
        }),
      });
      const data = (await res.json()) as {
        saved?: boolean;
        dbConnected?: boolean;
        dbError?: string | null;
        settings?: PublicSettings;
        error?: string;
      };
      if (!res.ok || !data.saved) {
        setBanner({
          type: "error",
          text: data.error || "Failed to save integration settings.",
        });
        return;
      }
      if (data.settings) {
        setHasMongoUri(data.settings.hasMongodbUri);
        setMongoPreview(data.settings.mongodbUriPreview);
        setMongodbDb(data.settings.mongodbDb);
        setHasFamKey(data.settings.hasFamgatewayApiKey);
        setFamKeyPreview(data.settings.famgatewayApiKeyPreview);
        setAtlosMerchantId(data.settings.atlosMerchantId || "");
        setHasAtlosSecret(Boolean(data.settings.hasAtlosApiSecret));
        setAtlosSecretPreview(data.settings.atlosApiSecretPreview || "");
        setAtlosApiBaseUrl(
          data.settings.atlosApiBaseUrl || "https://api.atlos.io/gateway/rest"
        );
        setAtlosWidgetUrl(
          data.settings.atlosWidgetUrl || "https://atlos.io/packages/app/atlos.js"
        );
        setHasSmtpPass(data.settings.hasSmtpPassword);
      }
      setMongodbUri("");
      setFamgatewayApiKey("");
      setAtlosApiSecret("");
      setSmtpPassword("");

      if (onSaved) onSaved();

      setBanner({
        type: data.dbConnected ? "success" : "error",
        text: data.dbConnected
          ? "All API keys & MongoDB settings encrypted (AES-256-GCM) and synced with MongoDB."
          : `Saved encrypted config locally, but MongoDB failed to connect (${
              data.dbError || "check URI & Atlas IP whitelist"
            }).`,
      });
    } catch {
      setBanner({ type: "error", text: "Network error while saving settings." });
    } finally {
      setSaving(false);
    }
  };

  const handleTestMongo = async () => {
    setTestingMongo(true);
    setBanner(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "test-mongodb",
          mongodbUri: mongodbUri.trim() || undefined,
          mongodbDb: mongodbDb.trim() || "vampire_mart",
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setBanner({
          type: "error",
          text: data.error || "MongoDB connection test failed.",
        });
      } else {
        setBanner({
          type: "success",
          text: data.message || "MongoDB connection succeeded.",
        });
      }
    } catch {
      setBanner({ type: "error", text: "Failed to test MongoDB connection." });
    } finally {
      setTestingMongo(false);
    }
  };

  const handleTestEmail = async () => {
    setTestingEmail(true);
    setBanner(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "test-email",
          testRecipient: testEmailTarget || smtpEmail,
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setBanner({ type: "error", text: data.error || "Test email failed." });
      } else {
        setBanner({
          type: "success",
          text: data.message || "Test email sent.",
        });
      }
    } catch {
      setBanner({ type: "error", text: "Failed to run SMTP test." });
    } finally {
      setTestingEmail(false);
    }
  };

  const handleTestDiscord = async (webhookUrl: string) => {
    setTestingDiscord(true);
    setBanner(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "test-discord",
          webhookUrl,
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setBanner({
          type: "error",
          text: data.error || "Discord webhook test failed.",
        });
      } else {
        setBanner({
          type: "success",
          text: data.message || "Discord webhook verified.",
        });
      }
    } catch {
      setBanner({ type: "error", text: "Failed to test Discord webhook." });
    } finally {
      setTestingDiscord(false);
    }
  };

  const handleTestAtlos = async () => {
    setTestingAtlos(true);
    setBanner(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "test-atlos",
          atlosMerchantId: atlosMerchantId.trim() || undefined,
          atlosApiSecret: atlosApiSecret.trim() || undefined,
          atlosApiBaseUrl: atlosApiBaseUrl.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setBanner({
          type: "error",
          text: data.error || "ATLOS Crypto API test failed.",
        });
      } else {
        setBanner({
          type: "success",
          text: data.message || "Connected to ATLOS Crypto API successfully.",
        });
      }
    } catch {
      setBanner({ type: "error", text: "Failed to test ATLOS Crypto API." });
    } finally {
      setTestingAtlos(false);
    }
  };

  const handleTestFamgateway = async () => {
    setTestingFamgateway(true);
    setBanner(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "test-famgateway",
          famgatewayBaseUrl: famgatewayBaseUrl.trim() || undefined,
          famgatewayApiKey: famgatewayApiKey.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setBanner({
          type: "error",
          text: data.error || "FamGateway API check failed.",
        });
      } else {
        setBanner({
          type: "success",
          text: data.message || "FamGateway API authenticated cleanly.",
        });
      }
    } catch {
      setBanner({ type: "error", text: "Failed to test FamGateway API." });
    } finally {
      setTestingFamgateway(false);
    }
  };

  const handleCheckPipeline = async () => {
    setCheckingPipeline(true);
    setBanner(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "check-payment-pipeline",
          famgatewayBaseUrl: famgatewayBaseUrl.trim() || undefined,
          famgatewayApiKey: famgatewayApiKey.trim() || undefined,
          atlosMerchantId: atlosMerchantId.trim() || undefined,
          atlosApiSecret: atlosApiSecret.trim() || undefined,
          atlosApiBaseUrl: atlosApiBaseUrl.trim() || undefined,
          testRecipient: (testEmailTarget || smtpEmail).trim() || undefined,
          sendSampleEmail,
          lookupQuery: lookupQuery.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        report?: PipelineReport;
        error?: string;
      };
      if (!res.ok || !data.report) {
        setBanner({
          type: "error",
          text: data.error || "Failed to run payment & auto-email diagnostic.",
        });
        return;
      }
      setPipelineReport(data.report);
      setBanner({
        type: "success",
        text: "Payment verification & auto-email pipeline diagnostics complete.",
      });
    } catch {
      setBanner({
        type: "error",
        text: "Network error while checking payment & auto-email pipeline.",
      });
    } finally {
      setCheckingPipeline(false);
    }
  };

  if (loading) {
    return (
      <div className="pt-8 text-xs text-[#666666]">
        Loading encrypted integration settings...
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void handleSave(e)} className="pt-8 space-y-6">
      {banner && (
        <div
          className={`border px-5 py-3.5 text-xs ${
            banner.type === "success"
              ? "border-[#111111] bg-[#faf9f6] text-[#111111]"
              : "border-[#932828] bg-[#fdf8f8] text-[#932828]"
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* Database Configuration Card (Turnkey Client Setup) */}
      <section className="border border-[#e5e5e3] bg-[#faf9f6] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-editorial text-2xl text-[#111111]">
              MongoDB Database Connection
            </h2>
            <p className="text-[11px] text-[#777777] mt-0.5">
              Configure your MongoDB Atlas or local URI directly from Admin without editing{" "}
              <code className="font-mono">.env</code> files.
            </p>
          </div>
          <span className="text-[8.5px] uppercase tracking-[0.16em] px-2.5 py-1 bg-white border border-[#dcdcd8] text-[#444444]">
            {hasMongoUri ? "URI CONFIGURED" : "NOT SET"}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-7">
            <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
              MONGODB URI (AES-256 ENCRYPTED)
            </label>
            <div className="relative flex items-center border border-[#dcdcd8] bg-white focus-within:border-[#111111]">
              <input
                type={showMongoUri ? "text" : "password"}
                value={mongodbUri}
                onChange={(e) => setMongodbUri(e.target.value)}
                placeholder={
                  hasMongoUri
                    ? `Saved (${mongoPreview}) — leave blank to keep`
                    : "mongodb+srv://user:pass@cluster.mongodb.net/?retryWrites=true&w=majority"
                }
                className="w-full px-3 py-2 font-mono text-xs bg-transparent focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowMongoUri((v) => !v)}
                className="px-2.5 text-[#666666] hover:text-[#111111] cursor-pointer"
                aria-label="Toggle MongoDB URI visibility"
              >
                {showMongoUri ? <EyeOffIcon size={14} /> : <EyeIcon size={14} />}
              </button>
            </div>
          </div>

          <div className="lg:col-span-3">
            <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
              DATABASE NAME
            </label>
            <input
              type="text"
              value={mongodbDb}
              onChange={(e) => setMongodbDb(e.target.value)}
              className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-xs focus:outline-none focus:border-[#111111]"
            />
          </div>

          <div className="lg:col-span-2">
            <button
              type="button"
              disabled={testingMongo}
              onClick={() => void handleTestMongo()}
              className="w-full border border-[#111111] bg-white py-2 px-3 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#111111] hover:bg-[#111111] hover:text-white transition-colors cursor-pointer"
            >
              {testingMongo ? "TESTING..." : "TEST MONGODB"}
            </button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. FamGateway Auto UPI */}
        <section className="border border-[#e5e5e3] bg-[#faf9f6] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-2xl text-[#111111]">
              FamGateway Auto UPI
            </h2>
            <span className="text-[8.5px] uppercase tracking-[0.16em] px-2 py-1 bg-white border border-[#dcdcd8] text-[#444444]">
              {hasFamKey ? "KEY SAVED" : "NOT SET"}
            </span>
          </div>

          <div>
            <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
              FAMGATEWAY API KEY (AES-256 ENCRYPTED)
            </label>
            <div className="relative flex items-center border border-[#dcdcd8] bg-white focus-within:border-[#111111]">
              <input
                type={showFamKey ? "text" : "password"}
                value={famgatewayApiKey}
                onChange={(e) => setFamgatewayApiKey(e.target.value)}
                placeholder={
                  hasFamKey
                    ? `Saved (${famKeyPreview}) — leave blank to keep`
                    : "Paste X-Api-Key from FamGateway"
                }
                className="w-full px-3 py-2 font-mono text-xs bg-transparent focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowFamKey((v) => !v)}
                className="px-2.5 text-[#666666] hover:text-[#111111] cursor-pointer"
                aria-label="Toggle API key visibility"
              >
                {showFamKey ? <EyeOffIcon size={14} /> : <EyeIcon size={14} />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
                BASE URL
              </label>
              <input
                type="url"
                value={famgatewayBaseUrl}
                onChange={(e) => setFamgatewayBaseUrl(e.target.value)}
                className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-[11px] focus:outline-none focus:border-[#111111]"
              />
            </div>
            <div>
              <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
                USD &rarr; INR RATE
              </label>
              <input
                type="number"
                step="0.1"
                value={usdToInrRate}
                onChange={(e) => setUsdToInrRate(e.target.value)}
                className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-xs focus:outline-none focus:border-[#111111]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
              WEBHOOK CALLBACK URL (FOR FAMGATEWAY DASHBOARD)
            </label>
            <input
              type="text"
              readOnly
              value={webhookCallbackUrl}
              onClick={(e) => e.currentTarget.select()}
              className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-[10.5px] text-[#555555] focus:outline-none"
            />
          </div>

          <button
            type="button"
            disabled={testingFamgateway}
            onClick={() => void handleTestFamgateway()}
            className="w-full border border-[#111111] bg-white py-2 px-3 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#111111] hover:bg-[#111111] hover:text-white transition-colors cursor-pointer"
          >
            {testingFamgateway ? "CHECKING FAMGATEWAY..." : "TEST FAMGATEWAY API"}
          </button>
        </section>

        {/* 2. ATLOS Crypto Gateway */}
        <section className="border border-[#e5e5e3] bg-[#faf9f6] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-2xl text-[#111111]">
              ATLOS Crypto Gateway
            </h2>
            <span className="text-[8.5px] uppercase tracking-[0.16em] px-2 py-1 bg-white border border-[#dcdcd8] text-[#444444]">
              {atlosMerchantId && hasAtlosSecret ? "CRYPTO READY" : "NOT SET"}
            </span>
          </div>

          <div>
            <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
              ATLOS MERCHANT ID
            </label>
            <input
              type="text"
              value={atlosMerchantId}
              onChange={(e) => setAtlosMerchantId(e.target.value)}
              placeholder="e.g. M123456789 (from ATLOS Panel -> Settings)"
              className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-xs focus:outline-none focus:border-[#111111]"
            />
          </div>

          <div>
            <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
              ATLOS SECRET KEY / API SECRET (AES-256 ENCRYPTED)
            </label>
            <div className="relative flex items-center border border-[#dcdcd8] bg-white focus-within:border-[#111111]">
              <input
                type={showAtlosSecret ? "text" : "password"}
                value={atlosApiSecret}
                onChange={(e) => setAtlosApiSecret(e.target.value)}
                placeholder={
                  hasAtlosSecret
                    ? `Saved (${atlosSecretPreview}) — leave blank to keep`
                    : "Paste Secret Key (ApiSecret) from ATLOS Merchant Settings"
                }
                className="w-full px-3 py-2 font-mono text-xs bg-transparent focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowAtlosSecret((v) => !v)}
                className="px-2.5 text-[#666666] hover:text-[#111111] cursor-pointer"
                aria-label="Toggle ATLOS Secret Key visibility"
              >
                {showAtlosSecret ? <EyeOffIcon size={14} /> : <EyeIcon size={14} />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
                ATLOS REST API URL
              </label>
              <input
                type="url"
                value={atlosApiBaseUrl}
                onChange={(e) => setAtlosApiBaseUrl(e.target.value)}
                placeholder="https://api.atlos.io/gateway/rest"
                className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-[11px] focus:outline-none focus:border-[#111111]"
              />
            </div>
            <div>
              <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
                ATLOS WIDGET JS API URL
              </label>
              <input
                type="url"
                value={atlosWidgetUrl}
                onChange={(e) => setAtlosWidgetUrl(e.target.value)}
                placeholder="https://atlos.io/packages/app/atlos.js"
                className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-[11px] focus:outline-none focus:border-[#111111]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
              ATLOS POSTBACK URL (FOR ATLOS MERCHANT SETTINGS)
            </label>
            <input
              type="text"
              readOnly
              value={atlosPostbackUrl}
              onClick={(e) => e.currentTarget.select()}
              className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-[10.5px] text-[#555555] focus:outline-none"
            />
          </div>

          <button
            type="button"
            disabled={testingAtlos}
            onClick={() => void handleTestAtlos()}
            className="w-full border border-[#111111] bg-white py-2 px-3 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#111111] hover:bg-[#111111] hover:text-white transition-colors cursor-pointer"
          >
            {testingAtlos ? "TESTING ATLOS..." : "TEST ATLOS CRYPTO API"}
          </button>
        </section>

        {/* 2. Auto Email Dispatch */}
        <section className="border border-[#e5e5e3] bg-[#faf9f6] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-2xl text-[#111111]">
              Auto Email Dispatch
            </h2>
            <span className="text-[8.5px] uppercase tracking-[0.16em] px-2 py-1 bg-white border border-[#dcdcd8] text-[#444444]">
              {hasSmtpPass && smtpEmail ? "SMTP READY" : "NOT SET"}
            </span>
          </div>

          <div>
            <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
              SENDER EMAIL (GMAIL / SMTP)
            </label>
            <input
              type="email"
              value={smtpEmail}
              onChange={(e) => setSmtpEmail(e.target.value)}
              placeholder="dispatch@yourdomain.com"
              className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-xs focus:outline-none focus:border-[#111111]"
            />
          </div>

          <div>
            <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
              EMAIL APP PASSWORD (AES-256 ENCRYPTED)
            </label>
            <div className="relative flex items-center border border-[#dcdcd8] bg-white focus-within:border-[#111111]">
              <input
                type={showSmtpPass ? "text" : "password"}
                value={smtpPassword}
                onChange={(e) => setSmtpPassword(e.target.value)}
                placeholder={
                  hasSmtpPass
                    ? "Saved — leave blank to keep existing"
                    : "16-char Gmail App Password"
                }
                className="w-full px-3 py-2 font-mono text-xs bg-transparent focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowSmtpPass((v) => !v)}
                className="px-2.5 text-[#666666] hover:text-[#111111] cursor-pointer"
                aria-label="Toggle SMTP password visibility"
              >
                {showSmtpPass ? <EyeOffIcon size={14} /> : <EyeIcon size={14} />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-2">
              <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
                SMTP HOST
              </label>
              <input
                type="text"
                value={smtpHost}
                onChange={(e) => setSmtpHost(e.target.value)}
                className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-[11px] focus:outline-none focus:border-[#111111]"
              />
            </div>
            <div>
              <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
                PORT
              </label>
              <input
                type="number"
                value={smtpPort}
                onChange={(e) => setSmtpPort(e.target.value)}
                className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-xs focus:outline-none focus:border-[#111111]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 items-end">
            <div>
              <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
                TEST RECIPIENT
              </label>
              <input
                type="email"
                value={testEmailTarget}
                onChange={(e) => setTestEmailTarget(e.target.value)}
                placeholder="test@domain.com"
                className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-[11px] focus:outline-none focus:border-[#111111]"
              />
            </div>
            <button
              type="button"
              disabled={testingEmail}
              onClick={() => void handleTestEmail()}
              className="border border-[#111111] bg-white py-2 px-3 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#111111] hover:bg-[#111111] hover:text-white transition-colors cursor-pointer"
            >
              {testingEmail ? "SENDING..." : "TEST EMAIL"}
            </button>
          </div>
        </section>

        {/* 3. Discord Sales & Stock Webhooks */}
        <section className="border border-[#e5e5e3] bg-[#faf9f6] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-2xl text-[#111111]">
              Discord Webhooks
            </h2>
            <span className="text-[8.5px] uppercase tracking-[0.16em] px-2 py-1 bg-white border border-[#dcdcd8] text-[#444444]">
              {discordSalesWebhookUrl || discordStockWebhookUrl
                ? "CONFIGURED"
                : "NOT SET"}
            </span>
          </div>

          <div>
            <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
              SALES ALERT WEBHOOK URL
            </label>
            <input
              type="url"
              value={discordSalesWebhookUrl}
              onChange={(e) => setDiscordSalesWebhookUrl(e.target.value)}
              placeholder="https://discord.com/api/webhooks/..."
              className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-[11px] focus:outline-none focus:border-[#111111]"
            />
          </div>

          <div>
            <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
              STOCK ALERT WEBHOOK URL
            </label>
            <input
              type="url"
              value={discordStockWebhookUrl}
              onChange={(e) => setDiscordStockWebhookUrl(e.target.value)}
              placeholder="https://discord.com/api/webhooks/... (optional)"
              className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-[11px] focus:outline-none focus:border-[#111111]"
            />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-2">
              <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
                #VAULT-DROPS WEBHOOK
              </label>
              <input
                type="url"
                value={discordDropsWebhookUrl}
                onChange={(e) => setDiscordDropsWebhookUrl(e.target.value)}
                placeholder="https://discord.com/api/webhooks/..."
                className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-[11px] focus:outline-none focus:border-[#111111]"
              />
            </div>
            <div>
              <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
                LOW STOCK &le;
              </label>
              <input
                type="number"
                min={0}
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-xs focus:outline-none focus:border-[#111111]"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={testingDiscord}
            onClick={() =>
              void handleTestDiscord(
                discordSalesWebhookUrl ||
                  discordStockWebhookUrl ||
                  discordDropsWebhookUrl
              )
            }
            className="w-full border border-[#111111] bg-white py-2 px-3 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#111111] hover:bg-[#111111] hover:text-white transition-colors cursor-pointer"
          >
            {testingDiscord ? "PINGING DISCORD..." : "TEST DISCORD WEBHOOK"}
          </button>
        </section>
      </div>

      {/* Live Payment Auto-Verify & Auto-Email Diagnostics */}
      <section className="border border-[#111111] bg-[#faf9f6] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-2xl text-[#111111]">
              Payment Auto-Verify &amp; Auto-Email Check
            </h2>
            <p className="text-[11px] text-[#666666] mt-0.5">
              Verify live FamGateway UPI, ATLOS Crypto, Auto Email (SMTP), Discord alerts, or inspect any Order ID / TxID.
            </p>
          </div>
          <button
            type="button"
            disabled={checkingPipeline}
            onClick={() => void handleCheckPipeline()}
            className="bg-[#111111] text-white px-5 py-2.5 text-[9.5px] font-semibold uppercase tracking-[0.18em] hover:bg-[#2a2a2a] disabled:opacity-50 cursor-pointer shrink-0"
          >
            {checkingPipeline
              ? "RUNNING CHECKS..."
              : "CHECK FAMGATEWAY, ATLOS & AUTO-EMAIL"}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-6">
            <label
              htmlFor="pipeline-lookup-query"
              className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5"
            >
              CHECK ANY ORDER ID / FAMGATEWAY ID / ATLOS TXID (OPTIONAL)
            </label>
            <input
              id="pipeline-lookup-query"
              type="text"
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              placeholder="e.g. VM-2026-4018, fg_QG174515, or 0x..."
              className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-xs focus:outline-none focus:border-[#111111]"
            />
          </div>

          <div className="md:col-span-6 pb-1.5">
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={sendSampleEmail}
                onChange={(e) => setSendSampleEmail(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#111111]"
              />
              <span className="text-[11px] text-[#111111]">
                Also send sample Credential Dispatch Auto-Email to{" "}
                <strong className="font-mono">
                  {testEmailTarget || smtpEmail || "configured recipient"}
                </strong>
              </span>
            </label>
          </div>
        </div>

        {pipelineReport && (
          <div className="space-y-4 pt-2 border-t border-[#e5e5e3]">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                {
                  title: "FAMGATEWAY AUTO-VERIFY",
                  ok: pipelineReport.famgateway.ok,
                  detail:
                    pipelineReport.famgateway.message ||
                    pipelineReport.famgateway.error ||
                    "Not tested",
                },
                {
                  title: "ATLOS CRYPTO AUTO-VERIFY",
                  ok: pipelineReport.atlos.ok,
                  detail:
                    pipelineReport.atlos.message ||
                    pipelineReport.atlos.error ||
                    "Not tested",
                },
                {
                  title: "AUTO EMAIL (SMTP)",
                  ok: pipelineReport.smtp.ok,
                  detail: pipelineReport.smtp.ok
                    ? "SMTP login & TLS handshake verified"
                    : pipelineReport.smtp.error || "SMTP not configured",
                },
                {
                  title: "DISCORD SALES WEBHOOK",
                  ok: pipelineReport.discord.ok,
                  detail: pipelineReport.discord.detail,
                },
              ].map((card) => (
                <div
                  key={card.title}
                  className={`border p-3.5 bg-white space-y-1.5 ${
                    card.ok ? "border-[#111111]" : "border-[#932828]/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[8.5px] font-semibold uppercase tracking-[0.16em] text-[#666666]">
                      {card.title}
                    </span>
                    <span
                      className={`text-[8px] font-semibold uppercase tracking-[0.14em] px-1.5 py-0.5 ${
                        card.ok
                          ? "bg-[#111111] text-white"
                          : "bg-[#932828] text-white"
                      }`}
                    >
                      {card.ok ? "WORKING" : "ISSUE"}
                    </span>
                  </div>
                  <p className="font-mono text-[10.5px] text-[#111111] break-words">
                    {card.detail}
                  </p>
                </div>
              ))}
            </div>

            {pipelineReport.sampleEmailResult && (
              <div
                className={`border px-4 py-2.5 font-mono text-[11px] bg-white ${
                  pipelineReport.sampleEmailResult.sent
                    ? "border-[#111111] text-[#111111]"
                    : "border-[#932828] text-[#932828]"
                }`}
              >
                Sample Credential Auto-Email:{" "}
                {pipelineReport.sampleEmailResult.sent
                  ? `SENT to ${pipelineReport.sampleEmailResult.target}`
                  : `FAILED (${pipelineReport.sampleEmailResult.error})`}
              </div>
            )}

            {pipelineReport.orderStats && (
              <div className="bg-white border border-[#e5e5e3] px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-1 font-mono text-[10.5px] text-[#555555]">
                <span>
                  Orders Checked:{" "}
                  <strong className="text-[#111111]">
                    {pipelineReport.orderStats.total}
                  </strong>
                </span>
                <span>
                  Pending:{" "}
                  <strong className="text-[#932828]">
                    {pipelineReport.orderStats.pending}
                  </strong>
                </span>
                <span>
                  Dispatched:{" "}
                  <strong className="text-[#111111]">
                    {pipelineReport.orderStats.dispatched}
                  </strong>
                </span>
                <span>
                  Auto-Email Sent:{" "}
                  <strong className="text-[#111111]">
                    {pipelineReport.orderStats.emailSentCount}
                  </strong>
                </span>
                <span>
                  Auto-Email Failed:{" "}
                  <strong className="text-[#932828]">
                    {pipelineReport.orderStats.emailFailedCount}
                  </strong>
                </span>
              </div>
            )}

            {pipelineReport.lookupResult && (
              <div className="bg-white border border-[#111111] p-4 font-mono text-[11px] space-y-1">
                <p className="font-sans text-[9.5px] font-semibold uppercase tracking-[0.18em] text-[#932828]">
                  LIVE PAYMENT LOOKUP &middot; {pipelineReport.lookupResult.query}
                </p>
                <p>
                  Order ID:{" "}
                  <strong>{pipelineReport.lookupResult.orderId || "Not in DB"}</strong>{" "}
                  &middot; Method:{" "}
                  <strong>{pipelineReport.lookupResult.paymentMethod || "Auto"}</strong>{" "}
                  &middot; DB Status:{" "}
                  <strong>{pipelineReport.lookupResult.dbStatus || "N/A"}</strong>
                </p>
                <p>
                  Gateway Live Status:{" "}
                  <strong>
                    {pipelineReport.lookupResult.gatewayStatus ||
                      pipelineReport.lookupResult.gatewayError ||
                      "N/A"}
                  </strong>
                  {pipelineReport.lookupResult.gatewayRef
                    ? ` · Ref: ${pipelineReport.lookupResult.gatewayRef}`
                    : ""}
                </p>
                <p>
                  Auto Email:{" "}
                  <strong>
                    {pipelineReport.lookupResult.emailSent === true
                      ? "SENT"
                      : pipelineReport.lookupResult.emailSent === false
                        ? `FAILED (${pipelineReport.lookupResult.emailError || "check SMTP"})`
                        : "Not dispatched yet"}
                  </strong>{" "}
                  &middot; Discord Alert:{" "}
                  <strong>
                    {pipelineReport.lookupResult.discordNotified ? "SENT" : "Pending / Not sent"}
                  </strong>
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="bg-[#111111] text-white px-8 py-3.5 text-[10px] font-semibold uppercase tracking-[0.2em] hover:bg-[#2a2a2a] disabled:opacity-50 transition-colors cursor-pointer"
        >
          {saving ? "ENCRYPTING & SAVING..." : "SAVE ALL INTEGRATIONS"}
        </button>
      </div>
    </form>
  );
}
