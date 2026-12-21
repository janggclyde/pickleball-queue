import { NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { adCampaigns } from "@/db/schema";
import { isUuid } from "@/lib/ads";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  if (!isDatabaseConfigured()) {
    return NextResponse.json({ ok: false });
  }

  try {
    const db = getDb();
    await db
      .update(adCampaigns)
      .set({
        impressions: sql`${adCampaigns.impressions} + 1`,
      })
      .where(and(eq(adCampaigns.id, id), eq(adCampaigns.isActive, true)));

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("POST /api/ads/[id]/impression error:", err);
    return NextResponse.json({ ok: false });
  }
}
