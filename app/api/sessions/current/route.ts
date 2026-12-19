import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { queueSessions } from "@/db/schema";
import {
  GUEST_COOKIE_NAME,
  generateShareToken,
  getAuthenticatedOrgId,
  getOrCreateGuestToken,
} from "@/lib/auth";
import { syncSessionMatchResultsAndStats } from "@/lib/org-stats";
import { createEmptyRoundRobinState } from "@/lib/round-robin";
import type { QueueState, SessionMode } from "@/lib/types";

const EMPTY_QUEUE_STATE: QueueState = {
  players: [],
  lockedPairs: [],
  rounds: [],
  courtCount: 1,
  discriminationMode: false,
  discriminatedIds: [],
  allowDiscriminationMixups: true,
  departedPlayerNames: {},
};

function makeEmptyRoundRobinWrapper(): QueueState {
  return {
    ...EMPTY_QUEUE_STATE,
    roundRobin: createEmptyRoundRobinState(),
  };
}

function normalizeQueueOnlyState(
  raw: Partial<QueueState> | null | undefined,
): QueueState {
  return {
    players: Array.isArray(raw?.players) ? raw.players : [],
    lockedPairs: Array.isArray(raw?.lockedPairs) ? raw.lockedPairs : [],
    rounds: Array.isArray(raw?.rounds) ? raw.rounds : [],
    courtCount:
      typeof raw?.courtCount === "number" && raw.courtCount >= 1
        ? raw.courtCount
        : 1,
    discriminationMode: Boolean(raw?.discriminationMode),
    discriminatedIds: Array.isArray(raw?.discriminatedIds)
      ? raw.discriminatedIds
      : [],
    allowDiscriminationMixups:
      raw?.allowDiscriminationMixups === undefined
        ? true
        : Boolean(raw.allowDiscriminationMixups),
    departedPlayerNames:
      raw?.departedPlayerNames && typeof raw.departedPlayerNames === "object"
        ? raw.departedPlayerNames
        : {},
  };
}

function normalizeRoundRobinWrapperState(
  raw: Partial<QueueState> | null | undefined,
): QueueState {
  const rr =
    raw?.roundRobin && typeof raw.roundRobin === "object"
      ? raw.roundRobin
      : createEmptyRoundRobinState();
  return {
    ...EMPTY_QUEUE_STATE,
    roundRobin: rr,
  };
}

function defaultTitleForMode(mode: SessionMode, isGuest: boolean): string {
  const dateLabel = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  if (mode === "round_robin") {
    return `${isGuest ? "Guest " : ""}Round Robin • ${dateLabel}`;
  }
  return `${isGuest ? "Guest Queue" : "Queue Session"} • ${dateLabel}`;
}

