import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { connection } from "next/server";
import {
  getAdminPortalSlug,
  getAuthenticatedOperator,
} from "@/lib/admin-auth";
import { AdminAccountForm } from "@/components/AdminAccountForm";

async function NewListingLoader() {
  await connection();
  const headerList = await headers();
  const portalBasePath =
    headerList.get("x-vmp-portal-base") || `/${getAdminPortalSlug()}`;

  const auth = await getAuthenticatedOperator();
  if (!auth) {
    redirect(`${portalBasePath}/login`);
  }

  return <AdminAccountForm mode="create" portalBasePath={portalBasePath} />;
}

export default function NewListingPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <NewListingLoader />
    </Suspense>
  );
}
