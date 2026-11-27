import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { organizations } from "@/db/schema";
import { getAuthenticatedOrgId } from "@/lib/auth";

export async function PATCH(req: Request) {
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
      name?: string;
      publicShareEnabled?: boolean;
    };

    const updates: Partial<typeof organizations.$inferInsert> = {};
    if (typeof body.name === "string" && body.name.trim().length > 0) {
      updates.name = body.name.trim();
    }
    if (typeof body.publicShareEnabled === "boolean") {
      updates.publicShareEnabled = body.publicShareEnabled;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: "No valid fields to update." },
        { status: 400 },
      );
    }

    const db = getDb();
    const [updated] = await db
      .update(organizations)
      .set(updates)
      .where(eq(organizations.id, orgId))
      .returning();

    return NextResponse.json({
      organization: {
        id: updated.id,
        name: updated.name,
        slug: updated.slug,
        email: updated.email,
        publicShareEnabled: updated.publicShareEnabled,
      },
    });
  } catch (err) {
    console.error("PATCH /api/org error:", err);
    return NextResponse.json(
      { error: "Failed to update organization." },
      { status: 500 },
    );
  }
}
