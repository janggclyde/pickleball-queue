import type {
  EliminationMatch,
  EliminationTeam,
  RoundRobinMatch,
  RoundRobinRound,
  RoundRobinState,
  SessionPlayer,
} from "./types";

export function createEmptyRoundRobinState(
  initialPlayers: SessionPlayer[] = [],
  courtCount = 2,
): RoundRobinState {
  const recommended = computeRecommendedRounds(initialPlayers.length, courtCount);
  const { qualifierCount, wildCardSlots } = computeDefaultEliminationConfig(
    initialPlayers.length,
  );
  return {
    phase: "setup",
    players: initialPlayers,
    withdrawnPlayerIds: [],
    courtCount: Math.max(1, courtCount),
    totalRounds: Math.max(1, recommended || 5),
    countTowardOrgStats: false,
    includeBronzeMatch: true,
    qualifierCount,
    wildCardSlots,
    wildCardMode: "lucky_draw",
    rounds: [],
    directQualifierIds: [],
    wildCardPlayerIds: [],
    eliminationTeams: [],
    eliminationMatches: [],
  };
}

export function computeRecommendedRounds(
  playerCount: number,
  courtCount: number,
): number {
  if (playerCount < 4) return 0;
  const maxActiveCourts = Math.max(
    1,
    Math.min(courtCount, Math.floor(playerCount / 4)),
  );
  // Base partner-rotation cycle: N - 1 for even, N for odd
  const base = playerCount % 2 === 0 ? playerCount - 1 : playerCount;
  // If limited courts mean fewer players play per round, give a slight boost if needed, capped at 15
  const activePerRound = maxActiveCourts * 4;
  const sitOutFactor = playerCount > activePerRound ? Math.ceil((base * playerCount) / activePerRound / 1.5) : base;
  return Math.max(3, Math.min(15, Math.max(base, Math.min(sitOutFactor, 12))));
}

export function computeDefaultEliminationConfig(playerCount: number): {
  qualifierCount: number; // 0 = All active players, otherwise capped up to Top 16 (4, 8, 12, 16)
  wildCardSlots: number;
} {
  if (playerCount < 4) {
    return { qualifierCount: 4, wildCardSlots: 0 };
  }
  if (playerCount <= 7) {
    // 2 Teams (4 players)
    return { qualifierCount: 4, wildCardSlots: playerCount > 4 ? 1 : 0 };
  }
  if (playerCount <= 15) {
    // 4 Teams (8 players)
    return { qualifierCount: 8, wildCardSlots: playerCount > 8 ? 2 : 1 };
  }
  // 16+ players -> default to Top 16 (8 teams) or 4 teams selectable
  return { qualifierCount: 16, wildCardSlots: 2 };
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}

/**
 * Pre-generates rotating-partner doubles (2v2) Round Robin rounds.
 * Minimizes repeated partners (highest priority) and repeated opponents,
 * while balancing games played and sit-outs across all active players.
 */
