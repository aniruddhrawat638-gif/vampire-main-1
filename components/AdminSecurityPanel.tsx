"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { EyeIcon, EyeOffIcon } from "@/components/Icons";

export function AdminSecurityPanel() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);

  const [totpEnabled, setTotpEnabled] = useState(false);
  const [totpSecret, setTotpSecret] = useState("");
  const [totpUri, setTotpUri] = useState("");
  const [totpVerifyCode, setTotpVerifyCode] = useState("");
  const [disablePassword, setDisablePassword] = useState("");
  const [portalSlug, setPortalSlug] = useState("");

  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const res = await fetch("/api/auth/security", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          email?: string;
          totpEnabled?: boolean;
          portalSlug?: string;
        };
        if (!active) return;
        setEmail(data.email || "");
        setNewEmail(data.email || "");
        setTotpEnabled(Boolean(data.totpEnabled));
        setPortalSlug(data.portalSlug || "");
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

  const handleUpdateCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword && newPassword !== confirmPassword) {
      setBanner({ type: "error", text: "New passwords do not match." });
      return;
    }

    setSaving(true);
    setBanner(null);

    try {
      const res = await fetch("/api/auth/security", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update-credentials",
          currentPassword,
          newEmail,
          newPassword,
        }),
      });
      const data = (await res.json()) as {
        saved?: boolean;
        email?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.saved) {
        setBanner({
          type: "error",
          text: data.error || "Unable to update operator credentials.",
        });
        return;
      }

      setEmail(data.email || newEmail);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setBanner({
        type: "success",
        text: data.message || "Operator email & password updated.",
      });
    } catch {
      setBanner({ type: "error", text: "Network error updating credentials." });
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateTotp = async () => {
    setSaving(true);
    setBanner(null);
    try {
      const res = await fetch("/api/auth/security", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "generate-totp" }),
      });
      const data = (await res.json()) as { secret?: string; uri?: string };
      if (data.secret && data.uri) {
        setTotpSecret(data.secret);
        setTotpUri(data.uri);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleEnableTotp = async () => {
    setSaving(true);
    setBanner(null);
    try {
      const res = await fetch("/api/auth/security", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "enable-totp",
          totpSecret,
          totpCode: totpVerifyCode,
        }),
      });
      const data = (await res.json()) as { saved?: boolean; error?: string };
      if (!res.ok || !data.saved) {
        setBanner({
          type: "error",
          text: data.error || "Failed to enable 2FA.",
        });
        return;
      }
      setTotpEnabled(true);
      setTotpSecret("");
      setTotpUri("");
      setTotpVerifyCode("");
      setBanner({
        type: "success",
        text: "2FA Authenticator protection enabled for operator login.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDisableTotp = async () => {
    setSaving(true);
    setBanner(null);
    try {
      const res = await fetch("/api/auth/security", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "disable-totp",
          currentPassword: disablePassword,
        }),
      });
      const data = (await res.json()) as { saved?: boolean; error?: string };
      if (!res.ok || !data.saved) {
        setBanner({
          type: "error",
          text: data.error || "Failed to disable 2FA.",
        });
        return;
      }
      setTotpEnabled(false);
      setDisablePassword("");
      setBanner({ type: "success", text: "2FA Authenticator disabled." });
    } finally {
      setSaving(false);
    }
  };

  const handleSavePortalSlug = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    try {
      const res = await fetch("/api/auth/security", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update-portal-slug",
          portalSlug,
        }),
      });
      const data = (await res.json()) as {
        saved?: boolean;
        portalSlug?: string;
        nextUrl?: string;
        error?: string;
      };
      if (!res.ok || !data.saved) {
        setBanner({
          type: "error",
          text: data.error || "Failed to update secret portal path.",
        });
        return;
      }
      if (data.portalSlug) setPortalSlug(data.portalSlug);
      setBanner({
        type: "success",
        text: `Secret Admin URL updated to ${data.nextUrl}. Redirecting...`,
      });
      if (data.nextUrl) {
        const target = `${data.nextUrl}?tab=security`;
        window.setTimeout(() => {
          router.push(target);
        }, 900);
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="pt-8 text-xs text-[#666666]">
        Loading operator security configuration...
      </div>
    );
  }

  return (
    <div className="pt-8 space-y-8">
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Operator Email & Password Rotation */}
        <form
          onSubmit={(e) => void handleUpdateCredentials(e)}
          className="border border-[#e5e5e3] bg-[#faf9f6] p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-2xl text-[#111111]">
              Operator Credentials
            </h2>
            <button
              type="button"
              onClick={() => setShowPasswords((v) => !v)}
              className="text-[#666666] hover:text-[#111111] cursor-pointer"
              aria-label="Toggle password visibility"
            >
              {showPasswords ? <EyeOffIcon size={15} /> : <EyeIcon size={15} />}
            </button>
          </div>

          <p className="text-[11px] text-[#777777]">
            Current operator: <span className="font-mono text-[#111111]">{email}</span>
          </p>

          <div>
            <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
              NEW OPERATOR EMAIL
            </label>
            <input
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="w-full border border-[#dcdcd8] bg-white px-3 py-2 text-xs focus:outline-none focus:border-[#111111]"
            />
          </div>

          <div>
            <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
              CURRENT VAULT PASSWORD (REQUIRED)
            </label>
            <input
              type={showPasswords ? "text" : "password"}
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-xs focus:outline-none focus:border-[#111111]"
            />
          </div>

          <div>
            <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
              NEW VAULT PASSWORD (OPTIONAL)
            </label>
            <input
              type={showPasswords ? "text" : "password"}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min 8 chars — leave blank to keep"
              className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-xs focus:outline-none focus:border-[#111111]"
            />
          </div>

          <div>
            <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
              CONFIRM NEW PASSWORD
            </label>
            <input
              type={showPasswords ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-xs focus:outline-none focus:border-[#111111]"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full bg-[#111111] text-white py-3 text-[10px] font-semibold uppercase tracking-[0.18em] hover:bg-[#2a2a2a] cursor-pointer"
          >
            {saving ? "UPDATING..." : "UPDATE EMAIL & PASSWORD"}
          </button>
        </form>

        {/* 2. 2FA TOTP Authenticator */}
        <section className="border border-[#e5e5e3] bg-[#faf9f6] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-2xl text-[#111111]">
              2FA Authenticator
            </h2>
            <span
              className={`text-[8.5px] uppercase tracking-[0.16em] px-2 py-1 border ${
                totpEnabled
                  ? "border-[#111111] bg-[#111111] text-white"
                  : "border-[#dcdcd8] bg-white text-[#666666]"
              }`}
            >
              {totpEnabled ? "ENABLED" : "DISABLED"}
            </span>
          </div>

          {totpEnabled ? (
            <div className="space-y-4">
              <p className="text-[11px] text-[#555555] leading-relaxed">
                A 6-digit TOTP authenticator code is required on every operator
                sign-in.
              </p>
              <div>
                <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
                  CURRENT PASSWORD TO DISABLE 2FA
                </label>
                <input
                  type="password"
                  value={disablePassword}
                  onChange={(e) => setDisablePassword(e.target.value)}
                  className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-xs focus:outline-none focus:border-[#111111]"
                />
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleDisableTotp()}
                className="w-full border border-[#932828] bg-white text-[#932828] py-2.5 text-[10px] font-semibold uppercase tracking-[0.18em] hover:bg-[#932828] hover:text-white transition-colors cursor-pointer"
              >
                DISABLE 2FA
              </button>
            </div>
          ) : totpSecret ? (
            <div className="space-y-3">
              <p className="text-[11px] text-[#555555]">
                Add this secret key to Google Authenticator, Authy, or 1Password:
              </p>
              <div className="border border-[#dcdcd8] bg-white p-3 font-mono text-[11px] break-all text-[#111111]">
                {totpSecret}
              </div>
              <p className="font-mono text-[9.5px] text-[#777777] break-all">
                {totpUri}
              </p>
              <div>
                <label className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-1.5">
                  ENTER 6-DIGIT CODE TO ACTIVATE
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={totpVerifyCode}
                  onChange={(e) => setTotpVerifyCode(e.target.value)}
                  placeholder="123456"
                  className="w-full border border-[#dcdcd8] bg-white px-3 py-2 font-mono text-xs focus:outline-none focus:border-[#111111]"
                />
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleEnableTotp()}
                className="w-full bg-[#111111] text-white py-3 text-[10px] font-semibold uppercase tracking-[0.18em] cursor-pointer"
              >
                VERIFY &amp; ENABLE 2FA
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-[11px] text-[#555555] leading-relaxed">
                Protect operator sign-in with RFC 6238 time-based one-time
                passwords.
              </p>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleGenerateTotp()}
                className="w-full border border-[#111111] bg-white py-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#111111] hover:bg-[#111111] hover:text-white transition-colors cursor-pointer"
              >
                SETUP 2FA AUTHENTICATOR
              </button>
            </div>
          )}
        </section>
      </div>

      {/* 3. Secret Admin Portal URL Slug */}
      <form
        onSubmit={(e) => void handleSavePortalSlug(e)}
        className="border border-[#e5e5e3] bg-[#faf9f6] p-6 flex flex-col md:flex-row md:items-end justify-between gap-4"
      >
        <div className="flex-1">
          <h2 className="font-editorial text-2xl text-[#111111]">
            Secret Admin Portal Path
          </h2>
          <p className="text-[11px] text-[#777777] mt-1">
            Customize the hidden URL path for the Operator Console (<code className="font-mono">/admin</code> always returns 404).
          </p>
          <div className="mt-3 flex items-center border border-[#dcdcd8] bg-white focus-within:border-[#111111] max-w-md">
            <span className="px-3 py-2 font-mono text-xs text-[#888888] border-r border-[#ecece9]">
              /
            </span>
            <input
              type="text"
              required
              value={portalSlug}
              onChange={(e) => setPortalSlug(e.target.value)}
              placeholder="vampire-ops-portal"
              className="w-full px-3 py-2 font-mono text-xs text-[#111111] bg-transparent focus:outline-none"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="bg-[#111111] text-white px-6 py-3 text-[10px] font-semibold uppercase tracking-[0.18em] hover:bg-[#2a2a2a] cursor-pointer shrink-0"
        >
          UPDATE PORTAL URL
        </button>
      </form>
    </div>
  );
}
