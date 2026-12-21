import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { adCampaigns } from "@/db/schema";
import { isUuid, validateSafeHttpUrl } from "@/lib/ads";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const fallbackUrl = new URL("/", req.url);
  const { id } = await context.params;

  if (!isUuid(id) || !isDatabaseConfigured()) {
    return NextResponse.redirect(fallbackUrl, 302);
  }

  try {
    const db = getDb();
    const [campaign] = await db
      .select({
        id: adCampaigns.id,
        targetUrl: adCampaigns.targetUrl,
      })
      .from(adCampaigns)
      .where(eq(adCampaigns.id, id))
      .limit(1);

    if (!campaign) {
      return NextResponse.redirect(fallbackUrl, 302);
    }

    const safeTarget = validateSafeHttpUrl(campaign.targetUrl);
    if (!safeTarget) {
      return NextResponse.redirect(fallbackUrl, 302);
    }

    await db
      .update(adCampaigns)
      .set({
        clicks: sql`${adCampaigns.clicks} + 1`,
      })
      .where(eq(adCampaigns.id, campaign.id));

    return NextResponse.redirect(safeTarget, {
      status: 302,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("GET /api/ads/[id]/click error:", err);
    return NextResponse.redirect(fallbackUrl, 302);
  }
}
