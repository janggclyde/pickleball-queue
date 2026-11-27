import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { organizations, orgPlayers, queueSessions } from "@/db/schema";
import { buildStandingsAndHallOfFame } from "@/lib/org-stats";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> },
) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 503 },
    );
  }

  try {
    const { slug } = await context.params;
    const db = getDb();

    const [org] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.slug, slug))
      .limit(1);

    if (!org) {
      return NextResponse.json(
        { error: "Organization not found." },
        { status: 404 },
      );
    }

    if (!org.publicShareEnabled) {
      return NextResponse.json(
        { error: "Public sharing is disabled for this organization." },
        { status: 403 },
      );
    }

    const [members, [activeSession]] = await Promise.all([
      db
        .select()
        .from(orgPlayers)
        .where(eq(orgPlayers.organizationId, org.id)),
      db
        .select()
        .from(queueSessions)
        .where(
          and(
            eq(queueSessions.organizationId, org.id),
            eq(queueSessions.status, "active"),
          ),
        )
        .orderBy(desc(queueSessions.updatedAt))
        .limit(1),
    ]);

    const { standings, hallOfFame } = buildStandingsAndHallOfFame(members);

    return NextResponse.json({
      organization: {
        id: org.id,
        name: org.name,
        slug: org.slug,
      },
      standings,
      hallOfFame,
      activeSession: activeSession
        ? {
            id: activeSession.id,
            title: activeSession.title,
            shareToken: activeSession.shareToken,
            updatedAt: activeSession.updatedAt.toISOString(),
            state: activeSession.stateJson,
          }
        : null,
    });
  } catch (err) {
    console.error("GET /api/public/org/[slug] error:", err);
    return NextResponse.json(
      { error: "Failed to load organization showcase." },
      { status: 500 },
    );
  }
}
