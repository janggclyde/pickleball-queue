import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { orgPlayers } from "@/db/schema";
import { getAuthenticatedOrgId } from "@/lib/auth";
import { toOrgPlayerProfile } from "@/lib/org-stats";
import {
  AVATAR_BUCKET,
  getSupabaseAdmin,
  isSupabaseStorageConfigured,
} from "@/lib/supabase";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ playerId: string }> },
) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 503 },
    );
  }

  const orgId = await getAuthenticatedOrgId();
  if (!orgId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { playerId } = await context.params;
    const body = (await req.json()) as { name?: string };
    const nextName = (body.name || "").trim();
    if (!nextName) {
      return NextResponse.json(
        { error: "Player name cannot be empty." },
        { status: 400 },
      );
    }

    const db = getDb();
    const [updated] = await db
      .update(orgPlayers)
      .set({ name: nextName, updatedAt: new Date() })
      .where(
        and(
          eq(orgPlayers.id, playerId),
          eq(orgPlayers.organizationId, orgId),
        ),
      )
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Player not found." }, { status: 404 });
    }

    return NextResponse.json({ player: toOrgPlayerProfile(updated) });
  } catch (err) {
    console.error("PATCH /api/org/players/[playerId] error:", err);
    return NextResponse.json(
      { error: "Failed to update player." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ playerId: string }> },
) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 503 },
    );
  }

  const orgId = await getAuthenticatedOrgId();
  if (!orgId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { playerId } = await context.params;
    const db = getDb();

    const [deleted] = await db
      .delete(orgPlayers)
      .where(
        and(
          eq(orgPlayers.id, playerId),
          eq(orgPlayers.organizationId, orgId),
        ),
      )
      .returning();

    if (!deleted) {
      return NextResponse.json({ error: "Player not found." }, { status: 404 });
    }

    if (deleted.avatarStoragePath && isSupabaseStorageConfigured()) {
      await getSupabaseAdmin()
        .storage.from(AVATAR_BUCKET)
        .remove([deleted.avatarStoragePath])
        .catch(() => {});
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/org/players/[playerId] error:", err);
    return NextResponse.json(
      { error: "Failed to delete player." },
      { status: 500 },
    );
  }
}
