"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { EyeIcon, EyeOffIcon } from "@/components/Icons";

export function OperatorLoginView({
  portalBasePath,
  totpRequired = false,
}: {
  portalBasePath: string;
  totpRequired?: boolean;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [totpCode, setTotpCode] = useState("");
  const [trustTerminal, setTrustTerminal] = useState(false);
  const [showResetHint, setShowResetHint] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          totpCode,
          trustTerminal,
        }),
      });

      const data = (await res.json()) as {
        authenticated?: boolean;
        error?: string;
      };

      if (!res.ok || !data.authenticated) {
        setErrorMessage(
          data.error || "Invalid operator credentials or verification failed."
        );
        return;
      }

      router.replace(portalBasePath);
      router.refresh();
    } catch {
      setErrorMessage("Invalid operator credentials or verification failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f6f5f2] text-[#111111]">

      {/* Minimal Centered Brand Header */}
      <header className="w-full bg-white border-b border-[#ecece9] h-16 flex items-center justify-center">
        <span className="font-editorial text-[21px] font-medium tracking-[0.24em] text-[#111111] uppercase">
          VAMPIRE MART
        </span>
      </header>

      {/* Centered Operator Sign-In Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-[430px] bg-white border border-[#e5e5e3] p-8 sm:p-10">
          <div className="text-center">
            <p className="text-[9px] font-semibold uppercase tracking-[0.22em] text-[#932828]">
              ADMINISTRATION PORTAL
            </p>
            <h1 className="font-editorial text-[34px] font-normal text-[#111111] leading-tight mt-2">
              Operator Sign In
            </h1>
            <p className="text-[11px] text-[#777777] leading-relaxed mt-2 max-w-[300px] mx-auto">
              Authenticate to manage inventory, encrypted credentials, and
              escrow orders.
            </p>
          </div>

          <div className="border-t border-[#ecece9] my-6" />

          {errorMessage && (
            <div
              role="alert"
              className="mb-5 border border-[#932828]/50 bg-[#fdf8f8] px-3.5 py-2.5 text-[11px] text-[#932828] text-center"
            >
              {errorMessage}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div>
              <label
                htmlFor="op-email"
                className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#555555] mb-1.5"
              >
                OPERATOR EMAIL
              </label>
              <input
                id="op-email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@vampiremart.io"
                className="w-full border border-[#dcdcd8] bg-white px-3.5 py-2.5 text-xs text-[#111111] placeholder:text-[#999999] focus:outline-none focus:border-[#111111]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="op-password"
                  className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#555555]"
                >
                  VAULT PASSWORD
                </label>
                <button
                  type="button"
                  onClick={() => setShowResetHint((v) => !v)}
                  className="text-[9px] uppercase tracking-[0.16em] text-[#666666] hover:text-[#111111] underline underline-offset-4 cursor-pointer"
                >
                  RESET KEY
                </button>
              </div>
              <div className="relative flex items-center border border-[#dcdcd8] bg-white focus-within:border-[#111111]">
                <input
                  id="op-password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full px-3.5 py-2.5 text-xs text-[#111111] placeholder:text-[#999999] bg-transparent focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="px-3 text-[#666666] hover:text-[#111111] cursor-pointer"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOffIcon size={15} />
                  ) : (
                    <EyeIcon size={15} />
                  )}
                </button>
              </div>
              {showResetHint && (
                <p className="mt-1.5 text-[10px] text-[#777777] leading-relaxed">
                  Default fresh-repo login is <code className="font-mono">admin@vampiremart.io</code>{" "}
                  unless overridden via <code className="font-mono">ADMIN_INITIAL_EMAIL</code>{" "}
                  / <code className="font-mono">ADMIN_INITIAL_PASSWORD</code>, or rotated inside{" "}
                  Operator &amp; Security.
                </p>
              )}
            </div>

            {totpRequired && (
              <div>
                <label
                  htmlFor="op-totp"
                  className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#555555] mb-1.5"
                >
                  2FA AUTHENTICATOR CODE
                </label>
                <input
                  id="op-totp"
                  type="text"
                  required
                  inputMode="numeric"
                  maxLength={7}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="000 000"
                  className="w-full border border-[#dcdcd8] bg-white px-3.5 py-2.5 font-mono text-xs text-[#111111] placeholder:text-[#999999] focus:outline-none focus:border-[#111111]"
                />
              </div>
            )}

            <label className="flex items-center gap-2.5 cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={trustTerminal}
                onChange={(e) => setTrustTerminal(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#111111]"
              />
              <span className="text-[11px] text-[#555555]">
                Trust this terminal for 12 hours
              </span>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-[#0e0e0e] text-white py-3.5 text-[10px] font-semibold uppercase tracking-[0.22em] hover:bg-[#2a2a2a] disabled:opacity-50 transition-colors cursor-pointer mt-2"
            >
              {submitting ? "VERIFYING..." : "ENTER ADMIN CONSOLE"}
            </button>
          </form>
        </div>
      </main>

      <footer className="w-full bg-white border-t border-[#ecece9] py-4 px-4 text-center">
        <p className="text-[10px] text-[#7a7a7a]">
          &copy; 2026 Vampire Mart Digital Archive House &middot; Hardware-Key
          Protected Session
        </p>
      </footer>
    </div>
  );
}
