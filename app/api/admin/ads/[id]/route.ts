import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { adCampaigns } from "@/db/schema";
import { isAuthenticatedAdmin } from "@/lib/auth";
import {
  isUuid,
  normalizePlacements,
  validateSafeHttpUrl,
} from "@/lib/ads";
import { removeAdBannerFiles } from "@/lib/supabase";
import type { AdCampaignAdmin } from "@/lib/types";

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
  if (raw === null || raw === "") return null;
  if (typeof raw !== "string") return "invalid";
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return "invalid";
  return d;
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!(await isAuthenticatedAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 503 },
    );
  }

  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Invalid campaign ID." }, { status: 400 });
  }

  try {
    const db = getDb();
    const [existing] = await db
      .select()
      .from(adCampaigns)
      .where(eq(adCampaigns.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: "Campaign not found." },
        { status: 404 },
      );
    }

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

    const updates: Partial<typeof adCampaigns.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (body.sponsorName !== undefined) {
      const name = body.sponsorName.trim().slice(0, 120);
      if (!name) {
        return NextResponse.json(
          { error: "Sponsor name cannot be empty." },
          { status: 400 },
        );
      }
      updates.sponsorName = name;
    }

    if (body.altText !== undefined) {
      const alt = body.altText.trim().slice(0, 180);
      updates.altText =
        alt || `${updates.sponsorName || existing.sponsorName} sponsor banner`;
    }

    if (body.targetUrl !== undefined) {
      const safe = validateSafeHttpUrl(body.targetUrl);
      if (!safe) {
        return NextResponse.json(
          { error: "Destination URL must start with http:// or https://." },
          { status: 400 },
        );
      }
      updates.targetUrl = safe;
    }

    const filesToRemove: string[] = [];

    if (body.desktopImageUrl !== undefined) {
      const safe = validateSafeHttpUrl(body.desktopImageUrl);
      if (!safe) {
        return NextResponse.json(
          { error: "Desktop banner image URL must start with http:// or https://." },
          { status: 400 },
        );
      }
      updates.desktopImageUrl = safe;
      if (body.desktopStoragePath !== undefined) {
        const nextPath = body.desktopStoragePath?.trim() || null;
        if (
          existing.desktopStoragePath &&
          existing.desktopStoragePath !== nextPath
        ) {
          filesToRemove.push(existing.desktopStoragePath);
        }
        updates.desktopStoragePath = nextPath;
      }
    }

    if (body.mobileImageUrl !== undefined) {
      const safe = validateSafeHttpUrl(body.mobileImageUrl);
      if (!safe) {
        return NextResponse.json(
          { error: "Mobile banner image URL must start with http:// or https://." },
          { status: 400 },
        );
      }
      updates.mobileImageUrl = safe;
      if (body.mobileStoragePath !== undefined) {
        const nextPath = body.mobileStoragePath?.trim() || null;
        if (
          existing.mobileStoragePath &&
          existing.mobileStoragePath !== nextPath
        ) {
          filesToRemove.push(existing.mobileStoragePath);
        }
        updates.mobileStoragePath = nextPath;
      }
    }

    if (body.placements !== undefined) {
      const placements = normalizePlacements(body.placements);
      if (placements.length === 0) {
        return NextResponse.json(
          { error: "Select at least one ad placement." },
          { status: 400 },
        );
      }
      updates.placements = placements;
    }

    if (body.weight !== undefined) {
      const rawWeight = Number(body.weight);
      if (!Number.isFinite(rawWeight)) {
        return NextResponse.json(
          { error: "Weight must be a number between 1 and 100." },
          { status: 400 },
        );
      }
      updates.weight = Math.min(100, Math.max(1, Math.round(rawWeight)));
    }

    if (body.isActive !== undefined) {
      updates.isActive = Boolean(body.isActive);
    }

    const nextStartsAt =
      body.startsAt !== undefined
        ? parseOptionalDate(body.startsAt)
        : existing.startsAt;
    const nextEndsAt =
      body.endsAt !== undefined
        ? parseOptionalDate(body.endsAt)
        : existing.endsAt;

    if (nextStartsAt === "invalid" || nextEndsAt === "invalid") {
      return NextResponse.json(
        { error: "Invalid start or end date format." },
        { status: 400 },
      );
    }
    if (nextStartsAt && nextEndsAt && nextEndsAt <= nextStartsAt) {
      return NextResponse.json(
        { error: "End date must be after start date." },
        { status: 400 },
      );
    }
    if (body.startsAt !== undefined) updates.startsAt = nextStartsAt;
    if (body.endsAt !== undefined) updates.endsAt = nextEndsAt;

    if (body.notes !== undefined) {
      updates.notes = body.notes ? body.notes.trim().slice(0, 1000) : null;
    }

    const [updated] = await db
      .update(adCampaigns)
      .set(updates)
      .where(eq(adCampaigns.id, id))
      .returning();

    if (filesToRemove.length > 0) {
      await removeAdBannerFiles(filesToRemove);
    }

    return NextResponse.json({ campaign: serializeCampaign(updated) });
  } catch (err) {
    console.error("PATCH /api/admin/ads/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update campaign." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!(await isAuthenticatedAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 503 },
    );
  }

  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json({ error: "Invalid campaign ID." }, { status: 400 });
  }

  try {
    const db = getDb();
    const [deleted] = await db
      .delete(adCampaigns)
      .where(eq(adCampaigns.id, id))
      .returning();

    if (!deleted) {
      return NextResponse.json(
        { error: "Campaign not found." },
        { status: 404 },
      );
    }

    await removeAdBannerFiles([
      deleted.desktopStoragePath,
      deleted.mobileStoragePath,
    ]);

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/admin/ads/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete campaign." },
      { status: 500 },
    );
  }
}
