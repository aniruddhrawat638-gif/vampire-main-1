"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import gsap from "gsap";
import { CustodyType, formatPrice, RegionType } from "@/lib/catalog";
import { useStore } from "@/components/StoreProvider";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Overlays } from "@/components/Overlays";
import { SearchIcon } from "@/components/Icons";

type CategoryTab = "ALL" | "GAMING" | "OTT";
type SortOption = "featured" | "price-asc" | "price-desc" | "newest";

export function AllProductsView() {
  const { products, currency, usdToInrRate, addToCart, setIsBagOpen } = useStore();
  const searchParams = useSearchParams();

  const initialCat = searchParams.get("category");
  const [categoryTab, setCategoryTab] = useState<CategoryTab>(
    initialCat === "GAMING" || initialCat === "OTT" ? initialCat : "ALL"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [regionFilter, setRegionFilter] = useState<"ALL" | RegionType>("ALL");
  const [custodyFilter, setCustodyFilter] = useState<"ALL" | CustodyType>("ALL");
  const [sortBy, setSortBy] = useState<SortOption>("featured");

  const gridRef = useRef<HTMLDivElement | null>(null);

  const counts = useMemo(() => {
    const gaming = products.filter((p) => p.category === "GAMING").length;
    const ott = products.filter((p) => p.category === "OTT").length;
    return { all: products.length, gaming, ott };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = products.filter((p) => {
      if (categoryTab !== "ALL" && p.category !== categoryTab) return false;
      if (regionFilter !== "ALL" && p.region !== regionFilter) return false;
      if (custodyFilter !== "ALL" && p.custody !== custodyFilter) return false;
      if (q) {
        const matches =
          p.title.toLowerCase().includes(q) ||
          p.shortDesc.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });

    if (sortBy === "price-asc") {
      return [...list].sort((a, b) => a.priceUsd - b.priceUsd);
    }
    if (sortBy === "price-desc") {
      return [...list].sort((a, b) => b.priceUsd - a.priceUsd);
    }
    if (sortBy === "newest") {
      return [...list].sort((a, b) => Number(Boolean(b.isNewDrop)) - Number(Boolean(a.isNewDrop)));
    }
    return [...list].sort((a, b) => Number(b.featured) - Number(a.featured));
  }, [products, categoryTab, regionFilter, custodyFilter, searchQuery, sortBy]);

  const resetFilters = () => {
    setCategoryTab("ALL");
    setSearchQuery("");
    setRegionFilter("ALL");
    setCustodyFilter("ALL");
    setSortBy("featured");
  };

  // GSAP subtle stagger reveal when filtered results change
  useEffect(() => {
    if (!gridRef.current) return;
    const cards = Array.from(gridRef.current.children);
    if (cards.length === 0) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        cards,
        { y: 18, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.48,
          stagger: 0.045,
          ease: "power3.out",
          clearProps: "opacity,transform",
        }
      );
    }, gridRef);

    return () => ctx.revert();
  }, [filteredProducts]);

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#111111]">
      <Header activeNav="ALL ARCHIVE" showAnnouncementBar />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 md:px-10 pt-10 pb-20">
        {/* Page Title & Count */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8">
          <div>
            <p className="text-[9px] font-medium uppercase tracking-[0.22em] text-[#888888]">
              THE COMPLETE ARCHIVE
            </p>
            <h1 className="font-editorial text-[38px] sm:text-[46px] font-normal text-[#111111] leading-none mt-2">
              All Digital Accounts
            </h1>
          </div>

          <p className="font-mono text-[11px] text-[#777777] tracking-tight">
            Showing {filteredProducts.length} of {products.length} Accounts
          </p>
        </div>

        {/* Boxed Filter & Search Bar Panel */}
        <section
          aria-label="Filter Archive"
          className="border border-[#e5e5e3] bg-[#faf9f6] p-5 sm:p-6 mb-10"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pb-5 border-b border-[#ecece9]">
            {/* Search Input */}
            <div className="md:col-span-5">
              <label
                htmlFor="archive-search"
                className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-2"
              >
                SEARCH ARCHIVE
              </label>
              <div className="relative flex items-center bg-white border border-[#dcdcd8] focus-within:border-[#111111]">
                <SearchIcon size={14} className="ml-3 text-[#888888] shrink-0" />
                <input
                  id="archive-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Valorant, CS2, 4K OTT, #MN-0042..."
                  className="w-full px-3 py-2.5 text-xs text-[#111111] placeholder:text-[#999999] bg-transparent focus:outline-none"
                />
              </div>
            </div>

            {/* Region Dropdown */}
            <div className="md:col-span-3">
              <label
                htmlFor="archive-region"
                className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-2"
              >
                REGION
              </label>
              <select
                id="archive-region"
                value={regionFilter}
                onChange={(e) =>
                  setRegionFilter(e.target.value as "ALL" | RegionType)
                }
                className="w-full bg-white border border-[#dcdcd8] px-3 py-2.5 text-xs text-[#111111] focus:outline-none focus:border-[#111111]"
              >
                <option value="ALL">All Regions</option>
                <option value="Europe (EUW)">Europe (EUW)</option>
                <option value="North America (NA)">North America (NA)</option>
                <option value="Global">Global</option>
              </select>
            </div>

            {/* Custody Dropdown */}
            <div className="md:col-span-2">
              <label
                htmlFor="archive-custody"
                className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-2"
              >
                CUSTODY
              </label>
              <select
                id="archive-custody"
                value={custodyFilter}
                onChange={(e) =>
                  setCustodyFilter(e.target.value as "ALL" | CustodyType)
                }
                className="w-full bg-white border border-[#dcdcd8] px-3 py-2.5 text-xs text-[#111111] focus:outline-none focus:border-[#111111]"
              >
                <option value="ALL">All Types</option>
                <option value="Original (OGE)">Original (OGE)</option>
                <option value="Full Ownership">Full Ownership</option>
                <option value="12M Warranty">12M Warranty</option>
                <option value="Global Key">Global Key</option>
              </select>
            </div>

            {/* Sort By Dropdown */}
            <div className="md:col-span-2">
              <label
                htmlFor="archive-sort"
                className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-[#666666] mb-2"
              >
                SORT BY
              </label>
              <select
                id="archive-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="w-full bg-white border border-[#dcdcd8] px-3 py-2.5 text-xs text-[#111111] focus:outline-none focus:border-[#111111]"
              >
                <option value="featured">Featured Drops</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="newest">Newest Releases</option>
              </select>
            </div>
          </div>

          {/* Bottom Tabs & Reset Row */}
          <div className="pt-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-6">
              <button
                type="button"
                onClick={() => setCategoryTab("ALL")}
                className={`text-[10px] uppercase tracking-[0.18em] cursor-pointer transition-colors ${
                  categoryTab === "ALL"
                    ? "text-[#111111] font-semibold underline underline-offset-8"
                    : "text-[#777777] hover:text-[#111111]"
                }`}
              >
                ALL ({counts.all})
              </button>
              <button
                type="button"
                onClick={() => setCategoryTab("GAMING")}
                className={`text-[10px] uppercase tracking-[0.18em] cursor-pointer transition-colors ${
                  categoryTab === "GAMING"
                    ? "text-[#111111] font-semibold underline underline-offset-8"
                    : "text-[#777777] hover:text-[#111111]"
                }`}
              >
                GAMING ({counts.gaming})
              </button>
              <button
                type="button"
                onClick={() => setCategoryTab("OTT")}
                className={`text-[10px] uppercase tracking-[0.18em] cursor-pointer transition-colors ${
                  categoryTab === "OTT"
                    ? "text-[#111111] font-semibold underline underline-offset-8"
                    : "text-[#777777] hover:text-[#111111]"
                }`}
              >
                OTT &amp; STREAMING ({counts.ott})
              </button>
            </div>

            <button
              type="button"
              onClick={resetFilters}
              className="text-[9.5px] uppercase tracking-[0.18em] text-[#555555] hover:text-[#111111] underline underline-offset-4 cursor-pointer"
            >
              RESET FILTERS
            </button>
          </div>
        </section>

        {/* 4-Column Complete Archive Grid */}
        {filteredProducts.length === 0 ? (
          <div className="border border-[#e5e5e3] py-20 text-center space-y-3">
            <p className="font-editorial text-2xl text-[#111111]">
              No matching archive accounts
            </p>
            <p className="text-xs text-[#777777]">
              Adjust your region, custody, or search criteria to explore available releases.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-2 inline-block bg-[#111111] text-white px-6 py-2.5 text-[10px] uppercase tracking-[0.18em] cursor-pointer"
            >
              RESET FILTERS
            </button>
          </div>
        ) : (
          <div
            ref={gridRef}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6"
          >
            {filteredProducts.map((product) => (
              <article
                key={product.id}
                className="border border-[#e5e5e3] bg-white group flex flex-col"
              >
                <Link
                  href={`/product/${product.slug}`}
                  className="relative aspect-[3/3.9] bg-[#ededeb] overflow-hidden block"
                >
                  <Image
                    src={product.image}
                    alt={product.title}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                    className={`object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03] ${
                      product.stock <= 0 ? "opacity-55 grayscale-[40%]" : ""
                    }`}
                  />

                  {product.stock <= 0 ? (
                    <span className="absolute top-3 left-3 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.16em] bg-[#932828] text-white">
                      OUT OF STOCK
                    </span>
                  ) : product.badge ? (
                    <span
                      className={`absolute top-3 left-3 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.16em] ${
                        product.badge === "1 OF 1 ARCHIVE"
                          ? "bg-[#932828] text-white"
                          : "bg-white text-[#111111]"
                      }`}
                    >
                      {product.badge}
                    </span>
                  ) : null}

                  <button
                    type="button"
                    disabled={product.stock <= 0}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      addToCart(product.id, 1);
                      setIsBagOpen(true);
                    }}
                    className={`absolute bottom-3 right-3 px-3 py-1.5 text-[9px] font-semibold uppercase tracking-[0.18em] transition-all duration-200 ${
                      product.stock <= 0
                        ? "bg-[#932828] text-white opacity-100 cursor-not-allowed"
                        : "bg-white/95 text-[#111111] border border-[#111111]/15 opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 hover:bg-[#111111] hover:text-white cursor-pointer"
                    }`}
                  >
                    {product.stock <= 0 ? "OUT OF STOCK" : "+ ADD TO BAG"}
                  </button>
                </Link>

                <Link
                  href={`/product/${product.slug}`}
                  className="p-4 border-t border-[#ecece9] flex-1 flex flex-col justify-between hover:bg-[#faf9f6] transition-colors"
                >
                  <div className="w-full">
                    <div className="flex items-baseline justify-between gap-3">
                      <h2 className="text-[12px] font-semibold text-[#111111] leading-snug">
                        {product.title}
                      </h2>
                      <span className="font-mono text-[11.5px] font-medium text-[#111111] tabular-nums shrink-0">
                        {formatPrice(product.priceUsd, currency, false, usdToInrRate)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#787878] mt-1.5 leading-relaxed">
                      {product.shortDesc}
                    </p>
                  </div>
                </Link>
              </article>
            ))}
          </div>
        )}
      </main>

      <Footer />
      <Overlays />
    </div>
  );
}
