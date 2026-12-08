import React, { Suspense } from "react";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { connection } from "next/server";
import {
  getAdminPortalSlug,
  getAuthenticatedOperator,
} from "@/lib/admin-auth";
import { AdminConsoleView } from "@/components/AdminConsoleView";

async function ConsoleLoader() {
  await connection();
  const headerList = await headers();
  const portalBasePath =
    headerList.get("x-vmp-portal-base") || `/${getAdminPortalSlug()}`;

  const auth = await getAuthenticatedOperator();
  if (!auth) {
    redirect(`${portalBasePath}/login`);
  }

  return (
    <AdminConsoleView
      portalBasePath={portalBasePath}
      operatorEmail={auth.operator.email}
    />
  );
}

export default function OperatorConsolePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <ConsoleLoader />
    </Suspense>
  );
}
