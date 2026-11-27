import React from "react";
import { PublicShowcaseView } from "@/components/PublicShowcaseView";

export default async function PublicOrgPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <PublicShowcaseView endpoint={`/api/public/org/${slug}`} />;
}
