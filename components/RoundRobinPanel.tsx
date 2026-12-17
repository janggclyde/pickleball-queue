"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowRightLeft,
  Award,
  Check,
  Crown,
  Dices,
  Flag,
  GitMerge,
  Info,
  Pencil,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Swords,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type {
  OrgPlayerProfile,
  RoundRobinState,
  SessionPlayer,
} from "@/lib/types";
import {
  buildBalancedRandomTeams,
  buildEliminationBracket,
  computeDefaultEliminationConfig,
  computeRecommendedRounds,
  computeRoundRobinStandings,
  computeScheduleQuality,
  createEmptyRoundRobinState,
  drawWildCardsAndPairTeams,
  generateRoundRobinSchedule,
  recordEliminationMatchWinner,
} from "@/lib/round-robin";
import { getValorantRank } from "@/lib/valorant";
import { ValorantRankEmblem } from "./ValorantRankBadge";
import { RoundRobinInfoModal } from "./RoundRobinInfoModal";

interface RoundRobinPanelProps {
  state: RoundRobinState;
  onChange: (next: RoundRobinState) => void;
  queuePlayers: SessionPlayer[];
  isOrgSignedIn: boolean;
  orgRoster: OrgPlayerProfile[];
  onOpenQrShare: () => void;
  onFinishSession: () => void;
  onPodiumReached?: (completedState: RoundRobinState) => Promise<void>;
  onNotify: (msg: string, type?: "success" | "error" | "info") => void;
}

type SwapSelection = {
  roundId: number;
  location: "teamA" | "teamB" | "sittingOut";
  courtId?: number;
  slotIndex: number;
};

type TeamSwapSelection = {
  teamId: string;
  slotIndex: 0 | 1;
};

