import React, { Suspense } from "react";
import { AllProductsView } from "@/components/AllProductsView";

export default function ProductsPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <AllProductsView />
    </Suspense>
  );
}
