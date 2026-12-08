import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { Binary } from "mongodb";
import { getAuthenticatedOperator } from "@/lib/admin-auth";
import { getDatabaseIfAvailable } from "@/lib/mongodb";

const ALLOWED_MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/avif": ".avif",
  "image/svg+xml": ".svg",
};

const EXT_TO_MIME: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
};

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export async function POST(req: NextRequest) {
  const auth = await getAuthenticatedOperator();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    let buffer: Buffer;
    let rawName = "asset.png";
    let contentType = "image/png";

    const reqType = req.headers.get("content-type") || "";

    if (reqType.includes("application/json")) {
      const json = (await req.json()) as {
        filename?: string;
        contentType?: string;
        dataBase64?: string;
      };
      if (!json.dataBase64) {
        return NextResponse.json(
          { error: "No image data provided." },
          { status: 400 }
        );
      }
      rawName = json.filename || "asset.png";
      contentType = (json.contentType || "image/png").toLowerCase();
      const base64Clean = json.dataBase64.replace(/^data:[^;]+;base64,/, "");
      buffer = Buffer.from(base64Clean, "base64");
    } else {
      const formData = await req.formData();
      const file = formData.get("file");

      if (
        !file ||
        typeof file === "string" ||
        typeof (file as Blob).arrayBuffer !== "function"
      ) {
        return NextResponse.json(
          { error: "No image file provided." },
          { status: 400 }
        );
      }

      const blob = file as Blob & { name?: string };
      rawName = typeof blob.name === "string" && blob.name ? blob.name : "asset.png";
      contentType = (blob.type || "").toLowerCase();
      buffer = Buffer.from(await blob.arrayBuffer());
    }

    if (buffer.byteLength === 0) {
      return NextResponse.json(
        { error: "Uploaded image file is empty." },
        { status: 400 }
      );
    }

    if (buffer.byteLength > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "Image exceeds 10 MB limit." },
        { status: 400 }
      );
    }

    const originalExt = path.extname(rawName).toLowerCase();
    const ext =
      ALLOWED_MIME_TO_EXT[contentType] ||
      (EXT_TO_MIME[originalExt] ? originalExt : "");

    if (!ext) {
      return NextResponse.json(
        { error: "Unsupported format. Use PNG, JPG, WEBP, GIF, AVIF, or SVG." },
        { status: 400 }
      );
    }

    if (!contentType || !ALLOWED_MIME_TO_EXT[contentType]) {
      contentType = EXT_TO_MIME[ext] || "image/png";
    }

    const safeBase =
      rawName
        .replace(/\.[^.]+$/, "")
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, "-")
        .replace(/(^-|-$)/g, "")
        .slice(0, 40) || "asset";

    const assetId = `${Date.now()}-${safeBase}${ext}`;

    let savedToDb = false;
    const { db } = await getDatabaseIfAvailable();
    if (db) {
      await db.collection("uploaded_assets").insertOne({
        id: assetId,
        filename: rawName,
        contentType,
        data: new Binary(buffer),
        createdAt: new Date().toISOString(),
      });
      savedToDb = true;
    }

    let savedToDisk = false;
    try {
      const uploadsDir = path.join(process.cwd(), "public", "uploads");
      await mkdir(uploadsDir, { recursive: true });
      await writeFile(path.join(uploadsDir, assetId), buffer);
      savedToDisk = true;
    } catch {
      // Ignore read-only filesystem if MongoDB already stored the asset
    }

    if (!savedToDb && !savedToDisk) {
      return NextResponse.json(
        { error: "Unable to save image: neither MongoDB nor disk storage is writable." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { url: `/api/assets/${assetId}`, id: assetId },
      { status: 201 }
    );
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Unknown upload error";
    return NextResponse.json(
      { error: `Failed to save uploaded image: ${detail}` },
      { status: 500 }
    );
  }
}