export function RoundRobinPanel({
  state,
  onChange,
  queuePlayers,
  isOrgSignedIn,
  orgRoster,
  onOpenQrShare,
  onFinishSession,
  onPodiumReached,
  onNotify,
}: RoundRobinPanelProps) {
  const [playerInput, setPlayerInput] = useState("");
  const [showInfo, setShowInfo] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showPodiumModal, setShowPodiumModal] = useState(false);
  const [syncingPodiumRanks, setSyncingPodiumRanks] = useState(false);
  const [swapSelection, setSwapSelection] = useState<SwapSelection | null>(
    null,
  );
  const [teamSwapSelection, setTeamSwapSelection] =
    useState<TeamSwapSelection | null>(null);
  const [expandedScoreMatchKey, setExpandedScoreMatchKey] = useState<
    string | null
  >(null);

  const activePlayers = useMemo(
    () => state.players.filter((p) => !state.withdrawnPlayerIds.includes(p.id)),
    [state.players, state.withdrawnPlayerIds],
  );

  const playerMap = useMemo(
    () => new Map(state.players.map((p) => [p.id, p])),
    [state.players],
  );

  const resolveName = (id: string) => playerMap.get(id)?.name || "Player";

  const rrStandings = useMemo(
    () => computeRoundRobinStandings(state, false),
    [state],
  );

  const combinedStandings = useMemo(
    () => computeRoundRobinStandings(state, true),
    [state],
  );

  const scheduleQuality = useMemo(
    () =>
      computeScheduleQuality(
        state.rounds,
        activePlayers.map((p) => p.id),
      ),
    [state.rounds, activePlayers],
  );

  const totalMatches = useMemo(
    () => state.rounds.reduce((sum, r) => sum + r.courts.length, 0),
    [state.rounds],
  );
  const completedMatches = useMemo(
    () =>
      state.rounds.reduce(
        (sum, r) => sum + r.courts.filter((c) => Boolean(c.winner)).length,
        0,
      ),
    [state.rounds],
  );

  const activeRoundId = useMemo(() => {
    const firstIncomplete = state.rounds.find((r) =>
      r.courts.some((c) => !c.winner),
    );
    return firstIncomplete?.id ?? state.rounds[state.rounds.length - 1]?.id;
  }, [state.rounds]);

  // ==========================================
  // SETUP HANDLERS
  // ==========================================
  const syncDefaultsForPlayers = (
    nextPlayers: SessionPlayer[],
    nextCourts = state.courtCount,
  ): RoundRobinState => {
    const recRounds = computeRecommendedRounds(nextPlayers.length, nextCourts);
    const { qualifierCount, wildCardSlots } = computeDefaultEliminationConfig(
      nextPlayers.length,
    );
    return {
      ...state,
      players: nextPlayers,
      courtCount: nextCourts,
      totalRounds: recRounds > 0 ? recRounds : state.totalRounds,
      qualifierCount,
      wildCardSlots,
    };
  };

  const handleAddPlayers = (e: React.FormEvent) => {
    e.preventDefault();
    const names = playerInput
      .split(/[\n,]+/)
      .map((n) => n.trim())
      .filter(Boolean);
    if (names.length === 0) return;

    const existingNames = new Set(
      state.players.map((p) => p.name.toLowerCase()),
    );
    const added: SessionPlayer[] = [];
    for (const name of names) {
      if (existingNames.has(name.toLowerCase())) continue;
      existingNames.add(name.toLowerCase());
      added.push({
        id: `rr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name,
      });
    }
    if (added.length === 0) {
      onNotify("Those players are already in the tournament.", "info");
      return;
    }
    onChange(syncDefaultsForPlayers([...state.players, ...added]));
    setPlayerInput("");
    onNotify(`Added ${added.length} player(s) to Round Robin.`, "success");
  };

  const handleImportFromQueue = () => {
    if (queuePlayers.length === 0) {
      onNotify("No players currently in the Queue Board.", "info");
      return;
    }
    const existingIds = new Set(state.players.map((p) => p.id));
    const existingNames = new Set(
      state.players.map((p) => p.name.toLowerCase()),
    );
    const toAdd = queuePlayers.filter(
      (qp) =>
        !existingIds.has(qp.id) && !existingNames.has(qp.name.toLowerCase()),
    );
    if (toAdd.length === 0) {
      onNotify("All Queue Board players are already added.", "info");
      return;
    }
    onChange(syncDefaultsForPlayers([...state.players, ...toAdd]));
    onNotify(`Imported ${toAdd.length} player(s) from Queue Board.`, "success");
  };

  const handleToggleOrgPlayer = (member: OrgPlayerProfile) => {
    const exists = state.players.some((p) => p.orgPlayerId === member.id);
    if (exists) {
      const next = state.players.filter((p) => p.orgPlayerId !== member.id);
      onChange(syncDefaultsForPlayers(next));
      return;
    }
    const next: SessionPlayer[] = [
      ...state.players,
      {
        id: `org-${member.id}`,
        name: member.name,
        orgPlayerId: member.id,
      },
    ];
    onChange(syncDefaultsForPlayers(next));
  };

  const handleRemovePlayer = (id: string) => {
    const next = state.players.filter((p) => p.id !== id);
    onChange(syncDefaultsForPlayers(next));
  };

  const handleStartRoundRobin = () => {
    if (state.players.length < 4) {
      onNotify("Add at least 4 players to start Round Robin.", "error");
      return;
    }
    const rounds = generateRoundRobinSchedule(
      state.players.map((p) => p.id),
      state.courtCount,
      state.totalRounds,
    );
    onChange({
      ...state,
      phase: "round_robin",
      withdrawnPlayerIds: [],
      rounds,
      directQualifierIds: [],
      wildCardPlayerIds: [],
      eliminationTeams: [],
      eliminationMatches: [],
      championTeamId: undefined,
      runnerUpTeamId: undefined,
      thirdPlaceTeamId: undefined,
    });
    onNotify(
      `Generated ${rounds.length} balanced Round Robin rounds!`,
      "success",
    );
  };

  // ==========================================
  // ROUND ROBIN HANDLERS
  // ==========================================
  const handleSetMatchResult = (
    roundId: number,
    courtId: number,
    winner: "teamA" | "teamB" | undefined,
    scoreA?: number,
    scoreB?: number,
  ) => {
    const nextRounds = state.rounds.map((r) => {
      if (r.id !== roundId) return r;
      return {
        ...r,
        courts: r.courts.map((c) => {
          if (c.id !== courtId) return c;
          return {
            ...c,
            winner,
            scoreA: scoreA !== undefined ? scoreA : c.scoreA,
            scoreB: scoreB !== undefined ? scoreB : c.scoreB,
          };
        }),
      };
    });
    onChange({ ...state, rounds: nextRounds });
  };

  const handleScoreChange = (
    roundId: number,
    courtId: number,
    side: "A" | "B",
    raw: string,
  ) => {
    const parsed =
      raw === "" ? undefined : Math.max(0, Number.parseInt(raw, 10) || 0);
    const nextRounds = state.rounds.map((r) => {
      if (r.id !== roundId) return r;
      return {
        ...r,
        courts: r.courts.map((c) => {
          if (c.id !== courtId) return c;
          const nextA = side === "A" ? parsed : c.scoreA;
          const nextB = side === "B" ? parsed : c.scoreB;
          let nextWinner = c.winner;
          if (
            typeof nextA === "number" &&
            typeof nextB === "number" &&
            nextA !== nextB
          ) {
            nextWinner = nextA > nextB ? "teamA" : "teamB";
          }
          return { ...c, scoreA: nextA, scoreB: nextB, winner: nextWinner };
        }),
      };
    });
    onChange({ ...state, rounds: nextRounds });
  };

  const handleTapSwap = (slot: SwapSelection) => {
    const round = state.rounds.find((r) => r.id === slot.roundId);
    if (!round) return;
    // Only allow swapping in unplayed rounds
    if (round.courts.some((c) => Boolean(c.winner))) {
      onNotify("Only unplayed rounds can be swapped.", "info");
      return;
    }

    if (!swapSelection) {
      setSwapSelection(slot);
      return;
    }
    if (
      swapSelection.roundId !== slot.roundId ||
      (swapSelection.location === slot.location &&
        swapSelection.courtId === slot.courtId &&
        swapSelection.slotIndex === slot.slotIndex)
    ) {
      setSwapSelection(null);
      return;
    }

    const readSlot = (r: typeof round, s: SwapSelection): string => {
      if (s.location === "sittingOut") return r.sittingOut[s.slotIndex];
      const court = r.courts.find((c) => c.id === s.courtId)!;
      return court[s.location][s.slotIndex];
    };

    const p1 = readSlot(round, swapSelection);
    const p2 = readSlot(round, slot);

    const nextRounds = state.rounds.map((r) => {
      if (r.id !== round.id) return r;
      const clonedCourts = r.courts.map((c) => ({
        ...c,
        teamA: [...c.teamA] as [string, string],
        teamB: [...c.teamB] as [string, string],
      }));
      const clonedSit = [...r.sittingOut];

      const writeSlot = (s: SwapSelection, val: string) => {
        if (s.location === "sittingOut") {
          clonedSit[s.slotIndex] = val;
        } else {
          const court = clonedCourts.find((c) => c.id === s.courtId)!;
          court[s.location][s.slotIndex] = val;
        }
      };

      writeSlot(swapSelection, p2);
      writeSlot(slot, p1);
      return { ...r, courts: clonedCourts, sittingOut: clonedSit };
    });

    onChange({ ...state, rounds: nextRounds });
    setSwapSelection(null);
    onNotify("Swapped players in round.", "success");
  };

  const handleToggleWithdraw = (playerId: string) => {
    const isWithdrawn = state.withdrawnPlayerIds.includes(playerId);
    const nextWithdrawn = isWithdrawn
      ? state.withdrawnPlayerIds.filter((id) => id !== playerId)
      : [...state.withdrawnPlayerIds, playerId];

    const remainingActive = state.players
      .filter((p) => !nextWithdrawn.includes(p.id))
      .map((p) => p.id);

    if (remainingActive.length < 4) {
      onNotify("At least 4 active players are required.", "error");
      return;
    }

    // Preserve rounds that already have at least one decided match; regenerate future unplayed rounds
    const preserved = state.rounds.filter((r) =>
      r.courts.some((c) => Boolean(c.winner)),
    );
    const regenerated = generateRoundRobinSchedule(
      remainingActive,
      state.courtCount,
      state.totalRounds,
      preserved,
    );

    onChange({
      ...state,
      withdrawnPlayerIds: nextWithdrawn,
      rounds: regenerated,
    });
    onNotify(
      isWithdrawn
        ? `${resolveName(playerId)} restored — future rounds updated.`
        : `${resolveName(playerId)} withdrawn — future unplayed rounds adjusted.`,
      "info",
    );
  };

  // ==========================================
  // WILD CARD & PAIRING HANDLERS
  // ==========================================
  const handleEnterWildCardPairing = () => {
    if (activePlayers.length < 4) {
      onNotify("Need at least 4 active players for Elimination.", "error");
      return;
    }
    const drawn = drawWildCardsAndPairTeams({
      standings: rrStandings,
      qualifierCount: state.qualifierCount,
      wildCardSlots: state.wildCardSlots,
    });
    onChange({
      ...state,
      phase: "wildcard_pairing",
      directQualifierIds: drawn.directQualifierIds,
      wildCardPlayerIds: drawn.wildCardPlayerIds,
      wildCardMode: drawn.wildCardMode,
      eliminationTeams: drawn.teams,
    });
    setTeamSwapSelection(null);
  };

  const handleRedrawWildCards = () => {
    const drawn = drawWildCardsAndPairTeams({
      standings: rrStandings,
      qualifierCount: state.qualifierCount,
      wildCardSlots: state.wildCardSlots,
    });
    onChange({
      ...state,
      directQualifierIds: drawn.directQualifierIds,
      wildCardPlayerIds: drawn.wildCardPlayerIds,
      wildCardMode: drawn.wildCardMode,
      eliminationTeams: drawn.teams,
    });
    setTeamSwapSelection(null);
    onNotify("Re-drew Wild Card & balanced pairings!", "success");
  };

  const handleReshuffleTeamsOnly = () => {
    const advancingSet = new Set([
      ...state.directQualifierIds,
      ...state.wildCardPlayerIds,
    ]);
    const advancingRows = rrStandings.filter(
      (r) => !r.isWithdrawn && advancingSet.has(r.playerId),
    );
    const teams = buildBalancedRandomTeams(
      advancingRows,
      state.wildCardPlayerIds,
    );
    onChange({ ...state, eliminationTeams: teams });
    setTeamSwapSelection(null);
    onNotify("Reshuffled Top-Half + Bottom-Half teams!", "success");
  };

  const handleTeamPlayerSwap = (slot: TeamSwapSelection) => {
    if (!teamSwapSelection) {
      setTeamSwapSelection(slot);
      return;
    }
    if (
      teamSwapSelection.teamId === slot.teamId &&
      teamSwapSelection.slotIndex === slot.slotIndex
    ) {
      setTeamSwapSelection(null);
      return;
    }

    const t1 = state.eliminationTeams.find(
      (t) => t.id === teamSwapSelection.teamId,
    );
    const t2 = state.eliminationTeams.find((t) => t.id === slot.teamId);
    if (!t1 || !t2) return;

    const p1 = t1.playerIds[teamSwapSelection.slotIndex];
    const p2 = t2.playerIds[slot.slotIndex];
    const wcSet = new Set(state.wildCardPlayerIds);
    const winsById = new Map(rrStandings.map((r) => [r.playerId, r.rrWins]));

    const nextTeams = state.eliminationTeams.map((team) => {
      const ids = [...team.playerIds] as [string, string];
      if (team.id === t1.id) ids[teamSwapSelection.slotIndex] = p2;
      if (team.id === t2.id) ids[slot.slotIndex] = p1;
      const wcIds = ids.filter((id) => wcSet.has(id));
      return {
        ...team,
        playerIds: ids,
        name: `${resolveName(ids[0])} & ${resolveName(ids[1])}`,
        combinedWins: (winsById.get(ids[0]) ?? 0) + (winsById.get(ids[1]) ?? 0),
        hasWildCard: wcIds.length > 0,
        wildCardPlayerIds: wcIds,
      };
    });

    onChange({ ...state, eliminationTeams: nextTeams });
    setTeamSwapSelection(null);
    onNotify("Swapped elimination partners.", "success");
  };

  const handleLockAndStartElimination = () => {
    const { matches } = buildEliminationBracket(
      state.eliminationTeams,
      state.includeBronzeMatch,
    );
    onChange({
      ...state,
      phase: "elimination",
      eliminationMatches: matches,
      championTeamId: undefined,
      runnerUpTeamId: undefined,
      thirdPlaceTeamId: undefined,
    });
    onNotify("Elimination bracket is live!", "success");
  };

  // ==========================================
  // ELIMINATION HANDLERS
  // ==========================================
  const triggerPodiumRankSync = async (completedState: RoundRobinState) => {
    if (
      !isOrgSignedIn ||
      !completedState.countTowardOrgStats ||
      !onPodiumReached
    ) {
      return;
    }
    setSyncingPodiumRanks(true);
    try {
      await onPodiumReached(completedState);
    } finally {
      setSyncingPodiumRanks(false);
    }
  };

  const handleRecordElimWinner = (
    matchId: string,
    side: "teamA" | "teamB",
    scoreA?: number,
    scoreB?: number,
  ) => {
    const res = recordEliminationMatchWinner(
      state.eliminationMatches,
      matchId,
      side,
      scoreA,
      scoreB,
    );
    const nextState: RoundRobinState = {
      ...state,
      phase: res.isComplete ? "completed" : "elimination",
      eliminationMatches: res.matches,
      championTeamId: res.championTeamId,
      runnerUpTeamId: res.runnerUpTeamId,
      thirdPlaceTeamId: res.thirdPlaceTeamId,
    };
    onChange(nextState);
    if (res.isComplete) {
      setShowPodiumModal(true);
      onNotify("Tournament complete! Champions crowned!", "success");
      void triggerPodiumRankSync(nextState);
    }
  };

  const handleElimScoreChange = (
    matchId: string,
    side: "A" | "B",
    raw: string,
  ) => {
    const parsed =
      raw === "" ? undefined : Math.max(0, Number.parseInt(raw, 10) || 0);
    const target = state.eliminationMatches.find((m) => m.id === matchId);
    if (!target) return;
    const nextA = side === "A" ? parsed : target.scoreA;
    const nextB = side === "B" ? parsed : target.scoreB;

    if (
      typeof nextA === "number" &&
      typeof nextB === "number" &&
      nextA !== nextB &&
      target.teamAId &&
      target.teamBId
    ) {
      handleRecordElimWinner(
        matchId,
        nextA > nextB ? "teamA" : "teamB",
        nextA,
        nextB,
      );
      return;
    }

    const nextMatches = state.eliminationMatches.map((m) =>
      m.id === matchId ? { ...m, scoreA: nextA, scoreB: nextB } : m,
    );
    onChange({ ...state, eliminationMatches: nextMatches });
  };

  const teamById = useMemo(
    () => new Map(state.eliminationTeams.map((t) => [t.id, t])),
    [state.eliminationTeams],
  );

  const mainBracketRounds = useMemo(() => {
    const main = state.eliminationMatches.filter((m) => !m.isBronze);
    const maxR = main.reduce((acc, m) => Math.max(acc, m.roundIndex), -1);
    const cols: Array<{ label: string; matches: typeof main }> = [];
    for (let r = 0; r <= maxR; r++) {
      const ms = main
        .filter((m) => m.roundIndex === r)
        .sort((a, b) => a.matchIndex - b.matchIndex);
      if (ms.length > 0) {
        cols.push({ label: ms[0].roundLabel, matches: ms });
      }
    }
    return cols;
  }, [state.eliminationMatches]);

  const bronzeMatch = useMemo(
    () => state.eliminationMatches.find((m) => m.isBronze),
    [state.eliminationMatches],
  );

  // Elimination team count options: 2 teams (Top 4), 4 teams (Top 8), 6 teams (Top 12), 8 teams (Top 16 cap), plus All Players (0)
  const eliminationTeamOptions = useMemo(() => {
    const maxEven = Math.max(
      4,
      activePlayers.length - (activePlayers.length % 2),
    );
    const presets = [4, 8, 12, 16].filter((n) => n <= Math.max(4, maxEven));
    if (presets.length === 0) presets.push(4);
    return presets;
  }, [activePlayers.length]);

  const effectiveQualifierCount = useMemo(() => {
    const maxEven = Math.max(
      4,
      activePlayers.length - (activePlayers.length % 2),
    );
    if (state.qualifierCount === 0) return maxEven;
    return Math.min(maxEven, 16, Math.max(4, state.qualifierCount));
  }, [activePlayers.length, state.qualifierCount]);

  const hasWildCard = state.wildCardSlots > 0;

  const phaseSteps = useMemo(() => {
    const base = [
      { id: "setup", label: "Setup", icon: Users },
      { id: "round_robin", label: "Rounds", icon: Swords },
    ];
    if (hasWildCard) {
      base.push({ id: "wildcard_pairing", label: "Wild Card", icon: Dices });
    }
    base.push(
      { id: "elimination", label: "Bracket", icon: GitMerge },
      { id: "completed", label: "Podium", icon: Crown },
    );
    return base;
  }, [hasWildCard]);

  const orgProfileById = useMemo(
    () => new Map(orgRoster.map((m) => [m.id, m])),
    [orgRoster],
  );
  const orgProfileByLowerName = useMemo(
    () => new Map(orgRoster.map((m) => [m.name.trim().toLowerCase(), m])),
    [orgRoster],
  );

  const buildPodiumPlayerCardProfile = (playerId: string): OrgPlayerProfile => {
    const sessionPlayer = playerMap.get(playerId);
    const standing = combinedStandings.find((s) => s.playerId === playerId);
    const linkedOrg =
      (sessionPlayer?.orgPlayerId
        ? orgProfileById.get(sessionPlayer.orgPlayerId)
        : undefined) ??
      (sessionPlayer?.name
        ? orgProfileByLowerName.get(sessionPlayer.name.trim().toLowerCase())
        : undefined);

    if (linkedOrg) {
      return linkedOrg;
    }

    const wins = standing?.wins ?? 0;
    const losses = standing?.losses ?? 0;
    const gamesPlayed = standing?.gamesPlayed ?? 0;
    const winRate = standing?.winRate ?? 0;
    const derivedRr = Math.max(0, wins * 25 - losses * 15);

    return {
      id: playerId,
      organizationId: "tournament",
      name: sessionPlayer?.name || standing?.name || "Player",
      wins,
      losses,
      gamesPlayed,
      winRate,
      rr: derivedRr,
      peakRr: derivedRr,
      winStreak: wins,
      avatarUrl: null,
      createdAt: new Date().toISOString(),
    };
  };

  const topFiveStatLeaders = useMemo(
    () => combinedStandings.filter((s) => s.gamesPlayed > 0).slice(0, 5),
    [combinedStandings],
  );

  const championTeam = useMemo(
    () => (state.championTeamId ? teamById.get(state.championTeamId) : null),
    [state.championTeamId, teamById],
  );

  const renderPodiumPlayer = (params: {
    profile: OrgPlayerProfile;
    placeLabel: string;
    statsLabel: string;
    highlight?: boolean;
  }) => {
    const { profile, placeLabel, statsLabel, highlight = false } = params;
    const rank = getValorantRank(profile.rr);
    const initials = profile.name
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || "")
      .join("");

    return (
      <div className="flex flex-col items-center text-center min-w-0 w-full select-none">
        {/* Image with Rank Emblem overlay */}
        <div className="relative">
          <div
            className={`${
              highlight
                ? "w-14 h-14 sm:w-20 sm:h-20 ring-2 ring-[#e2f13c]"
                : "w-11 h-11 sm:w-16 sm:h-16"
            } rounded-full overflow-hidden border-2 ${rank.borderColor} bg-slate-900/90 shadow-lg flex items-center justify-center`}
          >
            {profile.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.avatarUrl}
                alt={profile.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="font-black text-sm sm:text-xl text-white/90">
                {initials || "?"}
              </span>
            )}
          </div>
          <div className="absolute -bottom-1 -right-1 drop-shadow">
            <ValorantRankEmblem rr={profile.rr} size="sm" />
          </div>
        </div>

        {/* Name */}
        <div className="mt-2 text-[11px] sm:text-sm font-black text-white leading-tight truncate max-w-full px-0.5">
          {profile.name}
        </div>

        {/* Rank */}
        <div className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-white/75 truncate max-w-full">
          {rank.label}
        </div>

        {/* Stats */}
        <div className="mt-0.5 text-[10px] sm:text-xs font-mono font-black text-[#e2f13c] truncate max-w-full">
          {statsLabel}
        </div>

        {/* Place (when shown outside pedestal) */}
        {placeLabel && (
          <div className="mt-0.5 text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-white/80">
            {placeLabel}
          </div>
        )}
      </div>
    );
  };

  const effectivePhaseForTimeline =
    !hasWildCard && state.phase === "wildcard_pairing"
      ? "elimination"
      : state.phase;
  const currentPhaseIdx = Math.max(
    0,
    phaseSteps.findIndex((p) => p.id === effectivePhaseForTimeline),
  );
  // Seamless line spans from first phase to completed (100%)
  const timelinePercent = ((currentPhaseIdx + 1) / phaseSteps.length) * 100;

  return (
    <div className="space-y-6 pb-24">
      {/* Top Banner */}
      <div className="bg-white rounded-3xl p-4 sm:p-6 border border-slate-200 card-shadow">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#e2f13c] text-[#3e6b39] text-[10px] font-black uppercase tracking-wider">
                <Swords className="w-3 h-3" />
                Round Robin Mode
              </span>
              {isOrgSignedIn && state.countTowardOrgStats && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                  Counts toward Org RR
                </span>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight mt-1">
              Round Robin + Elimination
            </h2>
            <p className="text-xs text-slate-500">
              Pre-generated rotating partners &rarr; Wild Card draw &rarr;
              Balanced Elimination bracket
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowInfo(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#3e6b39] hover:bg-[#335a2f] text-white text-xs font-extrabold cursor-pointer shadow-xs"
            >
              <Info className="w-4 h-4 text-[#e2f13c]" />
              How It Works &amp; Simulation
            </button>
            <button
              type="button"
              onClick={onOpenQrShare}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#f0f4f0] hover:bg-[#e3ebe3] text-[#3e6b39] border border-[#3e6b39]/20 text-xs font-bold cursor-pointer"
            >
              <QrCode className="w-4 h-4" />
              QR Share
            </button>
            {(state.players.length > 0 || state.phase !== "setup") && (
              <button
                type="button"
                onClick={onFinishSession}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#e2f13c] hover:bg-[#d6e534] text-[#3e6b39] border border-[#3e6b39] text-xs font-black uppercase tracking-wide cursor-pointer shadow-2xs"
              >
                <Flag className="w-3.5 h-3.5" />
                Finish Session
              </button>
            )}
            {state.phase !== "setup" && (
              <button
                type="button"
                onClick={() => setShowResetConfirm(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-red-50 hover:text-red-600 text-slate-600 text-xs font-bold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ==========================================
          PHASE 1: SETUP
         ========================================== */}
      {state.phase === "setup" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Roster Setup */}
          <div className="lg:col-span-7 bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 card-shadow space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-[#3e6b39]" />
                Tournament Players ({state.players.length})
              </h3>
              {queuePlayers.length > 0 && (
                <button
                  type="button"
                  onClick={handleImportFromQueue}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#f0f4f0] hover:bg-[#e2f13c]/40 text-[#3e6b39] text-xs font-bold cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Import from Queue ({queuePlayers.length})
                </button>
              )}
            </div>

            <form onSubmit={handleAddPlayers} className="flex gap-2">
              <input
                type="text"
                value={playerInput}
                onChange={(e) => setPlayerInput(e.target.value)}
                placeholder="Add players (comma-separated, e.g. Maya, Leo, Chloe, Sam)"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-[#3e6b39] text-sm outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-4 py-2.5 rounded-xl bg-[#3e6b39] hover:bg-[#335a2f] text-white text-xs font-extrabold cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </form>

            {/* Quick Org Roster Check-in */}
            {isOrgSignedIn && orgRoster.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-[#f0f4f0] border border-[#3e6b39]/15 space-y-2">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#3e6b39]">
                  Quick Check-In from Org Roster
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {orgRoster.map((member) => {
                    const checked = state.players.some(
                      (p) => p.orgPlayerId === member.id,
                    );
                    return (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => handleToggleOrgPlayer(member)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold transition cursor-pointer ${
                          checked
                            ? "bg-[#3e6b39] text-white"
                            : "bg-white text-slate-700 border border-slate-200 hover:border-[#3e6b39]"
                        }`}
                      >
                        {checked && (
                          <Check className="w-3 h-3 text-[#e2f13c]" />
                        )}
                        {member.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Player Chips */}
            {state.players.length === 0 ? (
              <div className="p-8 rounded-2xl border-2 border-dashed border-slate-200 text-center space-y-1">
                <p className="text-sm font-bold text-slate-600">
                  Add at least 4 players to build a Round Robin
                </p>
                <p className="text-xs text-slate-400">
                  Works great with 4 to 24+ players — sit-outs and partners
                  rotate automatically!
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {state.players.map((p, idx) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-bold text-slate-800"
                  >
                    <span className="truncate">
                      <span className="text-slate-400 mr-1.5">#{idx + 1}</span>
                      {p.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemovePlayer(p.id)}
                      className="text-slate-400 hover:text-red-500 cursor-pointer shrink-0"
                      aria-label={`Remove ${p.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: Settings & Launch */}
          <div className="lg:col-span-5 bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 card-shadow space-y-5">
            <h3 className="text-base font-black text-slate-900">
              Tournament Settings
            </h3>

            {/* Courts */}
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold text-slate-800">
                  Courts Available
                </div>
                <div className="text-[11px] text-slate-500">
                  Max active courts:{" "}
                  {Math.max(1, Math.floor(state.players.length / 4))}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...state,
                      courtCount: Math.max(1, state.courtCount - 1),
                    })
                  }
                  className="w-8 h-8 rounded-xl border border-slate-200 font-black hover:bg-slate-100 cursor-pointer"
                >
                  -
                </button>
                <span className="w-7 text-center text-sm font-black">
                  {state.courtCount}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...state,
                      courtCount: Math.min(8, state.courtCount + 1),
                    })
                  }
                  className="w-8 h-8 rounded-xl border border-slate-200 font-black hover:bg-slate-100 cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>

            {/* Total Rounds */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-800">
                  Pre-Generated Rounds
                </span>
                <span className="text-xs font-black text-[#3e6b39] bg-[#f0f4f0] px-2.5 py-0.5 rounded-lg">
                  {state.totalRounds} Rounds
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={15}
                value={state.totalRounds}
                onChange={(e) =>
                  onChange({
                    ...state,
                    totalRounds: Number.parseInt(e.target.value, 10),
                  })
                }
                className="w-full accent-[#3e6b39] cursor-pointer"
              />
              {state.players.length >= 4 && (
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>
                    Recommended for {state.players.length} players:{" "}
                    <strong>
                      {computeRecommendedRounds(
                        state.players.length,
                        state.courtCount,
                      )}{" "}
                      rounds
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onChange({
                        ...state,
                        totalRounds: computeRecommendedRounds(
                          state.players.length,
                          state.courtCount,
                        ),
                      })
                    }
                    className="text-[#3e6b39] font-bold hover:underline cursor-pointer"
                  >
                    Use Recommended
                  </button>
                </div>
              )}
            </div>

            {/* Elimination Teams & Wild Card */}
            <div className="grid grid-cols-2 gap-3 pt-1 border-t border-slate-100">
              <div className="space-y-1">
                <label className="text-xs font-extrabold text-slate-800 block">
                  Elimination Teams
                </label>
                <select
                  value={state.qualifierCount}
                  onChange={(e) =>
                    onChange({
                      ...state,
                      qualifierCount: Number.parseInt(e.target.value, 10),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white outline-none"
                >
                  {eliminationTeamOptions.map((n) => (
                    <option key={n} value={n}>
                      {n / 2} Teams (Top {n})
                    </option>
                  ))}
                  <option value={0}>
                    All Players (
                    {Math.floor(Math.max(4, activePlayers.length) / 2)} Teams)
                  </option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-extrabold text-slate-800 block">
                  Wild Card Spots ✨
                </label>
                <select
                  value={state.wildCardSlots}
                  onChange={(e) =>
                    onChange({
                      ...state,
                      wildCardSlots: Number.parseInt(e.target.value, 10),
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold bg-white outline-none"
                >
                  <option value={0}>0 (No Wild Card)</option>
                  <option value={1}>1 Wild Card</option>
                  <option value={2}>2 Wild Cards</option>
                </select>
              </div>
            </div>

            {/* Toggles */}
            <div className="space-y-2.5 pt-1 border-t border-slate-100">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-xs font-bold text-slate-700">
                  Include 3rd-Place (Bronze) Match
                </span>
                <input
                  type="checkbox"
                  checked={state.includeBronzeMatch}
                  onChange={(e) =>
                    onChange({ ...state, includeBronzeMatch: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#3e6b39]"
                />
              </label>

              {isOrgSignedIn && (
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-slate-700">
                      Count Toward Org RR &amp; Standings
                    </div>
                    <div className="text-[10px] text-slate-500">
                      Syncs Round Robin + Elimination wins to your club
                      leaderboard
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={state.countTowardOrgStats}
                    onChange={(e) =>
                      onChange({
                        ...state,
                        countTowardOrgStats: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-[#3e6b39]"
                  />
                </label>
              )}
            </div>

            <button
              type="button"
              onClick={handleStartRoundRobin}
              disabled={state.players.length < 4}
              className="w-full py-3.5 rounded-2xl bg-[#e2f13c] hover:bg-[#d6e534] text-[#3e6b39] border-2 border-[#3e6b39] text-sm font-black uppercase tracking-wide flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shadow-sm"
            >
              <Play className="w-4 h-4 fill-current" />
              Generate Round Robin
            </button>
          </div>
        </div>
      )}

      {/* ==========================================
          PHASE 2: ROUND ROBIN
         ========================================== */}
      {state.phase === "round_robin" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Rounds Schedule */}
          <div className="lg:col-span-8 space-y-4">
            {/* Schedule Fairness & Progress Strip */}
            <div className="bg-[#f0f4f0] rounded-2xl p-3.5 border border-[#3e6b39]/20 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2 font-bold text-[#3e6b39]">
                <span className="px-2.5 py-1 rounded-xl bg-white border border-[#3e6b39]/15">
                  {completedMatches}/{totalMatches} matches played
                </span>
                <span className="px-2.5 py-1 rounded-xl bg-white border border-[#3e6b39]/15">
                  {scheduleQuality.repeatedPartners} repeated partners
                </span>
                <span className="px-2.5 py-1 rounded-xl bg-white border border-[#3e6b39]/15">
                  {scheduleQuality.minGames === scheduleQuality.maxGames
                    ? `${scheduleQuality.minGames} games each`
                    : `${scheduleQuality.minGames}–${scheduleQuality.maxGames} games each`}
                </span>
              </div>

              {swapSelection && (
                <button
                  type="button"
                  onClick={() => setSwapSelection(null)}
                  className="px-2.5 py-1 rounded-xl bg-amber-100 text-amber-900 font-extrabold cursor-pointer"
                >
                  Tap another player in Round {swapSelection.roundId} to swap
                  (Cancel)
                </button>
              )}
            </div>

            {/* Rounds List */}
            <div className="space-y-4">
              {state.rounds.map((round) => {
                const isRoundPlayed = round.courts.some((c) =>
                  Boolean(c.winner),
                );
                const isRoundDone = round.courts.every((c) =>
                  Boolean(c.winner),
                );
                const isUpNext = round.id === activeRoundId && !isRoundDone;

                return (
                  <div
                    key={round.id}
                    className={`bg-white rounded-3xl p-4 sm:p-5 border transition ${
                      isUpNext
                        ? "border-[#3e6b39] ring-2 ring-[#e2f13c]/70 card-shadow"
                        : "border-slate-200 card-shadow"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm sm:text-base font-black text-slate-900">
                          Round {round.id}
                        </h3>
                        {isUpNext && (
                          <span className="px-2 py-0.5 rounded-full bg-[#e2f13c] text-[#3e6b39] text-[10px] font-black uppercase">
                            Active / Up Next
                          </span>
                        )}
                        {isRoundDone && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black uppercase">
                            Completed
                          </span>
                        )}
                      </div>
                      {!isRoundPlayed && (
                        <span className="text-[11px] text-slate-400 font-semibold flex items-center gap-1">
                          <ArrowRightLeft className="w-3 h-3" />
                          Tap players to swap
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {round.courts.map((court) => {
                        const matchKey = `${round.id}-${court.id}`;
                        const showScores =
                          expandedScoreMatchKey === matchKey ||
                          typeof court.scoreA === "number" ||
                          typeof court.scoreB === "number";

                        return (
                          <div
                            key={court.id}
                            className={`relative border-4 rounded-2xl p-3 sm:p-4 text-white shadow-inner overflow-hidden flex flex-col justify-between min-h-[200px] sm:aspect-[1.35] select-none card-shadow transition-all duration-300 ${
                              court.winner
                                ? "bg-slate-700 border-slate-800"
                                : "bg-court-green border-[#254621]"
                            }`}
                          >
                            {/* Queue-mode Court Lines overlay */}
                            <div className="absolute inset-0 border-2 border-white/25 pointer-events-none rounded-lg m-1" />
                            {/* Kitchen boundary line (Left side) */}
                            <div className="absolute top-1 bottom-1 left-[32%] w-0.5 bg-white/25 pointer-events-none" />
                            {/* Kitchen boundary line (Right side) */}
                            <div className="absolute top-1 bottom-1 right-[32%] w-0.5 bg-white/25 pointer-events-none" />
                            {/* Center service line left */}
                            <div className="absolute top-[50%] left-1 right-[68%] h-0.5 bg-white/25 pointer-events-none -translate-y-1/2" />
                            {/* Center service line right */}
                            <div className="absolute top-[50%] right-1 left-[68%] h-0.5 bg-white/25 pointer-events-none -translate-y-1/2" />
                            {/* Net mesh line */}
                            <div
                              className={`absolute top-0 bottom-0 left-1/2 w-1.5 bg-ball-yellow pointer-events-none -translate-x-1/2 z-10 transition-opacity duration-300 ${court.winner ? "opacity-30" : "opacity-100"}`}
                            />
                            {/* Net Label */}
                            <span
                              className={`absolute top-2 left-1/2 -translate-x-1/2 bg-ball-yellow text-court-green text-[7px] font-black tracking-widest px-1.5 rounded z-20 select-none uppercase pointer-events-none transition-opacity duration-300 ${court.winner ? "opacity-30" : "opacity-100"}`}
                            >
                              Net
                            </span>

                            {/* Top Court Header Strip */}
                            <div className="relative z-20 flex justify-between items-center bg-black/20 rounded-lg px-2.5 py-1 mb-2">
                              <span className="text-[10px] font-black tracking-wider uppercase text-ball-yellow">
                                Court {court.id}
                              </span>
                              <div className="flex items-center gap-2">
                                {court.winner ? (
                                  <div className="flex items-center gap-1 bg-black/30 px-1.5 py-0.5 rounded text-[8px] font-black uppercase text-[#e2f13c] tracking-widest">
                                    <Award className="w-3 h-3 text-ball-yellow" />
                                    {court.winner === "teamA"
                                      ? "Team A"
                                      : "Team B"}{" "}
                                    won!
                                  </div>
                                ) : (
                                  <span className="text-[9px] font-bold text-white/80">
                                    Doubles 2v2
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedScoreMatchKey(
                                      expandedScoreMatchKey === matchKey
                                        ? null
                                        : matchKey,
                                    )
                                  }
                                  className="text-[9px] font-bold text-white/80 hover:text-[#e2f13c] underline cursor-pointer"
                                >
                                  {showScores ? "Hide" : "+ Score"}
                                </button>
                              </div>
                            </div>

                            {/* Horizontal Court Team Grid (matching Queue Mode) */}
                            <div className="relative z-20 grid grid-cols-2 gap-x-4 sm:gap-x-10 gap-y-2 flex-1 items-center">
                              {(["teamA", "teamB"] as const).map((side) => {
                                const teamIds = court[side];
                                const isWinner = court.winner === side;
                                const isLoser =
                                  Boolean(court.winner) && !isWinner;

                                return (
                                  <div
                                    key={side}
                                    className={`flex flex-col gap-1.5 sm:gap-2 justify-center transition-all duration-300 ${
                                      isLoser
                                        ? "opacity-35 grayscale-[50%]"
                                        : "opacity-100"
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSetMatchResult(
                                          round.id,
                                          court.id,
                                          isWinner ? undefined : side,
                                        )
                                      }
                                      className={`py-1.5 px-1.5 rounded-lg transition-all font-black tracking-wider text-[9px] uppercase cursor-pointer flex items-center justify-center gap-1 ${
                                        isWinner
                                          ? "bg-[#e2f13c] text-[#3e6b39] ring-1 ring-[#e2f13c]/50 shadow-sm"
                                          : isLoser
                                            ? "bg-black/10 text-white/30 hover:bg-black/15"
                                            : "bg-black/20 hover:bg-black/30 text-white/75 hover:text-white"
                                      }`}
                                      title={`Tap to set ${side === "teamA" ? "Team A" : "Team B"} as Winner`}
                                    >
                                      {isWinner && (
                                        <Award
                                          className="w-3 h-3 text-[#3e6b39]"
                                          strokeWidth={3}
                                        />
                                      )}
                                      {side === "teamA" ? "Team A" : "Team B"}
                                    </button>

                                    {teamIds.map((pid, slotIdx) => {
                                      const isSelected =
                                        swapSelection?.roundId === round.id &&
                                        swapSelection.location === side &&
                                        swapSelection.courtId === court.id &&
                                        swapSelection.slotIndex === slotIdx;
                                      return (
                                        <button
                                          key={`${pid}-${slotIdx}`}
                                          type="button"
                                          disabled={isRoundPlayed}
                                          onClick={() =>
                                            handleTapSwap({
                                              roundId: round.id,
                                              location: side,
                                              courtId: court.id,
                                              slotIndex: slotIdx,
                                            })
                                          }
                                          className={`relative px-2.5 py-2 rounded-xl text-center transition text-xs font-bold border-2 truncate select-none ${
                                            isSelected
                                              ? "bg-amber-400 text-slate-950 border-white shadow-md ring-2 ring-white scale-102 font-black"
                                              : isRoundPlayed
                                                ? "bg-black/35 border-white/10 text-white cursor-default"
                                                : "bg-black/35 hover:bg-black/45 border-white/10 hover:border-white/25 text-white cursor-pointer"
                                          }`}
                                        >
                                          {resolveName(pid)}
                                        </button>
                                      );
                                    })}

                                    {showScores && (
                                      <input
                                        type="number"
                                        min={0}
                                        max={99}
                                        placeholder="Pts"
                                        value={
                                          side === "teamA"
                                            ? (court.scoreA ?? "")
                                            : (court.scoreB ?? "")
                                        }
                                        onChange={(e) =>
                                          handleScoreChange(
                                            round.id,
                                            court.id,
                                            side === "teamA" ? "A" : "B",
                                            e.target.value,
                                          )
                                        }
                                        className="w-full px-2 py-1 rounded-lg bg-black/40 border border-white/20 text-[11px] font-mono text-center text-white placeholder:text-white/40 outline-none"
                                      />
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {round.sittingOut.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="text-[11px] font-extrabold uppercase text-slate-400 mr-1">
                          Resting:
                        </span>
                        {round.sittingOut.map((pid, slotIdx) => {
                          const isSelected =
                            swapSelection?.roundId === round.id &&
                            swapSelection.location === "sittingOut" &&
                            swapSelection.slotIndex === slotIdx;
                          return (
                            <button
                              key={`${pid}-${slotIdx}`}
                              type="button"
                              disabled={isRoundPlayed}
                              onClick={() =>
                                handleTapSwap({
                                  roundId: round.id,
                                  location: "sittingOut",
                                  slotIndex: slotIdx,
                                })
                              }
                              className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                                isSelected
                                  ? "bg-[#e2f13c] text-[#3e6b39]"
                                  : isRoundPlayed
                                    ? "bg-slate-100 text-slate-500 cursor-default"
                                    : "bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                              }`}
                            >
                              {resolveName(pid)}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Live Standings & Elimination CTA */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 card-shadow space-y-3 lg:sticky lg:top-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-black text-slate-900 flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-[#3e6b39]" />
                  Live Standings
                </h3>
                <span className="text-[11px] font-bold text-slate-400">
                  {state.qualifierCount === 0
                    ? `All (${effectiveQualifierCount / 2} teams)`
                    : hasWildCard
                      ? `${effectiveQualifierCount / 2} teams • ${state.wildCardSlots} WC`
                      : `${effectiveQualifierCount / 2} teams`}
                </span>
              </div>

              <div className="space-y-1.5">
                {rrStandings.map((row, idx) => {
                  const directCutoff = Math.max(
                    2,
                    effectiveQualifierCount -
                      (activePlayers.length > effectiveQualifierCount
                        ? state.wildCardSlots
                        : 0),
                  );
                  const showCutoffLine =
                    idx === directCutoff &&
                    activePlayers.length > directCutoff &&
                    !row.isWithdrawn;

                  return (
                    <React.Fragment key={row.playerId}>
                      {showCutoffLine && (
                        <div className="flex items-center gap-2 py-1 text-[10px] font-black uppercase tracking-wider text-amber-600">
                          <div className="flex-1 border-t border-dashed border-amber-300" />
                          <span>
                            {hasWildCard
                              ? "Wild Card Pool Below"
                              : "Elimination Cut-Off"}
                          </span>
                          <div className="flex-1 border-t border-dashed border-amber-300" />
                        </div>
                      )}
                      <div
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs border ${
                          row.isWithdrawn
                            ? "bg-slate-50 border-slate-200 opacity-55 line-through"
                            : idx < directCutoff
                              ? "bg-[#f0f4f0] border-[#3e6b39]/20"
                              : "bg-white border-slate-200"
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 text-[11px] font-black text-[#3e6b39]">
                            #{row.rank}
                          </span>
                          <span className="font-bold text-slate-800 truncate">
                            {row.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-extrabold text-slate-900">
                            {row.rrWins}W-{row.rrLosses}L
                          </span>
                          {row.pointDiff !== 0 && (
                            <span
                              className={`text-[10px] font-bold ${
                                row.pointDiff > 0
                                  ? "text-emerald-600"
                                  : "text-red-500"
                              }`}
                            >
                              {row.pointDiff > 0
                                ? `+${row.pointDiff}`
                                : row.pointDiff}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleToggleWithdraw(row.playerId)}
                            title={
                              row.isWithdrawn
                                ? "Restore player"
                                : "Withdraw player (adjusts future rounds)"
                            }
                            className="p-1 rounded-lg hover:bg-slate-200/70 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <UserMinus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleEnterWildCardPairing}
                disabled={completedMatches === 0}
                className={`w-full py-3 rounded-2xl text-xs font-black uppercase tracking-wide flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-40 disabled:cursor-not-allowed ${
                  completedMatches === totalMatches && totalMatches > 0
                    ? "bg-[#e2f13c] hover:bg-[#d6e534] text-[#3e6b39] border-2 border-[#3e6b39] shadow-sm"
                    : "bg-[#3e6b39] hover:bg-[#335a2f] text-white"
                }`}
              >
                {hasWildCard ? (
                  <Dices className="w-4 h-4" />
                ) : (
                  <Shuffle className="w-4 h-4" />
                )}
                {hasWildCard
                  ? completedMatches === totalMatches && totalMatches > 0
                    ? "Draw Wild Card & Enter Elimination"
                    : "Proceed to Wild Card & Elimination"
                  : completedMatches === totalMatches && totalMatches > 0
                    ? "Pair Teams & Enter Elimination"
                    : "Proceed to Elimination Pairing"}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==========================================
          PHASE 3: WILD CARD & BALANCED PAIRING
         ========================================== */}
      {state.phase === "wildcard_pairing" && (
        <div className="space-y-6">
          {/* Wild Card / Team Pairing Spotlight */}
          <div className="bg-gradient-to-br from-[#233d20] via-[#3e6b39] to-[#1d341a] text-white rounded-3xl p-5 sm:p-6 shadow-lg space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-widest text-[#e2f13c]">
                  {hasWildCard ? (
                    <Dices className="w-4 h-4" />
                  ) : (
                    <Shuffle className="w-4 h-4" />
                  )}
                  {hasWildCard
                    ? "Wild Card & Balanced Random Pairing"
                    : "Balanced Random Team Pairing"}
                </span>
                <h3 className="text-xl font-black mt-1">
                  {state.wildCardPlayerIds.length > 0
                    ? `Wild Card Drawn: ${state.wildCardPlayerIds.map(resolveName).join(", ")}!`
                    : hasWildCard
                      ? "Everyone Qualified — Adaptive Bracket Ready!"
                      : "Balanced Elimination Teams Ready!"}
                </h3>
                <p className="text-xs text-white/80 mt-0.5">
                  {state.wildCardPlayerIds.length > 0 || !hasWildCard
                    ? "Qualifiers are split into Top Half + Bottom Half by W/L record and randomly paired so every team is fair."
                    : "All active players fit into Elimination. Top seeds receive automatic 1st-round Byes if needed."}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {state.wildCardMode === "lucky_draw" && (
                  <button
                    type="button"
                    onClick={handleRedrawWildCards}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-extrabold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Re-draw Wild Card
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleReshuffleTeamsOnly}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#e2f13c] text-[#3e6b39] text-xs font-black cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  Reshuffle Teams
                </button>
              </div>
            </div>
          </div>

          {/* Teams Grid */}
          <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 card-shadow space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-base font-black text-slate-900">
                Elimination Teams ({state.eliminationTeams.length})
              </h4>
              <span className="text-xs text-slate-500">
                {teamSwapSelection
                  ? "Tap another player to swap partners"
                  : "Tap any two players to swap partners before locking"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {state.eliminationTeams.map((team) => (
                <div
                  key={team.id}
                  className={`rounded-2xl p-4 border-2 space-y-2.5 ${
                    team.hasWildCard
                      ? "bg-amber-50/60 border-amber-300"
                      : "bg-[#f0f4f0] border-[#3e6b39]/25"
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-black">
                    <span className="text-[#3e6b39]">Seed #{team.seed}</span>
                    <div className="flex items-center gap-1.5">
                      {team.hasWildCard && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-300 text-amber-950 text-[10px] font-black">
                          ✨ Wild Card
                        </span>
                      )}
                      <span className="text-slate-500">
                        {team.combinedWins} RR Wins
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    {team.playerIds.map((pid, idx) => {
                      const slotIdx = idx as 0 | 1;
                      const isSelected =
                        teamSwapSelection?.teamId === team.id &&
                        teamSwapSelection.slotIndex === slotIdx;
                      const isWC = team.wildCardPlayerIds.includes(pid);
                      const row = rrStandings.find((r) => r.playerId === pid);

                      return (
                        <button
                          key={`${pid}-${idx}`}
                          type="button"
                          onClick={() =>
                            handleTeamPlayerSwap({
                              teamId: team.id,
                              slotIndex: slotIdx,
                            })
                          }
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                            isSelected
                              ? "bg-[#3e6b39] text-white"
                              : "bg-white hover:bg-slate-50 text-slate-800 border border-slate-200"
                          }`}
                        >
                          <span className="truncate">
                            {resolveName(pid)} {isWC ? "✨" : ""}
                          </span>
                          <span
                            className={`text-[10px] font-mono ${
                              isSelected ? "text-[#e2f13c]" : "text-slate-400"
                            }`}
                          >
                            {row ? `${row.rrWins}W-${row.rrLosses}L` : ""}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => onChange({ ...state, phase: "round_robin" })}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                &larr; Back to Round Robin
              </button>
              <button
                type="button"
                onClick={handleLockAndStartElimination}
                disabled={state.eliminationTeams.length < 2}
                className="px-6 py-3 rounded-2xl bg-[#e2f13c] hover:bg-[#d6e534] text-[#3e6b39] border-2 border-[#3e6b39] text-xs font-black uppercase tracking-wide inline-flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <GitMerge className="w-4 h-4" />
                Lock Teams &amp; Start Elimination
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==========================================
          PHASE 4 & 5: ELIMINATION BRACKET
         ========================================== */}
      {(state.phase === "elimination" || state.phase === "completed") && (
        <div className="space-y-6">
          {/* Bracket Columns */}
          <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 card-shadow space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
                <GitMerge className="w-5 h-5 text-[#3e6b39]" />
                Elimination Bracket
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                {state.phase === "completed" && state.championTeamId ? (
                  <button
                    type="button"
                    onClick={() => {
                      setShowPodiumModal(true);
                      void triggerPodiumRankSync(state);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#e2f13c] hover:bg-[#d6e534] text-[#3e6b39] border border-[#3e6b39] text-xs font-black uppercase tracking-wide cursor-pointer shadow-xs"
                  >
                    <Crown className="w-4 h-4" />
                    View Podium
                  </button>
                ) : (
                  <span className="text-xs text-slate-500">
                    Advancing teams play more rounds &amp; build final stats!
                  </span>
                )}
              </div>
            </div>

            <div className="overflow-x-auto pb-2">
              <div className="flex gap-5 min-w-max">
                {mainBracketRounds.map((col) => (
                  <div
                    key={col.label}
                    className="w-72 shrink-0 flex flex-col gap-3"
                  >
                    <div className="text-xs font-black uppercase tracking-wider text-[#3e6b39] bg-[#f0f4f0] px-3 py-1.5 rounded-xl text-center">
                      {col.label}
                    </div>
                    <div className="flex-1 flex flex-col justify-around gap-3">
                      {col.matches.map((match) => {
                        const teamA = match.teamAId
                          ? teamById.get(match.teamAId)
                          : null;
                        const teamB = match.teamBId
                          ? teamById.get(match.teamBId)
                          : null;
                        const ready = Boolean(teamA && teamB && !match.isBye);

                        return (
                          <div
                            key={match.id}
                            className="bg-[#3e6b39] text-white rounded-2xl p-3.5 border-2 border-[#254621] space-y-2"
                          >
                            <div className="flex items-center justify-between text-[10px] font-black uppercase text-[#e2f13c]">
                              <span>
                                {match.isBye ? "Auto Bye" : match.roundLabel}
                              </span>
                              {match.winnerTeamId && <span>Decided ✓</span>}
                            </div>

                            {(["teamA", "teamB"] as const).map((side) => {
                              const team = side === "teamA" ? teamA : teamB;
                              const isWinner =
                                Boolean(team) &&
                                match.winnerTeamId === team!.id;
                              return (
                                <div
                                  key={side}
                                  className={`rounded-xl p-2.5 flex items-center justify-between gap-2 border ${
                                    isWinner
                                      ? "bg-[#e2f13c]/25 border-[#e2f13c]"
                                      : "bg-black/25 border-white/10"
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold truncate">
                                      {team
                                        ? `${team.name}${team.hasWildCard ? " ✨" : ""}`
                                        : match.isBye
                                          ? "BYE"
                                          : "TBD"}
                                    </div>
                                    {team && (
                                      <div className="text-[10px] text-white/60">
                                        Seed #{team.seed}
                                      </div>
                                    )}
                                  </div>

                                  {ready && (
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <input
                                        type="number"
                                        min={0}
                                        max={99}
                                        placeholder="Pts"
                                        value={
                                          side === "teamA"
                                            ? (match.scoreA ?? "")
                                            : (match.scoreB ?? "")
                                        }
                                        onChange={(e) =>
                                          handleElimScoreChange(
                                            match.id,
                                            side === "teamA" ? "A" : "B",
                                            e.target.value,
                                          )
                                        }
                                        className="w-12 px-1.5 py-1 rounded-lg bg-black/35 border border-white/20 text-[11px] font-mono text-white text-center outline-none"
                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleRecordElimWinner(match.id, side)
                                        }
                                        className={`px-2.5 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                                          isWinner
                                            ? "bg-[#e2f13c] text-[#3e6b39]"
                                            : "bg-white/15 hover:bg-white/25 text-white"
                                        }`}
                                      >
                                        {isWinner ? "Won ✓" : "Win"}
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 3rd Place Bronze Match */}
            {bronzeMatch && (
              <div className="pt-4 border-t border-slate-100">
                <div className="max-w-sm bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 space-y-2.5">
                  <div className="text-xs font-black uppercase tracking-wider text-amber-900">
                    🥉 3rd Place (Bronze) Match
                  </div>
                  {(["teamA", "teamB"] as const).map((side) => {
                    const teamId =
                      side === "teamA"
                        ? bronzeMatch.teamAId
                        : bronzeMatch.teamBId;
                    const team = teamId ? teamById.get(teamId) : null;
                    const ready = Boolean(
                      bronzeMatch.teamAId && bronzeMatch.teamBId,
                    );
                    const isWinner =
                      Boolean(team) && bronzeMatch.winnerTeamId === team!.id;

                    return (
                      <div
                        key={side}
                        className={`rounded-xl px-3 py-2 flex items-center justify-between gap-2 border ${
                          isWinner
                            ? "bg-amber-200/70 border-amber-500"
                            : "bg-white border-amber-200"
                        }`}
                      >
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {team
                            ? `${team.name}${team.hasWildCard ? " ✨" : ""}`
                            : "Semifinal Loser TBD"}
                        </span>
                        {ready && (
                          <button
                            type="button"
                            onClick={() =>
                              handleRecordElimWinner(bronzeMatch.id, side)
                            }
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                              isWinner
                                ? "bg-amber-600 text-white"
                                : "bg-amber-100 hover:bg-amber-200 text-amber-900"
                            }`}
                          >
                            {isWinner ? "3rd Place ✓" : "Mark Win"}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Combined Final Stats Board (RR + Elimination) */}
          <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 card-shadow space-y-4">
            <div>
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
                <Award className="w-5 h-5 text-[#3e6b39]" />
                Combined Tournament Stats (Round Robin + Elimination)
              </h3>
              <p className="text-xs text-slate-500">
                Players who advance in Elimination play extra rounds and stack
                additional wins &amp; stats.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wider text-slate-400">
                    <th className="py-2 px-2">Rank</th>
                    <th className="py-2 px-2">Player</th>
                    <th className="py-2 px-2 text-center">RR W-L</th>
                    <th className="py-2 px-2 text-center">Elim W-L</th>
                    <th className="py-2 px-2 text-center">Total Games</th>
                    <th className="py-2 px-2 text-center">Total W-L</th>
                    <th className="py-2 px-2 text-right">Win %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {combinedStandings.map((row) => (
                    <tr key={row.playerId} className="hover:bg-slate-50">
                      <td className="py-2.5 px-2 font-black text-[#3e6b39]">
                        #{row.rank}
                      </td>
                      <td className="py-2.5 px-2 font-bold text-slate-900">
                        {row.name}
                        {row.isWildCard && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-black">
                            WC ✨
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono text-slate-600">
                        {row.rrWins}-{row.rrLosses}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono font-bold text-[#3e6b39]">
                        {row.elimGames > 0
                          ? `${row.elimWins}-${row.elimLosses}`
                          : "—"}
                      </td>
                      <td className="py-2.5 px-2 text-center font-extrabold text-slate-800">
                        {row.gamesPlayed}
                      </td>
                      <td className="py-2.5 px-2 text-center font-mono font-black text-slate-900">
                        {row.wins}-{row.losses}
                      </td>
                      <td className="py-2.5 px-2 text-right font-extrabold text-slate-700">
                        {row.winRate}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Sticky Seamless Animated Bottom Progress Line */}
      <div className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-6px_24px_rgba(15,23,42,0.08)]">
        {/* Continuous Full-Width Seamless Progress Line */}
        <div className="relative h-1.5 w-full bg-slate-200/90 overflow-hidden">
          <motion.div
            className="relative h-full bg-gradient-to-r from-[#3e6b39] via-[#558c4e] to-[#c7dd2e] overflow-hidden"
            initial={false}
            animate={{ width: `${timelinePercent}%` }}
            transition={{ type: "spring", stiffness: 120, damping: 22 }}
          >
            {/* Smooth continuous light glide along the active line */}
            <motion.div
              className="absolute inset-y-0 w-28 bg-gradient-to-r from-transparent via-white/55 to-transparent"
              animate={{ x: ["-120%", "520%"] }}
              transition={{
                duration: 2.2,
                repeat: Infinity,
                ease: "linear",
              }}
            />
          </motion.div>
        </div>

        <div className="max-w-4xl mx-auto px-3 sm:px-6 py-2 sm:py-2.5">
          <div
            className="grid gap-1"
            style={{
              gridTemplateColumns: `repeat(${phaseSteps.length}, minmax(0, 1fr))`,
            }}
          >
            {phaseSteps.map((step, idx) => {
              const Icon = step.icon;
              const done = idx < currentPhaseIdx;
              const active = idx === currentPhaseIdx;
              return (
                <div
                  key={step.id}
                  className="flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 py-0.5"
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors duration-300 ${
                      active
                        ? "bg-[#3e6b39] text-[#e2f13c]"
                        : done
                          ? "bg-[#3e6b39]/15 text-[#3e6b39]"
                          : "bg-slate-100 text-slate-400"
                    }`}
                  >
                    {done ? (
                      <Check className="w-3 h-3 stroke-[3]" />
                    ) : (
                      <Icon className="w-3 h-3" />
                    )}
                  </span>
                  <span
                    className={`text-[10px] sm:text-xs font-extrabold leading-none tracking-tight transition-colors duration-300 ${
                      active
                        ? "text-[#3e6b39]"
                        : done
                          ? "text-slate-700"
                          : "text-slate-400"
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Elimination Podium Modal with Top 5 Stats + Elimination Winner */}
      <AnimatePresence>
        {showPodiumModal &&
          state.phase === "completed" &&
          (topFiveStatLeaders.length > 0 || Boolean(championTeam)) && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/70 backdrop-blur-xs"
              onClick={() => setShowPodiumModal(false)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 10 }}
                transition={{ type: "spring", stiffness: 260, damping: 24 }}
                className="bg-gradient-to-b from-[#1d341a] via-[#274623] to-[#172815] text-white rounded-3xl w-full max-w-6xl max-h-[92vh] flex flex-col border-2 border-[#e2f13c] shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Modal Header */}
                <div className="px-5 py-4 bg-black/25 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-[#e2f13c] text-[#3e6b39] flex items-center justify-center shrink-0 shadow-md">
                      <Crown className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-black uppercase tracking-widest text-[#e2f13c]">
                          Tournament Complete
                        </span>
                        {isOrgSignedIn && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                              state.countTowardOrgStats
                                ? "bg-emerald-500/25 text-emerald-200 border border-emerald-400/40"
                                : "bg-white/10 text-white/65 border border-white/15"
                            }`}
                          >
                            {state.countTowardOrgStats
                              ? syncingPodiumRanks
                                ? "Updating Ranks..."
                                : "Ranks Updated ✓"
                              : "Org Ranks Off"}
                          </span>
                        )}
                      </div>
                      <h3 className="text-lg sm:text-xl font-black leading-tight truncate">
                        Tournament Podium &amp; Top Stats
                      </h3>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPodiumModal(false)}
                    className="p-2 rounded-xl hover:bg-white/15 text-white/80 hover:text-white cursor-pointer"
                    aria-label="Close Podium"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Podium Body: All 5 Top Stat Leaders in one horizontal podium + Elimination Winner below */}
                <div className="p-4 sm:p-6 overflow-y-auto space-y-6">
                  {/* SECTION 1: TOP 5 PLAYERS WITH MOST STATS (ALL 5 FIT IN ONE SCREEN) */}
                  {topFiveStatLeaders.length > 0 && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Award className="w-5 h-5 text-[#e2f13c]" />
                          <h4 className="text-sm sm:text-base font-black uppercase tracking-wider text-white">
                            Top {topFiveStatLeaders.length} Players &bull; Most
                            Stats
                          </h4>
                        </div>
                        <span className="text-[11px] font-semibold text-white/70">
                          Combined Round Robin + Elimination
                        </span>
                      </div>

                      {/* 5-Column Horizontal Stepped Podium (no cards, fits in one view) */}
                      <div
                        className="grid items-end gap-1.5 sm:gap-3 pt-2"
                        style={{
                          gridTemplateColumns: `repeat(${topFiveStatLeaders.length}, minmax(0, 1fr))`,
                        }}
                      >
                        {topFiveStatLeaders.map((row, idx) => {
                          const profile = buildPodiumPlayerCardProfile(
                            row.playerId,
                          );
                          const pedestalStyle =
                            idx === 0
                              ? "h-16 sm:h-20 bg-gradient-to-t from-amber-500/80 to-[#e2f13c] text-[#233d20] border-[#e2f13c]"
                              : idx === 1
                                ? "h-12 sm:h-15 bg-gradient-to-t from-slate-400/70 to-slate-200 text-slate-900 border-slate-200/80"
                                : idx === 2
                                  ? "h-10 sm:h-12 bg-gradient-to-t from-amber-800/80 to-amber-500/90 text-white border-amber-400/70"
                                  : idx === 3
                                    ? "h-8 sm:h-9 bg-white/15 text-white/90 border-white/25"
                                    : "h-6 sm:h-7 bg-white/10 text-white/80 border-white/20";

                          return (
                            <div
                              key={row.playerId}
                              className="flex flex-col items-center gap-2 min-w-0"
                            >
                              {renderPodiumPlayer({
                                profile,
                                placeLabel: "",
                                statsLabel: `${row.wins}W-${row.losses}L`,
                                highlight: idx === 0,
                              })}
                              {/* Stepped Podium Pedestal */}
                              <div
                                className={`w-full rounded-t-xl border-x border-t flex items-center justify-center font-black text-[10px] sm:text-xs uppercase tracking-wider shadow-inner ${pedestalStyle}`}
                              >
                                {idx === 0
                                  ? "1st 🏆"
                                  : idx === 1
                                    ? "2nd 🥈"
                                    : idx === 2
                                      ? "3rd 🥉"
                                      : `${idx + 1}th`}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* SECTION 2: ELIMINATION ROUND WINNER */}
                  {championTeam && (
                    <div className="pt-5 border-t border-white/15 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="px-3 py-1 rounded-xl bg-[#e2f13c] text-[#3e6b39] text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5">
                          <Crown className="w-3.5 h-3.5" />
                          Elimination Round Winner
                        </span>
                        <span className="text-xs sm:text-sm font-black text-white">
                          {championTeam.name}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-4 sm:gap-8 max-w-md mx-auto">
                        {championTeam.playerIds.map((pid) => {
                          const profile = buildPodiumPlayerCardProfile(pid);
                          const st = combinedStandings.find(
                            (s) => s.playerId === pid,
                          );
                          return (
                            <div key={pid} className="min-w-0">
                              {renderPodiumPlayer({
                                profile,
                                placeLabel: "1st 🏆 Champion",
                                statsLabel: st
                                  ? `${st.wins}W-${st.losses}L`
                                  : `${profile.wins}W-${profile.losses}L`,
                                highlight: true,
                              })}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Modal Footer Actions: Edit + Finish Tournament */}
                <div className="px-5 py-4 bg-black/30 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowPodiumModal(false)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPodiumModal(false);
                      onFinishSession();
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#e2f13c] hover:bg-[#d6e534] text-[#3e6b39] text-xs font-black uppercase tracking-wide cursor-pointer shadow-md"
                  >
                    <Flag className="w-4 h-4" />
                    Finish Tournament
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
      </AnimatePresence>

      {/* Info & Simulation Modal */}
      <RoundRobinInfoModal open={showInfo} onClose={() => setShowInfo(false)} />

      {/* Reset Confirm Modal */}
      {showResetConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
          onClick={() => setShowResetConfirm(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-sm w-full p-5 space-y-4 border border-slate-200 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-black text-slate-900">
              Reset Round Robin Tournament?
            </h3>
            <p className="text-xs text-slate-600">
              This will clear the current schedule, Wild Card draw, and
              Elimination bracket while keeping your player list.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange(
                    createEmptyRoundRobinState(state.players, state.courtCount),
                  );
                  setShowResetConfirm(false);
                  onNotify("Round Robin reset to Setup.", "info");
                }}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold cursor-pointer"
              >
                Reset Tournament
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
