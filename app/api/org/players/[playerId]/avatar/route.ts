import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { orgPlayers } from "@/db/schema";
import { getAuthenticatedOrgId } from "@/lib/auth";
import { generateCartoonAvatar, isGeminiConfigured } from "@/lib/gemini-avatar";
import { toOrgPlayerProfile } from "@/lib/org-stats";
import { isSupabaseStorageConfigured, uploadPlayerAvatar } from "@/lib/supabase";

export async function POST(
  req: Request,
  context: { params: Promise<{ playerId: string }> },
) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 503 },
    );
  }
  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        error:
          "GEMINI_API_KEY is not configured. Add it to .env to generate cartoony player cards.",
      },
      { status: 503 },
    );
  }
  if (!isSupabaseStorageConfigured()) {
    return NextResponse.json(
      {
        error:
          "Supabase Storage is not configured. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to .env.",
      },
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

    const [player] = await db
      .select()
      .from(orgPlayers)
      .where(
        and(
          eq(orgPlayers.id, playerId),
          eq(orgPlayers.organizationId, orgId),
        ),
      )
      .limit(1);

    if (!player) {
      return NextResponse.json({ error: "Player not found." }, { status: 404 });
    }

    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please upload an image file." },
        { status: 400 },
      );
    }

    if (!file.type.startsWith("image/")) {
      return NextResponse.json(
        { error: "Uploaded file must be an image (PNG, JPG, WebP)." },
        { status: 400 },
      );
    }

    if (file.size > 8 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Image must be smaller than 8 MB." },
        { status: 400 },
      );
    }

    const rawBuffer = Buffer.from(await file.arrayBuffer());
    const cartoon = await generateCartoonAvatar({
      imageBuffer: rawBuffer,
      mimeType: file.type,
      playerName: player.name,
    });

    const uploaded = await uploadPlayerAvatar({
      organizationId: orgId,
      playerId: player.id,
      buffer: cartoon.buffer,
      contentType: cartoon.mimeType,
      previousPath: player.avatarStoragePath,
    });

    const [updated] = await db
      .update(orgPlayers)
      .set({
        avatarUrl: uploaded.publicUrl,
        avatarStoragePath: uploaded.storagePath,
        updatedAt: new Date(),
      })
      .where(eq(orgPlayers.id, player.id))
      .returning();

    return NextResponse.json({
      player: toOrgPlayerProfile(updated),
    });
  } catch (err) {
    console.error("POST /api/org/players/[playerId]/avatar error:", err);
    const message =
      err instanceof Error ? err.message : "Failed to generate cartoon avatar.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
