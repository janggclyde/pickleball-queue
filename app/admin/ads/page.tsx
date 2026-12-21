import type { Metadata } from "next";
import { AdminAdsDashboard } from "@/components/AdminAdsDashboard";

export const metadata: Metadata = {
  title: "Sponsor Ads Admin – Pickleball Queue Generator",
  robots: {
    index: false,
    follow: false,
  },
};

export default function AdminAdsPage() {
  return <AdminAdsDashboard />;
}
