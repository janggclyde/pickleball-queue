import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { orgMatchResults, orgPlayers } from "@/db/schema";
import type {
  OrgPlayerProfile,
  QueueState,
  SessionMode,
} from "@/lib/types";
import {
  RR_LOSS_PENALTY,
  RR_WIN_GAIN,
  computeWinRate,
  getValorantRank,
} from "@/lib/valorant";

export function getSessionActivityStats(
  state: QueueState | null | undefined,
  mode?: SessionMode,
): {
  playerCount: number;
  roundCount: number;
  gamesPlayed: number;
  hasRecordedActivity: boolean;
} {
  const queueRounds = state?.rounds ?? [];
  const rrRounds = state?.roundRobin?.rounds ?? [];
  const elimMatches = state?.roundRobin?.eliminationMatches ?? [];

  let queueGames = 0;
  for (const r of queueRounds) {
    for (const c of r.courts ?? []) {
      if (c.winner === "teamA" || c.winner === "teamB") queueGames += 1;
    }
  }

  let rrGames = 0;
  for (const r of rrRounds) {
    for (const c of r.courts ?? []) {
      if (c.winner === "teamA" || c.winner === "teamB") rrGames += 1;
    }
  }
  for (const m of elimMatches) {
    if (!m.isBye && m.winnerTeamId && m.teamAId && m.teamBId) {
      rrGames += 1;
    }
  }

  if (mode === "round_robin") {
    const playerCount = state?.roundRobin?.players?.length ?? 0;
    const roundCount = rrRounds.length;
    const gamesPlayed = rrGames;
    return {
      playerCount,
      roundCount,
      gamesPlayed,
      hasRecordedActivity: playerCount > 0 && gamesPlayed > 0,
    };
  }

  if (mode === "queue") {
    const playerCount = state?.players?.length ?? 0;
    const roundCount = queueRounds.length;
    const gamesPlayed = queueGames;
    return {
      playerCount,
      roundCount,
      gamesPlayed,
      hasRecordedActivity: playerCount > 0 && gamesPlayed > 0,
    };
  }

  const playerCount = Math.max(
    state?.players?.length ?? 0,
    state?.roundRobin?.players?.length ?? 0,
  );
  const gamesPlayed = queueGames + rrGames;
  const roundCount = queueRounds.length + rrRounds.length;
  return {
    playerCount,
    roundCount,
    gamesPlayed,
    hasRecordedActivity: playerCount > 0 && gamesPlayed > 0,
  };
}

