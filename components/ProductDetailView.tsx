"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import gsap from "gsap";
import { Draggable } from "gsap/Draggable";
import { formatPrice } from "@/lib/catalog";
import { useStore } from "@/components/StoreProvider";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { Overlays } from "@/components/Overlays";

export function ProductDetailView({ slug }: { slug: string }) {
  const {
    products,
    cart,
    currency,
    addToCart,
    setIsBagOpen,
    setInfoModalKey,
    stockNotice,
    usdToInrRate,
  } = useStore();

  const product = useMemo(
    () => products.find((p) => p.slug === slug) ?? products[0],
    [products, slug]
  );

  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const galleryViewportRef = useRef<HTMLDivElement | null>(null);
  const galleryTrackRef = useRef<HTMLDivElement | null>(null);
  const detailsRef = useRef<HTMLDivElement | null>(null);
  const draggableRef = useRef<Draggable | null>(null);

  const galleryImages = useMemo(() => {
    if (!product) return [];
    return product.gallery && product.gallery.length > 0
      ? product.gallery
      : [product.image, "/images/hero-vault.jpg", "/images/vault-box.jpg"];
  }, [product]);

  const goToImage = useCallback(
    (index: number) => {
      const viewport = galleryViewportRef.current;
      const track = galleryTrackRef.current;
      if (!viewport || !track) return;
      const clamped = Math.max(0, Math.min(index, galleryImages.length - 1));
      setActiveImageIndex(clamped);
      gsap.to(track, {
        x: -clamped * viewport.clientWidth,
        duration: 0.52,
        ease: "power3.out",
        overwrite: "auto",
      });
    },
    [galleryImages.length]
  );

  // GSAP subtle entrance for right column specs
  useEffect(() => {
    if (!detailsRef.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        detailsRef.current,
        { y: 18, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.65, ease: "power3.out" }
      );
    }, detailsRef);
    return () => ctx.revert();
  }, [slug]);

  // GSAP Draggable horizontal swipe on main product gallery
  useEffect(() => {
    gsap.registerPlugin(Draggable);

    const viewport = galleryViewportRef.current;
    const track = galleryTrackRef.current;
    if (!viewport || !track || galleryImages.length <= 1) return;

    const setup = () => {
      const slideW = viewport.clientWidth;
      const minX = -slideW * (galleryImages.length - 1);

      gsap.set(track, { x: -activeImageIndex * slideW });

      if (draggableRef.current) {
        draggableRef.current.kill();
        draggableRef.current = null;
      }

      const [drag] = Draggable.create(track, {
        type: "x",
        bounds: { minX, maxX: 0 },
        edgeResistance: 0.65,
        minimumMovement: 8,
        allowNativeTouchScrolling: true,
        cursor: "grab",
        activeCursor: "grabbing",
        onDragStart() {
          gsap.killTweensOf(track);
        },
        onDragEnd() {
          const deltaX = this.x - this.startX;
          let targetIdx = slideW > 0 ? Math.round(-this.x / slideW) : 0;
          if (Math.abs(deltaX) > 40 && slideW > 0) {
            targetIdx =
              deltaX < 0
                ? Math.ceil(-this.x / slideW)
                : Math.floor(-this.x / slideW);
          }
          const clamped = Math.max(0, Math.min(targetIdx, galleryImages.length - 1));
          setActiveImageIndex(clamped);
          gsap.to(track, {
            x: -clamped * slideW,
            duration: 0.5,
            ease: "power3.out",
          });
        },
      });

      draggableRef.current = drag;
    };

    const raf = window.requestAnimationFrame(setup);
    window.addEventListener("resize", setup);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", setup);
      if (draggableRef.current) {
        draggableRef.current.kill();
        draggableRef.current = null;
      }
    };
  }, [galleryImages.length, activeImageIndex]);

  if (!product) return null;

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#111111]">
      <Header activeNav={product.category} showAnnouncementBar />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 md:px-10 pt-7 pb-20">
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-2 text-[9.5px] uppercase tracking-[0.18em] text-[#888888] mb-7"
        >
          <Link href="/products" className="hover:text-[#111111] transition-colors">
            ARCHIVE
          </Link>
          <span>/</span>
          <Link
            href={`/products?category=${product.category}`}
            className="hover:text-[#111111] transition-colors"
          >
            {product.category}
          </Link>
          <span>/</span>
          <span className="text-[#111111] font-semibold">{product.title}</span>
        </nav>

        {/* Main 2-Column Product Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 xl:gap-14 items-start">
          {/* Left: Thumbnail Strip + GSAP Swipeable Main Frame */}
          <div className="lg:col-span-7 flex flex-col-reverse sm:flex-row gap-4">
            {/* Vertical Thumbnails */}
            <div className="flex sm:flex-col gap-3 sm:w-[82px] shrink-0">
              {galleryImages.map((imgSrc, idx) => {
                const isSelected = activeImageIndex === idx;
                return (
                  <button
                    key={`${imgSrc}-${idx}`}
                    type="button"
                    onClick={() => goToImage(idx)}
                    aria-label={`View gallery image ${idx + 1}`}
                    className={`relative w-20 sm:w-full aspect-[3/3.6] bg-[#ededeb] overflow-hidden cursor-pointer transition-all ${
                      isSelected
                        ? "border border-[#111111] opacity-100"
                        : "border border-[#e5e5e3] opacity-70 hover:opacity-100"
                    }`}
                  >
                    <Image
                      src={imgSrc}
                      alt={`${product.title} view ${idx + 1}`}
                      fill
                      sizes="90px"
                      className="object-cover"
                    />
                  </button>
                );
              })}
            </div>

            {/* Main GSAP Swipeable Gallery Frame */}
            <div
              ref={galleryViewportRef}
              className="flex-1 aspect-[4/4.35] bg-[#ededeb] border border-[#e5e5e3] overflow-hidden relative select-none"
            >
              <div
                ref={galleryTrackRef}
                className="flex h-full w-full will-change-transform"
              >
                {galleryImages.map((imgSrc, idx) => (
                  <div
                    key={`slide-${imgSrc}-${idx}`}
                    className="relative w-full h-full shrink-0"
                  >
                    <Image
                      src={imgSrc}
                      alt={`${product.title} showcase ${idx + 1}`}
                      fill
                      priority={idx === 0}
                      draggable={false}
                      sizes="(max-width: 1024px) 100vw, 55vw"
                      className="object-cover pointer-events-none"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Editorial Details & Acquisition Controls */}
          <div ref={detailsRef} className="lg:col-span-5">
            {/* Top SKU + Stock + Badge Row */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#777777]">
                  {product.sku}
                </span>
                <span
                  className={`font-mono text-[9.5px] uppercase tracking-[0.14em] ${
                    product.stock <= 0 ? "text-[#932828] font-semibold" : "text-[#666666]"
                  }`}
                >
                  {product.stock <= 0 ? "OUT OF STOCK" : `${product.stock} IN VAULT`}
                </span>
              </div>
              {product.stock <= 0 ? (
                <span className="px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.16em] bg-[#932828] text-white">
                  OUT OF STOCK
                </span>
              ) : product.badge ? (
                <span
                  className={`px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.16em] ${
                    product.badge === "1 OF 1 ARCHIVE"
                      ? "bg-[#932828] text-white"
                      : "bg-[#111111] text-white"
                  }`}
                >
                  {product.badge}
                </span>
              ) : null}
            </div>

            {/* Editorial Title */}
            <h1 className="font-editorial text-[36px] sm:text-[42px] font-normal text-[#111111] leading-[1.08] mt-3">
              {product.title}
            </h1>

            {/* Monospace Price */}
            <p className="font-mono text-[18px] text-[#111111] mt-2 tracking-tight">
              {formatPrice(product.priceUsd, currency, true, usdToInrRate)}
            </p>

            {/* Long Description */}
            <p className="text-[12px] text-[#666666] leading-[1.7] mt-4">
              {product.longDesc}
            </p>

            {/* Hairline Divider */}
            <div className="border-t border-[#e5e5e3] my-6" />

            {/* 2x2 Boxed Metadata Grid */}
            <div className="grid grid-cols-2 border border-[#e5e5e3] bg-white">
              {product.metaGrid.slice(0, 4).map((cell, idx) => {
                const borderClasses = [
                  idx % 2 === 0 ? "border-r border-[#e5e5e3]" : "",
                  idx < 2 ? "border-b border-[#e5e5e3]" : "",
                ]
                  .filter(Boolean)
                  .join(" ");
                return (
                  <div key={cell.label} className={`p-3.5 sm:p-4 ${borderClasses}`}>
                    <span className="block text-[9px] uppercase tracking-[0.18em] text-[#888888]">
                      {cell.label}
                    </span>
                    <span className="block text-[12px] font-semibold text-[#111111] mt-1">
                      {cell.value}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Primary & Secondary Action Buttons */}
            {(() => {
              const inBagQty =
                cart.find((c) => c.productId === product.id)?.quantity ?? 0;
              const isOut = product.stock <= 0;
              const isAtMax = product.stock > 0 && inBagQty >= product.stock;
              return (
                <div className="mt-6 space-y-2.5">
                  <button
                    type="button"
                    disabled={isOut}
                    onClick={() => {
                      const res = addToCart(product.id, 1);
                      if (res.ok) {
                        setIsBagOpen(true);
                      }
                    }}
                    className={`w-full py-3.5 px-6 text-[10px] font-semibold uppercase tracking-[0.2em] transition-colors ${
                      isOut
                        ? "bg-[#932828] text-white cursor-not-allowed"
                        : isAtMax
                          ? "bg-[#444444] text-white hover:bg-[#111111] cursor-pointer"
                          : "bg-[#0e0e0e] text-white hover:bg-[#2a2a2a] cursor-pointer"
                    }`}
                  >
                    {isOut
                      ? "OUT OF STOCK — CURRENTLY UNAVAILABLE"
                      : isAtMax
                        ? `OUT OF STOCK (${product.stock} IN BAG)`
                        : `${product.ctaLabel} — ${formatPrice(product.priceUsd, currency, false, usdToInrRate)}`}
                  </button>

                  {stockNotice && (
                    <p className="text-[11px] text-[#932828] bg-[#fdf8f8] border border-[#932828]/40 px-3 py-2">
                      {stockNotice}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={() => setInfoModalKey("escrow")}
                    className="w-full bg-white text-[#111111] border border-[#111111] py-3.5 px-6 text-[10px] font-semibold uppercase tracking-[0.2em] hover:bg-[#f5f4f1] transition-colors cursor-pointer"
                  >
                    INSPECT ESCROW TERMS
                  </button>
                </div>
              );
            })()}

            {/* Inventory Highlights & Credential Transfer */}
            <div className="mt-7 border-t border-[#e5e5e3] divide-y divide-[#e5e5e3]">
              <div className="py-5">
                <h2 className="text-[9.5px] font-semibold uppercase tracking-[0.18em] text-[#111111]">
                  INVENTORY HIGHLIGHTS
                </h2>
                <p className="text-[11.5px] text-[#666666] leading-[1.65] mt-2">
                  {product.highlights}
                </p>
              </div>
              <div className="py-5">
                <h2 className="text-[9.5px] font-semibold uppercase tracking-[0.18em] text-[#111111]">
                  CREDENTIAL TRANSFER
                </h2>
                <p className="text-[11.5px] text-[#666666] leading-[1.65] mt-2">
                  {product.transferNote}
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      <Footer />
      <Overlays />
    </div>
  );
}
