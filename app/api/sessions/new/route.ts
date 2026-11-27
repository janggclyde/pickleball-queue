import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { orgPlayers, queueSessions } from "@/db/schema";
import {
  GUEST_COOKIE_NAME,
  generateShareToken,
  getAuthenticatedOrgId,
  getOrCreateGuestToken,
} from "@/lib/auth";
import type { QueueState, SessionPlayer } from "@/lib/types";

export async function POST(req: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 503 },
    );
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      title?: string;
      orgPlayerIds?: string[];
    };

    const db = getDb();
    const orgId = await getAuthenticatedOrgId();
    const now = new Date();
    const defaultTitle =
      body.title?.trim() ||
      `Session • ${now.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      })}`;

    if (orgId) {
      // Archive current active sessions for this org (preserving orgMatchResults & history)
      await db
        .update(queueSessions)
        .set({ status: "archived", updatedAt: now })
        .where(
          and(
            eq(queueSessions.organizationId, orgId),
            eq(queueSessions.status, "active"),
          ),
        );

      let initialPlayers: SessionPlayer[] = [];
      if (Array.isArray(body.orgPlayerIds) && body.orgPlayerIds.length > 0) {
        const selectedMembers = await db
          .select()
          .from(orgPlayers)
          .where(
            and(
              eq(orgPlayers.organizationId, orgId),
              inArray(orgPlayers.id, body.orgPlayerIds),
            ),
          );
        initialPlayers = selectedMembers.map((m) => ({
          id: m.id,
          name: m.name,
          baselinePlayed: 0,
          orgPlayerId: m.id,
        }));
      }

      const emptyState: QueueState = {
        players: initialPlayers,
        lockedPairs: [],
        rounds: [],
        courtCount: 1,
        discriminationMode: false,
        discriminatedIds: [],
        allowDiscriminationMixups: true,
        departedPlayerNames: {},
      };

      const [created] = await db
        .insert(queueSessions)
        .values({
          organizationId: orgId,
          shareToken: generateShareToken(),
          title: defaultTitle,
          status: "active",
          stateJson: emptyState,
        })
        .returning();

      return NextResponse.json({
        session: {
          id: created.id,
          title: created.title,
          shareToken: created.shareToken,
          status: created.status,
          state: created.stateJson,
          updatedAt: created.updatedAt.toISOString(),
        },
      });
    }

    // Guest mode
    const guest = await getOrCreateGuestToken();
    await db
      .update(queueSessions)
      .set({ status: "archived", updatedAt: now })
      .where(
        and(
          eq(queueSessions.guestToken, guest.token),
          eq(queueSessions.status, "active"),
        ),
      );

    const emptyState: QueueState = {
      players: [],
      lockedPairs: [],
      rounds: [],
      courtCount: 1,
      discriminationMode: false,
      discriminatedIds: [],
      allowDiscriminationMixups: true,
      departedPlayerNames: {},
    };

    const [created] = await db
      .insert(queueSessions)
      .values({
        guestToken: guest.token,
        shareToken: generateShareToken(),
        title: body.title?.trim() || "Guest Queue",
        status: "active",
        stateJson: emptyState,
      })
      .returning();

    const res = NextResponse.json({
      session: {
        id: created.id,
        title: created.title,
        shareToken: created.shareToken,
        status: created.status,
        state: created.stateJson,
        updatedAt: created.updatedAt.toISOString(),
      },
    });

    if (guest.isNew) {
      res.cookies.set(GUEST_COOKIE_NAME, guest.token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 90,
      });
    }

    return res;
  } catch (err) {
    console.error("POST /api/sessions/new error:", err);
    return NextResponse.json(
      { error: "Failed to start new session." },
      { status: 500 },
    );
  }
}
