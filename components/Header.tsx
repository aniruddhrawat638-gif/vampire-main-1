"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CURRENCY_CONFIG, CurrencyCode } from "@/lib/catalog";
import { useStore } from "@/components/StoreProvider";
import {
  BagIcon,
  CloseIcon,
  MenuIcon,
  SearchIcon,
  UserIcon,
} from "@/components/Icons";

interface HeaderProps {
  activeNav?: "NEW DROPS" | "ALL ARCHIVE" | "GAMING" | "OTT" | "ADMIN" | null;
  onSelectCategory?: (filter: "ALL" | "GAMING" | "OTT" | "NEW DROPS") => void;
  showAnnouncementBar?: boolean;
  announcementText?: string;
  portalBasePath?: string;
  onSignOut?: () => void;
}

export function Header({
  activeNav = null,
  onSelectCategory,
  showAnnouncementBar = false,
  announcementText = "VERIFIED ESCROW TRANSFER · INSTANT CREDENTIAL DISPATCH · 24/7 CONCIERGE",
  portalBasePath,
  onSignOut,
}: HeaderProps) {
  const {
    cartCount,
    currency,
    setCurrency,
    setIsBagOpen,
    setIsSearchOpen,
    setIsAccountOpen,
  } = useStore();
  const [currencyMenuOpen, setCurrencyMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  const handleCatalogNav = (filter: "NEW DROPS" | "GAMING" | "OTT") => {
    setMobileMenuOpen(false);
    if (pathname !== "/") {
      const target =
        filter === "GAMING"
          ? "/?category=GAMING#catalogue"
          : filter === "OTT"
            ? "/?category=OTT#catalogue"
            : "/?filter=new#catalogue";
      router.push(target);
      return;
    }

    if (onSelectCategory) {
      onSelectCategory(filter);
    }
    const el = document.getElementById("catalogue");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  const navLinkBase =
    "text-[10px] font-medium uppercase tracking-[0.18em] transition-colors whitespace-nowrap";

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-sm border-b border-[#ecece9]">
      {showAnnouncementBar && (
        <div className="w-full bg-[#0e0e0e] text-white py-2 px-4 text-center">
          <p className="text-[9px] font-medium uppercase tracking-[0.22em]">
            {announcementText}
          </p>
        </div>
      )}
      <div className="max-w-[1440px] mx-auto px-5 md:px-10 h-16 grid grid-cols-3 items-center">
        {/* Left Navigation (Public storefront links only; Admin Console link only inside authenticated portal) */}
        <nav className="hidden lg:flex items-center gap-5 xl:gap-6" aria-label="Primary">
          <Link
            href="/products"
            className={`${navLinkBase} ${
              pathname === "/products" || activeNav === "ALL ARCHIVE"
                ? "text-[#111111] underline underline-offset-4"
                : "text-[#555555] hover:text-[#111111]"
            }`}
          >
            ALL ARCHIVE
          </Link>
          <button
            type="button"
            onClick={() => handleCatalogNav("NEW DROPS")}
            className={`${navLinkBase} cursor-pointer ${
              activeNav === "NEW DROPS"
                ? "text-[#111111] underline underline-offset-4"
                : "text-[#555555] hover:text-[#111111]"
            }`}
          >
            NEW DROPS
          </button>
          <button
            type="button"
            onClick={() => handleCatalogNav("GAMING")}
            className={`${navLinkBase} cursor-pointer ${
              activeNav === "GAMING"
                ? "text-[#111111] underline underline-offset-4"
                : "text-[#555555] hover:text-[#111111]"
            }`}
          >
            GAMING
          </button>
          <button
            type="button"
            onClick={() => handleCatalogNav("OTT")}
            className={`${navLinkBase} cursor-pointer ${
              activeNav === "OTT"
                ? "text-[#111111] underline underline-offset-4"
                : "text-[#555555] hover:text-[#111111]"
            }`}
          >
            OTT
          </button>
          {portalBasePath && (
            <Link
              href={portalBasePath}
              className={`${navLinkBase} ${
                activeNav === "ADMIN"
                  ? "text-[#111111] underline underline-offset-4"
                  : "text-[#555555] hover:text-[#111111]"
              }`}
            >
              CONSOLE
            </Link>
          )}
        </nav>

        {/* Mobile Menu Trigger */}
        <div className="flex lg:hidden items-center">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="p-1.5 -ml-1.5 text-[#111111] cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <CloseIcon size={18} /> : <MenuIcon size={18} />}
          </button>
        </div>

        {/* Center Wordmark */}
        <div className="flex justify-center">
          <Link
            href="/"
            className="font-editorial text-lg sm:text-[22px] font-medium tracking-[0.22em] text-[#111111] uppercase whitespace-nowrap"
          >
            VAMPIRE MART
          </Link>
        </div>

        {/* Right Utility Icons */}
        <div className="flex items-center justify-end gap-4 sm:gap-5">
          <div className="relative hidden sm:block">
            <button
              type="button"
              onClick={() => setCurrencyMenuOpen((v) => !v)}
              className="text-[10px] font-medium uppercase tracking-[0.16em] text-[#444444] hover:text-[#111111] cursor-pointer py-1"
              aria-label="Select currency"
            >
              {CURRENCY_CONFIG[currency].label}
            </button>
            {currencyMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setCurrencyMenuOpen(false)}
                />
                <div className="absolute right-0 mt-2 w-28 bg-white border border-[#e5e5e3] shadow-sm z-20 py-1">
                  {(Object.keys(CURRENCY_CONFIG) as CurrencyCode[]).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => {
                        setCurrency(code);
                        setCurrencyMenuOpen(false);
                      }}
                      className={`w-full text-left px-3 py-1.5 text-[10px] tracking-[0.16em] uppercase cursor-pointer transition-colors ${
                        currency === code
                          ? "bg-[#111111] text-white"
                          : "text-[#333333] hover:bg-[#f5f4f1]"
                      }`}
                    >
                      {CURRENCY_CONFIG[code].label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          {onSignOut ? (
            <button
              type="button"
              onClick={onSignOut}
              className="text-[10px] font-medium uppercase tracking-[0.16em] text-[#932828] hover:underline underline-offset-4 cursor-pointer"
            >
              SIGN OUT
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setIsSearchOpen(true)}
                className="text-[#111111] hover:opacity-65 transition-opacity cursor-pointer"
                aria-label="Search archive"
              >
                <SearchIcon size={15} />
              </button>

              <button
                type="button"
                onClick={() => setIsAccountOpen(true)}
                className="text-[#111111] hover:opacity-65 transition-opacity cursor-pointer"
                aria-label="Client account"
              >
                <UserIcon size={15} />
              </button>

              <button
                type="button"
                onClick={() => setIsBagOpen(true)}
                className="flex items-center gap-1.5 text-[#111111] hover:opacity-75 transition-opacity cursor-pointer"
                aria-label={`Shopping bag with ${cartCount} items`}
              >
                <BagIcon size={15} />
                <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 bg-[#111111] text-white text-[9px] font-semibold tabular-nums">
                  {cartCount}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-[#ecece9] bg-white px-5 py-5 space-y-4">
          <div className="flex flex-col space-y-3">
            <Link
              href="/products"
              onClick={() => setMobileMenuOpen(false)}
              className="text-left text-[11px] font-medium uppercase tracking-[0.18em] text-[#111111]"
            >
              ALL ARCHIVE
            </Link>
            <button
              type="button"
              onClick={() => handleCatalogNav("NEW DROPS")}
              className="text-left text-[11px] font-medium uppercase tracking-[0.18em] text-[#111111]"
            >
              NEW DROPS
            </button>
            <button
              type="button"
              onClick={() => handleCatalogNav("GAMING")}
              className="text-left text-[11px] font-medium uppercase tracking-[0.18em] text-[#111111]"
            >
              GAMING
            </button>
            <button
              type="button"
              onClick={() => handleCatalogNav("OTT")}
              className="text-left text-[11px] font-medium uppercase tracking-[0.18em] text-[#111111]"
            >
              OTT
            </button>
            {portalBasePath && (
              <Link
                href={portalBasePath}
                onClick={() => setMobileMenuOpen(false)}
                className="text-left text-[11px] font-medium uppercase tracking-[0.18em] text-[#111111]"
              >
                CONSOLE
              </Link>
            )}
          </div>
          <div className="pt-3 border-t border-[#ecece9] flex items-center gap-3">
            <span className="text-[10px] uppercase tracking-[0.16em] text-[#777777]">
              Region:
            </span>
            {(Object.keys(CURRENCY_CONFIG) as CurrencyCode[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setCurrency(code)}
                className={`text-[10px] px-2 py-1 tracking-[0.14em] uppercase ${
                  currency === code
                    ? "bg-[#111111] text-white"
                    : "text-[#444444] border border-[#e5e5e3]"
                }`}
              >
                {code}
              </button>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
