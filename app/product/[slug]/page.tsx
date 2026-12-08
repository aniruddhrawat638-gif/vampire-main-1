import React, { Suspense } from "react";
import { INITIAL_PRODUCTS } from "@/lib/catalog";
import { ProductDetailView } from "@/components/ProductDetailView";

export function generateStaticParams() {
  return INITIAL_PRODUCTS.map((p) => ({ slug: p.slug }));
}

async function ProductLoader({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <ProductDetailView slug={slug} />;
}

export default function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <ProductLoader params={params} />
    </Suspense>
  );
}
