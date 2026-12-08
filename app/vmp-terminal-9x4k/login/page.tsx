import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { connection } from "next/server";
import {
  ensureOperatorSeed,
  getAdminPortalSlug,
  getAuthenticatedOperator,
} from "@/lib/admin-auth";
import { getDatabaseIfAvailable } from "@/lib/mongodb";
import { OperatorLoginView } from "@/components/OperatorLoginView";

async function LoginLoader() {
  await connection();
  const headerList = await headers();
  const portalBasePath =
    headerList.get("x-vmp-portal-base") || `/${getAdminPortalSlug()}`;

  const auth = await getAuthenticatedOperator();
  if (auth) {
    redirect(portalBasePath);
  }

  const { db } = await getDatabaseIfAvailable();
  const op = await ensureOperatorSeed(db);

  return (
    <OperatorLoginView
      portalBasePath={portalBasePath}
      totpRequired={Boolean(op.totpEnabled)}
    />
  );
}

export default function OperatorLoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#f6f5f2]" />}>
      <LoginLoader />
    </Suspense>
  );
}