function toClientSession(
  row: typeof queueSessions.$inferSelect,
  mode: SessionMode,
) {
  return {
    id: row.id,
    mode,
    title: row.title,
    shareToken: row.shareToken,
    status: row.status,
    state:
      mode === "round_robin"
        ? normalizeRoundRobinWrapperState(row.stateJson)
        : normalizeQueueOnlyState(row.stateJson),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      {
        dbConfigured: false,
        session: null,
        queueSession: null,
        roundRobinSession: null,
      },
      { status: 200 },
    );
  }

  try {
    const db = getDb();
    const orgId = await getAuthenticatedOrgId();

    if (orgId) {
      let [queueRow] = await db
        .select()
        .from(queueSessions)
        .where(
          and(
            eq(queueSessions.organizationId, orgId),
            eq(queueSessions.mode, "queue"),
            eq(queueSessions.status, "active"),
          ),
        )
        .orderBy(desc(queueSessions.updatedAt))
        .limit(1);

      if (!queueRow) {
        [queueRow] = await db
          .insert(queueSessions)
          .values({
            organizationId: orgId,
            mode: "queue",
            shareToken: generateShareToken(),
            title: defaultTitleForMode("queue", false),
            status: "active",
            stateJson: EMPTY_QUEUE_STATE,
          })
          .returning();
      }

      let [rrRow] = await db
        .select()
        .from(queueSessions)
        .where(
          and(
            eq(queueSessions.organizationId, orgId),
            eq(queueSessions.mode, "round_robin"),
            eq(queueSessions.status, "active"),
          ),
        )
        .orderBy(desc(queueSessions.updatedAt))
        .limit(1);

      // Migrate legacy embedded roundRobin out of queueRow if rrRow doesn't exist yet
      const legacyRr = queueRow.stateJson?.roundRobin;
      const hasLegacyRr = Boolean(
        legacyRr &&
          ((legacyRr.players?.length ?? 0) > 0 || legacyRr.phase !== "setup"),
      );

      if (!rrRow) {
        [rrRow] = await db
          .insert(queueSessions)
          .values({
            organizationId: orgId,
            mode: "round_robin",
            shareToken: generateShareToken(),
            title: defaultTitleForMode("round_robin", false),
            status: "active",
            stateJson: hasLegacyRr
              ? { ...EMPTY_QUEUE_STATE, roundRobin: legacyRr }
              : makeEmptyRoundRobinWrapper(),
          })
          .returning();

        if (hasLegacyRr) {
          const cleanedQueue = normalizeQueueOnlyState(queueRow.stateJson);
          [queueRow] = await db
            .update(queueSessions)
            .set({ stateJson: cleanedQueue })
            .where(eq(queueSessions.id, queueRow.id))
            .returning();
        }
      }

      const queueSession = toClientSession(queueRow, "queue");
      const roundRobinSession = toClientSession(rrRow, "round_robin");

      return NextResponse.json({
        dbConfigured: true,
        mode: "organization",
        userType: "organization",
        session: queueSession,
        queueSession,
        roundRobinSession,
      });
    }

    // Guest mode backed by DB (strictly isolated by guestToken cookie)
    const guest = await getOrCreateGuestToken();

    let [queueRow] = await db
      .select()
      .from(queueSessions)
      .where(
        and(
          eq(queueSessions.guestToken, guest.token),
          eq(queueSessions.mode, "queue"),
          eq(queueSessions.status, "active"),
        ),
      )
      .orderBy(desc(queueSessions.updatedAt))
      .limit(1);

    if (!queueRow) {
      [queueRow] = await db
        .insert(queueSessions)
        .values({
          guestToken: guest.token,
          mode: "queue",
          shareToken: generateShareToken(),
          title: defaultTitleForMode("queue", true),
          status: "active",
          stateJson: EMPTY_QUEUE_STATE,
        })
        .returning();
    }

    let [rrRow] = await db
      .select()
      .from(queueSessions)
      .where(
        and(
          eq(queueSessions.guestToken, guest.token),
          eq(queueSessions.mode, "round_robin"),
          eq(queueSessions.status, "active"),
        ),
      )
      .orderBy(desc(queueSessions.updatedAt))
      .limit(1);

    const legacyGuestRr = queueRow.stateJson?.roundRobin;
    const hasLegacyGuestRr = Boolean(
      legacyGuestRr &&
        ((legacyGuestRr.players?.length ?? 0) > 0 ||
          legacyGuestRr.phase !== "setup"),
    );

    if (!rrRow) {
      [rrRow] = await db
        .insert(queueSessions)
        .values({
          guestToken: guest.token,
          mode: "round_robin",
          shareToken: generateShareToken(),
          title: defaultTitleForMode("round_robin", true),
          status: "active",
          stateJson: hasLegacyGuestRr
            ? { ...EMPTY_QUEUE_STATE, roundRobin: legacyGuestRr }
            : makeEmptyRoundRobinWrapper(),
        })
        .returning();

      if (hasLegacyGuestRr) {
        const cleanedQueue = normalizeQueueOnlyState(queueRow.stateJson);
        [queueRow] = await db
          .update(queueSessions)
          .set({ stateJson: cleanedQueue })
          .where(eq(queueSessions.id, queueRow.id))
          .returning();
      }
    }

    const queueSession = toClientSession(queueRow, "queue");
    const roundRobinSession = toClientSession(rrRow, "round_robin");

    const res = NextResponse.json({
      dbConfigured: true,
      mode: "guest",
      userType: "guest",
      session: queueSession,
      queueSession,
      roundRobinSession,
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
    console.error("GET /api/sessions/current error:", err);
    return NextResponse.json(
      { error: "Failed to load session from database." },
      { status: 500 },
    );
  }
}

export async function PUT(req: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { dbConfigured: false, ok: false },
      { status: 503 },
    );
  }

  try {
    const body = (await req.json()) as {
      mode?: SessionMode;
      sessionId?: string;
      title?: string;
      state?: QueueState;
    };

    if (!body.state) {
      return NextResponse.json(
        { error: "Missing session state." },
        { status: 400 },
      );
    }

    const targetMode: SessionMode =
      body.mode === "round_robin" ? "round_robin" : "queue";
    const normalized =
      targetMode === "round_robin"
        ? normalizeRoundRobinWrapperState(body.state)
        : normalizeQueueOnlyState(body.state);

    const db = getDb();
    const orgId = await getAuthenticatedOrgId();
    const now = new Date();

    if (orgId) {
      let target: typeof queueSessions.$inferSelect | undefined;

      if (body.sessionId) {
        const [byId] = await db
          .select()
          .from(queueSessions)
          .where(
            and(
              eq(queueSessions.id, body.sessionId),
              eq(queueSessions.organizationId, orgId),
              eq(queueSessions.mode, targetMode),
              eq(queueSessions.status, "active"),
            ),
          )
          .limit(1);
        target = byId;
      }

      if (!target) {
        const [latest] = await db
          .select()
          .from(queueSessions)
          .where(
            and(
              eq(queueSessions.organizationId, orgId),
              eq(queueSessions.mode, targetMode),
              eq(queueSessions.status, "active"),
            ),
          )
          .orderBy(desc(queueSessions.updatedAt))
          .limit(1);
        target = latest;
      }

      if (!target) {
        [target] = await db
          .insert(queueSessions)
          .values({
            organizationId: orgId,
            mode: targetMode,
            shareToken: generateShareToken(),
            title:
              body.title?.trim() || defaultTitleForMode(targetMode, false),
            status: "active",
            stateJson: normalized,
          })
          .returning();
      } else {
        [target] = await db
          .update(queueSessions)
          .set({
            stateJson: normalized,
            ...(body.title?.trim() ? { title: body.title.trim() } : {}),
            updatedAt: now,
          })
          .where(eq(queueSessions.id, target.id))
          .returning();
      }

      await syncSessionMatchResultsAndStats({
        organizationId: orgId,
        sessionId: target.id,
        state: normalized,
        mode: targetMode,
      });

      return NextResponse.json({
        ok: true,
        session: {
          id: target.id,
          mode: targetMode,
          title: target.title,
          shareToken: target.shareToken,
          updatedAt: target.updatedAt.toISOString(),
        },
      });
    }

    // Guest mode
    const guest = await getOrCreateGuestToken();
    let target: typeof queueSessions.$inferSelect | undefined;

    if (body.sessionId) {
      const [byId] = await db
        .select()
        .from(queueSessions)
        .where(
          and(
            eq(queueSessions.id, body.sessionId),
            eq(queueSessions.guestToken, guest.token),
            eq(queueSessions.mode, targetMode),
            eq(queueSessions.status, "active"),
          ),
        )
        .limit(1);
      target = byId;
    }

    if (!target) {
      const [latest] = await db
        .select()
        .from(queueSessions)
        .where(
          and(
            eq(queueSessions.guestToken, guest.token),
            eq(queueSessions.mode, targetMode),
            eq(queueSessions.status, "active"),
          ),
        )
        .orderBy(desc(queueSessions.updatedAt))
        .limit(1);
      target = latest;
    }

    if (!target) {
      [target] = await db
        .insert(queueSessions)
        .values({
          guestToken: guest.token,
          mode: targetMode,
          shareToken: generateShareToken(),
          title: body.title?.trim() || defaultTitleForMode(targetMode, true),
          status: "active",
          stateJson: normalized,
        })
        .returning();
    } else {
      [target] = await db
        .update(queueSessions)
        .set({
          stateJson: normalized,
          ...(body.title?.trim() ? { title: body.title.trim() } : {}),
          updatedAt: now,
        })
        .where(eq(queueSessions.id, target.id))
        .returning();
    }

    const res = NextResponse.json({
      ok: true,
      session: {
        id: target.id,
        mode: targetMode,
        title: target.title,
        shareToken: target.shareToken,
        updatedAt: target.updatedAt.toISOString(),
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
    console.error("PUT /api/sessions/current error:", err);
    return NextResponse.json(
      { error: "Failed to save session." },
      { status: 500 },
    );
  }
}