export function generateRoundRobinSchedule(
  playerIds: string[],
  courtCount: number,
  totalRounds: number,
  preservedRounds: RoundRobinRound[] = [],
): RoundRobinRound[] {
  const uniquePlayers = Array.from(new Set(playerIds));
  if (uniquePlayers.length < 4 || totalRounds <= 0) {
    return [...preservedRounds];
  }

  const maxCourts = Math.max(
    1,
    Math.min(courtCount, Math.floor(uniquePlayers.length / 4)),
  );
  const activeSlots = maxCourts * 4;

  const gamesPlayed = new Map<string, number>();
  const lastSatOutRound = new Map<string, number>();
  const partnerCounts = new Map<string, number>();
  const opponentCounts = new Map<string, number>();

  for (const id of uniquePlayers) {
    gamesPlayed.set(id, 0);
    lastSatOutRound.set(id, -1);
  }

  const recordCourt = (court: RoundRobinMatch) => {
    const [a1, a2] = court.teamA;
    const [b1, b2] = court.teamB;
    for (const p of [a1, a2, b1, b2]) {
      gamesPlayed.set(p, (gamesPlayed.get(p) ?? 0) + 1);
    }
    const pkA = pairKey(a1, a2);
    const pkB = pairKey(b1, b2);
    partnerCounts.set(pkA, (partnerCounts.get(pkA) ?? 0) + 1);
    partnerCounts.set(pkB, (partnerCounts.get(pkB) ?? 0) + 1);

    for (const a of [a1, a2]) {
      for (const b of [b1, b2]) {
        const ok = pairKey(a, b);
        opponentCounts.set(ok, (opponentCounts.get(ok) ?? 0) + 1);
      }
    }
  };

  for (const r of preservedRounds) {
    for (const c of r.courts) {
      recordCourt(c);
    }
    for (const s of r.sittingOut) {
      lastSatOutRound.set(s, r.id);
    }
  }

  const result: RoundRobinRound[] = [...preservedRounds];
  const startRoundId = preservedRounds.length + 1;

  for (let roundId = startRoundId; roundId <= totalRounds; roundId++) {
    // 1. Choose who plays this round (fair gamesPlayed + rotate sit-outs)
    const shuffled = shuffleArray(uniquePlayers);
    shuffled.sort((a, b) => {
      const ga = gamesPlayed.get(a) ?? 0;
      const gb = gamesPlayed.get(b) ?? 0;
      if (ga !== gb) return ga - gb;
      // Prefer players who sat out most recently so nobody sits out back-to-back
      const sa = lastSatOutRound.get(a) ?? -1;
      const sb = lastSatOutRound.get(b) ?? -1;
      return sb - sa;
    });

    const active = shuffled.slice(0, activeSlots);
    const sittingOut = shuffled.slice(activeSlots);

    // 2. Optimize partition of `active` into `maxCourts` doubles courts
    const scoreAssignment = (arr: string[]): number => {
      let cost = 0;
      for (let c = 0; c < maxCourts; c++) {
        const i = c * 4;
        const a1 = arr[i];
        const a2 = arr[i + 1];
        const b1 = arr[i + 2];
        const b2 = arr[i + 3];

        const pA = partnerCounts.get(pairKey(a1, a2)) ?? 0;
        const pB = partnerCounts.get(pairKey(b1, b2)) ?? 0;
        // Heavy quadratic penalty for repeat partners
        cost += pA * pA * 1000 + pA * 500;
        cost += pB * pB * 1000 + pB * 500;

        // Medium penalty for repeat opponents
        const opps = [
          opponentCounts.get(pairKey(a1, b1)) ?? 0,
          opponentCounts.get(pairKey(a1, b2)) ?? 0,
          opponentCounts.get(pairKey(a2, b1)) ?? 0,
          opponentCounts.get(pairKey(a2, b2)) ?? 0,
        ];
        for (const o of opps) {
          cost += o * o * 40 + o * 20;
        }
      }
      return cost;
    };

    let bestArr = shuffleArray(active);
    let bestCost = scoreAssignment(bestArr);

    const restarts = 32;
    for (let attempt = 0; attempt < restarts; attempt++) {
      const candidate = shuffleArray(active);
      let candidateCost = scoreAssignment(candidate);

      // Local 2-opt swap refinement
      let improved = true;
      let passes = 0;
      while (improved && passes < 6) {
        improved = false;
        passes++;
        for (let i = 0; i < candidate.length; i++) {
          for (let j = i + 1; j < candidate.length; j++) {
            [candidate[i], candidate[j]] = [candidate[j], candidate[i]];
            const nextCost = scoreAssignment(candidate);
            if (nextCost < candidateCost) {
              candidateCost = nextCost;
              improved = true;
            } else {
              [candidate[i], candidate[j]] = [candidate[j], candidate[i]];
            }
          }
        }
      }

      if (candidateCost < bestCost) {
        bestCost = candidateCost;
        bestArr = candidate;
        if (bestCost === 0) break;
      }
    }

    const courts: RoundRobinMatch[] = [];
    for (let c = 0; c < maxCourts; c++) {
      const i = c * 4;
      const court: RoundRobinMatch = {
        id: c + 1,
        teamA: [bestArr[i], bestArr[i + 1]],
        teamB: [bestArr[i + 2], bestArr[i + 3]],
      };
      courts.push(court);
      recordCourt(court);
    }

    for (const s of sittingOut) {
      lastSatOutRound.set(s, roundId);
    }

    result.push({
      id: roundId,
      courts,
      sittingOut,
    });
  }

  return result;
}

