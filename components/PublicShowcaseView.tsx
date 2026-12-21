"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Archive,
  Award,
  Crown,
  Dices,
  ExternalLink,
  Flame,
  GitMerge,
  Grid,
  Radio,
  RefreshCw,
  Search,
  Swords,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { HallOfFameSummary } from "@/lib/org-stats";
import type {
  OrgPlayerProfile,
  QueueState,
  SessionMode,
  SessionPlayer,
} from "@/lib/types";
import { computeRoundRobinStandings } from "@/lib/round-robin";
import { VALORANT_TIERS, computeWinRate, getValorantRank } from "@/lib/valorant";
import { PlayerCard } from "./PlayerCard";
import { ValorantRankBadge, ValorantRankEmblem } from "./ValorantRankBadge";
import { AdSlot } from "./AdSlot";

interface PublicShowcaseProps {
  endpoint: string;
}

interface PublicSessionPayload {
  id: string;
  mode?: SessionMode;
  title: string;
  status?: "active" | "archived" | string;
  shareToken?: string;
  updatedAt: string;
  state: QueueState;
}

interface PublicPayload {
  viewType?: "session" | "org";
  userType?: "organization" | "guest";
  organization?: {
    id?: string;
    name: string;
    slug: string;
    members?: OrgPlayerProfile[];
    standings?: OrgPlayerProfile[];
    hallOfFame?: HallOfFameSummary;
  } | null;
  standings?: OrgPlayerProfile[];
  hallOfFame?: HallOfFameSummary;
  session?: PublicSessionPayload | null;
  activeQueueSession?: PublicSessionPayload | null;
  activeRoundRobinSession?: PublicSessionPayload | null;
  error?: string;
}

interface SessionStandingRow {
  playerId: string;
  name: string;
  wins: number;
  losses: number;
  gamesPlayed: number;
  winRate: number;
  rank: number;
  rrWins?: number;
  rrLosses?: number;
  elimWins?: number;
  elimLosses?: number;
  elimGames?: number;
  isWildCard?: boolean;
  orgMember?: OrgPlayerProfile;
}

const LIVE_POLL_INTERVAL_MS = 3000;

