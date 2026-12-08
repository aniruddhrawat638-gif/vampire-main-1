import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  getAdminPortalSlug,
  getAuthenticatedOperator,
  hashPassword,
  saveOperatorUpdate,
  signSessionToken,
  verifyPassword,
} from "@/lib/admin-auth";
import { encryptSecretString } from "@/lib/crypto";
import { writeRuntimeConfig } from "@/lib/runtime-config";
import { buildTotpUri, generateTotpSecret, verifyTotpCode } from "@/lib/totp";

export async function GET() {
  await connection();
  const auth = await getAuthenticatedOperator();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json({
    email: auth.operator.email,
    totpEnabled: auth.operator.totpEnabled,
    portalSlug: getAdminPortalSlug(),
  });
}

export async function PUT(req: NextRequest) {
  const auth = await getAuthenticatedOperator();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { operator, db } = auth;

  let body: {
    action?:
      | "update-credentials"
      | "generate-totp"
      | "enable-totp"
      | "disable-totp"
      | "update-portal-slug";
    currentPassword?: string;
    newEmail?: string;
    newPassword?: string;
    totpSecret?: string;
    totpCode?: string;
    portalSlug?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (body.action === "update-credentials") {
    if (
      !body.currentPassword ||
      !verifyPassword(
        body.currentPassword,
        operator.passwordSalt,
        operator.passwordHash
      )
    ) {
      return NextResponse.json(
        { error: "Current vault password is incorrect." },
        { status: 403 }
      );
    }

    const nextEmail = (body.newEmail || operator.email).trim().toLowerCase();
    if (!nextEmail || !nextEmail.includes("@")) {
      return NextResponse.json(
        { error: "Provide a valid operator email address." },
        { status: 400 }
      );
    }

    let nextSalt = operator.passwordSalt;
    let nextHash = operator.passwordHash;
    if (body.newPassword && body.newPassword.length > 0) {
      if (body.newPassword.length < 8) {
        return NextResponse.json(
          { error: "New vault password must be at least 8 characters." },
          { status: 400 }
        );
      }
      const hashed = hashPassword(body.newPassword);
      nextSalt = hashed.salt;
      nextHash = hashed.hash;
    }

    const nextVersion = operator.tokenVersion + 1;
    await saveOperatorUpdate({
      db,
      updates: {
        email: nextEmail,
        passwordSalt: nextSalt,
        passwordHash: nextHash,
        tokenVersion: nextVersion,
      },
    });

    const nowSec = Math.floor(Date.now() / 1000);
    const ttl = 12 * 60 * 60;
    const token = signSessionToken({
      sub: "primary",
      email: nextEmail,
      ver: nextVersion,
      iat: nowSec,
      exp: nowSec + ttl,
    });

    const isHttps =
      req.nextUrl.protocol === "https:" ||
      req.headers.get("x-forwarded-proto") === "https";

    const res = NextResponse.json({
      saved: true,
      email: nextEmail,
      message: "Operator email and password updated cleanly.",
    });
    res.cookies.set(ADMIN_SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: ttl,
    });
    return res;
  }

  if (body.action === "generate-totp") {
    const secret = generateTotpSecret();
    const uri = buildTotpUri({ secret, email: operator.email });
    return NextResponse.json({ secret, uri });
  }

  if (body.action === "enable-totp") {
    const secret = (body.totpSecret || "").trim();
    const code = (body.totpCode || "").trim();
    if (!secret || !verifyTotpCode(secret, code)) {
      return NextResponse.json(
        { error: "Invalid 6-digit authenticator code for this secret." },
        { status: 400 }
      );
    }
    await saveOperatorUpdate({
      db,
      updates: {
        totpEnabled: true,
        totpSecretEncrypted: encryptSecretString(secret),
      },
      totpSecretPlain: secret,
    });
    return NextResponse.json({ saved: true, totpEnabled: true });
  }

  if (body.action === "disable-totp") {
    if (
      !body.currentPassword ||
      !verifyPassword(
        body.currentPassword,
        operator.passwordSalt,
        operator.passwordHash
      )
    ) {
      return NextResponse.json(
        { error: "Current vault password is required to disable 2FA." },
        { status: 403 }
      );
    }
    await saveOperatorUpdate({
      db,
      updates: {
        totpEnabled: false,
        totpSecretEncrypted: null,
      },
      totpSecretPlain: null,
    });
    return NextResponse.json({ saved: true, totpEnabled: false });
  }

  if (body.action === "update-portal-slug") {
    const cleaned = (body.portalSlug || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/(^-|-$)/g, "");

    if (
      !cleaned ||
      cleaned.length < 6 ||
      ["admin", "products", "product", "api", "_not-found"].includes(cleaned)
    ) {
      return NextResponse.json(
        {
          error:
            "Portal slug must be at least 6 characters and cannot be a reserved path (e.g. admin, products, api).",
        },
        { status: 400 }
      );
    }

    const result = writeRuntimeConfig((prev) => ({
      ...prev,
      adminPortalSlug: cleaned,
    }));

    if (!result.saved) {
      return NextResponse.json(
        {
          error:
            "Filesystem is read-only; set ADMIN_PORTAL_SLUG in your hosting environment variables.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      saved: true,
      portalSlug: cleaned,
      nextUrl: `/${cleaned}`,
    });
  }

  return NextResponse.json({ error: "Unknown security action." }, { status: 400 });
}