export function toOrgPlayerProfile(
  row: typeof orgPlayers.$inferSelect,
): OrgPlayerProfile {
  return {
    id: row.id,
    organizationId: row.organizationId,
    name: row.name,
    wins: row.wins,
    losses: row.losses,
    gamesPlayed: row.gamesPlayed,
    winRate: computeWinRate(row.wins, row.losses),
    rr: row.rr,
    peakRr: row.peakRr,
    winStreak: row.winStreak,
    avatarUrl: row.avatarUrl,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Syncs decided courts in a session to `orgMatchResults` and recomputes
 * cumulative stats & Valorant RR for affected Organization members.
 */
export async function syncSessionMatchResultsAndStats(params: {
  organizationId: string;
  sessionId: string;
  state: QueueState;
  mode?: SessionMode;
}): Promise<void> {
  const db = getDb();
  const playerIdToOrgId = new Map<string, string>();
  for (const p of params.state.players) {
    if (p.orgPlayerId) {
      playerIdToOrgId.set(p.id, p.orgPlayerId);
    }
  }
  if (params.state.roundRobin?.players) {
    for (const p of params.state.roundRobin.players) {
      if (p.orgPlayerId) {
        playerIdToOrgId.set(p.id, p.orgPlayerId);
      }
    }
  }

  // Also preserve any existing orgPlayerId mappings from prior recorded results in this session
  // in case a player was removed from the session roster after completing an earlier court
  const existingSessionResults = await db
    .select()
    .from(orgMatchResults)
    .where(eq(orgMatchResults.sessionId, params.sessionId));

  const validOrgPlayerRows = await db
    .select({ id: orgPlayers.id, name: orgPlayers.name })
    .from(orgPlayers)
    .where(eq(orgPlayers.organizationId, params.organizationId));
  const validOrgIdSet = new Set(validOrgPlayerRows.map((r) => r.id));
  const lowerNameToOrgId = new Map(
    validOrgPlayerRows.map((r) => [r.name.trim().toLowerCase(), r.id]),
  );

  // Fallback mapping by exact case-insensitive name for players typed manually
  for (const p of [
    ...params.state.players,
    ...(params.state.roundRobin?.players ?? []),
  ]) {
    if (!playerIdToOrgId.has(p.id)) {
      const matched = lowerNameToOrgId.get(p.name.trim().toLowerCase());
      if (matched) {
        playerIdToOrgId.set(p.id, matched);
      }
    }
  }

  // Build desired rows from decided courts in state.rounds
  const desiredRows: Array<{
    organizationId: string;
    sessionId: string;
    roundId: number;
    courtId: number;
    winner: "teamA" | "teamB";
    winnerOrgPlayerIds: string[];
    loserOrgPlayerIds: string[];
  }> = [];

  const includeQueueMatches = params.mode !== "round_robin";
  const includeRoundRobinMatches = params.mode !== "queue";

  if (includeQueueMatches) {
    for (const round of params.state.rounds) {
      for (const court of round.courts) {
        if (court.winner !== "teamA" && court.winner !== "teamB") continue;
        const winTeam = court.winner === "teamA" ? court.teamA : court.teamB;
        const loseTeam = court.winner === "teamA" ? court.teamB : court.teamA;

        const resolveOrgIds = (pids: string[]) =>
          pids
            .map((pid) => {
              const mapped = playerIdToOrgId.get(pid);
              if (mapped && validOrgIdSet.has(mapped)) return mapped;
              if (validOrgIdSet.has(pid)) return pid;
              return null;
            })
            .filter((id): id is string => Boolean(id));

        const winnerOrgPlayerIds = resolveOrgIds(winTeam);
        const loserOrgPlayerIds = resolveOrgIds(loseTeam);

        if (winnerOrgPlayerIds.length > 0 || loserOrgPlayerIds.length > 0) {
          desiredRows.push({
            organizationId: params.organizationId,
            sessionId: params.sessionId,
            roundId: round.id,
            courtId: court.id,
            winner: court.winner,
            winnerOrgPlayerIds,
            loserOrgPlayerIds,
          });
        }
      }
    }
  }

  // Optionally include Round Robin + Elimination matches when enabled by the organization
  const rr = params.state.roundRobin;
  if (includeRoundRobinMatches && rr && rr.countTowardOrgStats) {
    const resolveOrgIds = (pids: string[]) =>
      pids
        .map((pid) => {
          const mapped = playerIdToOrgId.get(pid);
          if (mapped && validOrgIdSet.has(mapped)) return mapped;
          if (validOrgIdSet.has(pid)) return pid;
          return null;
        })
        .filter((id): id is string => Boolean(id));

    for (const round of rr.rounds) {
      for (const court of round.courts) {
        if (court.winner !== "teamA" && court.winner !== "teamB") continue;
        const winTeam = court.winner === "teamA" ? court.teamA : court.teamB;
        const loseTeam = court.winner === "teamA" ? court.teamB : court.teamA;
        const winnerOrgPlayerIds = resolveOrgIds(winTeam);
        const loserOrgPlayerIds = resolveOrgIds(loseTeam);
        if (winnerOrgPlayerIds.length > 0 || loserOrgPlayerIds.length > 0) {
          desiredRows.push({
            organizationId: params.organizationId,
            sessionId: params.sessionId,
            roundId: 10000 + round.id,
            courtId: court.id,
            winner: court.winner,
            winnerOrgPlayerIds,
            loserOrgPlayerIds,
          });
        }
      }
    }

    const teamMap = new Map(rr.eliminationTeams.map((t) => [t.id, t]));
    rr.eliminationMatches.forEach((match, idx) => {
      if (match.isBye || !match.winnerTeamId || !match.teamAId || !match.teamBId) {
        return;
      }
      const winTeam = teamMap.get(match.winnerTeamId);
      const loseTeamId =
        match.winnerTeamId === match.teamAId ? match.teamBId : match.teamAId;
      const loseTeam = teamMap.get(loseTeamId);
      if (!winTeam || !loseTeam) return;

      const winnerOrgPlayerIds = resolveOrgIds(winTeam.playerIds);
      const loserOrgPlayerIds = resolveOrgIds(loseTeam.playerIds);
      if (winnerOrgPlayerIds.length > 0 || loserOrgPlayerIds.length > 0) {
        desiredRows.push({
          organizationId: params.organizationId,
          sessionId: params.sessionId,
          roundId: 20000 + idx + 1,
          courtId: 1,
          winner: match.winnerTeamId === match.teamAId ? "teamA" : "teamB",
          winnerOrgPlayerIds,
          loserOrgPlayerIds,
        });
      }
    });
  }

  const affectedOrgPlayerIds = new Set<string>();
  for (const r of existingSessionResults) {
    r.winnerOrgPlayerIds.forEach((id) => affectedOrgPlayerIds.add(id));
    r.loserOrgPlayerIds.forEach((id) => affectedOrgPlayerIds.add(id));
  }
  for (const r of desiredRows) {
    r.winnerOrgPlayerIds.forEach((id) => affectedOrgPlayerIds.add(id));
    r.loserOrgPlayerIds.forEach((id) => affectedOrgPlayerIds.add(id));
  }

  // Replace session match results inside a transaction
  await db.transaction(async (tx) => {
    await tx
      .delete(orgMatchResults)
      .where(eq(orgMatchResults.sessionId, params.sessionId));

    if (desiredRows.length > 0) {
      await tx.insert(orgMatchResults).values(desiredRows);
    }
  });

  if (affectedOrgPlayerIds.size === 0) return;

  // Replay all match results chronologically for the organization to guarantee exact RR/W-L consistency
  await recomputeOrgPlayersStats(params.organizationId, [
    ...affectedOrgPlayerIds,
  ]);
}

export async function recomputeOrgPlayersStats(
  organizationId: string,
  targetOrgPlayerIds?: string[],
): Promise<void> {
  const db = getDb();

  const allOrgResults = await db
    .select()
    .from(orgMatchResults)
    .where(eq(orgMatchResults.organizationId, organizationId))
    .orderBy(
      asc(orgMatchResults.createdAt),
      asc(orgMatchResults.roundId),
      asc(orgMatchResults.courtId),
    );

  const playersQuery = targetOrgPlayerIds?.length
    ? await db
        .select({ id: orgPlayers.id })
        .from(orgPlayers)
        .where(
          and(
            eq(orgPlayers.organizationId, organizationId),
            inArray(orgPlayers.id, targetOrgPlayerIds),
          ),
        )
    : await db
        .select({ id: orgPlayers.id })
        .from(orgPlayers)
        .where(eq(orgPlayers.organizationId, organizationId));

  const targetSet = new Set(playersQuery.map((p) => p.id));
  if (targetSet.size === 0) return;

  const statsMap = new Map<
    string,
    {
      wins: number;
      losses: number;
      gamesPlayed: number;
      rr: number;
      peakRr: number;
      winStreak: number;
    }
  >();

  for (const id of targetSet) {
    statsMap.set(id, {
      wins: 0,
      losses: 0,
      gamesPlayed: 0,
      rr: 0,
      peakRr: 0,
      winStreak: 0,
    });
  }

  for (const res of allOrgResults) {
    for (const winId of res.winnerOrgPlayerIds) {
      const s = statsMap.get(winId);
      if (!s) continue;
      s.wins += 1;
      s.gamesPlayed += 1;
      s.winStreak += 1;
      // +25 RR per win (+5 bonus on 3+ win streak)
      const streakBonus = s.winStreak >= 3 ? 5 : 0;
      s.rr += RR_WIN_GAIN + streakBonus;
      if (s.rr > s.peakRr) s.peakRr = s.rr;
    }
    for (const loseId of res.loserOrgPlayerIds) {
      const s = statsMap.get(loseId);
      if (!s) continue;
      s.losses += 1;
      s.gamesPlayed += 1;
      s.winStreak = 0;
      s.rr = Math.max(0, s.rr - RR_LOSS_PENALTY);
    }
  }

  const now = new Date();
  await Promise.all(
    [...statsMap.entries()].map(([playerId, s]) =>
      db
        .update(orgPlayers)
        .set({
          wins: s.wins,
          losses: s.losses,
          gamesPlayed: s.gamesPlayed,
          rr: s.rr,
          peakRr: s.peakRr,
          winStreak: s.winStreak,
          updatedAt: now,
        })
        .where(eq(orgPlayers.id, playerId)),
    ),
  );
}

export interface HallOfFameSummary {
  podium: OrgPlayerProfile[];
  awards: Array<{
    key: "best_win_rate" | "most_wins" | "ironman" | "hot_streak";
    title: string;
    subtitle: string;
    metricLabel: string;
    player: OrgPlayerProfile;
  }>;
}

export function buildStandingsAndHallOfFame(
  rawPlayers: Array<typeof orgPlayers.$inferSelect>,
): {
  standings: OrgPlayerProfile[];
  hallOfFame: HallOfFameSummary;
} {
  const profiles = rawPlayers.map(toOrgPlayerProfile);

  const standings = [...profiles].sort((a, b) => {
    if (b.rr !== a.rr) return b.rr - a.rr;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.winRate !== a.winRate) return b.winRate - a.winRate;
    if (b.gamesPlayed !== a.gamesPlayed) return b.gamesPlayed - a.gamesPlayed;
    return a.name.localeCompare(b.name);
  });

  const activePlayers = standings.filter((p) => p.gamesPlayed > 0);
  const podium = activePlayers.slice(0, 3);

  const awards: HallOfFameSummary["awards"] = [];

  // Best Win Rate (prefer >= 3 games if available, else >= 1 game)
  const qualifiedForWinRate = activePlayers.filter((p) => p.gamesPlayed >= 3);
  const winRatePool =
    qualifiedForWinRate.length > 0 ? qualifiedForWinRate : activePlayers;
  const bestWinRatePlayer = [...winRatePool].sort((a, b) => {
    if (b.winRate !== a.winRate) return b.winRate - a.winRate;
    return b.gamesPlayed - a.gamesPlayed;
  })[0];
  if (bestWinRatePlayer) {
    awards.push({
      key: "best_win_rate",
      title: "Sharpshooter",
      subtitle: "Highest Win Rate",
      metricLabel: `${bestWinRatePlayer.winRate}% WR (${bestWinRatePlayer.wins}W-${bestWinRatePlayer.losses}L)`,
      player: bestWinRatePlayer,
    });
  }

  // Most Wins
  const mostWinsPlayer = [...activePlayers].sort((a, b) => {
    if (b.wins !== a.wins) return b.wins - a.wins;
    return b.winRate - a.winRate;
  })[0];
  if (mostWinsPlayer && mostWinsPlayer.wins > 0) {
    awards.push({
      key: "most_wins",
      title: "Court Conqueror",
      subtitle: "Most Total Wins",
      metricLabel: `${mostWinsPlayer.wins} Wins`,
      player: mostWinsPlayer,
    });
  }

  // Ironman / Most Games Played
  const ironmanPlayer = [...activePlayers].sort((a, b) => {
    if (b.gamesPlayed !== a.gamesPlayed) return b.gamesPlayed - a.gamesPlayed;
    return b.wins - a.wins;
  })[0];
  if (ironmanPlayer) {
    awards.push({
      key: "ironman",
      title: "Ironman",
      subtitle: "Most Games Played",
      metricLabel: `${ironmanPlayer.gamesPlayed} Matches`,
      player: ironmanPlayer,
    });
  }

  // Hot Streak / Peak Rank
  const hotStreakPlayer = [...activePlayers].sort((a, b) => {
    if (b.winStreak !== a.winStreak) return b.winStreak - a.winStreak;
    return b.peakRr - a.peakRr;
  })[0];
  if (hotStreakPlayer && hotStreakPlayer.winStreak >= 2) {
    awards.push({
      key: "hot_streak",
      title: "On Fire",
      subtitle: "Active Win Streak",
      metricLabel: `${hotStreakPlayer.winStreak}W Streak • ${getValorantRank(hotStreakPlayer.rr).label}`,
      player: hotStreakPlayer,
    });
  }

  return {
    standings,
    hallOfFame: {
      podium,
      awards,
    },
  };
}
