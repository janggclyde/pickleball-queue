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
import { getSessionActivityStats } from "@/lib/org-stats";
import { createEmptyRoundRobinState } from "@/lib/round-robin";
import type { QueueState, SessionMode, SessionPlayer } from "@/lib/types";

function defaultTitleForMode(
  mode: SessionMode,
  isGuest: boolean,
  now: Date,
): string {
  const dateLabel = now.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  if (mode === "round_robin") {
    return `${isGuest ? "Guest " : ""}Round Robin • ${dateLabel}`;
  }
  return `${isGuest ? "Guest Queue" : "Queue Session"} • ${dateLabel}`;
}

export async function POST(req: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured." },
      { status: 503 },
    );
  }

  try {
    const body = (await req.json().catch(() => ({}))) as {
      mode?: SessionMode;
      title?: string;
      orgPlayerIds?: string[];
    };

    const targetMode: SessionMode =
      body.mode === "round_robin" ? "round_robin" : "queue";

    const db = getDb();
    const orgId = await getAuthenticatedOrgId();
    const now = new Date();

    if (orgId) {
      // Archive active sessions for THIS mode only if they have players & games played; delete empty ones
      const activeSessions = await db
        .select()
        .from(queueSessions)
        .where(
          and(
            eq(queueSessions.organizationId, orgId),
            eq(queueSessions.mode, targetMode),
            eq(queueSessions.status, "active"),
          ),
        );

      const toArchiveIds: string[] = [];
      const toDeleteIds: string[] = [];
      for (const s of activeSessions) {
        if (getSessionActivityStats(s.stateJson, targetMode).hasRecordedActivity) {
          toArchiveIds.push(s.id);
        } else {
          toDeleteIds.push(s.id);
        }
      }

      if (toArchiveIds.length > 0) {
        await db
          .update(queueSessions)
          .set({ status: "archived", updatedAt: now })
          .where(inArray(queueSessions.id, toArchiveIds));
      }
      if (toDeleteIds.length > 0) {
        await db
          .delete(queueSessions)
          .where(inArray(queueSessions.id, toDeleteIds));
      }

      let initialPlayers: SessionPlayer[] = [];
      if (
        targetMode === "queue" &&
        Array.isArray(body.orgPlayerIds) &&
        body.orgPlayerIds.length > 0
      ) {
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

      const emptyState: QueueState =
        targetMode === "round_robin"
          ? {
              players: [],
              lockedPairs: [],
              rounds: [],
              courtCount: 1,
              discriminationMode: false,
              discriminatedIds: [],
              allowDiscriminationMixups: true,
              departedPlayerNames: {},
              roundRobin: createEmptyRoundRobinState(),
            }
          : {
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
          mode: targetMode,
          shareToken: generateShareToken(),
          title:
            body.title?.trim() || defaultTitleForMode(targetMode, false, now),
          status: "active",
          stateJson: emptyState,
        })
        .returning();

      return NextResponse.json({
        session: {
          id: created.id,
          mode: targetMode,
          title: created.title,
          shareToken: created.shareToken,
          status: created.status,
          state: created.stateJson,
          updatedAt: created.updatedAt.toISOString(),
        },
      });
    }

    // Guest mode (scoped strictly to guestToken + targetMode)
    const guest = await getOrCreateGuestToken();
    const activeGuestSessions = await db
      .select()
      .from(queueSessions)
      .where(
        and(
          eq(queueSessions.guestToken, guest.token),
          eq(queueSessions.mode, targetMode),
          eq(queueSessions.status, "active"),
        ),
      );

    const guestArchiveIds: string[] = [];
    const guestDeleteIds: string[] = [];
    for (const s of activeGuestSessions) {
      if (getSessionActivityStats(s.stateJson, targetMode).hasRecordedActivity) {
        guestArchiveIds.push(s.id);
      } else {
        guestDeleteIds.push(s.id);
      }
    }

    if (guestArchiveIds.length > 0) {
      await db
        .update(queueSessions)
        .set({ status: "archived", updatedAt: now })
        .where(inArray(queueSessions.id, guestArchiveIds));
    }
    if (guestDeleteIds.length > 0) {
      await db
        .delete(queueSessions)
        .where(inArray(queueSessions.id, guestDeleteIds));
    }

    const emptyState: QueueState =
      targetMode === "round_robin"
        ? {
            players: [],
            lockedPairs: [],
            rounds: [],
            courtCount: 1,
            discriminationMode: false,
            discriminatedIds: [],
            allowDiscriminationMixups: true,
            departedPlayerNames: {},
            roundRobin: createEmptyRoundRobinState(),
          }
        : {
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
        mode: targetMode,
        shareToken: generateShareToken(),
        title: body.title?.trim() || defaultTitleForMode(targetMode, true, now),
        status: "active",
        stateJson: emptyState,
      })
      .returning();

    const res = NextResponse.json({
      session: {
        id: created.id,
        mode: targetMode,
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
