import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { organizations, queueSessions } from "@/db/schema";
import {
  ORG_COOKIE_NAME,
  deriveOrgNameFromEmail,
  generateShareToken,
  generateSlug,
  hashPassword,
  signOrgToken,
} from "@/lib/auth";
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

export async function POST(req: Request) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json(
      { error: "Database is not configured (DATABASE_URL missing)." },
      { status: 503 },
    );
  }

  try {
    const body = (await req.json()) as {
      email?: string;
      password?: string;
      name?: string;
    };

    const email = (body.email || "").trim().toLowerCase();
    const password = body.password || "";
    const rawName = (body.name || "").trim();

    if (!email || !email.includes("@")) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 },
      );
    }
    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters." },
        { status: 400 },
      );
    }

    const db = getDb();
    const existing = await db
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.email, email))
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json(
        { error: "An organization with this email already exists." },
        { status: 409 },
      );
    }

    const orgName = rawName || deriveOrgNameFromEmail(email);
    const slug = generateSlug(orgName);
    const passwordHash = hashPassword(password);

    const [createdOrg] = await db
      .insert(organizations)
      .values({
        name: orgName,
        slug,
        email,
        passwordHash,
        publicShareEnabled: true,
      })
      .returning();

    await db.insert(queueSessions).values({
      organizationId: createdOrg.id,
      shareToken: generateShareToken(),
      title: `Session • ${new Date().toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      })}`,
      status: "active",
      stateJson: EMPTY_STATE,
    });

    const token = signOrgToken(createdOrg.id);
    const res = NextResponse.json(
      {
        organization: {
          id: createdOrg.id,
          name: createdOrg.name,
          slug: createdOrg.slug,
          email: createdOrg.email,
          publicShareEnabled: createdOrg.publicShareEnabled,
        },
      },
      { status: 201 },
    );

    res.cookies.set(ORG_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    return res;
  } catch (err) {
    console.error("Register org error:", err);
    return NextResponse.json(
      { error: "Failed to create organization." },
      { status: 500 },
    );
  }
}
