"use client";

import React, { useState } from "react";
import {
  Award,
  Check,
  Crown,
  Flame,
  History,
  KeyRound,
  Pencil,
  Sparkles,
  Trash2,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import type { HallOfFameSummary } from "@/lib/org-stats";
import type {
  OrgPlayerProfile,
  OrgSummary,
  SessionPlayer,
  SessionSummary,
} from "@/lib/types";
import { getValorantRank } from "@/lib/valorant";
import { PlayerCard } from "./PlayerCard";
import { ValorantRankBadge } from "./ValorantRankBadge";

interface OrgHubPanelProps {
  organization: OrgSummary;
  standings: OrgPlayerProfile[];
  hallOfFame: HallOfFameSummary | null;
  sessions: SessionSummary[];
  activeSessionPlayers: SessionPlayer[];
  generatingAvatarIds: Record<string, boolean>;
  storageConfigured: boolean;
  onAddOrgPlayers: (namesInput: string) => Promise<void>;
  onRenameOrgPlayer: (playerId: string, name: string) => Promise<void>;
  onDeleteOrgPlayer: (playerId: string) => Promise<void>;
  onUploadAvatar: (playerId: string, file: File) => Promise<void>;
  onToggleCheckIn: (member: OrgPlayerProfile) => void;
  onCheckInMany: (memberIds: string[]) => void;
  onUpdateOrgSettings: (updates: {
    name?: string;
    publicShareEnabled?: boolean;
    email?: string;
    currentPassword?: string;
    newPassword?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

export function OrgHubPanel({
  organization,
  standings,
  hallOfFame,
  sessions,
  activeSessionPlayers,
  generatingAvatarIds,
  storageConfigured,
  onAddOrgPlayers,
  onRenameOrgPlayer,
  onDeleteOrgPlayer,
  onUploadAvatar,
  onToggleCheckIn,
  onCheckInMany,
  onUpdateOrgSettings,
}: OrgHubPanelProps) {
  const [subTab, setSubTab] = useState<
    "standings" | "hall_of_fame" | "roster" | "history"
  >("standings");
  const [sortBy, setSortBy] = useState<
    "rr" | "winRate" | "wins" | "gamesPlayed"
  >("rr");
  const [newMemberInput, setNewMemberInput] = useState("");
  const [editingOrgName, setEditingOrgName] = useState(false);
  const [orgNameDraft, setOrgNameDraft] = useState(organization.name);
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [playerNameDraft, setPlayerNameDraft] = useState("");
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [emailDraft, setEmailDraft] = useState(organization.email);
  const [currentPasswordDraft, setCurrentPasswordDraft] = useState("");
  const [newPasswordDraft, setNewPasswordDraft] = useState("");
  const [confirmPasswordDraft, setConfirmPasswordDraft] = useState("");
  const [accountError, setAccountError] = useState<string | null>(null);
  const [savingAccount, setSavingAccount] = useState(false);

  const openAccountSettings = () => {
    setEmailDraft(organization.email);
    setCurrentPasswordDraft("");
    setNewPasswordDraft("");
    setConfirmPasswordDraft("");
    setAccountError(null);
    setShowAccountModal(true);
  };

  const handleSaveAccountSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccountError(null);

    const trimmedEmail = emailDraft.trim().toLowerCase();
    const emailChanged = trimmedEmail !== organization.email.toLowerCase();
    const passwordChanged = newPasswordDraft.length > 0;

    if (!emailChanged && !passwordChanged) {
      setAccountError("Enter a new email or a new password to update.");
      return;
    }
    if (!currentPasswordDraft) {
      setAccountError("Please enter your current password to confirm changes.");
      return;
    }
    if (emailChanged && !trimmedEmail.includes("@")) {
      setAccountError("Please enter a valid email address.");
      return;
    }
    if (passwordChanged) {
      if (newPasswordDraft.length < 6) {
        setAccountError("New password must be at least 6 characters.");
        return;
      }
      if (newPasswordDraft !== confirmPasswordDraft) {
        setAccountError("New password and confirmation do not match.");
        return;
      }
    }

    setSavingAccount(true);
    try {
      const result = await onUpdateOrgSettings({
        ...(emailChanged ? { email: trimmedEmail } : {}),
        ...(passwordChanged ? { newPassword: newPasswordDraft } : {}),
        currentPassword: currentPasswordDraft,
      });
      if (!result.ok) {
        setAccountError(result.error || "Failed to update account settings.");
        return;
      }
      setShowAccountModal(false);
    } finally {
      setSavingAccount(false);
    }
  };

  const checkedInOrgIds = new Set(
    activeSessionPlayers
      .map((p) => p.orgPlayerId)
      .filter((id): id is string => Boolean(id)),
  );

  const archivedSessions = sessions.filter(
    (s) =>
      s.status !== "active" &&
      s.playerCount > 0 &&
      (s.gamesPlayed ?? 0) > 0,
  );

  const sortedStandings = [...standings].sort((a, b) => {
    if (sortBy === "winRate") {
      if (b.winRate !== a.winRate) return b.winRate - a.winRate;
      return b.gamesPlayed - a.gamesPlayed;
    }
    if (sortBy === "wins") {
      if (b.wins !== a.wins) return b.wins - a.wins;
      return b.winRate - a.winRate;
    }
    if (sortBy === "gamesPlayed") {
      if (b.gamesPlayed !== a.gamesPlayed) return b.gamesPlayed - a.gamesPlayed;
      return b.rr - a.rr;
    }
    if (b.rr !== a.rr) return b.rr - a.rr;
    return b.wins - a.wins;
  });

  const handleCreateMembers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberInput.trim()) return;
    await onAddOrgPlayers(newMemberInput);
    setNewMemberInput("");
  };

  return (
    <div className="space-y-6">
      {/* Organization Banner */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 card-shadow flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            {editingOrgName ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (orgNameDraft.trim()) {
                    await onUpdateOrgSettings({ name: orgNameDraft.trim() });
                  }
                  setEditingOrgName(false);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={orgNameDraft}
                  onChange={(e) => setOrgNameDraft(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-[#3e6b39] text-sm font-bold outline-none"
                  autoFocus
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-xl bg-[#3e6b39] text-white text-xs font-bold cursor-pointer"
                >
                  Save
                </button>
              </form>
            ) : (
              <>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight truncate">
                  {organization.name}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setOrgNameDraft(organization.name);
                    setEditingOrgName(true);
                  }}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
                  title="Rename Organization"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
          <p className="text-xs text-slate-500">
            {standings.length} members &bull; {checkedInOrgIds.size} checked in
            to active session &bull; {organization.email}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openAccountSettings}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
            Account Settings
          </button>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
        {[
          { id: "standings", label: "Standings & Ranks", icon: Award },
          { id: "hall_of_fame", label: "Hall of Fame", icon: Trophy },
          {
            id: "roster",
            label: `Player Cards (${standings.length})`,
            icon: Users,
          },
          {
            id: "history",
            label: `Past Sessions (${archivedSessions.length})`,
            icon: History,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as typeof subTab)}
              className={`inline-flex items-center justify-center sm:justify-start gap-2 px-3 sm:px-4 py-2.5 rounded-2xl text-xs font-extrabold transition cursor-pointer truncate ${
                active
                  ? "bg-[#3e6b39] text-white shadow-sm"
                  : "bg-white text-slate-600 hover:bg-slate-50 border border-slate-200"
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${active ? "text-[#e2f13c]" : "text-[#3e6b39]"}`}
              />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: STANDINGS */}
      {subTab === "standings" && (
        <div className="bg-white rounded-3xl p-4 sm:p-6 border border-slate-200 card-shadow space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                <Award className="w-5 h-5 text-[#3e6b39]" />
                Organization Standings
              </h3>
              <p className="text-xs text-slate-500">
                Rank Rating (RR) climbs +25 RR per win (+5 bonus on 3+ win
                streaks) and -15 RR per loss.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-slate-400 font-semibold mr-1">Sort:</span>
              {(
                [
                  ["rr", "Rank / RR"],
                  ["winRate", "Win Rate"],
                  ["wins", "Wins"],
                  ["gamesPlayed", "Played"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSortBy(key)}
                  className={`px-3 py-1.5 rounded-xl font-bold transition cursor-pointer ${
                    sortBy === key
                      ? "bg-[#e2f13c] text-[#3e6b39] border border-[#3e6b39]/40"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {sortedStandings.length === 0 ? (
            <div className="text-center py-12 bg-[#f0f4f0]/40 rounded-2xl border border-dashed border-[#3e6b39]/25">
              <Users className="w-10 h-10 text-[#3e6b39]/40 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-700">
                No members in this Organization yet
              </p>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                Add players in the Player Cards tab or directly from the Queue
                Board.
              </p>
              <button
                type="button"
                onClick={() => setSubTab("roster")}
                className="px-4 py-2 rounded-xl bg-[#3e6b39] text-white text-xs font-bold cursor-pointer"
              >
                Add Organization Players
              </button>
            </div>
          ) : (
            <>
              {/* Mobile Standings Cards (< md) */}
              <div className="md:hidden space-y-2.5">
                {sortedStandings.map((member, idx) => {
                  const isCheckedIn = checkedInOrgIds.has(member.id);
                  const peak = getValorantRank(member.peakRr);
                  return (
                    <div
                      key={`mobile-standing-${member.id}`}
                      className="rounded-2xl border border-slate-200/90 bg-slate-50/50 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="text-xs font-black text-slate-400 w-5 text-center shrink-0">
                            #{idx + 1}
                          </span>
                          <div className="w-10 h-10 rounded-xl overflow-hidden bg-slate-800 text-white flex items-center justify-center font-black text-xs shrink-0 border border-slate-200">
                            {member.avatarUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={member.avatarUrl}
                                alt={member.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              member.name.slice(0, 2).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-slate-900 flex items-center gap-1.5 truncate">
                              <span className="truncate">{member.name}</span>
                              {member.winStreak >= 3 && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-orange-600 bg-orange-50 px-1.5 py-0.5 rounded-full shrink-0">
                                  <Flame className="w-3 h-3" />
                                  {member.winStreak}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              Peak: {peak.label} &bull; {member.gamesPlayed} matches
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onToggleCheckIn(member)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer shrink-0 ${
                            isCheckedIn
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-[#3e6b39] hover:bg-[#2e5229] text-white"
                          }`}
                        >
                          {isCheckedIn ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              In
                            </>
                          ) : (
                            <>
                              <UserPlus className="w-3.5 h-3.5" />
                              Check In
                            </>
                          )}
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                        <ValorantRankBadge rr={member.rr} size="sm" />
                        <div className="flex items-center gap-2 text-xs font-mono">
                          <span className="font-bold text-slate-800">
                            {member.wins}W-{member.losses}L
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-[#e2f13c]/60 text-[#3e6b39] font-extrabold text-[11px]">
                            {member.winRate}%
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Standings Table (md+) */}
              <div className="hidden md:block overflow-x-auto rounded-2xl border border-slate-100">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#f0f4f0]/80 text-[#3e6b39] font-extrabold uppercase tracking-wider border-b border-slate-100">
                    <tr>
                      <th className="px-4 py-3">#</th>
                      <th className="px-4 py-3">Player</th>
                      <th className="px-4 py-3">Rank</th>
                      <th className="px-4 py-3 text-center">W - L</th>
                      <th className="px-4 py-3 text-center">Win Rate</th>
                      <th className="px-4 py-3 text-center">Played</th>
                      <th className="px-4 py-3 text-right">Today&apos;s Queue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sortedStandings.map((member, idx) => {
                      const isCheckedIn = checkedInOrgIds.has(member.id);
                      const peak = getValorantRank(member.peakRr);
                      return (
                        <tr
                          key={member.id}
                          className="hover:bg-[#f0f4f0]/30 transition"
                        >
                          <td className="px-4 py-3 font-black text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <div className="w-9 h-9 rounded-xl overflow-hidden bg-slate-800 text-white flex items-center justify-center font-black text-xs shrink-0 border border-slate-200">
                                {member.avatarUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={member.avatarUrl}
                                    alt={member.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  member.name.slice(0, 2).toUpperCase()
                                )}
                              </div>
                              <div>
                                <div className="font-bold text-slate-900 flex items-center gap-1.5">
                                  {member.name}
                                  {member.winStreak >= 3 && (
                                    <span className="inline-flex items-center gap-0.5 text-[10px] font-black text-orange-600 bg-orange-50 px-1.5 py-0.5 rounded-full">
                                      <Flame className="w-3 h-3" />
                                      {member.winStreak}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  Peak: {peak.label}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <ValorantRankBadge rr={member.rr} size="sm" />
                          </td>
                          <td className="px-4 py-3 text-center font-mono font-bold text-slate-800">
                            {member.wins}W - {member.losses}L
                          </td>
                          <td className="px-4 py-3 text-center">
                            <span className="px-2 py-0.5 rounded-full bg-[#e2f13c]/45 text-[#3e6b39] font-mono font-extrabold">
                              {member.winRate}%
                            </span>
                          </td>
                          <td className="px-4 py-3 text-center font-mono text-slate-600">
                            {member.gamesPlayed}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => onToggleCheckIn(member)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                                isCheckedIn
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-red-50 hover:text-red-600 hover:border-red-200"
                                  : "bg-[#3e6b39] hover:bg-[#2e5229] text-white"
                              }`}
                            >
                              {isCheckedIn ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  Checked In
                                </>
                              ) : (
                                <>
                                  <UserPlus className="w-3.5 h-3.5" />
                                  Check In
                                </>
                              )}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: HALL OF FAME */}
      {subTab === "hall_of_fame" && (
        <div className="space-y-6">
          <div className="bg-gradient-to-br from-[#233d20] via-[#3e6b39] to-[#1e351b] rounded-3xl p-5 sm:p-7 text-white shadow-lg border border-[#2e5229]">
            <div className="flex items-center gap-2.5 mb-2">
              <Crown className="w-6 h-6 text-[#e2f13c]" />
              <h3 className="text-xl font-black tracking-tight">
                {organization.name} Hall of Fame
              </h3>
            </div>
            <p className="text-xs text-white/75 mb-6">
              Top-ranked champions and standout award winners across all
              recorded Organization sessions.
            </p>

            {!hallOfFame || hallOfFame.podium.length === 0 ? (
              <div className="bg-black/25 border border-white/10 rounded-2xl p-8 text-center text-xs text-white/75">
                Play and record at least one match to crown your Hall of Fame
                champions!
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                {hallOfFame.podium.map((player, idx) => (
                  <div
                    key={player.id}
                    className={
                      idx === 0 ? "sm:order-2 sm:-translate-y-2" : idx === 1 ? "sm:order-1" : "sm:order-3"
                    }
                  >
                    <PlayerCard
                      player={player}
                      rankPosition={idx + 1}
                      canEditAvatar={false}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {hallOfFame && hallOfFame.awards.length > 0 && (
            <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 card-shadow">
              <h4 className="text-base font-extrabold text-slate-900 mb-4 flex items-center gap-2">
                <Trophy className="w-4.5 h-4.5 text-[#3e6b39]" />
                Spotlight Awards
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {hallOfFame.awards.map((award) => (
                  <PlayerCard
                    key={award.key}
                    player={award.player}
                    awardTitle={award.title}
                    awardMetric={award.metricLabel}
                    compact
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PLAYER CARDS & CHECK-IN */}
      {subTab === "roster" && (
        <div className="space-y-5">
          <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 card-shadow space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-[#3e6b39]" />
                  Organization Roster &amp; Player Cards
                </h3>
                <p className="text-xs text-slate-500">
                  Upload any player photo to customize their Player Card, and
                  check in who&apos;s playing today.
                </p>
              </div>
              {standings.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onCheckInMany(
                      standings
                        .filter((m) => !checkedInOrgIds.has(m.id))
                        .map((m) => m.id),
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#f0f4f0] hover:bg-[#e2f13c]/40 text-[#3e6b39] text-xs font-bold border border-[#3e6b39]/20 cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  Check In All Remaining
                </button>
              )}
            </div>

            {!storageConfigured && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-xs text-amber-900">
                <strong>Player Card photo upload setup note:</strong>{" "}
                <code className="font-mono bg-amber-100 px-1 rounded">
                  SUPABASE_URL
                </code>{" "}
                and{" "}
                <code className="font-mono bg-amber-100 px-1 rounded">
                  SUPABASE_SERVICE_ROLE_KEY
                </code>{" "}
                must be set in{" "}
                <code className="font-mono bg-amber-100 px-1 rounded">
                  .env.local
                </code>{" "}
                for photo uploads.
              </div>
            )}

            <form
              onSubmit={handleCreateMembers}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                placeholder="Add Organization members (e.g. Alex, Sam, Jordan)"
                value={newMemberInput}
                onChange={(e) => setNewMemberInput(e.target.value)}
                className="flex-1 px-4 py-2.5 bg-slate-50 border border-slate-200 focus:border-[#3e6b39] focus:bg-white rounded-xl text-sm outline-none"
              />
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-[#e2f13c] hover:bg-[#d6e534] text-[#3e6b39] border-2 border-[#3e6b39] text-xs font-black uppercase tracking-wider cursor-pointer shrink-0"
              >
                + Add to Org
              </button>
            </form>
          </div>

          <div className="grid grid-cols-1 xs:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {standings.map((member, idx) => {
              const isCheckedIn = checkedInOrgIds.has(member.id);
              return (
                <div key={member.id} className="space-y-2">
                  <PlayerCard
                    player={member}
                    rankPosition={idx + 1}
                    canEditAvatar
                    isGeneratingAvatar={Boolean(generatingAvatarIds[member.id])}
                    onUploadAvatar={(pid, file) => onUploadAvatar(pid, file)}
                  />

                  <div className="bg-white rounded-2xl border border-slate-200 px-3 py-2 flex items-center justify-between gap-1.5 shadow-2xs">
                    <button
                      type="button"
                      onClick={() => onToggleCheckIn(member)}
                      className={`flex-1 py-1.5 px-2 rounded-xl text-[11px] font-bold transition cursor-pointer flex items-center justify-center gap-1 ${
                        isCheckedIn
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : "bg-[#3e6b39] text-white hover:bg-[#2e5229]"
                      }`}
                    >
                      {isCheckedIn ? (
                        <>
                          <Check className="w-3 h-3" />
                          In Queue
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-3 h-3" />
                          Check In
                        </>
                      )}
                    </button>

                    {editingPlayerId === member.id ? (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (playerNameDraft.trim()) {
                            await onRenameOrgPlayer(
                              member.id,
                              playerNameDraft.trim(),
                            );
                          }
                          setEditingPlayerId(null);
                        }}
                        className="flex items-center gap-1"
                      >
                        <input
                          type="text"
                          value={playerNameDraft}
                          onChange={(e) => setPlayerNameDraft(e.target.value)}
                          className="w-20 px-1.5 py-1 text-xs border rounded-lg"
                          autoFocus
                        />
                        <button
                          type="submit"
                          className="text-[10px] font-bold px-1.5 py-1 bg-[#3e6b39] text-white rounded-lg cursor-pointer"
                        >
                          OK
                        </button>
                      </form>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPlayerId(member.id);
                            setPlayerNameDraft(member.name);
                          }}
                          className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
                          title="Rename member"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteOrgPlayer(member.id)}
                          className="p-1.5 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-600 cursor-pointer"
                          title="Delete member from Organization"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: PAST SESSIONS (ARCHIVED HISTORY ONLY) */}
      {subTab === "history" && (
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 card-shadow space-y-3">
          <div>
            <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <History className="w-5 h-5 text-[#3e6b39]" />
              Past Sessions
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Archived sessions from previous play days. Your live session is on
              the Queue Board.
            </p>
          </div>
          {archivedSessions.length === 0 ? (
            <div className="p-6 rounded-2xl border border-dashed border-slate-200 text-center space-y-1">
              <p className="text-xs font-bold text-slate-600">
                No past sessions archived yet.
              </p>
              <p className="text-[11px] text-slate-400">
                Start a New Session from the Queue Board header to archive your
                current session here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-100 rounded-2xl overflow-hidden">
              {archivedSessions.map((s) => (
                <div
                  key={s.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-slate-900 truncate">
                        {s.title}
                      </span>
                      <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full shrink-0 bg-slate-100 text-slate-600">
                        archived
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {s.playerCount} players &bull; {s.gamesPlayed ?? 0} games
                      {" "}&bull; {s.roundCount} rounds &bull;{" "}
                      {new Date(s.updatedAt).toLocaleDateString()}
                    </div>
                  </div>
                  <a
                    href={`/share/${s.shareToken}`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-2 sm:py-1.5 rounded-xl bg-[#f0f4f0] hover:bg-[#e2f13c]/40 text-[#3e6b39] text-xs font-bold shrink-0 text-center"
                  >
                    View Matchups
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Account Settings Modal (Edit Email & Password) */}
      {showAccountModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
          onClick={() => !savingAccount && setShowAccountModal(false)}
        >
          <div
            className="bg-white rounded-3xl w-full max-w-md border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#3e6b39] text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#e2f13c]" />
                <div>
                  <h3 className="text-base font-black leading-tight">
                    Account Settings
                  </h3>
                  <p className="text-[11px] text-white/75">
                    Update organization login email or password
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !savingAccount && setShowAccountModal(false)}
                className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
                aria-label="Close Account Settings"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveAccountSettings}
              className="p-5 space-y-4"
            >
              {accountError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                  {accountError}
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  Login Email
                </label>
                <input
                  type="email"
                  value={emailDraft}
                  onChange={(e) => setEmailDraft(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-[#3e6b39] text-sm outline-none"
                  placeholder="club@example.com"
                />
              </div>

              <div className="border-t border-slate-100 pt-3 space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Change Password (optional)
                </p>
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 block">
                    New Password
                  </label>
                  <input
                    type="password"
                    value={newPasswordDraft}
                    onChange={(e) => setNewPasswordDraft(e.target.value)}
                    minLength={6}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-[#3e6b39] text-sm outline-none"
                    placeholder="Leave blank to keep current password"
                  />
                </div>
                {newPasswordDraft.length > 0 && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">
                      Confirm New Password
                    </label>
                    <input
                      type="password"
                      value={confirmPasswordDraft}
                      onChange={(e) => setConfirmPasswordDraft(e.target.value)}
                      required
                      minLength={6}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-[#3e6b39] text-sm outline-none"
                      placeholder="Re-enter new password"
                    />
                  </div>
                )}
              </div>

              <div className="border-t border-slate-100 pt-3 space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  Current Password <span className="text-red-500">*</span>
                </label>
                <input
                  type="password"
                  value={currentPasswordDraft}
                  onChange={(e) => setCurrentPasswordDraft(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-[#3e6b39] text-sm outline-none"
                  placeholder="Required to confirm credential changes"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAccountModal(false)}
                  disabled={savingAccount}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAccount}
                  className="px-4 py-2 rounded-xl bg-[#3e6b39] hover:bg-[#335a2f] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {savingAccount ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
