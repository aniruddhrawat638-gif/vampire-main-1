import { NextRequest, NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  getAdminPortalSlug,
  INTERNAL_ADMIN_ROUTE,
  verifySessionTokenFormat,
} from "@/lib/admin-auth";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const portalSlug = getAdminPortalSlug();
  const portalPrefix = `/${portalSlug}`;

  // 1. Block legacy /admin and direct internal route hits with 404
  if (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === INTERNAL_ADMIN_ROUTE ||
    pathname.startsWith(`${INTERNAL_ADMIN_ROUTE}/`)
  ) {
    return NextResponse.rewrite(new URL("/_not-found", request.url), {
      status: 404,
    });
  }

  // 2. Handle requests to the secret Admin Portal path
  if (pathname === portalPrefix || pathname.startsWith(`${portalPrefix}/`)) {
    const subPath = pathname.slice(portalPrefix.length); // "", "/login", "/new", "/edit/vm-001"
    const isLoginRoute = subPath === "/login" || subPath === "/login/";
    const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value || "";
    const validSession = verifySessionTokenFormat(token);

    if (!isLoginRoute && !validSession) {
      const loginUrl = new URL(`${portalPrefix}/login`, request.url);
      return NextResponse.redirect(loginUrl);
    }

    if (isLoginRoute && validSession) {
      const dashboardUrl = new URL(portalPrefix, request.url);
      return NextResponse.redirect(dashboardUrl);
    }

    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-vmp-portal-base", portalPrefix);

    const rewriteTarget = `${INTERNAL_ADMIN_ROUTE}${subPath}`;
    return NextResponse.rewrite(new URL(rewriteTarget, request.url), {
      request: {
        headers: requestHeaders,
      },
    });
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|images|uploads).*)"],
};
