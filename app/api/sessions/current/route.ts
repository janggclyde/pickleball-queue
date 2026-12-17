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
import type { QueueState } from "@/lib/types";

const EMPTY_STATE: QueueState = {
  players: [],
  lockedPairs: [],
  rounds: [],
  courtCount: 1,
  discriminationMode: false,
  discriminatedIds: [],
  allowDiscriminationMixups: true,
  departedPlayerNames: {},
};

function normalizeState(raw: Partial<QueueState> | null | undefined): QueueState {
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
    ...(raw?.roundRobin && typeof raw.roundRobin === "object"
      ? { roundRobin: raw.roundRobin }
      : {}),
  };
}

export async function GET() {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { dbConfigured: false, session: null },
      { status: 200 },
    );
  }

  try {
    const db = getDb();
    const orgId = await getAuthenticatedOrgId();

    if (orgId) {
      let [session] = await db
        .select()
        .from(queueSessions)
        .where(
          and(
            eq(queueSessions.organizationId, orgId),
            eq(queueSessions.status, "active"),
          ),
        )
        .orderBy(desc(queueSessions.updatedAt))
        .limit(1);

      if (!session) {
        [session] = await db
          .insert(queueSessions)
          .values({
            organizationId: orgId,
            shareToken: generateShareToken(),
            title: `Session • ${new Date().toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            })}`,
            status: "active",
            stateJson: EMPTY_STATE,
          })
          .returning();
      }

      return NextResponse.json({
        dbConfigured: true,
        mode: "organization",
        session: {
          id: session.id,
          title: session.title,
          shareToken: session.shareToken,
          status: session.status,
          state: normalizeState(session.stateJson),
          updatedAt: session.updatedAt.toISOString(),
        },
      });
    }

    // Guest mode backed by DB
    const guest = await getOrCreateGuestToken();
    let [session] = await db
      .select()
      .from(queueSessions)
      .where(
        and(
          eq(queueSessions.guestToken, guest.token),
          eq(queueSessions.status, "active"),
        ),
      )
      .orderBy(desc(queueSessions.updatedAt))
      .limit(1);

    if (!session) {
      [session] = await db
        .insert(queueSessions)
        .values({
          guestToken: guest.token,
          shareToken: generateShareToken(),
          title: `Guest Queue • ${new Date().toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          })}`,
          status: "active",
          stateJson: EMPTY_STATE,
        })
        .returning();
    }

    const res = NextResponse.json({
      dbConfigured: true,
      mode: "guest",
      session: {
        id: session.id,
        title: session.title,
        shareToken: session.shareToken,
        status: session.status,
        state: normalizeState(session.stateJson),
        updatedAt: session.updatedAt.toISOString(),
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

    const normalized = normalizeState(body.state);
    const db = getDb();
    const orgId = await getAuthenticatedOrgId();
    const now = new Date();

    if (orgId) {
      let [target] = await db
        .select()
        .from(queueSessions)
        .where(
          and(
            eq(queueSessions.organizationId, orgId),
            eq(queueSessions.status, "active"),
          ),
        )
        .orderBy(desc(queueSessions.updatedAt))
        .limit(1);

      if (!target) {
        [target] = await db
          .insert(queueSessions)
          .values({
            organizationId: orgId,
            shareToken: generateShareToken(),
            title:
              body.title?.trim() ||
              `Session • ${new Date().toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
              })}`,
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
      });

      return NextResponse.json({
        ok: true,
        session: {
          id: target.id,
          title: target.title,
          shareToken: target.shareToken,
          updatedAt: target.updatedAt.toISOString(),
        },
      });
    }

    // Guest mode
    const guest = await getOrCreateGuestToken();
    let [target] = await db
      .select()
      .from(queueSessions)
      .where(
        and(
          eq(queueSessions.guestToken, guest.token),
          eq(queueSessions.status, "active"),
        ),
      )
      .orderBy(desc(queueSessions.updatedAt))
      .limit(1);

    if (!target) {
      [target] = await db
        .insert(queueSessions)
        .values({
          guestToken: guest.token,
          shareToken: generateShareToken(),
          title:
            body.title?.trim() ||
            `Guest Queue • ${new Date().toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            })}`,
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