export interface ScheduleQuality {
  totalRounds: number;
  repeatedPartners: number;
  uniquePartnerPairs: number;
  minGames: number;
  maxGames: number;
}

export function computeScheduleQuality(
  rounds: RoundRobinRound[],
  activePlayerIds: string[],
): ScheduleQuality {
  const partnerCounts = new Map<string, number>();
  const games = new Map<string, number>();
  for (const id of activePlayerIds) {
    games.set(id, 0);
  }

  for (const r of rounds) {
    for (const c of r.courts) {
      const pkA = pairKey(c.teamA[0], c.teamA[1]);
      const pkB = pairKey(c.teamB[0], c.teamB[1]);
      partnerCounts.set(pkA, (partnerCounts.get(pkA) ?? 0) + 1);
      partnerCounts.set(pkB, (partnerCounts.get(pkB) ?? 0) + 1);
      for (const p of [...c.teamA, ...c.teamB]) {
        if (games.has(p)) {
          games.set(p, (games.get(p) ?? 0) + 1);
        }
      }
    }
  }

  let repeatedPartners = 0;
  for (const count of partnerCounts.values()) {
    if (count > 1) repeatedPartners += count - 1;
  }

  const gameValues = [...games.values()];
  return {
    totalRounds: rounds.length,
    repeatedPartners,
    uniquePartnerPairs: partnerCounts.size,
    minGames: gameValues.length ? Math.min(...gameValues) : 0,
    maxGames: gameValues.length ? Math.max(...gameValues) : 0,
  };
}

export interface RoundRobinStandingRow {
  playerId: string;
  name: string;
  orgPlayerId?: string;
  rrWins: number;
  rrLosses: number;
  rrGames: number;
  elimWins: number;
  elimLosses: number;
  elimGames: number;
  wins: number;
  losses: number;
  gamesPlayed: number;
  winRate: number;
  pointsFor: number;
  pointsAgainst: number;
  pointDiff: number;
  isWithdrawn: boolean;
  isWildCard: boolean;
  rank: number;
}

