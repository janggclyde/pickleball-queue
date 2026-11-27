import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { organizations, orgPlayers, queueSessions } from "@/db/schema";
import { buildStandingsAndHallOfFame } from "@/lib/org-stats";

export async function GET(
  _req: Request,
  context: { params: Promise<{ shareToken: string }> },
) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 503 },
    );
  }

  try {
    const { shareToken } = await context.params;
    const db = getDb();

    const [session] = await db
      .select()
      .from(queueSessions)
      .where(eq(queueSessions.shareToken, shareToken))
      .limit(1);

    if (!session) {
      return NextResponse.json(
        { error: "Shared session not found." },
        { status: 404 },
      );
    }

    let orgData: {
      name: string;
      slug: string;
      standings: ReturnType<typeof buildStandingsAndHallOfFame>["standings"];
      hallOfFame: ReturnType<typeof buildStandingsAndHallOfFame>["hallOfFame"];
    } | null = null;

    if (session.organizationId) {
      const [org] = await db
        .select()
        .from(organizations)
        .where(eq(organizations.id, session.organizationId))
        .limit(1);

      if (org && !org.publicShareEnabled) {
        return NextResponse.json(
          { error: "Sharing is disabled for this organization." },
          { status: 403 },
        );
      }

      if (org) {
        const members = await db
          .select()
          .from(orgPlayers)
          .where(eq(orgPlayers.organizationId, org.id));
        const { standings, hallOfFame } = buildStandingsAndHallOfFame(members);
        orgData = {
          name: org.name,
          slug: org.slug,
          standings,
          hallOfFame,
        };
      }
    }

    return NextResponse.json({
      session: {
        id: session.id,
        title: session.title,
        status: session.status,
        shareToken: session.shareToken,
        updatedAt: session.updatedAt.toISOString(),
        state: session.stateJson,
      },
      organization: orgData,
    });
  } catch (err) {
    console.error("GET /api/public/share/[shareToken] error:", err);
    return NextResponse.json(
      { error: "Failed to load shared session." },
      { status: 500 },
    );
  }
}
