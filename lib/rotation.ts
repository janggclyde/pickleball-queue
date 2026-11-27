import type {
  CourtMatchup,
  LockedPair,
  Round,
  SessionPlayer,
} from "./types";

export interface PlayerRunningStats {
  actualPlayed: number;
  effectivePlayed: number;
  satOut: number;
  lastOutcome: "W" | "L" | "U";
  lastPartnerId: string | null;
  consecutivePlayed: number;
  consecutiveSatOut: number;
  waitScore: number;
}

export function getPairKey(idA: string, idB: string): string {
  return idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`;
}

export function computeHistoryStats(
  allPlayers: SessionPlayer[],
  historyRounds: Round[],
) {
  const playerStatsMap = new Map<string, PlayerRunningStats>();
  const partnerCounts = new Map<string, number>();
  const opponentCounts = new Map<string, number>();

  allPlayers.forEach((p) => {
    playerStatsMap.set(p.id, {
      actualPlayed: 0,
      effectivePlayed: p.baselinePlayed ?? 0,
      satOut: 0,
      lastOutcome: "U",
      lastPartnerId: null,
      consecutivePlayed: 0,
      consecutiveSatOut: 0,
      waitScore: 0,
    });
  });

  historyRounds.forEach((round) => {
    round.courts.forEach((court) => {
      if (court.teamA.length === 2) {
        const keyA = getPairKey(court.teamA[0], court.teamA[1]);
        partnerCounts.set(keyA, (partnerCounts.get(keyA) || 0) + 1);
      }
      if (court.teamB.length === 2) {
        const keyB = getPairKey(court.teamB[0], court.teamB[1]);
        partnerCounts.set(keyB, (partnerCounts.get(keyB) || 0) + 1);
      }

      court.teamA.forEach((pX) => {
        court.teamB.forEach((pY) => {
          const oppKey = getPairKey(pX, pY);
          opponentCounts.set(oppKey, (opponentCounts.get(oppKey) || 0) + 1);
        });
      });

      court.teamA.forEach((id) => {
        const stats = playerStatsMap.get(id);
        if (stats) {
          stats.actualPlayed++;
          stats.lastPartnerId =
            court.teamA.length === 2
              ? id === court.teamA[0]
                ? court.teamA[1]
                : court.teamA[0]
              : null;
          if (court.winner === "teamA") stats.lastOutcome = "W";
          else if (court.winner === "teamB") stats.lastOutcome = "L";
        }
      });

      court.teamB.forEach((id) => {
        const stats = playerStatsMap.get(id);
        if (stats) {
          stats.actualPlayed++;
          stats.lastPartnerId =
            court.teamB.length === 2
              ? id === court.teamB[0]
                ? court.teamB[1]
                : court.teamB[0]
              : null;
          if (court.winner === "teamB") stats.lastOutcome = "W";
          else if (court.winner === "teamA") stats.lastOutcome = "L";
        }
      });
    });

    round.sittingOut.forEach((id) => {
      const stats = playerStatsMap.get(id);
      if (stats) stats.satOut++;
    });
  });

  allPlayers.forEach((p) => {
    const stats = playerStatsMap.get(p.id);
    if (!stats) return;

    stats.effectivePlayed = (p.baselinePlayed ?? 0) + stats.actualPlayed;

    let consecutivePlayed = 0;
    for (let i = historyRounds.length - 1; i >= 0; i--) {
      const rd = historyRounds[i];
      const playedInRound = rd.courts.some(
        (c) => c.teamA.includes(p.id) || c.teamB.includes(p.id),
      );
      const satOutInRound = rd.sittingOut.includes(p.id);
      if (playedInRound) {
        consecutivePlayed++;
      } else if (satOutInRound) {
        break;
      }
    }

    let consecutiveSatOut = 0;
    for (let i = historyRounds.length - 1; i >= 0; i--) {
      const rd = historyRounds[i];
      const playedInRound = rd.courts.some(
        (c) => c.teamA.includes(p.id) || c.teamB.includes(p.id),
      );
      if (playedInRound) break;
      if (rd.sittingOut.includes(p.id)) {
        consecutiveSatOut++;
      }
    }

    stats.consecutivePlayed = consecutivePlayed;
    stats.consecutiveSatOut = consecutiveSatOut;
    stats.waitScore =
      stats.actualPlayed === 0 ? historyRounds.length + 1 : consecutiveSatOut;
  });

  return { playerStatsMap, partnerCounts, opponentCounts };
}

/**
 * Core multi-court matchmaking builder:
 * - For 4+ available players, builds 2v2 courts (4 players each)
 * - When total players is 2 or 3 (or 2-3 available with 0 2v2 courts possible and <4 total),
 *   builds a 1v1 or 2v1 partial court so incomplete rosters can keep playing.
 */
export function buildCourtsFromPool(params: {
  availablePlayers: SessionPlayer[];
  courtsToFillIds: number[];
  historyRounds: Round[];
  allPlayers: SessionPlayer[];
  roundIdForStarted: number;
  lockedPairs: LockedPair[];
  activeDiscriminationMode: boolean;
  activeDiscriminatedIds: string[];
  activeAllowMixups: boolean;
}): {
  generatedCourts: CourtMatchup[];
  remainingSittingOutIds: string[];
} {
  const {
    availablePlayers,
    courtsToFillIds,
    historyRounds,
    allPlayers,
    roundIdForStarted,
    lockedPairs,
    activeDiscriminationMode,
    activeDiscriminatedIds,
    activeAllowMixups,
  } = params;

  const { playerStatsMap, partnerCounts, opponentCounts } = computeHistoryStats(
    allPlayers,
    historyRounds,
  );

  // Partial court support ONLY when total players is 2 or 3 (1v1 or 2v1)
  if (
    allPlayers.length < 4 &&
    availablePlayers.length >= 2 &&
    courtsToFillIds.length >= 1
  ) {
    const courtPlayers = availablePlayers.slice(0, 3);
    const activeSet = new Set(courtPlayers.map((p) => p.id));
    const remainingSittingOutIds = availablePlayers
      .filter((p) => !activeSet.has(p.id))
      .map((p) => p.id);

    if (courtPlayers.length === 2) {
      return {
        generatedCourts: [
          {
            id: courtsToFillIds[0],
            teamA: [courtPlayers[0].id],
            teamB: [courtPlayers[1].id],
            startedInRound: roundIdForStarted,
          },
        ],
        remainingSittingOutIds,
      };
    }

    // 3 players -> 2v1 (respect any locked pair on the 2-player side)
    const ids = courtPlayers.map((p) => p.id);
    const activeLock = lockedPairs.find(
      ([a, b]) => ids.includes(a) && ids.includes(b),
    );
    let pairSide: [string, string];
    let soloSide: [string];

    if (activeLock) {
      pairSide = [activeLock[0], activeLock[1]];
      const solo = ids.find((id) => !activeLock.includes(id))!;
      soloSide = [solo];
    } else {
      // Rotate who plays solo based on least solo / fewest games or random shuffle
      const shuffled = [...ids].sort(() => Math.random() - 0.5);
      pairSide = [shuffled[0], shuffled[1]];
      soloSide = [shuffled[2]];
    }

    const putPairOnA = Math.random() < 0.5;
    return {
      generatedCourts: [
        {
          id: courtsToFillIds[0],
          teamA: putPairOnA ? pairSide : soloSide,
          teamB: putPairOnA ? soloSide : pairSide,
          startedInRound: roundIdForStarted,
        },
      ],
      remainingSittingOutIds,
    };
  }

  const numCourts = Math.min(
    courtsToFillIds.length,
    Math.floor(availablePlayers.length / 4),
  );
  if (numCourts <= 0) {
    return {
      generatedCourts: [],
      remainingSittingOutIds: availablePlayers.map((p) => p.id),
    };
  }

  const targetCourtIds = courtsToFillIds.slice(0, numCourts);
  const activeSpots = numCourts * 4;

  const activeLockedPairs = lockedPairs.filter(
    ([idA, idB]) =>
      availablePlayers.some((p) => p.id === idA) &&
      availablePlayers.some((p) => p.id === idB),
  );
  const lockedIds = new Set(activeLockedPairs.flat());

  type EntityUnit = {
    id: string;
    players: SessionPlayer[];
    size: number;
  };

  const entities: EntityUnit[] = [];

  activeLockedPairs.forEach(([idA, idB]) => {
    const pA = availablePlayers.find((p) => p.id === idA)!;
    const pB = availablePlayers.find((p) => p.id === idB)!;
    entities.push({
      id: `lock_${idA}_${idB}`,
      players: [pA, pB],
      size: 2,
    });
  });

  availablePlayers.forEach((p) => {
    if (!lockedIds.has(p.id)) {
      entities.push({
        id: `player_${p.id}`,
        players: [p],
        size: 1,
      });
    }
  });

  entities.sort((entA, entB) => {
    const avgPlayedA =
      entA.players.reduce(
        (acc, p) => acc + (playerStatsMap.get(p.id)?.effectivePlayed ?? 0),
        0,
      ) / entA.size;
    const avgPlayedB =
      entB.players.reduce(
        (acc, p) => acc + (playerStatsMap.get(p.id)?.effectivePlayed ?? 0),
        0,
      ) / entB.size;
    if (avgPlayedA !== avgPlayedB) return avgPlayedA - avgPlayedB;
    const maxStreakA = Math.max(
      ...entA.players.map(
        (p) => playerStatsMap.get(p.id)?.consecutivePlayed ?? 0,
      ),
    );
    const maxStreakB = Math.max(
      ...entB.players.map(
        (p) => playerStatsMap.get(p.id)?.consecutivePlayed ?? 0,
      ),
    );
    return maxStreakA - maxStreakB;
  });

  const P = availablePlayers.length;
  const benchAfter = P - activeSpots;

  const validCourtSubsets: EntityUnit[][] = [];
  const MAX_SUBSETS = 4000;

  function findCourtSubsets(
    currentIdx: number,
    currentSum: number,
    currentSet: EntityUnit[],
  ) {
    if (validCourtSubsets.length >= MAX_SUBSETS) return;
    if (currentSum === activeSpots) {
      validCourtSubsets.push([...currentSet]);
      return;
    }
    if (currentSum > activeSpots || currentIdx >= entities.length) return;

    const ent = entities[currentIdx];
    if (currentSum + ent.size <= activeSpots) {
      currentSet.push(ent);
      findCourtSubsets(currentIdx + 1, currentSum + ent.size, currentSet);
      currentSet.pop();
    }

    findCourtSubsets(currentIdx + 1, currentSum, currentSet);
  }

  findCourtSubsets(0, 0, []);

  const streakCap =
    benchAfter > activeSpots
      ? 1
      : benchAfter >= activeSpots / 2
        ? 2
        : benchAfter >= 1
          ? 4
          : Number.POSITIVE_INFINITY;

  const getSingleCourtPoolScore = (
    wCount: number,
    lCount: number,
    uCount: number,
  ) => {
    if (allPlayers.length <= 4) return 0;
    if (wCount === 4 || lCount === 4) return 60;
    if (uCount === 4) return 55;
    if ((wCount === 3 && uCount === 1) || (lCount === 3 && uCount === 1))
      return 50;
    if ((wCount === 2 && uCount === 2) || (lCount === 2 && uCount === 2))
      return 45;
    if ((wCount === 1 && uCount === 3) || (lCount === 1 && uCount === 3))
      return 40;
    if ((wCount === 3 && lCount === 1) || (lCount === 3 && wCount === 1))
      return 30;
    if (wCount >= 1 && lCount >= 1 && uCount >= 1)
      return 20 + Math.max(wCount, lCount);
    return 10;
  };

  const getMultiCourtPoolScore = (
    wCount: number,
    lCount: number,
    uCount: number,
  ) => {
    if (numCourts === 1) {
      return getSingleCourtPoolScore(wCount, lCount, uCount);
    }
    let remW = wCount;
    let remL = lCount;
    let remU = uCount;
    let totalScore = 0;
    let courtsPacked = 0;

    while (remW >= 4 && courtsPacked < numCourts) {
      totalScore += 60;
      remW -= 4;
      courtsPacked++;
    }
    while (remL >= 4 && courtsPacked < numCourts) {
      totalScore += 60;
      remL -= 4;
      courtsPacked++;
    }
    while (remU >= 4 && courtsPacked < numCourts) {
      totalScore += 55;
      remU -= 4;
      courtsPacked++;
    }

    while (courtsPacked < numCourts) {
      const takeW = Math.min(4, remW);
      remW -= takeW;
      const takeU = Math.min(4 - takeW, remU);
      remU -= takeU;
      const takeL = Math.min(4 - takeW - takeU, remL);
      remL -= takeL;
      totalScore += getSingleCourtPoolScore(takeW, takeL, takeU);
      courtsPacked++;
    }

    return totalScore;
  };

  const activeDiscriminatedSet = new Set(
    activeDiscriminationMode
      ? allPlayers
          .filter((p) => activeDiscriminatedIds.includes(p.id))
          .map((p) => p.id)
      : [],
  );
  const availTagged = availablePlayers.filter((p) =>
    activeDiscriminatedSet.has(p.id),
  ).length;
  const availUntagged = P - availTagged;
  const taggedStreakCap =
    availTagged >= 9
      ? 1
      : availTagged >= 6
        ? 2
        : availTagged === 5
          ? 4
          : Number.POSITIVE_INFINITY;
  const untaggedStreakCap =
    availUntagged >= 9
      ? 1
      : availUntagged >= 6
        ? 2
        : availUntagged === 5
          ? 4
          : Number.POSITIVE_INFINITY;
  const isDiscriminationActive =
    activeDiscriminationMode && availTagged > 0 && availUntagged > 0;
  const targetTaggedOnCourt = Math.min(activeSpots, availTagged);
  const targetUntaggedOnCourt = Math.min(activeSpots, availUntagged);

  let chosenSubsetEntities: EntityUnit[] = [];
  let chosenCourtPlayers: SessionPlayer[] = [];

  if (validCourtSubsets.length > 0) {
    const scoredSubsets = validCourtSubsets.map((subset) => {
      const courtPlayers = subset.flatMap((ent) => ent.players);
      let streakViolations = 0;
      let sumEffectivePlayed = 0;
      let maxEffectivePlayed = 0;
      let wCount = 0;
      let lCount = 0;
      let uCount = 0;
      let activeConsecutiveCount = 0;
      let maxConsecutiveStreak = 0;
      let totalWaitScore = 0;
      let taggedCount = 0;

      courtPlayers.forEach((p) => {
        const isTaggedPlayer = activeDiscriminatedSet.has(p.id);
        if (isTaggedPlayer) taggedCount++;

        const playerEffectiveCap =
          isDiscriminationActive && !activeAllowMixups
            ? isTaggedPlayer
              ? taggedStreakCap
              : untaggedStreakCap
            : streakCap;

        const s = playerStatsMap.get(p.id)!;
        if (s.consecutivePlayed >= playerEffectiveCap) streakViolations++;
        sumEffectivePlayed += s.effectivePlayed;
        if (s.effectivePlayed > maxEffectivePlayed) {
          maxEffectivePlayed = s.effectivePlayed;
        }
        if (s.lastOutcome === "W") wCount++;
        else if (s.lastOutcome === "L") lCount++;
        else uCount++;
        if (s.consecutivePlayed >= 1) activeConsecutiveCount++;
        if (s.consecutivePlayed > maxConsecutiveStreak) {
          maxConsecutiveStreak = s.consecutivePlayed;
        }
        totalWaitScore += s.waitScore;
      });

      const untaggedCount = courtPlayers.length - taggedCount;
      let discriminationViolations = 0;
      if (isDiscriminationActive) {
        if (numCourts === 1) {
          discriminationViolations = Math.min(
            targetTaggedOnCourt - taggedCount,
            targetUntaggedOnCourt - untaggedCount,
          );
        } else {
          const remT = taggedCount % 4;
          const remU = untaggedCount % 4;
          if (remT === 0) {
            discriminationViolations = 0;
          } else if (
            taggedCount === availTagged ||
            untaggedCount === availUntagged
          ) {
            discriminationViolations = 0;
          } else {
            discriminationViolations = Math.min(remT, remU);
          }
        }
      }

      const hasTaggedGroup =
        isDiscriminationActive &&
        (taggedCount === targetTaggedOnCourt ||
          (numCourts > 1 && taggedCount >= 4 && taggedCount % 4 === 0))
          ? 1
          : 0;

      const poolScore = getMultiCourtPoolScore(wCount, lCount, uCount);
      const rand = Math.random();

      return {
        subset,
        courtPlayers,
        discriminationViolations,
        hasTaggedGroup,
        streakViolations,
        sumEffectivePlayed,
        maxEffectivePlayed,
        poolScore,
        activeConsecutiveCount,
        maxConsecutiveStreak,
        totalWaitScore,
        rand,
      };
    });

    scoredSubsets.sort((a, b) => {
      if (activeAllowMixups) {
        if (a.streakViolations !== b.streakViolations) {
          return a.streakViolations - b.streakViolations;
        }
        if (a.sumEffectivePlayed !== b.sumEffectivePlayed) {
          return a.sumEffectivePlayed - b.sumEffectivePlayed;
        }
        if (a.maxEffectivePlayed !== b.maxEffectivePlayed) {
          return a.maxEffectivePlayed - b.maxEffectivePlayed;
        }
        if (a.discriminationViolations !== b.discriminationViolations) {
          return a.discriminationViolations - b.discriminationViolations;
        }
      } else {
        if (a.discriminationViolations !== b.discriminationViolations) {
          return a.discriminationViolations - b.discriminationViolations;
        }
        if (a.streakViolations !== b.streakViolations) {
          return a.streakViolations - b.streakViolations;
        }
        if (a.sumEffectivePlayed !== b.sumEffectivePlayed) {
          return a.sumEffectivePlayed - b.sumEffectivePlayed;
        }
        if (a.maxEffectivePlayed !== b.maxEffectivePlayed) {
          return a.maxEffectivePlayed - b.maxEffectivePlayed;
        }
      }
      if (b.poolScore !== a.poolScore) {
        return b.poolScore - a.poolScore;
      }
      if (a.activeConsecutiveCount !== b.activeConsecutiveCount) {
        return a.activeConsecutiveCount - b.activeConsecutiveCount;
      }
      if (a.maxConsecutiveStreak !== b.maxConsecutiveStreak) {
        return a.maxConsecutiveStreak - b.maxConsecutiveStreak;
      }
      if (b.totalWaitScore !== a.totalWaitScore) {
        return b.totalWaitScore - a.totalWaitScore;
      }
      if (b.hasTaggedGroup !== a.hasTaggedGroup) {
        return b.hasTaggedGroup - a.hasTaggedGroup;
      }
      return b.rand - a.rand;
    });

    chosenSubsetEntities = scoredSubsets[0].subset;
    chosenCourtPlayers = scoredSubsets[0].courtPlayers;
  } else {
    chosenCourtPlayers = [...availablePlayers]
      .sort((a, b) => {
        const sA = playerStatsMap.get(a.id)!;
        const sB = playerStatsMap.get(b.id)!;
        if (sA.effectivePlayed !== sB.effectivePlayed) {
          return sA.effectivePlayed - sB.effectivePlayed;
        }
        return sA.consecutivePlayed - sB.consecutivePlayed;
      })
      .slice(0, activeSpots);
    chosenSubsetEntities = chosenCourtPlayers.map((p) => ({
      id: `player_${p.id}`,
      players: [p],
      size: 1,
    }));
  }

  const activePlayerIdSet = new Set(chosenCourtPlayers.map((p) => p.id));
  const remainingSittingOutIds = availablePlayers
    .filter((p) => !activePlayerIdSet.has(p.id))
    .map((p) => p.id);

  const scoreFourPlayerGroup = (groupPlayers: SessionPlayer[]) => {
    let taggedInCourt = 0;
    let wInCourt = 0;
    let lInCourt = 0;
    let uInCourt = 0;
    let repeatInteractions = 0;

    for (let i = 0; i < groupPlayers.length; i++) {
      const p = groupPlayers[i];
      if (activeDiscriminatedSet.has(p.id)) taggedInCourt++;
      const outcome = playerStatsMap.get(p.id)?.lastOutcome;
      if (outcome === "W") wInCourt++;
      else if (outcome === "L") lInCourt++;
      else uInCourt++;

      for (let j = i + 1; j < groupPlayers.length; j++) {
        const key = getPairKey(p.id, groupPlayers[j].id);
        repeatInteractions +=
          (partnerCounts.get(key) || 0) * 2 + (opponentCounts.get(key) || 0);
      }
    }

    const discrimViolations = isDiscriminationActive
      ? Math.min(taggedInCourt, 4 - taggedInCourt)
      : 0;
    const poolScore = getSingleCourtPoolScore(wInCourt, lInCourt, uInCourt);

    return {
      discrimViolations,
      poolScore,
      repeatInteractions,
      wInCourt,
      lInCourt,
      taggedInCourt,
    };
  };

  const splitEntitiesIntoCourts = (
    poolEntities: EntityUnit[],
    courtsNeeded: number,
  ): SessionPlayer[][] => {
    if (courtsNeeded <= 1) {
      return [poolEntities.flatMap((e) => e.players)];
    }

    const firstEnt = poolEntities[0];
    const restEntities = poolEntities.slice(1);
    const candidateFirstCourts: Array<{
      pickedIndices: number[];
      courtPlayers: SessionPlayer[];
    }> = [];

    const findFourSum = (
      idx: number,
      currentSize: number,
      picked: number[],
    ) => {
      if (currentSize === 4) {
        const courtPlayers = [
          ...firstEnt.players,
          ...picked.flatMap((i) => restEntities[i].players),
        ];
        candidateFirstCourts.push({
          pickedIndices: [...picked],
          courtPlayers,
        });
        return;
      }
      if (currentSize > 4 || idx >= restEntities.length) return;

      if (currentSize + restEntities[idx].size <= 4) {
        picked.push(idx);
        findFourSum(idx + 1, currentSize + restEntities[idx].size, picked);
        picked.pop();
      }
      findFourSum(idx + 1, currentSize, picked);
    };

    findFourSum(0, firstEnt.size, []);

    if (candidateFirstCourts.length === 0) {
      const flat = poolEntities.flatMap((e) => e.players);
      const chunks: SessionPlayer[][] = [];
      for (let i = 0; i < courtsNeeded; i++) {
        chunks.push(flat.slice(i * 4, (i + 1) * 4));
      }
      return chunks;
    }

    if (courtsNeeded === 2) {
      let bestSplit: SessionPlayer[][] = [];
      let bestDiscrim = Number.POSITIVE_INFINITY;
      let bestPool = Number.NEGATIVE_INFINITY;
      let bestRepeats = Number.POSITIVE_INFINITY;
      let bestRand = -1;

      candidateFirstCourts.forEach(({ pickedIndices, courtPlayers: c1 }) => {
        const pickedSet = new Set(pickedIndices);
        const c2 = restEntities
          .filter((_, idx) => !pickedSet.has(idx))
          .flatMap((e) => e.players);

        const s1 = scoreFourPlayerGroup(c1);
        const s2 = scoreFourPlayerGroup(c2);

        const totalDiscrim = s1.discrimViolations + s2.discrimViolations;
        const totalPool = s1.poolScore + s2.poolScore;
        const totalRepeats = s1.repeatInteractions + s2.repeatInteractions;
        const rand = Math.random();

        const isBetter =
          totalDiscrim < bestDiscrim ||
          (totalDiscrim === bestDiscrim && totalPool > bestPool) ||
          (totalDiscrim === bestDiscrim &&
            totalPool === bestPool &&
            totalRepeats < bestRepeats) ||
          (totalDiscrim === bestDiscrim &&
            totalPool === bestPool &&
            totalRepeats === bestRepeats &&
            rand > bestRand);

        if (isBetter) {
          bestDiscrim = totalDiscrim;
          bestPool = totalPool;
          bestRepeats = totalRepeats;
          bestRand = rand;
          bestSplit = [c1, c2];
        }
      });

      return bestSplit;
    }

    const scoredCandidates = candidateFirstCourts.map(
      ({ pickedIndices, courtPlayers }) => {
        const s = scoreFourPlayerGroup(courtPlayers);
        return {
          pickedIndices,
          courtPlayers,
          ...s,
          rand: Math.random(),
        };
      },
    );

    scoredCandidates.sort((a, b) => {
      if (a.discrimViolations !== b.discrimViolations) {
        return a.discrimViolations - b.discrimViolations;
      }
      if (b.poolScore !== a.poolScore) {
        return b.poolScore - a.poolScore;
      }
      if (a.repeatInteractions !== b.repeatInteractions) {
        return a.repeatInteractions - b.repeatInteractions;
      }
      return b.rand - a.rand;
    });

    const bestFirst = scoredCandidates[0];
    const pickedSet = new Set(bestFirst.pickedIndices);
    const remainingEntities = restEntities.filter(
      (_, idx) => !pickedSet.has(idx),
    );

    return [
      bestFirst.courtPlayers,
      ...splitEntitiesIntoCourts(remainingEntities, courtsNeeded - 1),
    ];
  };

  const courtGroups = splitEntitiesIntoCourts(chosenSubsetEntities, numCourts);

  if (courtGroups.length > 1) {
    courtGroups.sort((gA, gB) => {
      const sA = scoreFourPlayerGroup(gA);
      const sB = scoreFourPlayerGroup(gB);
      const netWA = sA.wInCourt - sA.lInCourt;
      const netWB = sB.wInCourt - sB.lInCourt;
      if (netWB !== netWA) return netWB - netWA;
      if (sB.taggedInCourt !== sA.taggedInCourt) {
        return sB.taggedInCourt - sA.taggedInCourt;
      }
      return 0;
    });
  }

  const isLockedTeam = (idA: string, idB: string) =>
    activeLockedPairs.some(
      (pair) => pair.includes(idA) && pair.includes(idB),
    );

  const getOutcomeWeight = (id: string) => {
    const outcome = playerStatsMap.get(id)?.lastOutcome;
    if (outcome === "W") return 1;
    if (outcome === "L") return -1;
    return 0;
  };

  const generatedCourts: CourtMatchup[] = courtGroups.map(
    (courtPlayers, courtIdx) => {
      const [p0, p1, p2, p3] = courtPlayers.map((p) => p.id);
      const courtIdSet = new Set([p0, p1, p2, p3]);
      const partitions: Array<[[string, string], [string, string]]> = [
        [
          [p0, p1],
          [p2, p3],
        ],
        [
          [p0, p2],
          [p1, p3],
        ],
        [
          [p0, p3],
          [p1, p2],
        ],
      ];

      const scoredPartitions = partitions.map(([t1, t2]) => {
        let lockedViolations = 0;
        activeLockedPairs.forEach(([idA, idB]) => {
          if (courtIdSet.has(idA) && courtIdSet.has(idB)) {
            const togetherOnT1 = t1.includes(idA) && t1.includes(idB);
            const togetherOnT2 = t2.includes(idA) && t2.includes(idB);
            if (!togetherOnT1 && !togetherOnT2) lockedViolations++;
          }
        });

        const taggedT1 =
          (activeDiscriminatedSet.has(t1[0]) ? 1 : 0) +
          (activeDiscriminatedSet.has(t1[1]) ? 1 : 0);
        const taggedT2 =
          (activeDiscriminatedSet.has(t2[0]) ? 1 : 0) +
          (activeDiscriminatedSet.has(t2[1]) ? 1 : 0);
        const taggedBalanceDiff = isDiscriminationActive
          ? Math.abs(taggedT1 - taggedT2)
          : 0;

        const weightT1 = getOutcomeWeight(t1[0]) + getOutcomeWeight(t1[1]);
        const weightT2 = getOutcomeWeight(t2[0]) + getOutcomeWeight(t2[1]);
        const balanceDiff = Math.abs(weightT1 - weightT2);

        let immediatePartnerRepeats = 0;
        let historicalPartnerRepeats = 0;

        if (!isLockedTeam(t1[0], t1[1])) {
          const s0 = playerStatsMap.get(t1[0]);
          const s1 = playerStatsMap.get(t1[1]);
          if (s0?.lastPartnerId === t1[1] || s1?.lastPartnerId === t1[0]) {
            immediatePartnerRepeats++;
          }
          historicalPartnerRepeats +=
            partnerCounts.get(getPairKey(t1[0], t1[1])) || 0;
        }

        if (!isLockedTeam(t2[0], t2[1])) {
          const s0 = playerStatsMap.get(t2[0]);
          const s1 = playerStatsMap.get(t2[1]);
          if (s0?.lastPartnerId === t2[1] || s1?.lastPartnerId === t2[0]) {
            immediatePartnerRepeats++;
          }
          historicalPartnerRepeats +=
            partnerCounts.get(getPairKey(t2[0], t2[1])) || 0;
        }

        const historicalOpponentRepeats =
          (opponentCounts.get(getPairKey(t1[0], t2[0])) || 0) +
          (opponentCounts.get(getPairKey(t1[0], t2[1])) || 0) +
          (opponentCounts.get(getPairKey(t1[1], t2[0])) || 0) +
          (opponentCounts.get(getPairKey(t1[1], t2[1])) || 0);

        return {
          t1,
          t2,
          lockedViolations,
          taggedBalanceDiff,
          balanceDiff,
          immediatePartnerRepeats,
          historicalPartnerRepeats,
          historicalOpponentRepeats,
          rand: Math.random(),
          swapSides: Math.random() < 0.5,
          flipA: Math.random() < 0.5,
          flipB: Math.random() < 0.5,
        };
      });

      scoredPartitions.sort((a, b) => {
        if (a.lockedViolations !== b.lockedViolations) {
          return a.lockedViolations - b.lockedViolations;
        }
        if (a.taggedBalanceDiff !== b.taggedBalanceDiff) {
          return a.taggedBalanceDiff - b.taggedBalanceDiff;
        }
        if (a.balanceDiff !== b.balanceDiff) {
          return a.balanceDiff - b.balanceDiff;
        }
        if (a.immediatePartnerRepeats !== b.immediatePartnerRepeats) {
          return a.immediatePartnerRepeats - b.immediatePartnerRepeats;
        }
        if (a.historicalPartnerRepeats !== b.historicalPartnerRepeats) {
          return a.historicalPartnerRepeats - b.historicalPartnerRepeats;
        }
        if (a.historicalOpponentRepeats !== b.historicalOpponentRepeats) {
          return a.historicalOpponentRepeats - b.historicalOpponentRepeats;
        }
        return b.rand - a.rand;
      });

      const best = scoredPartitions[0];
      const rawTeamA = best.swapSides ? best.t2 : best.t1;
      const rawTeamB = best.swapSides ? best.t1 : best.t2;

      const teamA: string[] = best.flipA
        ? [rawTeamA[0], rawTeamA[1]]
        : [rawTeamA[1], rawTeamA[0]];
      const teamB: string[] = best.flipB
        ? [rawTeamB[0], rawTeamB[1]]
        : [rawTeamB[1], rawTeamB[0]];

      return {
        id: targetCourtIds[courtIdx],
        teamA,
        teamB,
        startedInRound: roundIdForStarted,
      };
    },
  );

  return {
    generatedCourts,
    remainingSittingOutIds,
  };
}

/**
 * Picks the fairest bench player to fill a single vacated spot on an active court.
 * Prefers unlocked bench players first; if only locked pairs exist on the bench,
 * allows a one-round split.
 */
function pickFairestBenchReplacement(params: {
  benchIds: string[];
  remainingPlayers: SessionPlayer[];
  historyRounds: Round[];
  lockedPairs: LockedPair[];
  discriminationMode: boolean;
  discriminatedIds: string[];
  courtOtherPlayerIds: string[];
}): string | null {
  const {
    benchIds,
    remainingPlayers,
    historyRounds,
    lockedPairs,
    discriminationMode,
    discriminatedIds,
    courtOtherPlayerIds,
  } = params;

  if (benchIds.length === 0) return null;

  const { playerStatsMap } = computeHistoryStats(
    remainingPlayers,
    historyRounds,
  );
  const benchSet = new Set(benchIds);
  const activeLockedBenchIds = new Set<string>();
  lockedPairs.forEach(([a, b]) => {
    if (benchSet.has(a) && benchSet.has(b)) {
      activeLockedBenchIds.add(a);
      activeLockedBenchIds.add(b);
    }
  });

  const discrimSet = new Set(discriminationMode ? discriminatedIds : []);
  const courtTaggedCount = courtOtherPlayerIds.filter((id) =>
    discrimSet.has(id),
  ).length;
  const preferTagged =
    discriminationMode && courtTaggedCount > courtOtherPlayerIds.length / 2;

  const candidates = [...benchIds].sort((idA, idB) => {
    // 1) Prefer unlocked bench players first so locked pairs on the bench stay intact when possible
    const lockedA = activeLockedBenchIds.has(idA) ? 1 : 0;
    const lockedB = activeLockedBenchIds.has(idB) ? 1 : 0;
    if (lockedA !== lockedB) return lockedA - lockedB;

    // 2) Respect Discrimination Mode pod matching if applicable
    if (discriminationMode && discrimSet.size > 0) {
      const matchA = discrimSet.has(idA) === preferTagged ? 0 : 1;
      const matchB = discrimSet.has(idB) === preferTagged ? 0 : 1;
      if (matchA !== matchB) return matchA - matchB;
    }

    // 3) Fewest effective games played
    const sA = playerStatsMap.get(idA);
    const sB = playerStatsMap.get(idB);
    const effA = sA?.effectivePlayed ?? 0;
    const effB = sB?.effectivePlayed ?? 0;
    if (effA !== effB) return effA - effB;

    // 4) Longest wait on bench
    const waitA = sA?.waitScore ?? 0;
    const waitB = sB?.waitScore ?? 0;
    return waitB - waitA;
  });

  return candidates[0] ?? null;
}

/**
 * Non-destructive player removal:
 * - Preserves past rounds, W-Ls, and baselinePlayed.
 * - Saves departed player's name for Past Matches display.
 * - Updates only the active round (removing from bench, replacing from bench,
 *   closing excess multi-court, or converting a single court to 2v1 / 1v1).
 */
export function removePlayerNonDestructively(params: {
  playerId: string;
  players: SessionPlayer[];
  rounds: Round[];
  lockedPairs: LockedPair[];
  courtCount: number;
  discriminationMode: boolean;
  discriminatedIds: string[];
  departedPlayerNames: Record<string, string>;
}): {
  nextPlayers: SessionPlayer[];
  nextRounds: Round[];
  nextLockedPairs: LockedPair[];
  nextDiscriminatedIds: string[];
  nextCourtCount: number;
  nextDepartedPlayerNames: Record<string, string>;
  toastMessage: string;
  toastType: "success" | "info";
} {
  const {
    playerId,
    players,
    rounds,
    lockedPairs,
    courtCount,
    discriminationMode,
    discriminatedIds,
    departedPlayerNames,
  } = params;

  const playerToRemove = players.find((p) => p.id === playerId);
  if (!playerToRemove) {
    return {
      nextPlayers: players,
      nextRounds: rounds,
      nextLockedPairs: lockedPairs,
      nextDiscriminatedIds: discriminatedIds,
      nextCourtCount: courtCount,
      nextDepartedPlayerNames: departedPlayerNames,
      toastMessage: "Player not found.",
      toastType: "info",
    };
  }

  const nextPlayers = players.filter((p) => p.id !== playerId);
  const nextLockedPairs = lockedPairs.filter((pair) => !pair.includes(playerId));
  const nextDiscriminatedIds = discriminatedIds.filter(
    (did) => did !== playerId,
  );
  const maxPossibleCourts = Math.max(1, Math.floor(nextPlayers.length / 4));
  const nextCourtCount = Math.min(courtCount, maxPossibleCourts);
  const nextDepartedPlayerNames = {
    ...departedPlayerNames,
    [playerId]: playerToRemove.name,
  };

  if (rounds.length === 0) {
    return {
      nextPlayers,
      nextRounds: [],
      nextLockedPairs,
      nextDiscriminatedIds,
      nextCourtCount,
      nextDepartedPlayerNames,
      toastMessage: `Removed "${playerToRemove.name}"`,
      toastType: "success",
    };
  }

  const nextRounds = rounds.map((r) => ({
    ...r,
    courts: r.courts.map((c) => ({
      ...c,
      teamA: [...c.teamA],
      teamB: [...c.teamB],
    })),
    sittingOut: [...r.sittingOut],
  }));

  const lastIdx = nextRounds.length - 1;
  const currentRound = nextRounds[lastIdx];

  // Case 1: Player is sitting on the bench in the current round
  if (currentRound.sittingOut.includes(playerId)) {
    currentRound.sittingOut = currentRound.sittingOut.filter(
      (id) => id !== playerId,
    );
    return {
      nextPlayers,
      nextRounds,
      nextLockedPairs,
      nextDiscriminatedIds,
      nextCourtCount,
      nextDepartedPlayerNames,
      toastMessage: `Removed "${playerToRemove.name}" from the bench. Active courts unchanged.`,
      toastType: "info",
    };
  }

  // Find if player is on an unfinished court in the current round
  const unfinishedCourtIdx = currentRound.courts.findIndex(
    (c) =>
      c.winner === undefined &&
      (c.teamA.includes(playerId) || c.teamB.includes(playerId)),
  );

  // Case 2: Player was on a finished court (or not in current round) -> keep finished court intact
  if (unfinishedCourtIdx === -1) {
    return {
      nextPlayers,
      nextRounds,
      nextLockedPairs,
      nextDiscriminatedIds,
      nextCourtCount,
      nextDepartedPlayerNames,
      toastMessage: `Removed "${playerToRemove.name}" from upcoming rotations. Completed matches kept.`,
      toastType: "info",
    };
  }

  // Case 3: Player is on an unfinished court
  const targetCourt = currentRound.courts[unfinishedCourtIdx];
  const wasOnTeamA = targetCourt.teamA.includes(playerId);
  targetCourt.teamA = targetCourt.teamA.filter((id) => id !== playerId);
  targetCourt.teamB = targetCourt.teamB.filter((id) => id !== playerId);

  const historyBeforeCurrent = nextRounds.slice(0, -1);

  // Subcase 3a: Bench has a replacement player -> fill vacated slot
  if (currentRound.sittingOut.length > 0) {
    const replacementId = pickFairestBenchReplacement({
      benchIds: currentRound.sittingOut,
      remainingPlayers: nextPlayers,
      historyRounds: historyBeforeCurrent,
      lockedPairs: nextLockedPairs,
      discriminationMode,
      discriminatedIds: nextDiscriminatedIds,
      courtOtherPlayerIds: [...targetCourt.teamA, ...targetCourt.teamB],
    });

    if (replacementId) {
      currentRound.sittingOut = currentRound.sittingOut.filter(
        (id) => id !== replacementId,
      );
      if (wasOnTeamA) {
        targetCourt.teamA.push(replacementId);
      } else {
        targetCourt.teamB.push(replacementId);
      }

      const repName =
        nextPlayers.find((p) => p.id === replacementId)?.name || "bench player";

      return {
        nextPlayers,
        nextRounds,
        nextLockedPairs,
        nextDiscriminatedIds,
        nextCourtCount,
        nextDepartedPlayerNames,
        toastMessage: `Removed "${playerToRemove.name}". ${repName} stepped in from the bench on Court ${targetCourt.id}.`,
        toastType: "info",
      };
    }
  }

  // Subcase 3b: Bench is empty
  const remainingOnCourt = [...targetCourt.teamA, ...targetCourt.teamB];

  // If 4+ total players remain (multi-court), close this broken court and bench its 3 remaining players
  if (nextPlayers.length >= 4 && currentRound.courts.length > 1) {
    currentRound.courts = currentRound.courts
      .filter((_, idx) => idx !== unfinishedCourtIdx)
      .map((c, idx) => ({ ...c, id: idx + 1 }));
    currentRound.sittingOut = [...currentRound.sittingOut, ...remainingOnCourt];

    return {
      nextPlayers,
      nextRounds,
      nextLockedPairs,
      nextDiscriminatedIds,
      nextCourtCount,
      nextDepartedPlayerNames,
      toastMessage: `Removed "${playerToRemove.name}". Closed Court ${targetCourt.id} and moved remaining players to the bench.`,
      toastType: "info",
    };
  }

  // Subcase 3c: 2 or 3 players remain on a single court -> keep as 2v1 or 1v1
  if (remainingOnCourt.length >= 2) {
    // Ensure neither team is empty (e.g., if a 2v1 became 2v0, rebalance to 1v1)
    if (targetCourt.teamA.length === 0 && targetCourt.teamB.length === 2) {
      const moved = targetCourt.teamB.pop()!;
      targetCourt.teamA.push(moved);
    } else if (
      targetCourt.teamB.length === 0 &&
      targetCourt.teamA.length === 2
    ) {
      const moved = targetCourt.teamA.pop()!;
      targetCourt.teamB.push(moved);
    }

    const modeLabel =
      targetCourt.teamA.length === 1 && targetCourt.teamB.length === 1
        ? "1v1"
        : "2v1";

    return {
      nextPlayers,
      nextRounds,
      nextLockedPairs,
      nextDiscriminatedIds,
      nextCourtCount,
      nextDepartedPlayerNames,
      toastMessage: `Removed "${playerToRemove.name}". Court ${targetCourt.id} adjusted to ${modeLabel}.`,
      toastType: "info",
    };
  }

  // Subcase 3d: Fewer than 2 players remain on this court (unplayable)
  const otherFinishedCourts = currentRound.courts.filter(
    (c, idx) => idx !== unfinishedCourtIdx && c.winner !== undefined,
  );

  if (otherFinishedCourts.length === 0) {
    // Discard only this unplayable current round, keeping all past completed rounds intact
    const trimmedRounds = nextRounds.slice(0, -1);
    return {
      nextPlayers,
      nextRounds: trimmedRounds,
      nextLockedPairs,
      nextDiscriminatedIds,
      nextCourtCount,
      nextDepartedPlayerNames,
      toastMessage:
        trimmedRounds.length > 0
          ? `Removed "${playerToRemove.name}". Current unfinished round cleared; past rounds preserved.`
          : `Removed "${playerToRemove.name}". Need at least 2 players to start a match.`,
      toastType: "info",
    };
  }

  // Keep finished courts in current round, bench any stray single player
  currentRound.courts = currentRound.courts
    .filter((_, idx) => idx !== unfinishedCourtIdx)
    .map((c, idx) => ({ ...c, id: idx + 1 }));
  currentRound.sittingOut = [...currentRound.sittingOut, ...remainingOnCourt];

  return {
    nextPlayers,
    nextRounds,
    nextLockedPairs,
    nextDiscriminatedIds,
    nextCourtCount,
    nextDepartedPlayerNames,
    toastMessage: `Removed "${playerToRemove.name}". Completed courts preserved.`,
    toastType: "info",
  };
}