export function computeRoundRobinStandings(
  state: RoundRobinState,
  includeElimination = false,
): RoundRobinStandingRow[] {
  const withdrawnSet = new Set(state.withdrawnPlayerIds);
  const wildCardSet = new Set(state.wildCardPlayerIds);
  const teamById = new Map(state.eliminationTeams.map((t) => [t.id, t]));

  const map = new Map<string, RoundRobinStandingRow>();
  for (const p of state.players) {
    map.set(p.id, {
      playerId: p.id,
      name: p.name,
      orgPlayerId: p.orgPlayerId,
      rrWins: 0,
      rrLosses: 0,
      rrGames: 0,
      elimWins: 0,
      elimLosses: 0,
      elimGames: 0,
      wins: 0,
      losses: 0,
      gamesPlayed: 0,
      winRate: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      pointDiff: 0,
      isWithdrawn: withdrawnSet.has(p.id),
      isWildCard: wildCardSet.has(p.id),
      rank: 0,
    });
  }

  // Head-to-head wins between two players: h2h.get(`${a}::${b}`) = net wins of a over b
  const h2h = new Map<string, number>();
  const addH2H = (winnerIds: string[], loserIds: string[]) => {
    for (const w of winnerIds) {
      for (const l of loserIds) {
        h2h.set(`${w}::${l}`, (h2h.get(`${w}::${l}`) ?? 0) + 1);
        h2h.set(`${l}::${w}`, (h2h.get(`${l}::${w}`) ?? 0) - 1);
      }
    }
  };

  for (const round of state.rounds) {
    for (const court of round.courts) {
      if (court.winner !== "teamA" && court.winner !== "teamB") continue;
      const winTeam = court.winner === "teamA" ? court.teamA : court.teamB;
      const loseTeam = court.winner === "teamA" ? court.teamB : court.teamA;
      const hasScores =
        typeof court.scoreA === "number" && typeof court.scoreB === "number";
      const winPts = hasScores
        ? court.winner === "teamA"
          ? court.scoreA!
          : court.scoreB!
        : 0;
      const losePts = hasScores
        ? court.winner === "teamA"
          ? court.scoreB!
          : court.scoreA!
        : 0;

      for (const pid of winTeam) {
        const row = map.get(pid);
        if (!row) continue;
        row.rrWins += 1;
        row.rrGames += 1;
        row.wins += 1;
        row.gamesPlayed += 1;
        row.pointsFor += winPts;
        row.pointsAgainst += losePts;
        row.pointDiff = row.pointsFor - row.pointsAgainst;
      }
      for (const pid of loseTeam) {
        const row = map.get(pid);
        if (!row) continue;
        row.rrLosses += 1;
        row.rrGames += 1;
        row.losses += 1;
        row.gamesPlayed += 1;
        row.pointsFor += losePts;
        row.pointsAgainst += winPts;
        row.pointDiff = row.pointsFor - row.pointsAgainst;
      }
      addH2H(winTeam, loseTeam);
    }
  }

  if (includeElimination) {
    for (const match of state.eliminationMatches) {
      if (match.isBye || !match.winnerTeamId || !match.teamAId || !match.teamBId) {
        continue;
      }
      const winTeam = teamById.get(match.winnerTeamId);
      const loseTeamId =
        match.winnerTeamId === match.teamAId ? match.teamBId : match.teamAId;
      const loseTeam = teamById.get(loseTeamId);
      if (!winTeam || !loseTeam) continue;

      const hasScores =
        typeof match.scoreA === "number" && typeof match.scoreB === "number";
      const teamAWon = match.winnerTeamId === match.teamAId;
      const winPts = hasScores ? (teamAWon ? match.scoreA! : match.scoreB!) : 0;
      const losePts = hasScores ? (teamAWon ? match.scoreB! : match.scoreA!) : 0;

      for (const pid of winTeam.playerIds) {
        const row = map.get(pid);
        if (!row) continue;
        row.elimWins += 1;
        row.elimGames += 1;
        row.wins += 1;
        row.gamesPlayed += 1;
        row.pointsFor += winPts;
        row.pointsAgainst += losePts;
        row.pointDiff = row.pointsFor - row.pointsAgainst;
      }
      for (const pid of loseTeam.playerIds) {
        const row = map.get(pid);
        if (!row) continue;
        row.elimLosses += 1;
        row.elimGames += 1;
        row.losses += 1;
        row.gamesPlayed += 1;
        row.pointsFor += losePts;
        row.pointsAgainst += winPts;
        row.pointDiff = row.pointsFor - row.pointsAgainst;
      }
      addH2H(winTeam.playerIds, loseTeam.playerIds);
    }
  }

  const rows = [...map.values()].map((r) => ({
    ...r,
    winRate:
      r.gamesPlayed > 0 ? Math.round((r.wins / r.gamesPlayed) * 100) : 0,
  }));

  rows.sort((a, b) => {
    // Active players ahead of withdrawn players
    if (a.isWithdrawn !== b.isWithdrawn) return a.isWithdrawn ? 1 : -1;
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.winRate !== a.winRate) return b.winRate - a.winRate;
    if (b.pointDiff !== a.pointDiff) return b.pointDiff - a.pointDiff;
    const headToHead = h2h.get(`${b.playerId}::${a.playerId}`) ?? 0;
    if (headToHead !== 0) return headToHead;
    if (b.gamesPlayed !== a.gamesPlayed) return b.gamesPlayed - a.gamesPlayed;
    return a.name.localeCompare(b.name);
  });

  return rows.map((row, idx) => ({ ...row, rank: idx + 1 }));
}

