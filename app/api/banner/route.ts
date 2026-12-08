import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { getAuthenticatedOperator } from "@/lib/admin-auth";
import {
  DEFAULT_HOME_BANNER,
  HomeBanner,
  loadHomeBanner,
  saveHomeBanner,
} from "@/lib/banner";
import { getDatabaseIfAvailable } from "@/lib/mongodb";

export async function GET() {
  await connection();
  const { db } = await getDatabaseIfAvailable();
  const banner = await loadHomeBanner(db);
  return NextResponse.json({ banner });
}

export async function PUT(req: NextRequest) {
  const auth = await getAuthenticatedOperator();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: Partial<HomeBanner> & { reset?: boolean };
  try {
    body = (await req.json()) as Partial<HomeBanner> & { reset?: boolean };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const saved = await saveHomeBanner(
    auth.db,
    body.reset ? DEFAULT_HOME_BANNER : body
  );

  return NextResponse.json({ saved: true, banner: saved });
}
