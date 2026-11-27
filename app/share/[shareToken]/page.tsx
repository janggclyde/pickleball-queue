import React from "react";
import { PublicShowcaseView } from "@/components/PublicShowcaseView";

export default async function PublicShareSessionPage({
  params,
}: {
  params: Promise<{ shareToken: string }>;
}) {
  const { shareToken } = await params;
  return <PublicShowcaseView endpoint={`/api/public/share/${shareToken}`} />;
}