/**
 * Draws Wild Cards from non-qualifiers (when available) and performs
 * Balanced Random Pairing: Top Half (best W/L) randomly paired with Bottom Half.
 */
export function drawWildCardsAndPairTeams(params: {
  standings: RoundRobinStandingRow[];
  qualifierCount: number;
  wildCardSlots: number;
}): {
  directQualifierIds: string[];
  wildCardPlayerIds: string[];
  wildCardMode: "lucky_draw" | "bye_or_comeback";
  teams: EliminationTeam[];
} {
  const active = params.standings.filter((s) => !s.isWithdrawn);
  const maxEven = active.length - (active.length % 2);
  if (maxEven < 4) {
    return {
      directQualifierIds: active.map((s) => s.playerId),
      wildCardPlayerIds: [],
      wildCardMode: "bye_or_comeback",
      teams: [],
    };
  }

  // qualifierCount === 0 means "All Active Players" play in Elimination
  let targetTotal =
    params.qualifierCount === 0
      ? maxEven
      : Math.min(maxEven, 16, Math.max(4, params.qualifierCount));
  if (targetTotal % 2 !== 0) targetTotal -= 1;

  const remainingAfterTarget = active.length - targetTotal;
  let directQualifierIds: string[] = [];
  let wildCardPlayerIds: string[] = [];
  let wildCardMode: "lucky_draw" | "bye_or_comeback" = "lucky_draw";

  if (remainingAfterTarget > 0 && params.wildCardSlots > 0) {
    // Lucky Draw Wild Card: reserve `wildCardSlots` inside `targetTotal` for random draw from bubble/non-qualifiers
    const actualWildCards = Math.min(
      params.wildCardSlots,
      Math.max(1, targetTotal - 2),
      active.length - Math.max(2, targetTotal - params.wildCardSlots),
    );
    const directCount = targetTotal - actualWildCards;
    directQualifierIds = active.slice(0, directCount).map((s) => s.playerId);
    const wildCardPool = active.slice(directCount);
    wildCardPlayerIds = shuffleArray(wildCardPool)
      .slice(0, actualWildCards)
      .map((s) => s.playerId);
    wildCardMode = "lucky_draw";
  } else {
    // Everyone fits into the bracket -> Wild Card adapts to Bye / lucky badge
    directQualifierIds = active.slice(0, targetTotal).map((s) => s.playerId);
    wildCardPlayerIds = [];
    wildCardMode = "bye_or_comeback";
  }

  const advancingSet = new Set([...directQualifierIds, ...wildCardPlayerIds]);
  const advancingRows = active.filter((s) => advancingSet.has(s.playerId));
  const teams = buildBalancedRandomTeams(advancingRows, wildCardPlayerIds);

  return {
    directQualifierIds,
    wildCardPlayerIds,
    wildCardMode,
    teams,
  };
}

export function buildBalancedRandomTeams(
  advancingRows: RoundRobinStandingRow[],
  wildCardPlayerIds: string[],
): EliminationTeam[] {
  const wildSet = new Set(wildCardPlayerIds);
  const half = Math.floor(advancingRows.length / 2);
  const topHalf = advancingRows.slice(0, half);
  const bottomHalf = shuffleArray(advancingRows.slice(half, half * 2));

  const rawTeams = topHalf.map((top, idx) => {
    const bottom = bottomHalf[idx];
    const wcIds = [top.playerId, bottom.playerId].filter((id) =>
      wildSet.has(id),
    );
    return {
      id: `elim-team-${idx + 1}`,
      name: `${top.name} & ${bottom.name}`,
      playerIds: [top.playerId, bottom.playerId] as [string, string],
      seed: idx + 1,
      combinedWins: top.rrWins + bottom.rrWins,
      hasWildCard: wcIds.length > 0,
      wildCardPlayerIds: wcIds,
    };
  });

  // Seed teams by combined wins (highest first, slight randomness on ties)
  rawTeams.sort((a, b) => b.combinedWins - a.combinedWins);
  return rawTeams.map((t, idx) => ({
    ...t,
    seed: idx + 1,
  }));
}

