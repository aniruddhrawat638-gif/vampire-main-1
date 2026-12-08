"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { useStore } from "@/components/StoreProvider";
import { AdminAccountForm } from "@/components/AdminAccountForm";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";

export function AdminEditClientWrapper({
  id,
  portalBasePath,
}: {
  id: string;
  portalBasePath: string;
}) {
  const { allProductsIncludingDrafts, loadAdminData } = useStore();

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const product = allProductsIncludingDrafts.find((p) => p.id === id);

  if (!product) {
    return (
      <div className="min-h-screen flex flex-col bg-white text-[#111111]">
        <Header
          activeNav="ADMIN"
          showAnnouncementBar
          portalBasePath={portalBasePath}
        />
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 md:px-10 py-20 text-center space-y-4">
          <h1 className="font-editorial text-3xl text-[#111111]">
            Archive lot not found
          </h1>
          <Link
            href={portalBasePath}
            className="inline-block bg-[#111111] text-white px-6 py-3 text-[10px] uppercase tracking-[0.18em]"
          >
            RETURN TO ADMIN CONSOLE
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <AdminAccountForm
      mode="edit"
      existingProduct={product}
      portalBasePath={portalBasePath}
    />
  );
}
