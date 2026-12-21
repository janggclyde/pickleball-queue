import type { AdPlacement } from "@/lib/types";

export const AD_PLACEMENT_OPTIONS: {
  value: AdPlacement;
  label: string;
  description: string;
}[] = [
  {
    value: "share_banner",
    label: "Public Live Share Banner (/share)",
    description:
      "Shown at the top of public QR-shared live sessions for all players viewing courts.",
  },
  {
    value: "home_footer",
    label: "Main App Footer (/ — Guests Only)",
    description:
      "Non-intrusive footer banner on the main generator. Automatically hidden for signed-in Organizations.",
  },
];

export const VALID_AD_PLACEMENTS = new Set<AdPlacement>([
  "home_footer",
  "share_banner",
]);

export function isValidAdPlacement(value: unknown): value is AdPlacement {
  return (
    typeof value === "string" &&
    VALID_AD_PLACEMENTS.has(value as AdPlacement)
  );
}

export function normalizePlacements(input: unknown): AdPlacement[] {
  if (!Array.isArray(input)) return [];
  const unique = new Set<AdPlacement>();
  for (const item of input) {
    if (isValidAdPlacement(item)) {
      unique.add(item);
    }
  }
  return [...unique];
}

export function validateSafeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  );
}

export interface SchedulableCampaign {
  id: string;
  isActive: boolean;
  placements: AdPlacement[];
  weight: number;
  startsAt: Date | string | null;
  endsAt: Date | string | null;
}

export function isCampaignEligibleForPlacement(
  campaign: SchedulableCampaign,
  placement: AdPlacement,
  now: Date = new Date(),
): boolean {
  if (!campaign.isActive) return false;
  if (!Array.isArray(campaign.placements)) return false;
  if (!campaign.placements.includes(placement)) return false;

  if (campaign.startsAt) {
    const start =
      campaign.startsAt instanceof Date
        ? campaign.startsAt
        : new Date(campaign.startsAt);
    if (!Number.isNaN(start.getTime()) && start > now) {
      return false;
    }
  }

  if (campaign.endsAt) {
    const end =
      campaign.endsAt instanceof Date
        ? campaign.endsAt
        : new Date(campaign.endsAt);
    if (!Number.isNaN(end.getTime()) && end < now) {
      return false;
    }
  }

  return true;
}

export function getCampaignLifecycleStatus(
  campaign: Pick<SchedulableCampaign, "isActive" | "startsAt" | "endsAt">,
  now: Date = new Date(),
): "live" | "scheduled" | "ended" | "paused" {
  if (!campaign.isActive) return "paused";
  if (campaign.startsAt) {
    const start = new Date(campaign.startsAt);
    if (!Number.isNaN(start.getTime()) && start > now) return "scheduled";
  }
  if (campaign.endsAt) {
    const end = new Date(campaign.endsAt);
    if (!Number.isNaN(end.getTime()) && end < now) return "ended";
  }
  return "live";
}

export function pickWeightedCampaign<T extends { weight: number }>(
  campaigns: T[],
): T | null {
  if (campaigns.length === 0) return null;
  if (campaigns.length === 1) return campaigns[0];

  const weights = campaigns.map((c) => Math.max(1, Math.floor(c.weight || 1)));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  let threshold = Math.random() * totalWeight;

  for (let i = 0; i < campaigns.length; i++) {
    threshold -= weights[i];
    if (threshold <= 0) {
      return campaigns[i];
    }
  }

  return campaigns[campaigns.length - 1];
}

export function computeCtr(clicks: number, impressions: number): number {
  if (!impressions || impressions <= 0) return 0;
  return Number(((clicks / impressions) * 100).toFixed(2));
}

export const DEFAULT_ADSENSE_CLIENT_ID = "ca-pub-6625259626825769";
export const DEFAULT_ADSENSE_SLOT_ID = "7640692885";

export function getAdSenseClientId(): string {
  return (
    process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID?.trim() ||
    DEFAULT_ADSENSE_CLIENT_ID
  );
}

export function normalizeAdSensePublisherId(raw?: string | null): string | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;
  if (/^ca-pub-\d{8,}$/i.test(trimmed)) {
    return trimmed.replace(/^ca-/i, "").toLowerCase();
  }
  if (/^pub-\d{8,}$/i.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  return null;
}

export function getPublicAdSenseSlotId(placement: AdPlacement): string | null {
  const clientId = getAdSenseClientId();
  if (!clientId) return null;
  const slotId =
    placement === "share_banner"
      ? (process.env.NEXT_PUBLIC_ADSENSE_SLOT_SHARE_BANNER || "").trim()
      : (process.env.NEXT_PUBLIC_ADSENSE_SLOT_HOME_FOOTER || "").trim();
  return slotId || DEFAULT_ADSENSE_SLOT_ID;
}
