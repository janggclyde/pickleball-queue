import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { organizations } from "@/db/schema";
import { getAuthenticatedOrgId } from "@/lib/auth";
import { isSupabaseStorageConfigured } from "@/lib/supabase";
import { isGeminiConfigured } from "@/lib/gemini-avatar";

export async function GET() {
  const capabilities = {
    dbConfigured: isDatabaseConfigured(),
    storageConfigured: isSupabaseStorageConfigured(),
    aiConfigured: isGeminiConfigured(),
  };

  if (!capabilities.dbConfigured) {
    return NextResponse.json({ organization: null, capabilities });
  }

  try {
    const orgId = await getAuthenticatedOrgId();
    if (!orgId) {
      return NextResponse.json({ organization: null, capabilities });
    }

    const db = getDb();
    const [org] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.id, orgId))
      .limit(1);

    if (!org) {
      return NextResponse.json({ organization: null, capabilities });
    }

    return NextResponse.json({
      organization: {
        id: org.id,
        name: org.name,
        slug: org.slug,
        email: org.email,
        publicShareEnabled: org.publicShareEnabled,
      },
      capabilities,
    });
  } catch (err) {
    console.error("Auth me error:", err);
    return NextResponse.json({ organization: null, capabilities });
  }
}
