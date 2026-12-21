import { NextResponse } from "next/server";
import { getAdSenseClientId, normalizeAdSensePublisherId } from "@/lib/ads";

export const dynamic = "force-dynamic";

export async function GET() {
  const pubId = normalizeAdSensePublisherId(
    process.env.ADSENSE_PUBLISHER_ID || getAdSenseClientId(),
  );

  if (!pubId) {
    return new NextResponse("ads.txt is not configured yet.\n", {
      status: 404,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }

  const body = `google.com, ${pubId}, DIRECT, f08c47fec0942fa0\n`;
  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
