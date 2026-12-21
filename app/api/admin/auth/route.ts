import { NextResponse } from "next/server";
import { isDatabaseConfigured } from "@/db";
import { getAdSenseClientId } from "@/lib/ads";
import {
  ADMIN_COOKIE_NAME,
  isAdminPasswordConfigured,
  isAuthenticatedAdmin,
  signAdminToken,
  verifyAdminPassword,
} from "@/lib/auth";
import { isSupabaseStorageConfigured } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function GET() {
  const authenticated = await isAuthenticatedAdmin();
  return NextResponse.json(
    {
      authenticated,
      adminConfigured: isAdminPasswordConfigured(),
      dbConfigured: isDatabaseConfigured(),
      storageConfigured: isSupabaseStorageConfigured(),
      adsenseConfigured: Boolean(getAdSenseClientId()),
      adsenseHomeSlotConfigured: Boolean(
        process.env.NEXT_PUBLIC_ADSENSE_SLOT_HOME_FOOTER?.trim(),
      ),
      adsenseShareSlotConfigured: Boolean(
        process.env.NEXT_PUBLIC_ADSENSE_SLOT_SHARE_BANNER?.trim(),
      ),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

function isSecureRequest(req: Request): boolean {
  const forwardedProto = req.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0].trim().toLowerCase() === "https";
  }
  return req.url.startsWith("https://");
}

export async function POST(req: Request) {
  if (!isAdminPasswordConfigured()) {
    return NextResponse.json(
      {
        error:
          "ADMIN_PASSWORD is not configured. Add ADMIN_PASSWORD to your environment variables first.",
      },
      { status: 503 },
    );
  }

  try {
    const body = (await req.json()) as { password?: string };
    const password = typeof body.password === "string" ? body.password : "";

    if (!password || !verifyAdminPassword(password)) {
      return NextResponse.json(
        { error: "Incorrect admin password." },
        { status: 401 },
      );
    }

    const token = signAdminToken();
    const res = NextResponse.json({ ok: true });
    res.cookies.set(ADMIN_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecureRequest(req),
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (err) {
    console.error("POST /api/admin/auth error:", err);
    return NextResponse.json(
      { error: "Admin sign-in failed." },
      { status: 500 },
    );
  }
}

export async function DELETE(req: Request) {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(req),
    path: "/",
    maxAge: 0,
  });
  return res;
}
