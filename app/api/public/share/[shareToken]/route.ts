import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { organizations, orgPlayers, queueSessions } from "@/db/schema";
import { toOrgPlayerProfile } from "@/lib/org-stats";
import type { OrgPlayerProfile, SessionMode } from "@/lib/types";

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

    // Resolve session mode cleanly (including legacy combined archived rows)
    let resolvedMode: SessionMode =
      session.mode === "round_robin" ? "round_robin" : "queue";
    if (
      session.mode !== "round_robin" &&
      (session.stateJson?.players?.length ?? 0) === 0 &&
      (session.stateJson?.rounds?.length ?? 0) === 0 &&
      session.stateJson?.roundRobin &&
      session.stateJson.roundRobin.phase !== "setup"
    ) {
      resolvedMode = "round_robin";
    }

    let orgData: {
      name: string;
      slug: string;
      members: OrgPlayerProfile[];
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
        orgData = {
          name: org.name,
          slug: org.slug,
          members: members.map(toOrgPlayerProfile),
        };
      }
    }

    return NextResponse.json({
      viewType: "session",
      userType: session.organizationId ? "organization" : "guest",
      session: {
        id: session.id,
        mode: resolvedMode,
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
