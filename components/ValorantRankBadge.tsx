"use client";

import React from "react";
import { getValorantRank } from "@/lib/valorant";

interface ValorantRankBadgeProps {
  rr: number;
  size?: "sm" | "md" | "lg";
  showRr?: boolean;
}

export function ValorantRankEmblem({
  rr,
  size = "md",
}: {
  rr: number;
  size?: "sm" | "md" | "lg";
}) {
  const rank = getValorantRank(rr);
  const px = size === "lg" ? 44 : size === "md" ? 28 : 20;

  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label={rank.label}
      className="shrink-0 drop-shadow-sm"
    >
      {/* Outer shield/diamond crest */}
      <polygon
        points="20,2 36,12 31,32 20,38 9,32 4,12"
        fill={rank.primaryColor}
        fillOpacity="0.25"
        stroke={rank.secondaryColor}
        strokeWidth="2.2"
      />
      {/* Inner faceted emblem based on tierIndex */}
      {rank.tierIndex >= 6 ? (
        <>
          <polygon
            points="20,7 30,14 26,28 20,33 14,28 10,14"
            fill={rank.primaryColor}
            stroke={rank.secondaryColor}
            strokeWidth="1.5"
          />
          <polygon
            points="20,10 25,18 20,27 15,18"
            fill={rank.secondaryColor}
          />
        </>
      ) : rank.tierIndex >= 3 ? (
        <>
          <polygon
            points="20,8 30,17 20,31 10,17"
            fill={rank.primaryColor}
            stroke={rank.secondaryColor}
            strokeWidth="1.5"
          />
          <circle cx="20" cy="18" r="3.5" fill={rank.secondaryColor} />
        </>
      ) : (
        <polygon
          points="20,10 28,20 20,30 12,20"
          fill={rank.primaryColor}
          stroke={rank.secondaryColor}
          strokeWidth="1.5"
        />
      )}

      {/* Division pips at top */}
      {rank.division && (
        <g>
          {Array.from({ length: rank.division }).map((_, idx) => {
            const total = rank.division!;
            const startX = 20 - ((total - 1) * 5) / 2;
            return (
              <circle
                key={idx}
                cx={startX + idx * 5}
                cy={34}
                r="1.7"
                fill={rank.secondaryColor}
              />
            );
          })}
        </g>
      )}
    </svg>
  );
}

export function ValorantRankBadge({
  rr,
  size = "md",
  showRr = true,
}: ValorantRankBadgeProps) {
  const rank = getValorantRank(rr);

  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-xl border ${rank.borderColor} ${rank.badgeBg} ${rank.badgeText} ${
        size === "lg"
          ? "px-3 py-1.5 text-xs"
          : size === "sm"
            ? "px-2 py-0.5 text-[10px]"
            : "px-2.5 py-1 text-[11px]"
      } font-extrabold tracking-wide shadow-sm`}
    >
      <ValorantRankEmblem rr={rr} size={size === "lg" ? "md" : "sm"} />
      <span>{rank.label}</span>
      {showRr && (
        <span className="opacity-80 font-mono text-[10px]">
          {rank.division ? `${rank.rrInDivision} RR` : `+${rank.rrInDivision}`}
        </span>
      )}
    </div>
  );
}