export function PublicShowcaseView({ endpoint }: PublicShowcaseProps) {
  const isOrgEndpoint = endpoint.includes("/api/public/org/");
  const [data, setData] = useState<PublicPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [activeTab, setActiveTab] = useState<"live" | "standings">(
    isOrgEndpoint ? "standings" : "live",
  );
  const [highlightedPlayerName, setHighlightedPlayerName] = useState<string>("");
  const [playerSearch, setPlayerSearch] = useState<string>("");

  const inFlightRef = useRef(false);

  const viewType: "session" | "org" =
    data?.viewType ?? (isOrgEndpoint ? "org" : "session");
  const session = data?.session ?? null;
  const isArchivedSession =
    viewType === "session" && session?.status === "archived";

  const fetchData = useCallback(
    async (opts?: { initial?: boolean; manual?: boolean }) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      if (opts?.initial) setLoading(true);
      if (opts?.manual) setManualRefreshing(true);

      try {
        const res = await fetch(endpoint, { cache: "no-store" });
        const json = (await res.json()) as PublicPayload;
        if (!res.ok) {
          setError(json.error || "Unable to load shared view.");
        } else {
          setError(null);
          setData(json);
          setLastSyncedAt(new Date());
        }
      } catch {
        if (opts?.initial) {
          setError("Network error while loading shared view.");
        }
      } finally {
        inFlightRef.current = false;
        setLoading(false);
        setManualRefreshing(false);
      }
    },
    [endpoint],
  );

  // Initial fetch
  useEffect(() => {
    void fetchData({ initial: true });
  }, [fetchData]);

  // 3-second real-time polling ONLY when live (frozen automatically for archived/completed sessions)
  useEffect(() => {
    if (isArchivedSession) return;

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchData();
      }
    }, LIVE_POLL_INTERVAL_MS);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        void fetchData();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    window.addEventListener("focus", handleVisibilityOrFocus);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.removeEventListener("focus", handleVisibilityOrFocus);
    };
  }, [fetchData, isArchivedSession]);

  const org = data?.organization || null;
  const orgStandings = useMemo(
    () => data?.standings || org?.standings || [],
    [data?.standings, org?.standings],
  );
  const hallOfFame = data?.hallOfFame || org?.hallOfFame || null;
  const orgMembers = useMemo(
    () => org?.members || orgStandings,
    [org?.members, orgStandings],
  );

  const orgMemberById = useMemo(
    () => new Map(orgMembers.map((m) => [m.id, m])),
    [orgMembers],
  );
  const orgMemberByLowerName = useMemo(
    () => new Map(orgMembers.map((m) => [m.name.trim().toLowerCase(), m])),
    [orgMembers],
  );

  const findLinkedOrgMember = useCallback(
    (p?: { orgPlayerId?: string; name?: string }): OrgPlayerProfile | undefined => {
      if (!p) return undefined;
      if (p.orgPlayerId && orgMemberById.has(p.orgPlayerId)) {
        return orgMemberById.get(p.orgPlayerId);
      }
      if (p.name) {
        return orgMemberByLowerName.get(p.name.trim().toLowerCase());
      }
      return undefined;
    },
    [orgMemberById, orgMemberByLowerName],
  );

  // Strict session mode for `/share/[shareToken]`
  const sessionMode: SessionMode =
    session?.mode === "round_robin" ? "round_robin" : "queue";

  // Choose which queue / roundRobin data applies to the current view
  const queueSessionForLive =
    viewType === "org"
      ? data?.activeQueueSession ?? null
      : sessionMode === "queue"
        ? session
        : null;

  const rrSessionForLive =
    viewType === "org"
      ? data?.activeRoundRobinSession ?? null
      : sessionMode === "round_robin"
        ? session
        : null;

  const rr = rrSessionForLive?.state.roundRobin;

  const resolveQueueName = useCallback(
    (id: string): string => {
      if (!queueSessionForLive) return id;
      return (
        queueSessionForLive.state.players.find((p) => p.id === id)?.name ||
        queueSessionForLive.state.departedPlayerNames?.[id] ||
        "Player"
      );
    },
    [queueSessionForLive],
  );

  const currentQueueRound =
    queueSessionForLive && queueSessionForLive.state.rounds.length > 0
      ? queueSessionForLive.state.rounds[
          queueSessionForLive.state.rounds.length - 1
        ]
      : null;

  const rrPlayerName = useCallback(
    (id: string) => rr?.players.find((p) => p.id === id)?.name || "Player",
    [rr],
  );

  const rrTeamById = useMemo(
    () => new Map((rr?.eliminationTeams || []).map((t) => [t.id, t])),
    [rr?.eliminationTeams],
  );

  const activeRrRound = useMemo(() => {
    if (!rr || rr.rounds.length === 0) return null;
    return (
      rr.rounds.find((r) => r.courts.some((c) => !c.winner)) ??
      rr.rounds[rr.rounds.length - 1]
    );
  }, [rr]);

  // Mode-scoped player list for "Find My Court" (never mixes Queue and Round Robin on a session share!)
  const modeScopedLivePlayerNames = useMemo(() => {
    const set = new Set<string>();
    if (viewType === "session") {
      if (sessionMode === "round_robin") {
        rr?.players.forEach((p) => set.add(p.name));
      } else {
        queueSessionForLive?.state.players.forEach((p) => set.add(p.name));
      }
    } else {
      queueSessionForLive?.state.players.forEach((p) => set.add(p.name));
      rr?.players.forEach((p) => set.add(p.name));
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [viewType, sessionMode, rr?.players, queueSessionForLive?.state.players]);

  const filteredLivePlayerNames = useMemo(() => {
    const q = playerSearch.trim().toLowerCase();
    if (!q) return modeScopedLivePlayerNames;
    return modeScopedLivePlayerNames.filter((n) => n.toLowerCase().includes(q));
  }, [modeScopedLivePlayerNames, playerSearch]);

  const isHighlightedName = useCallback(
    (name: string) =>
      Boolean(
        highlightedPlayerName &&
          name.trim().toLowerCase() ===
            highlightedPlayerName.trim().toLowerCase(),
      ),
    [highlightedPlayerName],
  );

  // Instant status banner for the highlighted player ("Find My Court")
  const highlightedStatus = useMemo(() => {
    if (!highlightedPlayerName) return null;
    const target = highlightedPlayerName.trim().toLowerCase();

    if (rr && (viewType === "org" || sessionMode === "round_robin")) {
      if (rr.phase === "elimination") {
        const nextMatch = rr.eliminationMatches.find((m) => {
          if (m.isBye || m.winnerTeamId) return false;
          const tA = m.teamAId ? rrTeamById.get(m.teamAId) : null;
          const tB = m.teamBId ? rrTeamById.get(m.teamBId) : null;
          const inA = tA?.playerIds.some(
            (pid) => rrPlayerName(pid).toLowerCase() === target,
          );
          const inB = tB?.playerIds.some(
            (pid) => rrPlayerName(pid).toLowerCase() === target,
          );
          return Boolean(inA || inB);
        });
        if (nextMatch) {
          return {
            badge: "Elimination Match",
            text: `${highlightedPlayerName} is playing in ${nextMatch.roundLabel}!`,
          };
        }
      }

      if (rr.phase === "round_robin" && activeRrRound) {
        for (const c of activeRrRound.courts) {
          if (c.teamA.some((pid) => rrPlayerName(pid).toLowerCase() === target)) {
            return {
              badge: `Round ${activeRrRound.id} • Court ${c.id}`,
              text: `${highlightedPlayerName} is on Court ${c.id} (Team A) in Round ${activeRrRound.id}`,
            };
          }
          if (c.teamB.some((pid) => rrPlayerName(pid).toLowerCase() === target)) {
            return {
              badge: `Round ${activeRrRound.id} • Court ${c.id}`,
              text: `${highlightedPlayerName} is on Court ${c.id} (Team B) in Round ${activeRrRound.id}`,
            };
          }
        }
        if (
          activeRrRound.sittingOut.some(
            (pid) => rrPlayerName(pid).toLowerCase() === target,
          )
        ) {
          return {
            badge: `Round ${activeRrRound.id} • Resting`,
            text: `${highlightedPlayerName} is resting in Round ${activeRrRound.id}`,
          };
        }
      }
    }

    if (
      currentQueueRound &&
      (viewType === "org" || sessionMode === "queue")
    ) {
      for (const c of currentQueueRound.courts) {
        if (
          c.teamA.some(
            (pid) => resolveQueueName(pid).toLowerCase() === target,
          )
        ) {
          return {
            badge: `Round ${currentQueueRound.id} • Court ${c.id}`,
            text: `${highlightedPlayerName} is playing on Court ${c.id} (Team A)`,
          };
        }
        if (
          c.teamB.some(
            (pid) => resolveQueueName(pid).toLowerCase() === target,
          )
        ) {
          return {
            badge: `Round ${currentQueueRound.id} • Court ${c.id}`,
            text: `${highlightedPlayerName} is playing on Court ${c.id} (Team B)`,
          };
        }
      }
      if (
        currentQueueRound.sittingOut.some(
          (pid) => resolveQueueName(pid).toLowerCase() === target,
        )
      ) {
        return {
          badge: "Resting Bench",
          text: `${highlightedPlayerName} is resting this round`,
        };
      }
    }

    return {
      badge: "Highlighted",
      text: `Highlighting ${highlightedPlayerName} across this session`,
    };
  }, [
    highlightedPlayerName,
    rr,
    viewType,
    sessionMode,
    rrTeamById,
    rrPlayerName,
    activeRrRound,
    currentQueueRound,
    resolveQueueName,
  ]);

  // SESSION-SCOPED STANDINGS (for `/share/[shareToken]`)
  const sessionStandings = useMemo<SessionStandingRow[]>(() => {
    if (viewType !== "session" || !session) return [];

    if (sessionMode === "round_robin" && rr) {
      const computed = computeRoundRobinStandings(
        rr,
        rr.phase === "elimination" || rr.phase === "completed",
      );
      const showOrgRanks = Boolean(org && rr.countTowardOrgStats);
      return computed.map((r) => ({
        playerId: r.playerId,
        name: r.name,
        wins: r.wins,
        losses: r.losses,
        gamesPlayed: r.gamesPlayed,
        winRate: r.winRate,
        rank: r.rank,
        rrWins: r.rrWins,
        rrLosses: r.rrLosses,
        elimWins: r.elimWins,
        elimLosses: r.elimLosses,
        elimGames: r.elimGames,
        isWildCard: r.isWildCard,
        orgMember: showOrgRanks
          ? findLinkedOrgMember({
              orgPlayerId: r.orgPlayerId,
              name: r.name,
            })
          : undefined,
      }));
    }

    // Mode === "queue": compute standings strictly from THIS Queue session
    const playerById = new Map<string, SessionPlayer>(
      session.state.players.map((p) => [p.id, p]),
    );
    const stats = new Map<
      string,
      { id: string; name: string; orgPlayerId?: string; wins: number; losses: number }
    >();

    for (const p of session.state.players) {
      stats.set(p.id, {
        id: p.id,
        name: p.name,
        orgPlayerId: p.orgPlayerId,
        wins: 0,
        losses: 0,
      });
    }

    for (const round of session.state.rounds) {
      for (const court of round.courts) {
        if (court.winner !== "teamA" && court.winner !== "teamB") continue;
        const winIds = court.winner === "teamA" ? court.teamA : court.teamB;
        const loseIds = court.winner === "teamA" ? court.teamB : court.teamA;

        for (const pid of winIds) {
          const existing = stats.get(pid) ?? {
            id: pid,
            name:
              playerById.get(pid)?.name ||
              session.state.departedPlayerNames?.[pid] ||
              "Player",
            orgPlayerId: playerById.get(pid)?.orgPlayerId,
            wins: 0,
            losses: 0,
          };
          existing.wins += 1;
          stats.set(pid, existing);
        }
        for (const pid of loseIds) {
          const existing = stats.get(pid) ?? {
            id: pid,
            name:
              playerById.get(pid)?.name ||
              session.state.departedPlayerNames?.[pid] ||
              "Player",
            orgPlayerId: playerById.get(pid)?.orgPlayerId,
            wins: 0,
            losses: 0,
          };
          existing.losses += 1;
          stats.set(pid, existing);
        }
      }
    }

    const rows: SessionStandingRow[] = [...stats.values()].map((s) => {
      const gamesPlayed = s.wins + s.losses;
      return {
        playerId: s.id,
        name: s.name,
        wins: s.wins,
        losses: s.losses,
        gamesPlayed,
        winRate: computeWinRate(s.wins, s.losses),
        rank: 0,
        orgMember: org
          ? findLinkedOrgMember({
              orgPlayerId: s.orgPlayerId,
              name: s.name,
            })
          : undefined,
      };
    });

    rows.sort((a, b) => {
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (b.winRate !== a.winRate) return b.winRate - a.winRate;
      if (b.gamesPlayed !== a.gamesPlayed) return b.gamesPlayed - a.gamesPlayed;
      return a.name.localeCompare(b.name);
    });

    return rows.map((r, i) => ({ ...r, rank: i + 1 }));
  }, [viewType, session, sessionMode, rr, org, findLinkedOrgMember]);

  // Rank-grouped Org Standings for `/org/[slug]` Competitive Rank-Tier Inventory
  const rankTierGroups = useMemo(() => {
    if (viewType !== "org") return [];
    return [...VALORANT_TIERS]
      .map((tierCfg, tierIndex) => {
        const members = orgStandings
          .map((member, overallIdx) => ({
            member,
            overallRank: overallIdx + 1,
            rankInfo: getValorantRank(member.rr),
          }))
          .filter((entry) => entry.rankInfo.tierIndex === tierIndex);
        return {
          tierCfg,
          tierIndex,
          representativeRr: tierIndex * 300 + 150,
          members,
        };
      })
      .reverse()
      .filter((g) => g.members.length > 0);
  }, [viewType, orgStandings]);

  // Signature Horizontal Pickleball Court Card (read-only)
  const renderPickleballCourtCard = (params: {
    keyId: string;
    courtNumber: number;
    teamANames: string[];
    teamBNames: string[];
    winner?: "teamA" | "teamB";
    scoreA?: number;
    scoreB?: number;
    subtitle?: string;
  }) => {
    const {
      keyId,
      courtNumber,
      teamANames,
      teamBNames,
      winner,
      scoreA,
      scoreB,
      subtitle,
    } = params;
    const hasScores = typeof scoreA === "number" && typeof scoreB === "number";

    return (
      <motion.div
        key={keyId}
        layout
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className={`relative border-4 rounded-2xl p-3 sm:p-4 text-white shadow-inner overflow-hidden flex flex-col justify-between min-h-[195px] sm:aspect-[1.38] select-none card-shadow transition-colors duration-300 ${
          winner
            ? "bg-slate-700 border-slate-800"
            : "bg-court-green border-[#254621]"
        }`}
      >
        <div className="absolute inset-0 border-2 border-white/25 pointer-events-none rounded-lg m-1" />
        <div className="absolute top-1 bottom-1 left-[32%] w-0.5 bg-white/25 pointer-events-none" />
        <div className="absolute top-1 bottom-1 right-[32%] w-0.5 bg-white/25 pointer-events-none" />
        <div className="absolute top-[50%] left-1 right-[68%] h-0.5 bg-white/25 pointer-events-none -translate-y-1/2" />
        <div className="absolute top-[50%] right-1 left-[68%] h-0.5 bg-white/25 pointer-events-none -translate-y-1/2" />
        <div
          className={`absolute top-0 bottom-0 left-1/2 w-1.5 bg-ball-yellow pointer-events-none -translate-x-1/2 z-10 transition-opacity duration-300 ${
            winner ? "opacity-30" : "opacity-100"
          }`}
        />
        <span
          className={`absolute top-2 left-1/2 -translate-x-1/2 bg-ball-yellow text-court-green text-[7px] font-black tracking-widest px-1.5 rounded z-20 uppercase pointer-events-none transition-opacity duration-300 ${
            winner ? "opacity-30" : "opacity-100"
          }`}
        >
          Net
        </span>

        <div className="relative z-20 flex justify-between items-center bg-black/25 rounded-lg px-2.5 py-1 mb-2">
          <span className="text-[10px] font-black tracking-wider uppercase text-ball-yellow">
            Court {courtNumber}
          </span>
          {winner ? (
            <span className="inline-flex items-center gap-1 bg-black/35 px-1.5 py-0.5 rounded text-[8px] font-black uppercase text-[#e2f13c] tracking-widest">
              <Award className="w-3 h-3 text-ball-yellow" />
              {winner === "teamA" ? "Team A" : "Team B"} won
              {hasScores ? ` (${scoreA}-${scoreB})` : "!"}
            </span>
          ) : (
            <span className="text-[9px] font-bold text-white/80">
              {subtitle ||
                (teamANames.length === 1 && teamBNames.length === 1
                  ? "Singles 1v1"
                  : "Doubles 2v2")}
            </span>
          )}
        </div>

        <div className="relative z-20 grid grid-cols-2 gap-x-4 sm:gap-x-10 gap-y-2 flex-1 items-center">
          {(["teamA", "teamB"] as const).map((side) => {
            const names = side === "teamA" ? teamANames : teamBNames;
            const isWin = winner === side;
            const isLose = Boolean(winner) && !isWin;
            const sideScore = side === "teamA" ? scoreA : scoreB;

            return (
              <div
                key={side}
                className={`flex flex-col gap-1.5 sm:gap-2 justify-center transition-all duration-300 ${
                  isLose ? "opacity-35 grayscale-[50%]" : "opacity-100"
                }`}
              >
                <div
                  className={`py-1 px-1.5 rounded-lg font-black tracking-wider text-[9px] uppercase flex items-center justify-center gap-1 ${
                    isWin
                      ? "bg-[#e2f13c] text-[#3e6b39] shadow-sm"
                      : "bg-black/25 text-white/75"
                  }`}
                >
                  {isWin && (
                    <Award
                      className="w-3 h-3 text-[#3e6b39]"
                      strokeWidth={3}
                    />
                  )}
                  <span>{side === "teamA" ? "Team A" : "Team B"}</span>
                  {typeof sideScore === "number" && (
                    <span className="font-mono ml-0.5">({sideScore})</span>
                  )}
                </div>

                {names.map((name, idx) => {
                  const highlighted = isHighlightedName(name);
                  return (
                    <div
                      key={`${side}-${name}-${idx}`}
                      className={`px-2.5 py-2 rounded-xl text-center text-xs font-bold border-2 truncate transition-all ${
                        highlighted
                          ? "bg-[#e2f13c] text-[#233d20] border-white ring-2 ring-[#e2f13c]/70 font-black shadow-md scale-[1.02]"
                          : "bg-black/35 border-white/10 text-white"
                      }`}
                    >
                      {name}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </motion.div>
    );
  };

  if (loading && !data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 text-sm font-bold text-[#3e6b39] p-6">
        <div className="w-10 h-10 rounded-full border-4 border-[#3e6b39]/20 border-t-[#3e6b39] animate-spin" />
        <span>Loading pickleball showcase...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center gap-4">
        <h1 className="text-xl font-black text-slate-900">
          {error || "Not Found"}
        </h1>
        <Link
          href="/"
          className="px-4 py-2 rounded-xl bg-[#3e6b39] text-white text-xs font-bold"
        >
          Back to Queue Generator
        </Link>
      </div>
    );
  }

  const standingsCount =
    viewType === "org" ? orgStandings.length : sessionStandings.length;

  const headerTitle =
    viewType === "org"
      ? org?.name || "Organization Showcase"
      : session?.title || org?.name || "Pickleball Session";

  return (
    <main className="max-w-6xl mx-auto px-3.5 sm:px-6 pt-4 sm:pt-6 pb-28 space-y-5">
      {/* HERO HEADER */}
      <header className="relative bg-gradient-to-br from-[#244421] via-[#3e6b39] to-[#2c5228] text-white rounded-3xl p-4 sm:p-6 shadow-xl border border-[#254621] overflow-hidden">
        <div className="absolute -top-16 -right-16 w-56 h-56 rounded-full bg-[#e2f13c]/12 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 w-48 h-48 rounded-full bg-black/20 blur-2xl pointer-events-none" />

        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              {isArchivedSession ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/35 border border-white/20 text-[10px] font-black uppercase tracking-widest text-white/90">
                  <Archive className="w-3 h-3 text-[#e2f13c]" />
                  Completed Session
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/30 border border-emerald-400/40 text-[10px] font-black uppercase tracking-widest text-[#e2f13c]">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
                  </span>
                  Live Auto-Sync
                </span>
              )}

              {viewType === "session" ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#e2f13c] text-[#233d20] text-[10px] font-black uppercase">
                  {sessionMode === "round_robin" ? (
                    <>
                      <Swords className="w-3 h-3" />
                      Round Robin
                      {rr ? ` • ${rr.phase.replace("_", " ")}` : ""}
                    </>
                  ) : (
                    <>
                      <Grid className="w-3 h-3" />
                      Queue Session
                    </>
                  )}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#e2f13c] text-[#233d20] text-[10px] font-black uppercase">
                  <Trophy className="w-3 h-3" />
                  Organization Hub
                </span>
              )}

              {viewType === "session" && (
                <span className="px-2.5 py-1 rounded-full bg-white/10 text-[10px] font-bold text-white/85">
                  {modeScopedLivePlayerNames.length} Players
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-black tracking-tight truncate">
              {headerTitle}
            </h1>

            <p className="text-xs text-white/75 flex items-center gap-2 flex-wrap">
              {viewType === "session" && org?.name && (
                <span className="font-bold text-[#e2f13c]">{org.name}</span>
              )}
              {isArchivedSession && session ? (
                <span>
                  Finished{" "}
                  {new Date(session.updatedAt).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </span>
              ) : (
                lastSyncedAt && (
                  <span>Synced {lastSyncedAt.toLocaleTimeString()}</span>
                )
              )}
            </p>
          </div>

          {!isArchivedSession && (
            <button
              type="button"
              onClick={() => fetchData({ manual: true })}
              className="self-start sm:self-center inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/15 text-xs font-extrabold cursor-pointer transition shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#e2f13c] ${
                  manualRefreshing ? "animate-spin" : ""
                }`}
              />
              Sync Now
            </button>
          )}
        </div>
      </header>

      {/* SPONSOR / AD BANNER — PUBLIC /share/[shareToken] SESSIONS ONLY (HIDDEN ON /org/[slug]) */}
      <AdSlot placement="share_banner" disabled={viewType !== "session"} />

      {/* TAB CONTENT */}
      <AnimatePresence mode="wait">
        {activeTab === "live" ? (
          <motion.div
            key="tab-live"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="space-y-5"
          >
            {/* FIND MY COURT — SCOPED STRICTLY TO THIS SESSION / VIEW */}
            {modeScopedLivePlayerNames.length > 0 && (
              <section className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 card-shadow space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Search className="w-4 h-4 text-[#3e6b39]" />
                    <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-800">
                      Find My Court
                    </h2>
                  </div>
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      value={playerSearch}
                      onChange={(e) => setPlayerSearch(e.target.value)}
                      placeholder="Filter player..."
                      className="w-40 sm:w-48 pl-3 pr-7 py-1.5 rounded-xl bg-slate-50 border border-slate-200 focus:border-[#3e6b39] text-xs outline-none"
                    />
                    {(playerSearch || highlightedPlayerName) && (
                      <button
                        type="button"
                        onClick={() => {
                          setPlayerSearch("");
                          setHighlightedPlayerName("");
                        }}
                        className="absolute right-2 text-slate-400 hover:text-slate-700 cursor-pointer"
                        aria-label="Clear highlight"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto pb-1">
                  {filteredLivePlayerNames.map((name) => {
                    const selected = isHighlightedName(name);
                    return (
                      <button
                        key={name}
                        type="button"
                        onClick={() =>
                          setHighlightedPlayerName(selected ? "" : name)
                        }
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer shrink-0 ${
                          selected
                            ? "bg-[#e2f13c] text-[#233d20] border-2 border-[#3e6b39] shadow-xs font-black"
                            : "bg-[#f0f4f0] hover:bg-[#e3ebe3] text-slate-700 border border-transparent"
                        }`}
                      >
                        {name}
                      </button>
                    );
                  })}
                </div>

                {highlightedStatus && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-2xl bg-[#3e6b39] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-bold">{highlightedStatus.text}</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#e2f13c] text-[#233d20] text-[10px] font-black uppercase">
                      {highlightedStatus.badge}
                    </span>
                  </motion.div>
                )}
              </section>
            )}

            {/* ORG SHOWCASE IDLE STATE WHEN NO ACTIVE SESSIONS ARE RUNNING */}
            {viewType === "org" &&
              !queueSessionForLive &&
              !rrSessionForLive && (
                <section className="bg-white rounded-3xl p-8 border border-slate-200 card-shadow text-center space-y-2">
                  <Radio className="w-8 h-8 text-[#3e6b39]/40 mx-auto" />
                  <h2 className="text-base font-black text-slate-900">
                    No Live Session Active Right Now
                  </h2>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    When {org?.name || "this organization"} starts a Queue or
                    Round Robin session, live courts will appear here
                    automatically. Check out the Standings tab below for club
                    rankings &amp; Hall of Fame!
                  </p>
                </section>
              )}

            {/* ROUND ROBIN VIEW (SHOWN ONLY FOR ROUND ROBIN SESSION QR OR ACTIVE ORG ROUND ROBIN) */}
            {(sessionMode === "round_robin" ||
              (viewType === "org" && Boolean(rrSessionForLive))) &&
              rr && (
                <section className="bg-white rounded-3xl p-4 sm:p-6 border border-slate-200 card-shadow space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                      <Swords className="w-5 h-5 text-[#3e6b39]" />
                      {isArchivedSession
                        ? "Completed Round Robin"
                        : "Live Round Robin Tournament"}
                    </h2>
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-full bg-[#e2f13c] text-[#3e6b39] text-[10px] font-black uppercase">
                        {rr.phase.replace("_", " ")}
                      </span>
                      {viewType === "org" && rrSessionForLive?.shareToken && (
                        <Link
                          href={`/share/${rrSessionForLive.shareToken}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f0f4f0] text-[#3e6b39] text-[10px] font-bold hover:bg-[#e3ebe3]"
                        >
                          Open Session
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      )}
                    </div>
                  </div>

                  {rr.phase === "setup" ? (
                    <div className="p-8 rounded-2xl border-2 border-dashed border-slate-200 text-center space-y-1">
                      <p className="text-sm font-bold text-slate-700">
                        Tournament Setup in Progress
                      </p>
                      <p className="text-xs text-slate-400">
                        {rr.players.length} players added &bull; Pre-generated
                        rounds will appear here automatically once started.
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Champion Banner */}
                      {rr.championTeamId &&
                        rrTeamById.get(rr.championTeamId) && (
                          <div className="bg-gradient-to-r from-[#233d20] via-[#3e6b39] to-[#1e351b] text-white rounded-2xl p-4 border-2 border-[#e2f13c] flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <div className="text-[10px] font-black uppercase tracking-widest text-[#e2f13c] flex items-center gap-1">
                                <Crown className="w-3.5 h-3.5" />
                                Tournament Champions
                              </div>
                              <div className="text-lg font-black mt-0.5">
                                {rrTeamById.get(rr.championTeamId)!.name}
                                {rrTeamById.get(rr.championTeamId)!.hasWildCard
                                  ? " ✨"
                                  : ""}
                              </div>
                            </div>
                            {rr.runnerUpTeamId &&
                              rrTeamById.get(rr.runnerUpTeamId) && (
                                <div className="text-right text-xs text-white/85">
                                  <div className="text-[10px] uppercase text-white/60">
                                    2nd Place
                                  </div>
                                  <div className="font-bold">
                                    {rrTeamById.get(rr.runnerUpTeamId)!.name}
                                  </div>
                                </div>
                              )}
                          </div>
                        )}

                      {/* Wild Card Picks */}
                      {rr.wildCardPlayerIds.length > 0 && (
                        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 text-xs text-amber-950 font-bold flex items-center gap-2">
                          <Dices className="w-4 h-4 text-amber-600 shrink-0" />
                          <span>
                            Wild Card Pick(s):{" "}
                            {rr.wildCardPlayerIds.map(rrPlayerName).join(", ")}
                          </span>
                        </div>
                      )}

                      {/* Paired Teams Preview (wildcard_pairing phase) */}
                      {rr.phase === "wildcard_pairing" &&
                        rr.eliminationTeams.length > 0 && (
                          <div className="space-y-2.5">
                            <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">
                              Elimination Teams Forming
                            </h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                              {rr.eliminationTeams.map((team) => (
                                <div
                                  key={team.id}
                                  className="rounded-2xl bg-[#f0f4f0] border border-[#3e6b39]/20 p-3 text-xs flex items-center justify-between"
                                >
                                  <span className="font-black text-slate-900">
                                    {team.name}
                                    {team.hasWildCard ? " ✨" : ""}
                                  </span>
                                  <span className="text-[10px] font-bold text-[#3e6b39]">
                                    Seed #{team.seed}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                      {/* Elimination Bracket */}
                      {rr.eliminationMatches.length > 0 && (
                        <div className="space-y-3">
                          <h3 className="text-xs font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                            <GitMerge className="w-4 h-4 text-[#3e6b39]" />
                            Elimination Bracket
                          </h3>
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {rr.eliminationMatches.map((m) => {
                              const tA = m.teamAId
                                ? rrTeamById.get(m.teamAId)
                                : null;
                              const tB = m.teamBId
                                ? rrTeamById.get(m.teamBId)
                                : null;
                              const highlightA = Boolean(
                                tA?.playerIds.some((pid) =>
                                  isHighlightedName(rrPlayerName(pid)),
                                ),
                              );
                              const highlightB = Boolean(
                                tB?.playerIds.some((pid) =>
                                  isHighlightedName(rrPlayerName(pid)),
                                ),
                              );

                              return (
                                <div
                                  key={m.id}
                                  className="bg-[#3e6b39] text-white rounded-2xl p-3.5 border-2 border-[#254621] space-y-2 text-xs shadow-sm"
                                >
                                  <div className="flex items-center justify-between text-[10px] font-black uppercase text-[#e2f13c]">
                                    <span>{m.roundLabel}</span>
                                    {m.winnerTeamId && <span>Decided ✓</span>}
                                  </div>
                                  <div
                                    className={`px-3 py-2 rounded-xl flex justify-between items-center border ${
                                      highlightA
                                        ? "bg-[#e2f13c] text-[#233d20] border-white font-black"
                                        : m.winnerTeamId &&
                                            m.winnerTeamId === m.teamAId
                                          ? "bg-[#e2f13c]/25 border-[#e2f13c] font-black"
                                          : "bg-black/25 border-white/10"
                                    }`}
                                  >
                                    <span className="truncate">
                                      {tA ? tA.name : m.isBye ? "BYE" : "TBD"}
                                    </span>
                                    {typeof m.scoreA === "number" && (
                                      <span className="font-mono ml-2">
                                        {m.scoreA}
                                      </span>
                                    )}
                                  </div>
                                  <div
                                    className={`px-3 py-2 rounded-xl flex justify-between items-center border ${
                                      highlightB
                                        ? "bg-[#e2f13c] text-[#233d20] border-white font-black"
                                        : m.winnerTeamId &&
                                            m.winnerTeamId === m.teamBId
                                          ? "bg-[#e2f13c]/25 border-[#e2f13c] font-black"
                                          : "bg-black/25 border-white/10"
                                    }`}
                                  >
                                    <span className="truncate">
                                      {tB ? tB.name : m.isBye ? "BYE" : "TBD"}
                                    </span>
                                    {typeof m.scoreB === "number" && (
                                      <span className="font-mono ml-2">
                                        {m.scoreB}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Active Round Robin Courts + Schedule */}
                      {activeRrRound && (
                        <div className="space-y-4">
                          {rr.phase === "round_robin" && (
                            <>
                              <h3 className="text-xs font-black uppercase tracking-wider text-[#3e6b39] flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                                Round {activeRrRound.id} of {rr.rounds.length}
                              </h3>

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {activeRrRound.courts.map((c) =>
                                  renderPickleballCourtCard({
                                    keyId: `rr-active-${activeRrRound.id}-${c.id}`,
                                    courtNumber: c.id,
                                    teamANames: c.teamA.map(rrPlayerName),
                                    teamBNames: c.teamB.map(rrPlayerName),
                                    winner: c.winner,
                                    scoreA: c.scoreA,
                                    scoreB: c.scoreB,
                                  }),
                                )}
                              </div>

                              {activeRrRound.sittingOut.length > 0 && (
                                <div className="bg-[#f0f4f0] rounded-2xl p-3.5 text-xs flex flex-wrap items-center gap-1.5">
                                  <span className="font-extrabold uppercase tracking-wider text-slate-600 mr-1">
                                    Resting:
                                  </span>
                                  {activeRrRound.sittingOut.map((pid) => {
                                    const name = rrPlayerName(pid);
                                    return (
                                      <span
                                        key={pid}
                                        className={`px-2.5 py-1 rounded-xl font-bold ${
                                          isHighlightedName(name)
                                            ? "bg-[#e2f13c] text-[#233d20] ring-2 ring-[#3e6b39]"
                                            : "bg-white text-slate-800 border border-slate-200"
                                        }`}
                                      >
                                        {name}
                                      </span>
                                    );
                                  })}
                                </div>
                              )}
                            </>
                          )}

                          {rr.rounds.length > 0 && (
                            <div className="space-y-2 pt-2 border-t border-slate-100">
                              <h4 className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                                Round Robin Schedule ({rr.rounds.length} Rounds)
                              </h4>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                {rr.rounds.map((r) => {
                                  const isCurrent =
                                    rr.phase === "round_robin" &&
                                    r.id === activeRrRound.id;
                                  return (
                                    <div
                                      key={r.id}
                                      className={`rounded-2xl border p-3 space-y-1.5 text-xs ${
                                        isCurrent
                                          ? "bg-[#f0f4f0] border-[#3e6b39]/40"
                                          : "bg-slate-50/70 border-slate-200"
                                      }`}
                                    >
                                      <div className="flex items-center justify-between font-black text-[#3e6b39]">
                                        <span>Round {r.id}</span>
                                        {isCurrent && (
                                          <span className="text-[9px] uppercase px-2 py-0.5 rounded-full bg-[#e2f13c] text-[#3e6b39]">
                                            Active
                                          </span>
                                        )}
                                      </div>
                                      {r.courts.map((c) => {
                                        const aNames = c.teamA.map(rrPlayerName);
                                        const bNames = c.teamB.map(rrPlayerName);
                                        const aHit =
                                          aNames.some(isHighlightedName);
                                        const bHit =
                                          bNames.some(isHighlightedName);
                                        return (
                                          <div
                                            key={c.id}
                                            className="bg-white rounded-xl p-2 border border-slate-200/80 flex items-center justify-between gap-2"
                                          >
                                            <span
                                              className={`truncate px-1.5 py-0.5 rounded ${
                                                aHit
                                                  ? "bg-[#e2f13c] text-[#233d20] font-black"
                                                  : c.winner === "teamA"
                                                    ? "font-black text-[#3e6b39]"
                                                    : "font-semibold text-slate-700"
                                              }`}
                                            >
                                              {aNames.join(" & ")}
                                            </span>
                                            <span className="text-[10px] font-black text-slate-400 shrink-0">
                                              vs
                                            </span>
                                            <span
                                              className={`truncate px-1.5 py-0.5 rounded ${
                                                bHit
                                                  ? "bg-[#e2f13c] text-[#233d20] font-black"
                                                  : c.winner === "teamB"
                                                    ? "font-black text-[#3e6b39]"
                                                    : "font-semibold text-slate-700"
                                              }`}
                                            >
                                              {bNames.join(" & ")}
                                            </span>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </section>
              )}

            {/* QUEUE BOARD VIEW (SHOWN ONLY FOR QUEUE SESSION QR OR ACTIVE ORG QUEUE) */}
            {((viewType === "session" && sessionMode === "queue") ||
              (viewType === "org" && Boolean(queueSessionForLive))) &&
              queueSessionForLive && (
                <section className="bg-white rounded-3xl p-4 sm:p-6 border border-slate-200 card-shadow space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                      <Users className="w-5 h-5 text-[#3e6b39]" />
                      {currentQueueRound
                        ? `${isArchivedSession ? "Final" : "Live"} Courts • Round ${currentQueueRound.id}`
                        : "Active Queue"}
                    </h2>
                    <div className="flex items-center gap-2">
                      {currentQueueRound && (
                        <span className="px-2.5 py-1 rounded-full bg-[#f0f4f0] text-[#3e6b39] text-[10px] font-black uppercase">
                          {currentQueueRound.courts.length}{" "}
                          {currentQueueRound.courts.length === 1
                            ? "Court"
                            : "Courts"}
                        </span>
                      )}
                      {viewType === "org" &&
                        queueSessionForLive.shareToken && (
                          <Link
                            href={`/share/${queueSessionForLive.shareToken}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#f0f4f0] text-[#3e6b39] text-[10px] font-bold hover:bg-[#e3ebe3]"
                          >
                            Open Session
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        )}
                    </div>
                  </div>

                  {!currentQueueRound ? (
                    <div className="p-8 rounded-2xl border-2 border-dashed border-slate-200 text-center space-y-1">
                      <p className="text-sm font-bold text-slate-700">
                        Waiting for the first round to start
                      </p>
                      <p className="text-xs text-slate-400">
                        {queueSessionForLive.state.players.length} players
                        checked in &bull; Updates automatically as soon as
                        courts are generated.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {currentQueueRound.courts.map((court) =>
                          renderPickleballCourtCard({
                            keyId: `queue-${currentQueueRound.id}-${court.id}`,
                            courtNumber: court.id,
                            teamANames: court.teamA.map(resolveQueueName),
                            teamBNames: court.teamB.map(resolveQueueName),
                            winner: court.winner,
                          }),
                        )}
                      </div>

                      {currentQueueRound.sittingOut.length > 0 && (
                        <div className="bg-[#f0f4f0] rounded-2xl p-3.5 text-xs flex flex-wrap items-center gap-1.5">
                          <span className="font-extrabold uppercase tracking-wider text-slate-600 mr-1">
                            Resting Bench:
                          </span>
                          {currentQueueRound.sittingOut.map((pid) => {
                            const name = resolveQueueName(pid);
                            return (
                              <span
                                key={pid}
                                className={`px-2.5 py-1 rounded-xl font-bold ${
                                  isHighlightedName(name)
                                    ? "bg-[#e2f13c] text-[#233d20] ring-2 ring-[#3e6b39]"
                                    : "bg-white text-slate-800 border border-slate-200"
                                }`}
                              >
                                {name}
                              </span>
                            );
                          })}
                        </div>
                      )}

                      {/* Past Rounds Accordion/List for Archived Queue Sessions */}
                      {queueSessionForLive.state.rounds.length > 1 && (
                        <div className="pt-3 border-t border-slate-100 space-y-2">
                          <h3 className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                            Session Rounds (
                            {queueSessionForLive.state.rounds.length})
                          </h3>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            {queueSessionForLive.state.rounds.map((r) => (
                              <div
                                key={r.id}
                                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5 text-xs"
                              >
                                <div className="font-black text-[#3e6b39]">
                                  Round {r.id}
                                </div>
                                {r.courts.map((c) => (
                                  <div
                                    key={c.id}
                                    className="bg-white rounded-xl p-2 border border-slate-200/80 flex items-center justify-between gap-2"
                                  >
                                    <span
                                      className={`truncate ${
                                        c.winner === "teamA"
                                          ? "font-black text-[#3e6b39]"
                                          : "font-semibold text-slate-700"
                                      }`}
                                    >
                                      {c.teamA.map(resolveQueueName).join(" & ")}
                                    </span>
                                    <span className="text-[10px] font-black text-slate-400 shrink-0">
                                      vs
                                    </span>
                                    <span
                                      className={`truncate ${
                                        c.winner === "teamB"
                                          ? "font-black text-[#3e6b39]"
                                          : "font-semibold text-slate-700"
                                      }`}
                                    >
                                      {c.teamB.map(resolveQueueName).join(" & ")}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              )}
          </motion.div>
        ) : (
          <motion.div
            key="tab-standings"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="space-y-5"
          >
            {viewType === "org" ? (
              <>
                {/* ORG SHOWCASE: HALL OF FAME + COMPETITIVE RANK-TIER INVENTORY */}
                {hallOfFame && hallOfFame.podium.length > 0 && (
                  <section className="bg-gradient-to-br from-[#233d20] via-[#3e6b39] to-[#1e351b] rounded-3xl p-5 sm:p-6 text-white shadow-lg border border-[#2e5229] space-y-4">
                    <div className="flex items-center gap-2">
                      <Crown className="w-5 h-5 text-[#e2f13c]" />
                      <h2 className="text-lg font-black">Hall of Fame</h2>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                      {hallOfFame.podium.map((player, idx) => (
                        <div
                          key={player.id}
                          className={
                            idx === 0
                              ? "sm:order-2 sm:-translate-y-1.5"
                              : idx === 1
                                ? "sm:order-1"
                                : "sm:order-3"
                          }
                        >
                          <PlayerCard player={player} rankPosition={idx + 1} />
                        </div>
                      ))}
                    </div>
                    {hallOfFame.awards.length > 0 && (
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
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
                    )}
                  </section>
                )}

                <section className="bg-white rounded-3xl p-4 sm:p-6 border border-slate-200 card-shadow space-y-5">
                  <div>
                    <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
                      <Award className="w-5 h-5 text-[#3e6b39]" />
                      Organization Standings &amp; Ranks
                    </h2>
                    <p className="text-xs text-slate-500">
                      All-time competitive Valorant Rank Tier standings for{" "}
                      {org?.name || "this organization"}
                    </p>
                  </div>

                  {rankTierGroups.length === 0 ? (
                    <div className="p-8 rounded-2xl border-2 border-dashed border-slate-200 text-center text-xs text-slate-500">
                      No ranked members recorded in this organization yet.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {rankTierGroups.map((group) => {
                        const isRadiantTier = group.tierCfg.tier === "Radiant";
                        return (
                          <div
                            key={group.tierCfg.tier}
                            className={`rounded-3xl border-2 ${group.tierCfg.borderColor} overflow-hidden shadow-md bg-slate-950/95`}
                          >
                            <div
                              className={`px-4 py-3 bg-gradient-to-r ${group.tierCfg.bgGradient} flex items-center justify-between gap-3 border-b border-white/10`}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <ValorantRankEmblem
                                  rr={group.representativeRr}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <h3
                                    className={`text-sm sm:text-base font-black uppercase tracking-widest leading-tight ${
                                      isRadiantTier
                                        ? "text-amber-950"
                                        : "text-white"
                                    }`}
                                  >
                                    {group.tierCfg.tier} Tier
                                  </h3>
                                  <p
                                    className={`text-[10px] font-bold ${
                                      isRadiantTier
                                        ? "text-amber-900/80"
                                        : "text-white/70"
                                    }`}
                                  >
                                    {group.tierCfg.tier === "Radiant"
                                      ? "2400+ RR"
                                      : `${group.tierIndex * 300}–${(group.tierIndex + 1) * 300 - 1} RR`}
                                  </p>
                                </div>
                              </div>
                              <span
                                className={`px-2.5 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider shrink-0 ${
                                  isRadiantTier
                                    ? "bg-amber-950/90 text-yellow-200"
                                    : "bg-black/40 text-[#e2f13c] border border-white/15"
                                }`}
                              >
                                {group.members.length}{" "}
                                {group.members.length === 1
                                  ? "Player"
                                  : "Players"}
                              </span>
                            </div>

                            <div className="p-3 sm:p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3">
                              {group.members.map(
                                ({ member, overallRank, rankInfo }) => {
                                  const initials = member.name
                                    .split(/\s+/)
                                    .slice(0, 2)
                                    .map((s) => s[0]?.toUpperCase() || "")
                                    .join("");
                                  const highlighted = isHighlightedName(
                                    member.name,
                                  );

                                  return (
                                    <div
                                      key={`pub-rank-${member.id}`}
                                      className={`relative rounded-2xl border ${
                                        highlighted
                                          ? "border-[#e2f13c] ring-2 ring-[#e2f13c]"
                                          : rankInfo.borderColor
                                      } bg-gradient-to-b ${rankInfo.bgGradient} p-2.5 flex flex-col justify-between gap-2 shadow-sm overflow-hidden`}
                                    >
                                      <div className="flex items-center justify-between gap-1">
                                        <span
                                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-black font-mono ${
                                            isRadiantTier
                                              ? "bg-amber-950/90 text-yellow-200"
                                              : "bg-black/50 text-white"
                                          }`}
                                        >
                                          #{overallRank}
                                        </span>
                                        <div className="flex items-center gap-1">
                                          {member.winStreak >= 3 && (
                                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-orange-500/90 text-white text-[9px] font-black">
                                              <Flame className="w-2.5 h-2.5" />
                                              {member.winStreak}
                                            </span>
                                          )}
                                          <span
                                            className={`px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase ${
                                              isRadiantTier
                                                ? "bg-amber-950/90 text-yellow-200"
                                                : "bg-black/45 text-[#e2f13c]"
                                            }`}
                                          >
                                            {rankInfo.division
                                              ? `Div ${rankInfo.division}`
                                              : "RAD"}
                                          </span>
                                        </div>
                                      </div>

                                      <div className="mx-auto w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden border-2 border-white/25 bg-slate-900/90 flex items-center justify-center shrink-0">
                                        {member.avatarUrl ? (
                                          // eslint-disable-next-line @next/next/no-img-element
                                          <img
                                            src={member.avatarUrl}
                                            alt={member.name}
                                            className="w-full h-full object-cover"
                                          />
                                        ) : (
                                          <span className="font-black text-base text-white/90">
                                            {initials || "?"}
                                          </span>
                                        )}
                                      </div>

                                      <div className="text-center min-w-0">
                                        <div
                                          className={`text-xs font-black truncate ${
                                            isRadiantTier
                                              ? "text-amber-950"
                                              : "text-white"
                                          }`}
                                        >
                                          {member.name}
                                        </div>
                                        <div
                                          className={`text-[10px] font-mono font-bold ${
                                            isRadiantTier
                                              ? "text-amber-900"
                                              : "text-white/75"
                                          }`}
                                        >
                                          {rankInfo.division
                                            ? `${rankInfo.rrInDivision}/100 RR`
                                            : `+${rankInfo.rrInDivision} RR`}
                                        </div>
                                        {rankInfo.division && (
                                          <div className="w-full h-1 rounded-full bg-black/35 overflow-hidden mt-1">
                                            <div
                                              className="h-full rounded-full"
                                              style={{
                                                width: `${Math.max(8, rankInfo.rrInDivision)}%`,
                                                backgroundColor:
                                                  rankInfo.secondaryColor,
                                              }}
                                            />
                                          </div>
                                        )}
                                      </div>

                                      <div
                                        className={`rounded-xl px-2 py-1 flex items-center justify-between text-[10px] font-mono font-black ${
                                          isRadiantTier
                                            ? "bg-amber-950/15 text-amber-950"
                                            : "bg-black/40 text-white"
                                        }`}
                                      >
                                        <span>
                                          {member.wins}W-{member.losses}L
                                        </span>
                                        <span
                                          className={
                                            isRadiantTier
                                              ? "text-amber-950"
                                              : "text-[#e2f13c]"
                                          }
                                        >
                                          {member.winRate}%
                                        </span>
                                      </div>
                                    </div>
                                  );
                                },
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </>
            ) : (
              /* SESSION-SPECIFIC STANDINGS (`/share/[shareToken]`) */
              <section className="bg-white rounded-3xl p-4 sm:p-6 border border-slate-200 card-shadow space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
                      <Trophy className="w-5 h-5 text-[#3e6b39]" />
                      {sessionMode === "round_robin"
                        ? "Tournament Standings"
                        : "Session Standings"}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {sessionMode === "round_robin"
                        ? "Win/loss rankings for this Round Robin tournament"
                        : "Win/loss rankings for this Queue session"}
                    </p>
                  </div>
                  {org?.slug && (
                    <Link
                      href={`/org/${org.slug}`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#f0f4f0] hover:bg-[#e3ebe3] text-[#3e6b39] text-xs font-bold"
                    >
                      Club All-Time Ranks
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>

                {sessionStandings.length === 0 ? (
                  <div className="p-8 rounded-2xl border-2 border-dashed border-slate-200 text-center text-xs text-slate-500">
                    No players or completed games in this session yet.
                    Standings update automatically as matches finish.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {sessionStandings.map((row) => {
                      const highlighted = isHighlightedName(row.name);
                      const initials = row.name
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((s) => s[0]?.toUpperCase() || "")
                        .join("");

                      return (
                        <div
                          key={row.playerId}
                          className={`rounded-2xl p-3.5 border flex items-center justify-between gap-3 ${
                            highlighted
                              ? "bg-[#e2f13c]/30 border-[#3e6b39] ring-2 ring-[#3e6b39]/30"
                              : row.rank === 1
                                ? "bg-[#f0f4f0] border-[#3e6b39]/35"
                                : "bg-slate-50/70 border-slate-200"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-7 h-7 rounded-xl flex items-center justify-center text-xs font-black shrink-0 ${
                                row.rank === 1
                                  ? "bg-[#e2f13c] text-[#3e6b39]"
                                  : "bg-white border border-slate-200 text-slate-600"
                              }`}
                            >
                              #{row.rank}
                            </span>

                            {row.orgMember && (
                              <div className="w-9 h-9 rounded-xl overflow-hidden bg-slate-800 text-white flex items-center justify-center font-black text-xs shrink-0 border border-slate-200">
                                {row.orgMember.avatarUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={row.orgMember.avatarUrl}
                                    alt={row.name}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  initials || "?"
                                )}
                              </div>
                            )}

                            <div className="min-w-0">
                              <div className="text-sm font-black text-slate-900 truncate flex items-center gap-1">
                                <span className="truncate">{row.name}</span>
                                {row.isWildCard && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-black shrink-0">
                                    WC ✨
                                  </span>
                                )}
                              </div>
                              {row.orgMember ? (
                                <div className="mt-0.5">
                                  <ValorantRankBadge
                                    rr={row.orgMember.rr}
                                    size="sm"
                                  />
                                </div>
                              ) : (
                                <div className="text-[11px] text-slate-500">
                                  {row.gamesPlayed} games
                                  {typeof row.elimGames === "number" &&
                                  row.elimGames > 0
                                    ? ` (${row.rrWins}-${row.rrLosses} RR • ${row.elimWins}-${row.elimLosses} Elim)`
                                    : ""}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-xs font-mono font-black text-slate-900">
                              {row.wins}W-{row.losses}L
                            </div>
                            <div className="text-[11px] font-mono font-extrabold text-[#3e6b39]">
                              {row.winRate}%
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="pt-2 text-center text-[11px] text-slate-400">
        <Link
          href="/privacy"
          className="underline decoration-slate-300 hover:text-[#3e6b39] transition"
        >
          Privacy Policy
        </Link>
      </div>

      {/* STICKY BOTTOM TAB NAVIGATION BAR */}
      <nav
        aria-label="Showcase Navigation"
        className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-8px_28px_rgba(15,23,42,0.10)]"
      >
        <div className="max-w-md mx-auto grid grid-cols-2 gap-2 px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
          {(
            [
              {
                id: "live",
                label: isArchivedSession ? "Matchups" : "Live Session",
                icon: isArchivedSession ? Archive : Radio,
                badge: isArchivedSession ? "DONE" : "LIVE",
              },
              {
                id: "standings",
                label: "Standings",
                icon: Award,
                badge: standingsCount > 0 ? String(standingsCount) : undefined,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex items-center justify-center gap-2 py-2.5 px-4 rounded-2xl text-xs font-extrabold transition cursor-pointer ${
                  active ? "text-white" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="public-showcase-bottom-tab"
                    transition={{ type: "spring", stiffness: 360, damping: 28 }}
                    className="absolute inset-0 rounded-2xl bg-[#3e6b39] shadow-sm"
                  />
                )}
                <span className="relative z-10 flex items-center gap-2">
                  <Icon
                    className={`w-4 h-4 ${
                      active ? "text-[#e2f13c]" : "text-[#3e6b39]"
                    }`}
                  />
                  <span>{tab.label}</span>
                  {tab.badge && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase ${
                        tab.id === "live" && !isArchivedSession
                          ? active
                            ? "bg-emerald-400 text-[#1d341a]"
                            : "bg-emerald-100 text-emerald-800"
                          : active
                            ? "bg-[#e2f13c] text-[#3e6b39]"
                            : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </main>
  );
}
