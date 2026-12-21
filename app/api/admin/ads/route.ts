import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { adCampaigns } from "@/db/schema";
import { isAuthenticatedAdmin } from "@/lib/auth";
import { normalizePlacements, validateSafeHttpUrl } from "@/lib/ads";
import type { AdCampaignAdmin } from "@/lib/types";

export const dynamic = "force-dynamic";

function serializeCampaign(
  row: typeof adCampaigns.$inferSelect,
): AdCampaignAdmin {
  return {
    id: row.id,
    sponsorName: row.sponsorName,
    altText: row.altText,
    targetUrl: row.targetUrl,
    desktopImageUrl: row.desktopImageUrl,
    desktopStoragePath: row.desktopStoragePath,
    mobileImageUrl: row.mobileImageUrl,
    mobileStoragePath: row.mobileStoragePath,
    placements: Array.isArray(row.placements) ? row.placements : [],
    weight: row.weight,
    isActive: row.isActive,
    startsAt: row.startsAt ? row.startsAt.toISOString() : null,
    endsAt: row.endsAt ? row.endsAt.toISOString() : null,
    impressions: row.impressions,
    clicks: row.clicks,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function parseOptionalDate(raw: unknown): Date | null | "invalid" {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw !== "string") return "invalid";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return "invalid";
  return d;
}

export async function GET() {
  if (!(await isAuthenticatedAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured (DATABASE_URL missing)." },
      { status: 503 },
    );
  }

  try {
    const db = getDb();
    const rows = await db
      .select()
      .from(adCampaigns)
      .orderBy(desc(adCampaigns.createdAt));

    return NextResponse.json(
      { campaigns: rows.map(serializeCampaign) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("GET /api/admin/ads error:", err);
    const pgCode =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: string }).code)
        : "";
    if (pgCode === "42P01") {
      return NextResponse.json(
        {
          error:
            "The ad_campaigns table does not exist yet. Run drizzle/0001_add_ad_campaigns.sql on your database first.",
        },
        { status: 503 },
      );
    }
    return NextResponse.json(
      { error: "Failed to load ad campaigns." },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  if (!(await isAuthenticatedAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured (DATABASE_URL missing)." },
      { status: 503 },
    );
  }

  try {
    const body = (await req.json()) as {
      sponsorName?: string;
      altText?: string;
      targetUrl?: string;
      desktopImageUrl?: string;
      desktopStoragePath?: string | null;
      mobileImageUrl?: string;
      mobileStoragePath?: string | null;
      placements?: unknown;
      weight?: number;
      isActive?: boolean;
      startsAt?: string | null;
      endsAt?: string | null;
      notes?: string | null;
    };

    const sponsorName = (body.sponsorName || "").trim().slice(0, 120);
    if (!sponsorName) {
      return NextResponse.json(
        { error: "Sponsor name is required." },
        { status: 400 },
      );
    }

    const targetUrl = validateSafeHttpUrl(body.targetUrl || "");
    if (!targetUrl) {
      return NextResponse.json(
        { error: "Destination URL must start with http:// or https://." },
        { status: 400 },
      );
    }

    const desktopImageUrl = validateSafeHttpUrl(body.desktopImageUrl || "");
    if (!desktopImageUrl) {
      return NextResponse.json(
        { error: "A valid Desktop banner image URL (728x90) is required." },
        { status: 400 },
      );
    }

    const mobileImageUrl = validateSafeHttpUrl(body.mobileImageUrl || "");
    if (!mobileImageUrl) {
      return NextResponse.json(
        { error: "A valid Mobile banner image URL (320x100) is required." },
        { status: 400 },
      );
    }

    const placements = normalizePlacements(body.placements);
    if (placements.length === 0) {
      return NextResponse.json(
        { error: "Select at least one ad placement." },
        { status: 400 },
      );
    }

    const startsAt = parseOptionalDate(body.startsAt);
    const endsAt = parseOptionalDate(body.endsAt);
    if (startsAt === "invalid" || endsAt === "invalid") {
      return NextResponse.json(
        { error: "Invalid start or end date format." },
        { status: 400 },
      );
    }
    if (startsAt && endsAt && endsAt <= startsAt) {
      return NextResponse.json(
        { error: "End date must be after start date." },
        { status: 400 },
      );
    }

    const rawWeight = Number(body.weight ?? 1);
    const weight = Number.isFinite(rawWeight)
      ? Math.min(100, Math.max(1, Math.round(rawWeight)))
      : 1;

    const altText =
      (body.altText || "").trim().slice(0, 180) ||
      `${sponsorName} sponsor banner`;
    const notes = body.notes ? body.notes.trim().slice(0, 1000) : null;

    const db = getDb();
    const [created] = await db
      .insert(adCampaigns)
      .values({
        sponsorName,
        altText,
        targetUrl,
        desktopImageUrl,
        desktopStoragePath: body.desktopStoragePath?.trim() || null,
        mobileImageUrl,
        mobileStoragePath: body.mobileStoragePath?.trim() || null,
        placements,
        weight,
        isActive: body.isActive !== false,
        startsAt,
        endsAt,
        notes,
      })
      .returning();

    return NextResponse.json(
      { campaign: serializeCampaign(created) },
      { status: 201 },
    );
  } catch (err) {
    console.error("POST /api/admin/ads error:", err);
    return NextResponse.json(
      { error: "Failed to create ad campaign." },
      { status: 500 },
    );
  }
}
