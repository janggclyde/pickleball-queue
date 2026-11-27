import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { organizations } from "@/db/schema";
import { ORG_COOKIE_NAME, signOrgToken, verifyPassword } from "@/lib/auth";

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
    };
    const email = (body.email || "").trim().toLowerCase();
    const password = body.password || "";

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 },
      );
    }

    const db = getDb();
    const [org] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.email, email))
      .limit(1);

    if (!org || !verifyPassword(password, org.passwordHash)) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 },
      );
    }

    const token = signOrgToken(org.id);
    const res = NextResponse.json({
      organization: {
        id: org.id,
        name: org.name,
        slug: org.slug,
        email: org.email,
        publicShareEnabled: org.publicShareEnabled,
      },
    });

    res.cookies.set(ORG_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    return res;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Sign in failed." }, { status: 500 });
  }
}
