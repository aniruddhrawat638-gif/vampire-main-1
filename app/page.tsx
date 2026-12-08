import React, { Suspense } from "react";
import { StorefrontHome } from "@/components/StorefrontHome";

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <StorefrontHome />
    </Suspense>
  );
}
