export type ValorantTier =
  | "Iron"
  | "Bronze"
  | "Silver"
  | "Gold"
  | "Platinum"
  | "Diamond"
  | "Ascendant"
  | "Immortal"
  | "Radiant";

export interface ValorantRankInfo {
  tier: ValorantTier;
  division: 1 | 2 | 3 | null;
  label: string;
  shortLabel: string;
  rrInDivision: number; // 0..99 (or total RR - 2400 for Radiant)
  totalRr: number;
  tierIndex: number; // 0 (Iron) .. 8 (Radiant)
  primaryColor: string;
  secondaryColor: string;
  bgGradient: string;
  borderColor: string;
  badgeBg: string;
  badgeText: string;
  glowColor: string;
}

interface TierConfig {
  tier: ValorantTier;
  primaryColor: string;
  secondaryColor: string;
  bgGradient: string;
  borderColor: string;
  badgeBg: string;
  badgeText: string;
  glowColor: string;
}

export const VALORANT_TIERS: TierConfig[] = [
  {
    tier: "Iron",
    primaryColor: "#71717a",
    secondaryColor: "#a1a1aa",
    bgGradient: "from-zinc-800 via-zinc-700 to-stone-800",
    borderColor: "border-zinc-400/70",
    badgeBg: "bg-zinc-800/90",
    badgeText: "text-zinc-200",
    glowColor: "shadow-zinc-500/25",
  },
  {
    tier: "Bronze",
    primaryColor: "#b45309",
    secondaryColor: "#d97706",
    bgGradient: "from-amber-950 via-stone-800 to-amber-900",
    borderColor: "border-amber-600/80",
    badgeBg: "bg-amber-950/90",
    badgeText: "text-amber-200",
    glowColor: "shadow-amber-600/30",
  },
  {
    tier: "Silver",
    primaryColor: "#94a3b8",
    secondaryColor: "#e2e8f0",
    bgGradient: "from-slate-800 via-slate-600 to-slate-800",
    borderColor: "border-slate-300/80",
    badgeBg: "bg-slate-700/90",
    badgeText: "text-slate-100",
    glowColor: "shadow-slate-300/30",
  },
  {
    tier: "Gold",
    primaryColor: "#eab308",
    secondaryColor: "#fde047",
    bgGradient: "from-yellow-950 via-amber-800 to-yellow-900",
    borderColor: "border-yellow-400/85",
    badgeBg: "bg-yellow-950/90",
    badgeText: "text-yellow-300",
    glowColor: "shadow-yellow-500/35",
  },
  {
    tier: "Platinum",
    primaryColor: "#06b6d4",
    secondaryColor: "#67e8f9",
    bgGradient: "from-cyan-950 via-teal-800 to-slate-900",
    borderColor: "border-cyan-400/85",
    badgeBg: "bg-cyan-950/90",
    badgeText: "text-cyan-200",
    glowColor: "shadow-cyan-400/35",
  },
  {
    tier: "Diamond",
    primaryColor: "#a855f7",
    secondaryColor: "#e879f9",
    bgGradient: "from-purple-950 via-fuchsia-900 to-indigo-950",
    borderColor: "border-fuchsia-400/85",
    badgeBg: "bg-purple-950/90",
    badgeText: "text-fuchsia-200",
    glowColor: "shadow-fuchsia-500/40",
  },
  {
    tier: "Ascendant",
    primaryColor: "#10b981",
    secondaryColor: "#6ee7b7",
    bgGradient: "from-emerald-950 via-teal-900 to-green-950",
    borderColor: "border-emerald-400/90",
    badgeBg: "bg-emerald-950/90",
    badgeText: "text-emerald-200",
    glowColor: "shadow-emerald-500/40",
  },
  {
    tier: "Immortal",
    primaryColor: "#e11d48",
    secondaryColor: "#fb7185",
    bgGradient: "from-rose-950 via-red-900 to-zinc-950",
    borderColor: "border-rose-500/90",
    badgeBg: "bg-rose-950/90",
    badgeText: "text-rose-200",
    glowColor: "shadow-rose-500/45",
  },
  {
    tier: "Radiant",
    primaryColor: "#fef08a",
    secondaryColor: "#ffffff",
    bgGradient: "from-amber-200 via-yellow-400 to-amber-500",
    borderColor: "border-yellow-200",
    badgeBg: "bg-amber-950/90",
    badgeText: "text-yellow-200",
    glowColor: "shadow-yellow-300/60",
  },
];

export const RR_WIN_GAIN = 25;
export const RR_LOSS_PENALTY = 15;
export const RADIANT_THRESHOLD_RR = 2400; // 8 tiers * 3 divisions * 100 RR

export function getValorantRank(totalRrInput: number): ValorantRankInfo {
  const totalRr = Math.max(0, Math.floor(totalRrInput));

  if (totalRr >= RADIANT_THRESHOLD_RR) {
    const cfg = VALORANT_TIERS[8];
    const radiantRr = totalRr - RADIANT_THRESHOLD_RR;
    return {
      ...cfg,
      division: null,
      label: "Radiant",
      shortLabel: "RAD",
      rrInDivision: radiantRr,
      totalRr,
      tierIndex: 8,
    };
  }

  const tierIndex = Math.min(7, Math.floor(totalRr / 300));
  const remInTier = totalRr % 300;
  const division = (Math.floor(remInTier / 100) + 1) as 1 | 2 | 3;
  const rrInDivision = remInTier % 100;
  const cfg = VALORANT_TIERS[tierIndex];

  return {
    ...cfg,
    division,
    label: `${cfg.tier} ${division}`,
    shortLabel: `${cfg.tier.slice(0, 3).toUpperCase()} ${division}`,
    rrInDivision,
    totalRr,
    tierIndex,
  };
}

export function computeWinRate(wins: number, losses: number): number {
  const total = wins + losses;
  if (total <= 0) return 0;
  return Math.round((wins / total) * 1000) / 10; // 1 decimal place
}
