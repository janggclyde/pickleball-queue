import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { orgPlayers, queueSessions } from "@/db/schema";
import { getAuthenticatedOrgId } from "@/lib/auth";
import {
  buildStandingsAndHallOfFame,
  getSessionActivityStats,
  toOrgPlayerProfile,
} from "@/lib/org-stats";

export async function GET() {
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
    const db = getDb();
    const [members, sessions] = await Promise.all([
      db
        .select()
        .from(orgPlayers)
        .where(eq(orgPlayers.organizationId, orgId)),
      db
        .select()
        .from(queueSessions)
        .where(eq(queueSessions.organizationId, orgId))
        .orderBy(desc(queueSessions.updatedAt))
        .limit(25),
    ]);

    const { standings, hallOfFame } = buildStandingsAndHallOfFame(members);

    return NextResponse.json({
      players: standings,
      standings,
      hallOfFame,
      sessions: sessions
        .map((s) => {
          const resolvedMode =
            s.mode === "round_robin" ? ("round_robin" as const) : ("queue" as const);
          const activity = getSessionActivityStats(s.stateJson, resolvedMode);
          return {
            id: s.id,
            mode: resolvedMode,
            title: s.title,
            status: s.status,
            shareToken: s.shareToken,
            createdAt: s.createdAt.toISOString(),
            updatedAt: s.updatedAt.toISOString(),
            playerCount: activity.playerCount,
            roundCount: activity.roundCount,
            gamesPlayed: activity.gamesPlayed,
            hasRecordedActivity: activity.hasRecordedActivity,
          };
        })
        .filter((s) => s.status === "active" || s.hasRecordedActivity)
        .map(({ hasRecordedActivity: _ignore, ...summary }) => summary),
    });
  } catch (err) {
    console.error("GET /api/org/players error:", err);
    return NextResponse.json(
      { error: "Failed to load organization roster." },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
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
    const body = (await req.json()) as {
      names?: string[];
      name?: string;
    };

    const requestedNames = Array.isArray(body.names)
      ? body.names
      : typeof body.name === "string"
        ? body.name.split(",")
        : [];

    const cleanedNames = requestedNames
      .map((n) => n.trim())
      .filter((n) => n.length > 0);

    if (cleanedNames.length === 0) {
      return NextResponse.json(
        { error: "At least one player name is required." },
        { status: 400 },
      );
    }

    const db = getDb();
    const existing = await db
      .select()
      .from(orgPlayers)
      .where(eq(orgPlayers.organizationId, orgId));

    const byLowerName = new Map(
      existing.map((p) => [p.name.toLowerCase(), p]),
    );

    const toInsert: string[] = [];
    const matchedExisting: Array<typeof orgPlayers.$inferSelect> = [];

    for (const n of cleanedNames) {
      const lower = n.toLowerCase();
      const found = byLowerName.get(lower);
      if (found) {
        matchedExisting.push(found);
      } else if (!toInsert.some((x) => x.toLowerCase() === lower)) {
        toInsert.push(n);
      }
    }

    const inserted =
      toInsert.length > 0
        ? await db
            .insert(orgPlayers)
            .values(
              toInsert.map((name) => ({
                organizationId: orgId,
                name,
              })),
            )
            .returning()
        : [];

    return NextResponse.json({
      created: inserted.map(toOrgPlayerProfile),
      existing: matchedExisting.map(toOrgPlayerProfile),
    });
  } catch (err) {
    console.error("POST /api/org/players error:", err);
    return NextResponse.json(
      { error: "Failed to add players to organization." },
      { status: 500 },
    );
  }
}
