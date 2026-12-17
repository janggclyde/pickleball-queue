import { NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { organizations } from "@/db/schema";
import {
  getAuthenticatedOrgId,
  hashPassword,
  verifyPassword,
} from "@/lib/auth";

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
      email?: string;
      currentPassword?: string;
      newPassword?: string;
    };

    const db = getDb();
    const updates: Partial<typeof organizations.$inferInsert> = {};

    if (typeof body.name === "string" && body.name.trim().length > 0) {
      updates.name = body.name.trim();
    }
    if (typeof body.publicShareEnabled === "boolean") {
      updates.publicShareEnabled = body.publicShareEnabled;
    }

    const wantsEmailChange = typeof body.email === "string";
    const wantsPasswordChange =
      typeof body.newPassword === "string" && body.newPassword.length > 0;

    if (wantsEmailChange || wantsPasswordChange) {
      const currentPassword = body.currentPassword || "";
      if (!currentPassword) {
        return NextResponse.json(
          { error: "Current password is required to update login credentials." },
          { status: 400 },
        );
      }

      const [existingOrg] = await db
        .select()
        .from(organizations)
        .where(eq(organizations.id, orgId))
        .limit(1);

      if (!existingOrg) {
        return NextResponse.json(
          { error: "Organization not found." },
          { status: 404 },
        );
      }

      if (!verifyPassword(currentPassword, existingOrg.passwordHash)) {
        return NextResponse.json(
          { error: "Current password is incorrect." },
          { status: 403 },
        );
      }

      if (wantsEmailChange) {
        const nextEmail = (body.email || "").trim().toLowerCase();
        if (!nextEmail || !nextEmail.includes("@")) {
          return NextResponse.json(
            { error: "Please enter a valid email address." },
            { status: 400 },
          );
        }

        if (nextEmail !== existingOrg.email) {
          const duplicate = await db
            .select({ id: organizations.id })
            .from(organizations)
            .where(
              and(
                eq(organizations.email, nextEmail),
                ne(organizations.id, orgId),
              ),
            )
            .limit(1);

          if (duplicate.length > 0) {
            return NextResponse.json(
              { error: "That email is already used by another organization." },
              { status: 409 },
            );
          }

          updates.email = nextEmail;
        }
      }

      if (wantsPasswordChange) {
        const nextPassword = body.newPassword || "";
        if (nextPassword.length < 6) {
          return NextResponse.json(
            { error: "New password must be at least 6 characters." },
            { status: 400 },
          );
        }
        updates.passwordHash = hashPassword(nextPassword);
      }
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: "No changes to save." },
        { status: 400 },
      );
    }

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
