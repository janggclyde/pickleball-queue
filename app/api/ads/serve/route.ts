import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { adCampaigns } from "@/db/schema";
import {
  isCampaignEligibleForPlacement,
  isValidAdPlacement,
  pickWeightedCampaign,
} from "@/lib/ads";
import type { PublicAdCreative } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const placement = searchParams.get("placement");

  if (!isValidAdPlacement(placement)) {
    return NextResponse.json(
      { error: "Invalid ad placement.", ad: null },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { ad: null },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const db = getDb();
    const activeRows = await db
      .select()
      .from(adCampaigns)
      .where(eq(adCampaigns.isActive, true));

    const now = new Date();
    const eligible = activeRows.filter((row) =>
      isCampaignEligibleForPlacement(row, placement, now),
    );

    const chosen = pickWeightedCampaign(eligible);
    if (!chosen) {
      return NextResponse.json(
        { ad: null },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const creative: PublicAdCreative = {
      id: chosen.id,
      sponsorName: chosen.sponsorName,
      altText: chosen.altText,
      desktopImageUrl: chosen.desktopImageUrl,
      mobileImageUrl: chosen.mobileImageUrl,
      clickUrl: `/api/ads/${chosen.id}/click`,
    };

    return NextResponse.json(
      { ad: creative },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    // Fail silently so pages never break if DB is unreachable or migration hasn't run yet
    console.error("GET /api/ads/serve error:", err);
    return NextResponse.json(
      { ad: null },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
}