function getRoundLabel(teamsInRound: number): string {
  if (teamsInRound <= 2) return "Championship Final";
  if (teamsInRound <= 4) return "Semifinals";
  if (teamsInRound <= 8) return "Quarterfinals";
  return `Round of ${teamsInRound}`;
}

/**
 * Generates standard seeded bracket order (e.g. for 4: [0,3,1,2]; for 8: [0,7,3,4,1,6,2,5])
 */
function seededBracketOrder(size: number): number[] {
  let order = [0, 1];
  while (order.length < size) {
    const nextSize = order.length * 2;
    const expanded: number[] = [];
    for (const seed of order) {
      expanded.push(seed, nextSize - 1 - seed);
    }
    order = expanded;
  }
  return order;
}

export function buildEliminationBracket(
  teams: EliminationTeam[],
  includeBronzeMatch: boolean,
): {
  matches: EliminationMatch[];
  championTeamId?: string;
  runnerUpTeamId?: string;
  thirdPlaceTeamId?: string;
} {
  if (teams.length < 2) {
    return { matches: [] };
  }

  let bracketSize = 2;
  while (bracketSize < teams.length) {
    bracketSize *= 2;
  }
  const numRounds = Math.log2(bracketSize);
  const seedSlots = seededBracketOrder(bracketSize);

  const matchesByRound: EliminationMatch[][] = [];

  for (let r = 0; r < numRounds; r++) {
    const matchCount = bracketSize / Math.pow(2, r + 1);
    const label = getRoundLabel(matchCount * 2);
    const roundMatches: EliminationMatch[] = [];

    for (let m = 0; m < matchCount; m++) {
      roundMatches.push({
        id: `r${r + 1}-m${m + 1}`,
        roundIndex: r,
        roundLabel: label,
        matchIndex: m,
        teamAId: null,
        teamBId: null,
      });
    }
    matchesByRound.push(roundMatches);
  }

  // Link nextMatchId across rounds
  for (let r = 0; r < numRounds - 1; r++) {
    const current = matchesByRound[r];
    const next = matchesByRound[r + 1];
    for (let m = 0; m < current.length; m++) {
      current[m].nextMatchId = next[Math.floor(m / 2)].id;
      current[m].nextMatchSlot = m % 2 === 0 ? "teamAId" : "teamBId";
    }
  }

  // Seed Round 1
  const firstRound = matchesByRound[0];
  for (let m = 0; m < firstRound.length; m++) {
    const seedA = seedSlots[m * 2];
    const seedB = seedSlots[m * 2 + 1];
    firstRound[m].teamAId = teams[seedA]?.id ?? null;
    firstRound[m].teamBId = teams[seedB]?.id ?? null;
  }

  const allMatches = matchesByRound.flat();

  // Optional 3rd-place Bronze match (when >= 4 teams / at least Semifinals exist)
  if (includeBronzeMatch && numRounds >= 2 && teams.length >= 4) {
    const bronzeMatch: EliminationMatch = {
      id: "bronze",
      roundIndex: -1,
      roundLabel: "3rd Place Match",
      matchIndex: 0,
      teamAId: null,
      teamBId: null,
      isBronze: true,
    };
    const semis = matchesByRound[numRounds - 2];
    if (semis && semis.length === 2) {
      semis[0].loserNextMatchId = bronzeMatch.id;
      semis[0].loserNextMatchSlot = "teamAId";
      semis[1].loserNextMatchId = bronzeMatch.id;
      semis[1].loserNextMatchSlot = "teamBId";
      allMatches.push(bronzeMatch);
    }
  }

  // Auto-resolve 1st-round Byes
  const matchMap = new Map(allMatches.map((m) => [m.id, m]));
  for (const m of firstRound) {
    if (m.teamAId && !m.teamBId) {
      m.isBye = true;
      m.winnerTeamId = m.teamAId;
      if (m.nextMatchId && m.nextMatchSlot) {
        const next = matchMap.get(m.nextMatchId);
        if (next) next[m.nextMatchSlot] = m.teamAId;
      }
    } else if (!m.teamAId && m.teamBId) {
      m.isBye = true;
      m.winnerTeamId = m.teamBId;
      if (m.nextMatchId && m.nextMatchSlot) {
        const next = matchMap.get(m.nextMatchId);
        if (next) next[m.nextMatchSlot] = m.teamBId;
      }
    }
  }

  return { matches: allMatches };
}

