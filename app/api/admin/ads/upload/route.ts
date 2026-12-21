import { NextResponse } from "next/server";
import { isAuthenticatedAdmin } from "@/lib/auth";
import { isSupabaseStorageConfigured, uploadAdBanner } from "@/lib/supabase";

const ALLOWED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);
const MAX_BANNER_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(req: Request) {
  if (!(await isAuthenticatedAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSupabaseStorageConfigured()) {
    return NextResponse.json(
      {
        error:
          "Supabase Storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY or paste an external image URL instead.",
      },
      { status: 503 },
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const variantRaw = formData.get("variant");
    const variant = variantRaw === "mobile" ? "mobile" : "desktop";

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please select an image file to upload." },
        { status: 400 },
      );
    }

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: "Banner must be a PNG, JPG, WebP, or GIF image." },
        { status: 400 },
      );
    }

    if (file.size > MAX_BANNER_BYTES) {
      return NextResponse.json(
        { error: "Banner image must be smaller than 5 MB." },
        { status: 400 },
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const uploaded = await uploadAdBanner({
      variant,
      buffer,
      contentType: file.type,
    });

    return NextResponse.json(uploaded, { status: 201 });
  } catch (err) {
    console.error("POST /api/admin/ads/upload error:", err);
    const message =
      err instanceof Error ? err.message : "Failed to upload banner image.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
