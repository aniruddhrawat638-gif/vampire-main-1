import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { readFile } from "fs/promises";
import path from "path";
import { Binary } from "mongodb";
import { getDatabaseIfAvailable } from "@/lib/mongodb";

interface UploadedAssetDoc {
  id: string;
  filename: string;
  contentType: string;
  data: Binary | Buffer;
  createdAt: string;
}

const EXT_CONTENT_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
};

export async function GET(
  _req: NextRequest,
  ctx: RouteContext<"/api/assets/[id]">
) {
  await connection();
  const { id } = await ctx.params;
  const safeId = id.replace(/[^a-zA-Z0-9._-]/g, "");
  if (!safeId) {
    return NextResponse.json({ error: "Invalid asset id" }, { status: 400 });
  }

  // 1. Try MongoDB uploaded_assets collection first
  const { db } = await getDatabaseIfAvailable();
  if (db) {
    const doc = await db
      .collection<UploadedAssetDoc>("uploaded_assets")
      .findOne({ id: safeId }, { projection: { _id: 0 } });

    if (doc?.data) {
      const rawBytes =
        doc.data instanceof Binary
          ? doc.data.buffer
          : Buffer.isBuffer(doc.data)
            ? doc.data
            : Buffer.from(doc.data as unknown as Uint8Array);

      return new NextResponse(new Uint8Array(rawBytes), {
        status: 200,
        headers: {
          "Content-Type": doc.contentType || "image/png",
          "Cache-Control": "public, max-age=31536000, immutable",
        },
      });
    }
  }

  // 2. Fallback to local disk public/uploads/<safeId>
  try {
    const filePath = path.join(process.cwd(), "public", "uploads", safeId);
    const bytes = await readFile(filePath);
    const ext = path.extname(safeId).toLowerCase();
    const contentType = EXT_CONTENT_TYPES[ext] || "application/octet-stream";

    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "Asset not found." }, { status: 404 });
  }
}