export function recordEliminationMatchWinner(
  matches: EliminationMatch[],
  matchId: string,
  winnerSide: "teamA" | "teamB",
  scoreA?: number,
  scoreB?: number,
): {
  matches: EliminationMatch[];
  championTeamId?: string;
  runnerUpTeamId?: string;
  thirdPlaceTeamId?: string;
  isComplete: boolean;
} {
  const cloned = matches.map((m) => ({ ...m }));
  const map = new Map(cloned.map((m) => [m.id, m]));
  const target = map.get(matchId);
  if (!target || !target.teamAId || !target.teamBId) {
    return { matches: cloned, isComplete: false };
  }

  const nextWinnerId =
    winnerSide === "teamA" ? target.teamAId : target.teamBId;
  const nextLoserId =
    winnerSide === "teamA" ? target.teamBId : target.teamAId;
  const prevWinnerId = target.winnerTeamId;

  target.winnerTeamId = nextWinnerId;
  if (scoreA !== undefined) target.scoreA = scoreA;
  if (scoreB !== undefined) target.scoreB = scoreB;

  // Clear downstream slots if winner changed
  const clearDownstream = (mId: string, slot: "teamAId" | "teamBId") => {
    const down = map.get(mId);
    if (!down) return;
    down[slot] = null;
    if (down.winnerTeamId) {
      down.winnerTeamId = undefined;
      down.scoreA = undefined;
      down.scoreB = undefined;
      if (down.nextMatchId && down.nextMatchSlot) {
        clearDownstream(down.nextMatchId, down.nextMatchSlot);
      }
      if (down.loserNextMatchId && down.loserNextMatchSlot) {
        clearDownstream(down.loserNextMatchId, down.loserNextMatchSlot);
      }
    }
  };

  if (prevWinnerId && prevWinnerId !== nextWinnerId) {
    if (target.nextMatchId && target.nextMatchSlot) {
      clearDownstream(target.nextMatchId, target.nextMatchSlot);
    }
    if (target.loserNextMatchId && target.loserNextMatchSlot) {
      clearDownstream(target.loserNextMatchId, target.loserNextMatchSlot);
    }
  }

  // Propagate winner
  if (target.nextMatchId && target.nextMatchSlot) {
    const nextMatch = map.get(target.nextMatchId);
    if (nextMatch) {
      nextMatch[target.nextMatchSlot] = nextWinnerId;
    }
  }

  // Propagate loser to Bronze match if applicable
  if (target.loserNextMatchId && target.loserNextMatchSlot) {
    const bronze = map.get(target.loserNextMatchId);
    if (bronze) {
      bronze[target.loserNextMatchSlot] = nextLoserId;
    }
  }

  // Determine podium & completion
  const mainMatches = cloned.filter((m) => !m.isBronze);
  const maxRound = Math.max(...mainMatches.map((m) => m.roundIndex));
  const finalMatch = mainMatches.find((m) => m.roundIndex === maxRound);
  const bronzeMatch = cloned.find((m) => m.isBronze);

  const championTeamId = finalMatch?.winnerTeamId;
  const runnerUpTeamId =
    finalMatch?.winnerTeamId && finalMatch.teamAId && finalMatch.teamBId
      ? finalMatch.winnerTeamId === finalMatch.teamAId
        ? finalMatch.teamBId
        : finalMatch.teamAId
      : undefined;
  const thirdPlaceTeamId = bronzeMatch?.winnerTeamId;

  const isComplete = Boolean(
    championTeamId && (!bronzeMatch || bronzeMatch.winnerTeamId),
  );

  return {
    matches: cloned,
    championTeamId,
    runnerUpTeamId,
    thirdPlaceTeamId,
    isComplete,
  };
}
