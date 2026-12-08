import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import {
  ADMIN_SESSION_COOKIE,
  ensureOperatorSeed,
  saveOperatorUpdate,
  signSessionToken,
  verifyPassword,
} from "@/lib/admin-auth";
import { decryptSecretString } from "@/lib/crypto";
import { getDatabaseIfAvailable } from "@/lib/mongodb";
import { verifyTotpCode } from "@/lib/totp";

const COMMON_LOGIN_ERROR = "Invalid operator credentials or verification failed.";

export async function GET() {
  await connection();
  return NextResponse.json({ ok: true });
}

export async function POST(req: NextRequest) {
  const { db } = await getDatabaseIfAvailable();

  let body: {
    email?: string;
    password?: string;
    totpCode?: string;
    trustTerminal?: boolean;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: COMMON_LOGIN_ERROR }, { status: 401 });
  }

  const email = (body.email || "").trim().toLowerCase();
  const password = body.password || "";
  const totpCode = (body.totpCode || "").trim();
  const trustTerminal = Boolean(body.trustTerminal);

  const op = await ensureOperatorSeed(db);

  // Check brute-force lock
  if (op.lockedUntil && new Date(op.lockedUntil).getTime() > Date.now()) {
    return NextResponse.json({ error: COMMON_LOGIN_ERROR }, { status: 401 });
  }

  // 1. Verify operator email + scrypt password hash in constant time
  const emailMatches = email.length > 0 && email === op.email.toLowerCase();
  const passwordMatches =
    password.length > 0 &&
    verifyPassword(password, op.passwordSalt, op.passwordHash);

  // 3. Verify TOTP 2FA if enabled
  let totpMatches = true;
  if (op.totpEnabled && op.totpSecretEncrypted) {
    try {
      const secret = decryptSecretString(op.totpSecretEncrypted);
      totpMatches = verifyTotpCode(secret, totpCode);
    } catch {
      totpMatches = false;
    }
  }

  if (!emailMatches || !passwordMatches || !totpMatches) {
    const nextAttempts = (op.failedAttempts || 0) + 1;
    const lockUntil =
      nextAttempts >= 5
        ? new Date(Date.now() + 10 * 60 * 1000).toISOString()
        : null;

    await saveOperatorUpdate({
      db,
      updates: {
        failedAttempts: nextAttempts,
        lockedUntil: lockUntil,
      },
    });

    return NextResponse.json({ error: COMMON_LOGIN_ERROR }, { status: 401 });
  }

  await saveOperatorUpdate({
    db,
    updates: {
      failedAttempts: 0,
      lockedUntil: null,
    },
  });

  const ttlSeconds = trustTerminal ? 12 * 60 * 60 : 2 * 60 * 60;
  const nowSec = Math.floor(Date.now() / 1000);
  const token = signSessionToken({
    sub: "primary",
    email: op.email,
    ver: op.tokenVersion,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  });

  const isHttps =
    req.nextUrl.protocol === "https:" ||
    req.headers.get("x-forwarded-proto") === "https";

  const res = NextResponse.json({ authenticated: true });
  res.cookies.set(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    maxAge: ttlSeconds,
  });

  return res;
}
