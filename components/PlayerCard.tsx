"use client";

import React, { useRef } from "react";
import { Camera, Flame, Loader2, Sparkles, Trophy } from "lucide-react";
import type { OrgPlayerProfile } from "@/lib/types";
import { getValorantRank } from "@/lib/valorant";
import { ValorantRankEmblem } from "./ValorantRankBadge";

interface PlayerCardProps {
  player: OrgPlayerProfile;
  rankPosition?: number;
  canEditAvatar?: boolean;
  isGeneratingAvatar?: boolean;
  onUploadAvatar?: (playerId: string, file: File) => void;
  compact?: boolean;
  awardTitle?: string;
  awardMetric?: string;
}

export function PlayerCard({
  player,
  rankPosition,
  canEditAvatar = false,
  isGeneratingAvatar = false,
  onUploadAvatar,
  compact = false,
  awardTitle,
  awardMetric,
}: PlayerCardProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const rank = getValorantRank(player.rr);
  const isRadiant = rank.tier === "Radiant";

  const initials = player.name
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || "")
    .join("");

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && onUploadAvatar) {
      onUploadAvatar(player.id, file);
    }
    e.target.value = "";
  };

  return (
    <div
      className={`relative rounded-2xl border-2 ${rank.borderColor} bg-gradient-to-br ${rank.bgGradient} p-3.5 shadow-lg ${rank.glowColor} overflow-hidden select-none transition-transform duration-200 hover:-translate-y-0.5`}
    >
      {/* Subtle diagonal esports card pattern */}
      <div
        className="absolute inset-0 opacity-15 pointer-events-none"
        style={{
          backgroundImage:
            "repeating-linear-gradient(135deg, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 2px, transparent 2px, transparent 14px)",
        }}
      />

      {/* Top row: Rank placement / Award tag + Valorant Rank Emblem */}
      <div className="relative z-10 flex items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-1.5 min-w-0">
          {rankPosition !== undefined && (
            <span
              className={`px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider ${
                isRadiant
                  ? "bg-amber-950/90 text-yellow-200"
                  : "bg-black/45 text-white border border-white/15"
              }`}
            >
              #{rankPosition}
            </span>
          )}
          {awardTitle && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider bg-[#e2f13c] text-[#3e6b39] shadow-sm truncate">
              <Trophy className="w-3 h-3 shrink-0" />
              {awardTitle}
            </span>
          )}
          {player.winStreak >= 3 && !awardTitle && (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg text-[10px] font-black bg-orange-500/90 text-white">
              <Flame className="w-3 h-3" />
              {player.winStreak}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <ValorantRankEmblem rr={player.rr} size={compact ? "sm" : "md"} />
        </div>
      </div>

      {/* Center Avatar Portrait */}
      <div className="relative z-10 flex flex-col items-center">
        <div
          className={`relative ${
            compact ? "w-20 h-20" : "w-28 h-28"
          } rounded-2xl overflow-hidden border-2 ${rank.borderColor} bg-slate-900/80 shadow-inner flex items-center justify-center group`}
        >
          {player.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={player.avatarUrl}
              alt={`${player.name} cartoon player card`}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-b from-slate-800 to-slate-950 text-white/85">
              <span
                className={`font-black tracking-tight ${
                  compact ? "text-xl" : "text-3xl"
                }`}
              >
                {initials || "?"}
              </span>
              <span className="text-[9px] uppercase tracking-widest text-white/45 mt-0.5">
                No Card
              </span>
            </div>
          )}

          {isGeneratingAvatar && (
            <div className="absolute inset-0 bg-black/75 backdrop-blur-xs flex flex-col items-center justify-center text-white gap-1.5 p-2 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#e2f13c]" />
              <span className="text-[10px] font-bold leading-tight">
                Cartoonizing...
              </span>
            </div>
          )}

          {canEditAvatar && !isGeneratingAvatar && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={handleFileChange}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute inset-x-0 bottom-0 py-1.5 px-2 bg-black/75 hover:bg-[#3e6b39] text-white text-[10px] font-bold flex items-center justify-center gap-1 transition opacity-95 sm:opacity-0 sm:group-hover:opacity-100 cursor-pointer"
                title={
                  player.avatarUrl
                    ? "Upload new photo & regenerate cartoon card"
                    : "Upload photo to generate cartoon card"
                }
              >
                {player.avatarUrl ? (
                  <>
                    <Sparkles className="w-3 h-3 text-[#e2f13c]" />
                    Regenerate
                  </>
                ) : (
                  <>
                    <Camera className="w-3 h-3 text-[#e2f13c]" />
                    Add Photo
                  </>
                )}
              </button>
            </>
          )}
        </div>

        {/* Name & Rank Label */}
        <h4
          className={`mt-2.5 font-black tracking-tight text-center truncate max-w-full ${
            isRadiant ? "text-amber-950" : "text-white"
          } ${compact ? "text-sm" : "text-base"}`}
        >
          {player.name}
        </h4>

        <div
          className={`text-[11px] font-extrabold uppercase tracking-wider ${
            isRadiant ? "text-amber-900" : "text-white/85"
          }`}
        >
          {rank.label} &bull;{" "}
          <span className="font-mono">
            {rank.division
              ? `${rank.rrInDivision}/100 RR`
              : `+${rank.rrInDivision} RR`}
          </span>
        </div>

        {/* RR Progress Bar */}
        {rank.division && (
          <div className="w-full max-w-[140px] h-1.5 rounded-full bg-black/35 overflow-hidden mt-1.5">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.max(6, rank.rrInDivision)}%`,
                backgroundColor: rank.secondaryColor,
              }}
            />
          </div>
        )}

        {/* Bottom Stats Row */}
        <div
          className={`w-full mt-3 pt-2.5 border-t ${
            isRadiant ? "border-amber-900/20" : "border-white/15"
          } grid grid-cols-2 gap-2 text-center`}
        >
          <div
            className={`rounded-xl py-1 px-2 ${
              isRadiant ? "bg-amber-950/15" : "bg-black/30"
            }`}
          >
            <div
              className={`text-[9px] uppercase font-bold tracking-wider ${
                isRadiant ? "text-amber-900/75" : "text-white/60"
              }`}
            >
              Record
            </div>
            <div
              className={`text-xs font-black font-mono ${
                isRadiant ? "text-amber-950" : "text-white"
              }`}
            >
              {player.wins}W-{player.losses}L
            </div>
          </div>

          <div
            className={`rounded-xl py-1 px-2 ${
              isRadiant ? "bg-amber-950/15" : "bg-black/30"
            }`}
          >
            <div
              className={`text-[9px] uppercase font-bold tracking-wider ${
                isRadiant ? "text-amber-900/75" : "text-white/60"
              }`}
            >
              Win Rate
            </div>
            <div
              className={`text-xs font-black font-mono ${
                isRadiant ? "text-amber-950" : "text-[#e2f13c]"
              }`}
            >
              {player.winRate}%
            </div>
          </div>
        </div>

        {awardMetric && (
          <div className="mt-2 text-[11px] font-bold text-[#e2f13c] bg-black/45 px-2.5 py-1 rounded-lg">
            {awardMetric}
          </div>
        )}
      </div>
    </div>
  );
}
