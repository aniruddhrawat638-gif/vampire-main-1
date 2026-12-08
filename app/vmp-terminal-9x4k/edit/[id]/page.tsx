import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { connection } from "next/server";
import {
  getAdminPortalSlug,
  getAuthenticatedOperator,
} from "@/lib/admin-auth";
import { AdminEditClientWrapper } from "@/components/AdminEditClientWrapper";

async function EditListingLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const headerList = await headers();
  const portalBasePath =
    headerList.get("x-vmp-portal-base") || `/${getAdminPortalSlug()}`;

  const auth = await getAuthenticatedOperator();
  if (!auth) {
    redirect(`${portalBasePath}/login`);
  }

  const { id } = await params;
  return <AdminEditClientWrapper id={id} portalBasePath={portalBasePath} />;
}

export default function EditListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <EditListingLoader params={params} />
    </Suspense>
  );
}
