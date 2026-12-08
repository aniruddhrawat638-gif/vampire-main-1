"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import gsap from "gsap";
import { Draggable } from "gsap/Draggable";
import { formatPrice } from "@/lib/catalog";
import { useStore } from "@/components/StoreProvider";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Overlays } from "@/components/Overlays";
import { ArrowLeftIcon, ArrowRightIcon } from "@/components/Icons";

type FilterTab = "ALL" | "GAMING" | "OTT" | "NEW DROPS";

export function StorefrontHome({
  initialCategory = "ALL",
}: {
  initialCategory?: FilterTab;
}) {
  const {
    products,
    homeBanner,
    currency,
    addToCart,
    setIsBagOpen,
    usdToInrRate,
  } = useStore();

  const router = useRouter();
  const searchParams = useSearchParams();
  const paramCategory = searchParams.get("category");
  const paramFilter = searchParams.get("filter");
  const derivedInitialFilter: FilterTab =
    paramCategory === "GAMING" || paramCategory === "OTT"
      ? paramCategory
      : paramFilter === "new"
      ? "NEW DROPS"
      : initialCategory;

  const [activeFilter, setActiveFilter] = useState<FilterTab>(derivedInitialFilter);
  const [activeSlide, setActiveSlide] = useState(0);
  const [maxSlide, setMaxSlide] = useState(0);

  const heroRef = useRef<HTMLElement | null>(null);
  const heroBgRef = useRef<HTMLDivElement | null>(null);
  const heroTextRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggableRef = useRef<Draggable | null>(null);
  const isDraggingRef = useRef(false);

  // Curated best products only
  const visibleProducts = useMemo(() => {
    if (activeFilter === "GAMING") {
      return products.filter((p) => p.category === "GAMING");
    }
    if (activeFilter === "OTT") {
      return products.filter((p) => p.category === "OTT");
    }
    if (activeFilter === "NEW DROPS") {
      return products.filter((p) => p.isNewDrop);
    }
    return products.filter((p) => p.featured);
  }, [products, activeFilter]);

  const scrollToCatalogue = (filter: FilterTab) => {
    setActiveFilter(filter);
    setActiveSlide(0);
    const el = document.getElementById("catalogue");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  // Hero GSAP editorial entrance
  useEffect(() => {
    const ctx = gsap.context(() => {
      if (heroBgRef.current) {
        gsap.fromTo(
          heroBgRef.current,
          { scale: 1.07 },
          { scale: 1, duration: 1.4, ease: "power3.out" }
        );
      }
      if (heroTextRef.current) {
        gsap.fromTo(
          heroTextRef.current.children,
          { y: 28, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.9,
            stagger: 0.12,
            ease: "power3.out",
          }
        );
      }
    }, heroRef);

    return () => ctx.revert();
  }, []);

  // Helper to compute step width (card + gap) and max scrollable bounds
  const getMetrics = useCallback(() => {
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!viewport || !track) {
      return { step: 0, minX: 0, maxIndex: 0 };
    }
    const firstCard = track.firstElementChild as HTMLElement | null;
    const cardWidth = firstCard ? firstCard.offsetWidth : viewport.clientWidth;
    const style = window.getComputedStyle(track);
    const gap = parseFloat(style.columnGap || style.gap || "24") || 24;
    const step = cardWidth + gap;
    const maxScroll = Math.max(0, track.scrollWidth - viewport.clientWidth);
    const maxIndex = step > 0 ? Math.ceil(maxScroll / step) : 0;
    return { step, minX: -maxScroll, maxIndex };
  }, []);

  const swipeToSlide = useCallback(
    (index: number) => {
      const track = trackRef.current;
      if (!track) return;
      const { step, minX, maxIndex } = getMetrics();
      const clamped = Math.max(0, Math.min(index, maxIndex));
      const targetX = Math.max(minX, -clamped * step);
      setActiveSlide(clamped);
      gsap.to(track, {
        x: targetX,
        duration: 0.6,
        ease: "power3.out",
        overwrite: "auto",
      });
    },
    [getMetrics]
  );

  // Initialize GSAP Draggable swipe + filter swipe-in animation
  useEffect(() => {
    gsap.registerPlugin(Draggable);

    const track = trackRef.current;
    const viewport = viewportRef.current;
    if (!track || !viewport) return;

    // Reset track position and run GSAP horizontal swipe-in stagger on filter change
    gsap.set(track, { x: 0 });
    const cards = Array.from(track.children);
    const animCtx = gsap.context(() => {
      if (cards.length > 0) {
        gsap.fromTo(
          cards,
          { x: 44, opacity: 0 },
          {
            x: 0,
            opacity: 1,
            duration: 0.55,
            stagger: 0.06,
            ease: "power3.out",
            clearProps: "opacity",
          }
        );
      }
    }, track);

    const setupDraggable = () => {
      const { step, minX, maxIndex } = getMetrics();
      setMaxSlide(maxIndex);
      setActiveSlide((prev) => Math.min(prev, maxIndex));

      if (draggableRef.current) {
        draggableRef.current.kill();
        draggableRef.current = null;
      }

      if (minX >= 0) {
        gsap.set(track, { x: 0 });
        return;
      }

      const [instance] = Draggable.create(track, {
        type: "x",
        bounds: { minX, maxX: 0 },
        edgeResistance: 0.65,
        minimumMovement: 8,
        allowNativeTouchScrolling: true,
        cursor: "grab",
        activeCursor: "grabbing",
        onDragStart() {
          isDraggingRef.current = true;
          gsap.killTweensOf(track);
        },
        onDragEnd() {
          const currentX = this.x;
          const deltaX = currentX - this.startX;
          let targetIndex = step > 0 ? Math.round(-currentX / step) : 0;

          // Bias snap toward swipe direction for snappy feel
          if (Math.abs(deltaX) > 35 && step > 0) {
            targetIndex =
              deltaX < 0
                ? Math.ceil(-currentX / step)
                : Math.floor(-currentX / step);
          }

          const clamped = Math.max(0, Math.min(targetIndex, maxIndex));
          const snapX = Math.max(minX, -clamped * step);
          setActiveSlide(clamped);

          gsap.to(track, {
            x: snapX,
            duration: 0.55,
            ease: "power3.out",
          });

          window.setTimeout(() => {
            isDraggingRef.current = false;
          }, 60);
        },
      });

      draggableRef.current = instance;
    };

    const rafId = window.requestAnimationFrame(setupDraggable);
    const onResize = () => setupDraggable();
    window.addEventListener("resize", onResize);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      animCtx.revert();
      if (draggableRef.current) {
        draggableRef.current.kill();
        draggableRef.current = null;
      }
    };
  }, [visibleProducts, getMetrics]);

  const handleCardOpen = (product: (typeof visibleProducts)[number]) => {
    if (isDraggingRef.current) return;
    router.push(`/product/${product.slug}`);
  };

  const progressPercent =
    maxSlide > 0 ? Math.min(100, ((activeSlide + 1) / (maxSlide + 1)) * 100) : 100;

  const handleHeroCta = () => {
    const target = (homeBanner.heroCtaLink || "#catalogue").trim();
    if (target === "#catalogue") {
      scrollToCatalogue("NEW DROPS");
      return;
    }
    if (target.startsWith("#")) {
      const el = document.getElementById(target.slice(1));
      if (el) el.scrollIntoView({ behavior: "smooth" });
      return;
    }
    if (target.startsWith("http://") || target.startsWith("https://")) {
      window.open(target, "_blank", "noopener,noreferrer");
      return;
    }
    router.push(target);
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#111111]">
      <Header
        activeNav={activeFilter === "ALL" ? null : activeFilter}
        onSelectCategory={(filter) => scrollToCatalogue(filter)}
        showAnnouncementBar={homeBanner.announcementEnabled}
        announcementText={homeBanner.announcementText}
      />

      <main className="flex-1">
        {/* Hero Section */}
        <section
          ref={heroRef}
          className="relative w-full h-[480px] sm:h-[540px] lg:h-[600px] bg-[#0c0c0c] overflow-hidden"
        >
          <div ref={heroBgRef} className="absolute inset-0">
            <Image
              src={homeBanner.heroImage || "/images/hero-vault.jpg"}
              alt={homeBanner.heroTitle || "The Vault"}
              fill
              priority
              sizes="100vw"
              className="object-cover object-center opacity-95"
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/15" />

          <div
            ref={heroTextRef}
            className="relative z-10 h-full max-w-[1440px] mx-auto px-6 md:px-10 flex flex-col justify-end pb-12 md:pb-16"
          >
            {homeBanner.heroEyebrow && (
              <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-white/80 mb-2">
                {homeBanner.heroEyebrow}
              </p>
            )}
            <h1 className="font-editorial text-[44px] sm:text-[54px] md:text-[60px] font-normal text-white leading-[1.02] tracking-[-0.01em]">
              {homeBanner.heroTitle || "The Vault"}
            </h1>
            <div className="mt-5">
              <button
                type="button"
                onClick={handleHeroCta}
                className="bg-white text-[#111111] px-7 py-3.5 text-[10px] font-semibold uppercase tracking-[0.2em] hover:bg-[#ecece9] transition-colors cursor-pointer"
              >
                {homeBanner.heroCtaText || "EXPLORE NEW DROPS"}
              </button>
            </div>
          </div>
        </section>

        {/* Two-Column Editorial Divisions */}
        <section className="max-w-[1440px] mx-auto px-6 md:px-10 pt-10 md:pt-14 pb-10 md:pb-14">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8">
            {/* Division 01: Gaming Archives */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => scrollToCatalogue("GAMING")}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  scrollToCatalogue("GAMING");
                }
              }}
              className="relative aspect-[4/4.65] bg-[#141414] overflow-hidden group cursor-pointer text-left"
            >
              <Image
                src={
                  homeBanner.gamingDivisionImage ||
                  "/images/division-gaming.jpg"
                }
                alt="Division 01 — Gaming Archives"
                fill
                sizes="(max-width: 768px) 100vw, 50vw"
                className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-7 sm:p-9">
                <p className="text-[9px] font-medium uppercase tracking-[0.22em] text-white/75">
                  DIVISION 01 &middot; COMPETITIVE
                </p>
                <h2 className="font-editorial text-[32px] sm:text-[38px] font-normal text-white leading-tight mt-2">
                  Gaming Archives
                </h2>
                <p className="text-[11px] sm:text-xs text-white/80 mt-2 max-w-md leading-relaxed">
                  Valorant Radiant, CS2 Legacy Medals &amp; High-ELO Steam Vaults
                </p>
                <span className="mt-4 inline-block text-[10px] font-semibold uppercase tracking-[0.2em] text-white underline underline-offset-8 group-hover:opacity-80">
                  SHOP GAMING
                </span>
              </div>
            </div>

            {/* Division 02: OTT & Cinema */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => scrollToCatalogue("OTT")}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  scrollToCatalogue("OTT");
                }
              }}
              className="relative aspect-[4/4.65] bg-[#140707] overflow-hidden group cursor-pointer text-left"
            >
              <Image
                src={homeBanner.ottDivisionImage || "/images/division-ott.jpg"}
                alt="Division 02 — OTT and Cinema"
                fill
                sizes="(max-width: 768px) 100vw, 50vw"
                className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-7 sm:p-9">
                <p className="text-[9px] font-medium uppercase tracking-[0.22em] text-white/75">
                  DIVISION 02 &middot; STREAMING
                </p>
                <h2 className="font-editorial text-[32px] sm:text-[38px] font-normal text-white leading-tight mt-2">
                  OTT <span className="italic">&amp;</span> Cinema
                </h2>
                <p className="text-[11px] sm:text-xs text-white/80 mt-2 max-w-md leading-relaxed">
                  Private 4K UHD Annual Suites, Lossless Audio &amp; Studio Passes
                </p>
                <span className="mt-4 inline-block text-[10px] font-semibold uppercase tracking-[0.2em] text-white underline underline-offset-8 group-hover:opacity-80">
                  SHOP OTT
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Curated Best Releases / GSAP Swipeable Catalogue */}
        <section
          id="catalogue"
          className="max-w-[1440px] mx-auto px-6 md:px-10 pt-4 pb-20 scroll-mt-20"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6">
            <div>
              <p className="text-[9px] font-medium uppercase tracking-[0.22em] text-[#888888]">
                CURATED BEST RELEASES
              </p>
              <h2 className="font-editorial text-[34px] sm:text-[38px] font-normal text-[#111111] leading-none mt-1.5">
                Catalogue
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-6">
              {(["ALL", "GAMING", "OTT"] as const).map((tab) => {
                const isActive = activeFilter === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      setActiveFilter(tab);
                      setActiveSlide(0);
                    }}
                    className={`text-[10px] uppercase tracking-[0.18em] transition-colors cursor-pointer ${
                      isActive
                        ? "text-[#111111] font-semibold underline underline-offset-8"
                        : "text-[#7a7a7a] hover:text-[#111111]"
                    }`}
                  >
                    {tab}
                  </button>
                );
              })}

              <Link
                href="/products"
                className="text-[10px] uppercase tracking-[0.18em] text-[#111111] font-medium underline underline-offset-8 hover:opacity-70 transition-opacity"
              >
                VIEW ALL ({products.length})
              </Link>

              {maxSlide > 0 && (
                <div className="flex items-center gap-2 pl-2 border-l border-[#e5e5e3]">
                  <button
                    type="button"
                    onClick={() => swipeToSlide(activeSlide - 1)}
                    disabled={activeSlide === 0}
                    aria-label="Swipe previous release"
                    className="w-7 h-7 border border-[#dcdcd8] flex items-center justify-center text-[#111111] hover:border-[#111111] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <ArrowLeftIcon size={12} />
                  </button>
                  <button
                    type="button"
                    onClick={() => swipeToSlide(activeSlide + 1)}
                    disabled={activeSlide >= maxSlide}
                    aria-label="Swipe next release"
                    className="w-7 h-7 border border-[#dcdcd8] flex items-center justify-center text-[#111111] hover:border-[#111111] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <ArrowRightIcon size={12} />
                  </button>
                </div>
              )}
            </div>
          </div>

          {activeFilter === "NEW DROPS" && (
            <div className="mb-5 flex items-center justify-between border-b border-[#ecece9] pb-3">
              <span className="text-[10px] uppercase tracking-[0.18em] text-[#555555]">
                FILTERED BY: NEW DROPS ({visibleProducts.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  setActiveFilter("ALL");
                  setActiveSlide(0);
                }}
                className="text-[10px] uppercase tracking-[0.18em] text-[#111111] underline underline-offset-4 cursor-pointer"
              >
                RESET FILTER
              </button>
            </div>
          )}

          {/* GSAP Draggable Horizontal Swipe Track */}
          <div ref={viewportRef} className="overflow-hidden select-none">
            <div ref={trackRef} className="flex gap-6 will-change-transform">
              {visibleProducts.map((product) => (
                <article
                  key={product.id}
                  className="shrink-0 w-[82%] sm:w-[calc((100%-24px)/2)] lg:w-[calc((100%-72px)/4)] border border-[#e6e6e3] bg-white group flex flex-col"
                >
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => handleCardOpen(product)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleCardOpen(product);
                      }
                    }}
                    className="relative aspect-[3/4] bg-[#f5f4f1] overflow-hidden cursor-pointer"
                  >
                    <Image
                      src={product.image}
                      alt={product.title}
                      fill
                      draggable={false}
                      sizes="(max-width: 640px) 82vw, (max-width: 1024px) 48vw, 24vw"
                      className={`object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03] pointer-events-none ${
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
                            ? "bg-[#111111] text-white"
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
                        e.stopPropagation();
                        if (isDraggingRef.current) return;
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
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCardOpen(product)}
                    className="p-4 border-t border-[#ecece9] text-left flex-1 flex flex-col justify-between cursor-pointer hover:bg-[#faf9f6] transition-colors"
                  >
                    <div className="w-full">
                      <div className="flex items-baseline justify-between gap-3">
                        <h3 className="text-[12px] font-semibold text-[#111111] leading-snug">
                          {product.title}
                        </h3>
                        <span className="text-[12px] font-medium text-[#111111] tabular-nums shrink-0">
                          {formatPrice(product.priceUsd, currency, false, usdToInrRate)}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#787878] mt-1.5 leading-relaxed">
                        {product.shortDesc}
                      </p>
                    </div>
                  </button>
                </article>
              ))}
            </div>
          </div>

          {/* Subtle Swipe Progress Indicator */}
          {maxSlide > 0 && (
            <div className="mt-6 flex items-center justify-between gap-4">
              <div className="flex-1 h-[1px] bg-[#e6e6e3] relative overflow-hidden">
                <div
                  className="h-full bg-[#111111] transition-all duration-300 ease-out"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <span className="text-[9px] uppercase tracking-[0.2em] text-[#888888] shrink-0">
                SWIPE TO EXPLORE &middot; {activeSlide + 1}/{maxSlide + 1}
              </span>
            </div>
          )}
        </section>
      </main>

      <Footer onSelectArchiveItem={(category) => scrollToCatalogue(category)} />
      <Overlays />
    </div>
  );
}
