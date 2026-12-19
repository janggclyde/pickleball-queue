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

    const [members, [activeQueue], [activeRoundRobin]] = await Promise.all([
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
            eq(queueSessions.mode, "queue"),
            eq(queueSessions.status, "active"),
          ),
        )
        .orderBy(desc(queueSessions.updatedAt))
        .limit(1),
      db
        .select()
        .from(queueSessions)
        .where(
          and(
            eq(queueSessions.organizationId, org.id),
            eq(queueSessions.mode, "round_robin"),
            eq(queueSessions.status, "active"),
          ),
        )
        .orderBy(desc(queueSessions.updatedAt))
        .limit(1),
    ]);

    const { standings, hallOfFame } = buildStandingsAndHallOfFame(members);

    const hasActiveRr = Boolean(
      activeRoundRobin?.stateJson?.roundRobin &&
        ((activeRoundRobin.stateJson.roundRobin.players?.length ?? 0) > 0 ||
          activeRoundRobin.stateJson.roundRobin.phase !== "setup"),
    );

    const hasActiveQueue = Boolean(
      activeQueue &&
        ((activeQueue.stateJson?.players?.length ?? 0) > 0 ||
          (activeQueue.stateJson?.rounds?.length ?? 0) > 0),
    );

    return NextResponse.json({
      viewType: "org",
      userType: "organization",
      organization: {
        id: org.id,
        name: org.name,
        slug: org.slug,
      },
      standings,
      hallOfFame,
      activeQueueSession:
        activeQueue && hasActiveQueue
          ? {
              id: activeQueue.id,
              mode: "queue" as const,
              title: activeQueue.title,
              status: activeQueue.status,
              shareToken: activeQueue.shareToken,
              updatedAt: activeQueue.updatedAt.toISOString(),
              state: activeQueue.stateJson,
            }
          : null,
      activeRoundRobinSession:
        activeRoundRobin && hasActiveRr
          ? {
              id: activeRoundRobin.id,
              mode: "round_robin" as const,
              title: activeRoundRobin.title,
              status: activeRoundRobin.status,
              shareToken: activeRoundRobin.shareToken,
              updatedAt: activeRoundRobin.updatedAt.toISOString(),
              state: activeRoundRobin.stateJson,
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
