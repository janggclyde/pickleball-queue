"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Plus,
  Trash2,
  Users,
  Shuffle,
  Lock,
  Unlock,
  RefreshCw,
  UserPlus,
  HelpCircle,
  Info,
  X,
  AlertTriangle,
  ChevronRight,
  Grid,
  Award,
  CheckCircle,
  ArrowRightLeft,
  Sparkles,
  Check,
  Copy,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

// ==========================================
// TYPES
// ==========================================
interface Player {
  id: string;
  name: string;
}

type LockedPair = [string, string];

interface CourtMatchup {
  id: number;
  teamA: [string, string]; // [player1Id, player2Id]
  teamB: [string, string]; // [player1Id, player2Id]
  winner?: "teamA" | "teamB";
}

interface Round {
  id: number;
  courts: CourtMatchup[];
  sittingOut: string[]; // playerIds sitting out
}

interface SlotDetails {
  roundId: number;
  type: "teamA" | "teamB" | "sittingOut";
  courtId?: number;
  slotIndex: number;
}

interface Toast {
  message: string;
  type: "success" | "error" | "info";
}

export default function PickleballQueueGenerator() {
  // ==========================================
  // STATE
  // ==========================================
  const [players, setPlayers] = useState<Player[]>([]);
  const [lockedPairs, setLockedPairs] = useState<LockedPair[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [playerInput, setPlayerInput] = useState("");
  const [selectedForLock, setSelectedForLock] = useState<string[]>([]);

  // Interactive UI States
  const [mounted, setMounted] = useState(false);
  const [showConfirmReset, setShowConfirmReset] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);

  // Drag and Drop State
  const [draggingSlot, setDraggingSlot] = useState<SlotDetails | null>(null);
  const [hoveredSlot, setHoveredSlot] = useState<SlotDetails | null>(null);

  // Mobile Tap-to-Swap State
  const [selectedSwapSlot, setSelectedSwapSlot] = useState<SlotDetails | null>(
    null,
  );

  // Accordion / Collapsed states for finished round cards (roundId: boolean)
  const [collapsedRounds, setCollapsedRounds] = useState<
    Record<number, boolean>
  >({});

  // ==========================================
  // HELPER FUNCTIONS & TOASTS
  // ==========================================
  const showToastNotification = (
    message: string,
    type: "success" | "error" | "info" = "success",
  ) => {
    setToast({ message, type });
  };

  // Clear toast after 3 seconds
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  // ==========================================
  // HYDRATION & LOCAL STORAGE
  // ==========================================
  // Handle initial loading
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const storedPlayers = localStorage.getItem("pb_players");
        const storedLocks = localStorage.getItem("pb_locks");
        const storedRounds = localStorage.getItem("pb_rounds");

        if (storedPlayers) setPlayers(JSON.parse(storedPlayers));
        if (storedLocks) setLockedPairs(JSON.parse(storedLocks));
        if (storedRounds) setRounds(JSON.parse(storedRounds));
      } catch (err) {
        console.error("Error loading localStorage data:", err);
        showToastNotification(
          "Failed to load your saved session. Storage might be restricted.",
          "error",
        );
      }
      setMounted(true);
    }, 0);

    return () => clearTimeout(timer);
  }, []);

  // Save changes to local storage
  useEffect(() => {
    if (!mounted) return;
    try {
      localStorage.setItem("pb_players", JSON.stringify(players));
      localStorage.setItem("pb_locks", JSON.stringify(lockedPairs));
      localStorage.setItem("pb_rounds", JSON.stringify(rounds));
    } catch (err) {
      console.error("Error saving localStorage data:", err);
      setTimeout(() => {
        showToastNotification(
          "Storage limit reached! Cannot save changes.",
          "error",
        );
      }, 0);
    }
  }, [players, lockedPairs, rounds, mounted]);

  // Get dynamic player statistics (computed on-the-fly from the current generated rounds)
  const playerStats = useMemo(() => {
    const statsMap = new Map<
      string,
      { played: number; satOut: number; wins: number; losses: number }
    >();

    // Initialize
    players.forEach((p) => {
      statsMap.set(p.id, { played: 0, satOut: 0, wins: 0, losses: 0 });
    });

    // Accumulate from rounds
    rounds.forEach((round) => {
      round.courts.forEach((court) => {
        court.teamA.forEach((id) => {
          const s = statsMap.get(id);
          if (s) s.played++;
        });
        court.teamB.forEach((id) => {
          const s = statsMap.get(id);
          if (s) s.played++;
        });

        // Accumulate wins and losses from recorded court winners
        if (court.winner === "teamA") {
          court.teamA.forEach((id) => {
            const s = statsMap.get(id);
            if (s) s.wins++;
          });
          court.teamB.forEach((id) => {
            const s = statsMap.get(id);
            if (s) s.losses++;
          });
        } else if (court.winner === "teamB") {
          court.teamB.forEach((id) => {
            const s = statsMap.get(id);
            if (s) s.wins++;
          });
          court.teamA.forEach((id) => {
            const s = statsMap.get(id);
            if (s) s.losses++;
          });
        }
      });
      round.sittingOut.forEach((id) => {
        const s = statsMap.get(id);
        if (s) s.satOut++;
      });
    });

    return statsMap;
  }, [players, rounds]);

  // Determine if a player is in any locked pair
  const isPlayerLocked = (playerId: string) => {
    return lockedPairs.some((pair) => pair.includes(playerId));
  };

  // Get the partner's player object if a player is locked
  const getLockedPartner = (playerId: string) => {
    const pair = lockedPairs.find((p) => p.includes(playerId));
    if (!pair) return null;
    const partnerId = pair[0] === playerId ? pair[1] : pair[0];
    return players.find((p) => p.id === partnerId) || null;
  };

  // Check if a pair is broken/split in a specific round
  const isPairSplitInRound = (pair: LockedPair, round: Round) => {
    // A pair is split if:
    // 1. One is sitting out and the other is playing.
    // 2. They are playing on different courts.
    // 3. They are playing on the same court but on different teams.
    const [pA, pB] = pair;

    const sittingA = round.sittingOut.includes(pA);
    const sittingB = round.sittingOut.includes(pB);

    if (sittingA !== sittingB) return true; // One playing, one sitting
    if (sittingA && sittingB) return false; // Both sitting (not split)

    // Find court for each
    let courtA: number | null = null;
    let teamA: "A" | "B" | null = null;
    let courtB: number | null = null;
    let teamB: "A" | "B" | null = null;

    round.courts.forEach((c) => {
      if (c.teamA.includes(pA)) {
        courtA = c.id;
        teamA = "A";
      }
      if (c.teamB.includes(pA)) {
        courtA = c.id;
        teamA = "B";
      }
      if (c.teamA.includes(pB)) {
        courtB = c.id;
        teamB = "A";
      }
      if (c.teamB.includes(pB)) {
        courtB = c.id;
        teamB = "B";
      }
    });

    if (courtA !== courtB) return true; // Different courts
    if (teamA !== teamB) return true; // Different teams

    return false; // Together!
  };

  // Helper to resolve player name by ID safely
  const getPlayerName = (id: string) => {
    const player = players.find((p) => p.id === id);
    return player ? player.name : "Unknown Player";
  };

  // ==========================================
  // PLAYER ACTIONS
  // ==========================================
  const handleAddPlayers = (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    const trimmedInput = playerInput.trim();
    if (!trimmedInput) return;

    // Handle comma-separated bulk addition
    const newNames = trimmedInput
      .split(",")
      .map((name) => name.trim())
      .filter((name) => name.length > 0);

    if (newNames.length === 0) return;

    // Check for duplicates
    const existingNamesLower = players.map((p) => p.name.toLowerCase());
    const validNewPlayers: Player[] = [];
    const duplicates: string[] = [];

    newNames.forEach((name) => {
      if (
        existingNamesLower.includes(name.toLowerCase()) ||
        validNewPlayers.some(
          (vp) => vp.name.toLowerCase() === name.toLowerCase(),
        )
      ) {
        duplicates.push(name);
      } else {
        validNewPlayers.push({
          id: `player_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
          name,
        });
      }
    });

    if (validNewPlayers.length > 0) {
      const updatedPlayers = [...players, ...validNewPlayers];
      setPlayers(updatedPlayers);
      setPlayerInput("");
      setSelectedForLock([]);

      const addedText =
        validNewPlayers.length === 1
          ? `Added player "${validNewPlayers[0].name}"`
          : `Added ${validNewPlayers.length} players`;

      showToastNotification(addedText, "success");

      // Auto-pregenerate 1 round immediately if we reached 4+ players and no rounds exist
      if (updatedPlayers.length >= 4 && rounds.length === 0) {
        generateMoreRounds(1, updatedPlayers, []);
        showToastNotification(
          `Welcome! Auto-generated initial 1 round of matchups.`,
          "info",
        );
      }
    }

    if (duplicates.length > 0) {
      showToastNotification(
        `Skipped duplicates: ${duplicates.join(", ")}`,
        "info",
      );
    }
  };

  const handleRemovePlayer = (id: string) => {
    const playerToRemove = players.find((p) => p.id === id);
    if (!playerToRemove) return;

    // Remove from players list
    setPlayers((prev) => prev.filter((p) => p.id !== id));

    // Remove from locked pairs
    setLockedPairs((prev) => prev.filter((pair) => !pair.includes(id)));

    // Remove from selected lock candidates
    setSelectedForLock((prev) => prev.filter((sid) => sid !== id));

    // Clear and rebuild rounds without this player to avoid orphan references
    // Or we can filter them out. Let's filter from rounds if rounds exist, or clear rounds.
    // It is safer to clear rounds when player count drops below 4 or when a player is removed,
    // or we can dynamically clean rounds. Let's clean the rounds by removing any matches containing them,
    // or benching them, or simply resetting rounds since lineup changes fundamentally alter rotation structure.
    if (rounds.length > 0) {
      const remainingPlayersCount = players.length - 1;
      if (remainingPlayersCount < 4) {
        setRounds([]);
        showToastNotification(
          `Removed "${playerToRemove.name}". Rounds cleared (fewer than 4 players remaining).`,
          "info",
        );
      } else {
        // Just clear rounds and let them regenerate to ensure fairness consistency
        setRounds([]);
        showToastNotification(
          `Removed "${playerToRemove.name}". Matches cleared; please generate fresh rounds.`,
          "info",
        );
      }
    } else {
      showToastNotification(`Removed "${playerToRemove.name}"`, "success");
    }
  };

  const handleResetAll = () => {
    setPlayers([]);
    setLockedPairs([]);
    setRounds([]);
    setSelectedForLock([]);
    setPlayerInput("");
    setSelectedSwapSlot(null);
    setShowConfirmReset(false);
    showToastNotification(
      "All players, rounds, and locked pairs have been cleared.",
      "info",
    );
  };

  // ==========================================
  // PARTNERSHIP LOCKS
  // ==========================================
  const handleToggleLockSelection = (id: string) => {
    if (isPlayerLocked(id)) {
      showToastNotification(
        "This player is already locked in a partnership.",
        "info",
      );
      return;
    }

    setSelectedForLock((prev) => {
      if (prev.includes(id)) {
        return prev.filter((sid) => sid !== id);
      }
      if (prev.length >= 2) {
        // Swap the oldest one or just keep max 2
        return [prev[1], id];
      }
      return [...prev, id];
    });
  };

  const handleCreateLock = () => {
    if (selectedForLock.length !== 2) return;
    const [pA, pB] = selectedForLock;

    // Ensure they aren't already locked
    if (isPlayerLocked(pA) || isPlayerLocked(pB)) {
      showToastNotification("One of these players is already locked.", "error");
      return;
    }

    setLockedPairs((prev) => [...prev, [pA, pB]]);
    setSelectedForLock([]);
    showToastNotification(
      `Locked "${getPlayerName(pA)}" and "${getPlayerName(pB)}" together!`,
      "success",
    );

    // Suggest regenerating rounds if they exist to apply lock
    if (rounds.length > 0) {
      showToastNotification(
        "Locked partners will be applied in newly generated rounds.",
        "info",
      );
    }
  };

  const handleUnlockPair = (pair: LockedPair) => {
    setLockedPairs((prev) =>
      prev.filter((p) => !(p.includes(pair[0]) && p.includes(pair[1]))),
    );
    showToastNotification(
      `Unlocked "${getPlayerName(pair[0])}" and "${getPlayerName(pair[1])}".`,
      "success",
    );
  };

  // ==========================================
  // MATCHUP ROTATION LOGIC
  // ==========================================
  // Calculate the best number of rounds to generate based on the number of players
  const getRoundsCountBasedOnPlayers = (playerCount: number) => {
    if (playerCount < 4) return 1;
    // For 1 court: generate N rounds so each player sits out (N-4) times fairly
    return playerCount;
  };

  const handleSetCourtWinner = (
    roundId: number,
    courtId: number,
    winningTeam: "teamA" | "teamB",
  ) => {
    // Reset manual accordion state for this round so it automatically closes when the round winners are added
    setCollapsedRounds((prev) => {
      const updated = { ...prev };
      delete updated[roundId];
      return updated;
    });

    setRounds((prevRounds) => {
      return prevRounds.map((round) => {
        if (round.id !== roundId) return round;
        return {
          ...round,
          courts: round.courts.map((court) => {
            if (court.id !== courtId) return court;
            const currentWinner = court.winner;
            const newWinner =
              currentWinner === winningTeam ? undefined : winningTeam;
            return {
              ...court,
              winner: newWinner,
            };
          }),
        };
      });
    });

    const winningTeamLabel = winningTeam === "teamA" ? "Team A" : "Team B";
    showToastNotification(
      `Winner recorded for Court ${courtId} in Round ${roundId}!`,
      "success",
    );
  };

  const generateMoreRounds = (
    countToGenerate: number,
    overridePlayers = players,
    overrideRounds = rounds,
  ) => {
    if (overridePlayers.length < 4) {
      showToastNotification(
        "Need at least 4 players to generate rounds.",
        "error",
      );
      return;
    }

    let tempRounds = [...overrideRounds];

    for (let r = 0; r < countToGenerate; r++) {
      // 1. Calculate running stats up to this iteration's rounds
      const playerStatsMap = new Map<
        string,
        { played: number; satOut: number }
      >();
      overridePlayers.forEach((p) => {
        playerStatsMap.set(p.id, { played: 0, satOut: 0 });
      });

      tempRounds.forEach((round) => {
        round.courts.forEach((court) => {
          court.teamA.forEach((id) => {
            const stats = playerStatsMap.get(id);
            if (stats) stats.played++;
          });
          court.teamB.forEach((id) => {
            const stats = playerStatsMap.get(id);
            if (stats) stats.played++;
          });
        });
        round.sittingOut.forEach((id) => {
          const stats = playerStatsMap.get(id);
          if (stats) stats.satOut++;
        });
      });

      // 2. Prepare entities (locked pairs are weighted size-2 objects, single players are size-1)
      const lockedIds = new Set(lockedPairs.flat());
      const entities: Array<{
        id: string;
        players: Player[];
        size: number;
        avgPlayed: number;
        avgSatOut: number;
      }> = [];

      // Add locks
      lockedPairs.forEach(([idA, idB]) => {
        const pA = overridePlayers.find((p) => p.id === idA);
        const pB = overridePlayers.find((p) => p.id === idB);
        if (pA && pB) {
          const sA = playerStatsMap.get(idA) || { played: 0, satOut: 0 };
          const sB = playerStatsMap.get(idB) || { played: 0, satOut: 0 };
          entities.push({
            id: `lock_${idA}_${idB}`,
            players: [pA, pB],
            size: 2,
            avgPlayed: (sA.played + sB.played) / 2,
            avgSatOut: (sA.satOut + sB.satOut) / 2,
          });
        }
      });

      // Add single players
      overridePlayers.forEach((p) => {
        if (!lockedIds.has(p.id)) {
          const s = playerStatsMap.get(p.id) || { played: 0, satOut: 0 };
          entities.push({
            id: `player_${p.id}`,
            players: [p],
            size: 1,
            avgPlayed: s.played,
            avgSatOut: s.satOut,
          });
        }
      });

      // 3. Bench size selection
      const N = overridePlayers.length;
      // const C = Math.floor(N / 4);
      const C = 1;
      const B = Math.max(0, N - 4); // Benched count: everyone beyond 4 players (1 court)

      // 4. Find all subsets of entities whose sizes sum to exactly B
      let validBenchSubsets: (typeof entities)[] = [];

      function findSubsets(
        currentIdx: number,
        currentSum: number,
        currentSet: typeof entities,
      ) {
        if (currentSum === B) {
          validBenchSubsets.push([...currentSet]);
          return;
        }
        if (currentSum > B || currentIdx >= entities.length) return;

        // Option 1: Include entity at current index
        const ent = entities[currentIdx];
        if (currentSum + ent.size <= B) {
          currentSet.push(ent);
          findSubsets(currentIdx + 1, currentSum + ent.size, currentSet);
          currentSet.pop();
        }

        // Option 2: Exclude entity
        findSubsets(currentIdx + 1, currentSum, currentSet);
      }

      findSubsets(0, 0, []);

      let chosenBenchEntities: typeof entities = [];

      if (validBenchSubsets.length > 0) {
        // Sort valid bench subsets to select the fairest:
        // Bench players with HIGHEST total games played, and LOWEST games sat out.
        const scoredSubsets = validBenchSubsets.map((subset) => {
          // Total sum of played games across players in subset
          const totalPlayed = subset.reduce(
            (sum, ent) =>
              sum +
              ent.players.reduce(
                (s, p) => s + (playerStatsMap.get(p.id)?.played || 0),
                0,
              ),
            0,
          );
          // Total sum of sat-out counts in subset
          const totalSatOut = subset.reduce(
            (sum, ent) =>
              sum +
              ent.players.reduce(
                (s, p) => s + (playerStatsMap.get(p.id)?.satOut || 0),
                0,
              ),
            0,
          );
          const rand = Math.random();
          return { subset, totalPlayed, totalSatOut, rand };
        });

        scoredSubsets.sort((a, b) => {
          if (b.totalPlayed !== a.totalPlayed) {
            return b.totalPlayed - a.totalPlayed; // Higher games played gets benched first
          }
          if (a.totalSatOut !== b.totalSatOut) {
            return a.totalSatOut - b.totalSatOut; // Lower games sat out gets benched first
          }
          return b.rand - a.rand; // Tie-breaker
        });

        chosenBenchEntities = scoredSubsets[0].subset;
      } else {
        // Fallback: Just sort all players by highest games played, lowest sat-out, and bench top B
        const sortedIndividualPlayers = [...overridePlayers].sort((a, b) => {
          const sA = playerStatsMap.get(a.id) || { played: 0, satOut: 0 };
          const sB = playerStatsMap.get(b.id) || { played: 0, satOut: 0 };
          if (sB.played !== sA.played) return sB.played - sA.played;
          return sA.satOut - sB.satOut;
        });
        const fallbackBenched = sortedIndividualPlayers.slice(0, B);
        chosenBenchEntities = fallbackBenched.map((p) => ({
          id: `player_${p.id}`,
          players: [p],
          size: 1,
          avgPlayed: playerStatsMap.get(p.id)!.played,
          avgSatOut: playerStatsMap.get(p.id)!.satOut,
        }));
      }

      const benchedIds = new Set(
        chosenBenchEntities.flatMap((ent) => ent.players.map((p) => p.id)),
      );

      // Active entities to form teams
      const benchedEntityIds = new Set(
        chosenBenchEntities.map((ent) => ent.id),
      );
      const activeEntities = entities.filter(
        (ent) => !benchedEntityIds.has(ent.id),
      );

      const activeLocks = activeEntities.filter((ent) => ent.size === 2);
      const activeSingles = activeEntities.filter((ent) => ent.size === 1);

      // Shuffle helper
      const shuffleArray = <T,>(arr: T[]): T[] => {
        const copy = [...arr];
        for (let i = copy.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
      };

      // Build 2-player team units
      const teamUnits: string[][] = [];

      // Locked partners play together on same team
      activeLocks.forEach((ent) => {
        teamUnits.push([ent.players[0].id, ent.players[1].id]);
      });

      // Unlocked singles shuffled and paired up
      const shuffledSingles = shuffleArray(activeSingles);
      for (let i = 0; i < shuffledSingles.length; i += 2) {
        if (i + 1 < shuffledSingles.length) {
          teamUnits.push([
            shuffledSingles[i].players[0].id,
            shuffledSingles[i + 1].players[0].id,
          ]);
        }
      }

      // Assign Team Units to Courts
      const shuffledTeams = shuffleArray(teamUnits);
      const courtsList: CourtMatchup[] = [];

      for (let c = 0; c < C; c++) {
        const teamA = shuffledTeams[c * 2] as [string, string];
        const teamB = shuffledTeams[c * 2 + 1] as [string, string];
        courtsList.push({
          id: c + 1,
          teamA,
          teamB,
        });
      }

      tempRounds.push({
        id: tempRounds.length + 1,
        courts: courtsList,
        sittingOut: Array.from(benchedIds),
      });
    }

    setRounds(tempRounds);
  };

  // Delete a specific round
  const handleDeleteRound = (roundId: number) => {
    // Delete the round and re-index the remaining ones
    setRounds((prev) => {
      const filtered = prev.filter((r) => r.id !== roundId);
      return filtered.map((r, index) => ({
        ...r,
        id: index + 1,
      }));
    });
    showToastNotification(`Deleted Round ${roundId}. Stats updated.`, "info");
  };

  // ==========================================
  // LINEUP OVERRIDE / SWAPPING (DRAG & DROP + TAP)
  // ==========================================

  // Helper to fetch player ID from specific slot in a round
  const getPlayerAtSlot = (round: Round, slot: SlotDetails): string => {
    if (slot.type === "sittingOut") {
      return round.sittingOut[slot.slotIndex] || "";
    }
    const court = round.courts.find((c) => c.id === slot.courtId);
    if (!court) return "";
    return slot.type === "teamA"
      ? court.teamA[slot.slotIndex]
      : court.teamB[slot.slotIndex];
  };

  // Helper to place player ID at a slot inside a round (mutative on copy)
  const setPlayerAtSlot = (
    round: Round,
    slot: SlotDetails,
    playerId: string,
  ) => {
    if (slot.type === "sittingOut") {
      round.sittingOut[slot.slotIndex] = playerId;
    } else {
      const court = round.courts.find((c) => c.id === slot.courtId);
      if (court) {
        if (slot.type === "teamA") {
          court.teamA[slot.slotIndex] = playerId;
        } else {
          court.teamB[slot.slotIndex] = playerId;
        }
      }
    }
  };

  // Core swap implementation
  const swapPlayers = (
    roundId: number,
    source: SlotDetails,
    target: SlotDetails,
  ) => {
    if (source.roundId !== roundId || target.roundId !== roundId) {
      showToastNotification(
        "Players can only be swapped within the same round!",
        "error",
      );
      return;
    }

    setRounds((prevRounds) => {
      const updated = [...prevRounds];
      const rIdx = updated.findIndex((r) => r.id === roundId);
      if (rIdx === -1) return prevRounds;

      // Deep copy round to avoid mutating react state directly
      const roundCopy = JSON.parse(JSON.stringify(updated[rIdx])) as Round;

      const pA = getPlayerAtSlot(roundCopy, source);
      const pB = getPlayerAtSlot(roundCopy, target);

      // Swap values
      setPlayerAtSlot(roundCopy, source, pB);
      setPlayerAtSlot(roundCopy, target, pA);

      // Clean up empty sittingOut indices if any occurred (filtering out empty elements just in case)
      roundCopy.sittingOut = roundCopy.sittingOut.filter(
        (id) => id && id.length > 0,
      );

      updated[rIdx] = roundCopy;
      return updated;
    });

    const nameA = getPlayerName(
      getPlayerAtSlot(rounds.find((r) => r.id === roundId)!, source),
    );
    const nameB = getPlayerName(
      getPlayerAtSlot(rounds.find((r) => r.id === roundId)!, target),
    );
    showToastNotification(
      `Swapped ${nameA} and ${nameB} in Round ${roundId}.`,
      "success",
    );
  };

  // HTML5 Drag Event Handlers
  const handleDragStart = (e: React.DragEvent, slot: SlotDetails) => {
    setDraggingSlot(slot);
    // Standard data transfer
    e.dataTransfer.setData("text/plain", JSON.stringify(slot));
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e: React.DragEvent, slot: SlotDetails) => {
    e.preventDefault();
    if (draggingSlot && draggingSlot.roundId === slot.roundId) {
      setHoveredSlot(slot);
    }
  };

  const handleDrop = (e: React.DragEvent, targetSlot: SlotDetails) => {
    e.preventDefault();
    setHoveredSlot(null);
    setDraggingSlot(null);

    try {
      const sourceSlotData = e.dataTransfer.getData("text/plain");
      if (!sourceSlotData) return;

      const sourceSlot = JSON.parse(sourceSlotData) as SlotDetails;
      if (sourceSlot.roundId !== targetSlot.roundId) {
        showToastNotification(
          "Cannot drag players across different rounds!",
          "error",
        );
        return;
      }

      if (
        sourceSlot.type === targetSlot.type &&
        sourceSlot.courtId === targetSlot.courtId &&
        sourceSlot.slotIndex === targetSlot.slotIndex
      ) {
        return; // Dropped on self
      }

      swapPlayers(sourceSlot.roundId, sourceSlot, targetSlot);
    } catch (err) {
      console.error("Drop parsing error:", err);
    }
  };

  const handleDragEnd = () => {
    setDraggingSlot(null);
    setHoveredSlot(null);
  };

  // Tap to Swap Trigger
  const handleSlotTap = (slot: SlotDetails) => {
    if (!selectedSwapSlot) {
      setSelectedSwapSlot(slot);
      showToastNotification(
        `Selected player for swap. Tap another slot in Round ${slot.roundId} to complete.`,
        "info",
      );
    } else {
      if (selectedSwapSlot.roundId !== slot.roundId) {
        // Switch selection to new round slot
        setSelectedSwapSlot(slot);
        showToastNotification(
          `Selected new player in Round ${slot.roundId}.`,
          "info",
        );
      } else if (
        selectedSwapSlot.type === slot.type &&
        selectedSwapSlot.courtId === slot.courtId &&
        selectedSwapSlot.slotIndex === slot.slotIndex
      ) {
        // Deselect
        setSelectedSwapSlot(null);
      } else {
        // Perform Swap
        swapPlayers(slot.roundId, selectedSwapSlot, slot);
        setSelectedSwapSlot(null);
      }
    }
  };

  // ==========================================
  // COMPONENT RENDERING
  // ==========================================
  if (!mounted) {
    return (
      <div className="min-h-screen bg-[#3e6b39] flex flex-col items-center justify-center p-6 text-white font-sans">
        <div className="flex flex-col items-center gap-4 max-w-sm text-center">
          <div className="w-16 h-16 bg-[#e2f13c] rounded-full flex items-center justify-center animate-bounce shadow-lg relative">
            <div className="absolute w-1 h-1 bg-black/25 rounded-full left-3 top-3"></div>
            <div className="absolute w-1 h-1 bg-black/25 rounded-full right-3 bottom-3"></div>
            <svg
              className="w-8 h-8 text-[#3e6b39]"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={3}
            >
              <circle cx="12" cy="12" r="10" />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"
              />
            </svg>
          </div>
          <h1 className="font-sans text-2xl font-black tracking-tight uppercase">
            Pickleball Queue
          </h1>
          <p className="text-[#e2f13c] text-xs font-semibold uppercase tracking-wider">
            Preparing Your Court Rotation...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      id="pb-queue-app"
      className="font-sans max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8"
    >
      {/* ==========================================
          HEADER / BRANDING HERO
          ========================================== */}
      <header
        id="pb-hero-header"
        className="relative bg-[#3e6b39] text-white rounded-3xl p-6 sm:p-8 mb-8 overflow-hidden shadow-xl border border-[#2f552b]"
      >
        <div className="absolute top-0 right-0 w-64 h-64 bg-[#e2f13c]/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        <div className="absolute bottom-0 left-0 w-48 h-48 bg-black/10 rounded-full blur-2xl pointer-events-none -ml-10 -mb-10" />

        <div className="relative flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-12 h-12 bg-[#e2f13c] rounded-full flex items-center justify-center shadow-inner shrink-0 relative scale-102 hover:rotate-45 transition-transform duration-500">
              <div className="absolute w-1 h-1 bg-black/25 rounded-full left-2.5 top-2.5" />
              <div className="absolute w-1 h-1 bg-black/25 rounded-full right-2.5 bottom-2.5" />
              <div className="absolute w-1 h-1 bg-black/25 rounded-full left-2.5 bottom-2.5" />
              <div className="absolute w-1 h-1 bg-black/25 rounded-full right-2.5 top-2.5" />
              <div className="absolute w-1 h-1 bg-black/20 rounded-full left-5 top-5" />
            </div>
            <div>
              <div className="inline-flex items-center gap-2 bg-black/20 px-3 py-1 rounded-full text-xs font-semibold text-[#e2f13c] border border-white/10 mb-2">
                {/* <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse" /> */}
                BETA
              </div>
              <h1 className="font-sans text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                Pickleball Queue Generator
              </h1>
              <p className="text-[#e2f13c] text-xs font-bold uppercase tracking-widest mt-1">
                Fair Rotations & Court Lineups
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              id="btn-toggle-help"
              onClick={() => setShowHelp(!showHelp)}
              className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 transition px-4 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider border border-white/20 text-white shadow-sm"
            >
              <HelpCircle className="w-4 h-4 text-[#e2f13c]" />
              {showHelp ? "Hide Guide" : "How it works"}
            </button>

            {players.length > 0 && (
              <button
                id="btn-trigger-reset-confirm"
                onClick={() => setShowConfirmReset(true)}
                className="inline-flex items-center gap-2 bg-white/15 hover:bg-red-600 hover:border-red-500 active:scale-98 transition px-4 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider border border-white/20 text-white shadow-sm"
              >
                <RefreshCw className="w-4 h-4" />
                Reset Board
              </button>
            )}
          </div>
        </div>
      </header>

      {/* ==========================================
          TOAST & HELP GUIDES
          ========================================== */}
      <AnimatePresence>
        {toast && (
          <motion.div
            id="app-toast-container"
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.95 }}
            className="fixed top-4 left-1/2 -translate-x-1/2 z-50 max-w-md w-full px-4"
          >
            <div
              className={`flex items-center gap-3 p-4 rounded-2xl shadow-xl border ${
                toast.type === "error"
                  ? "bg-red-50 border-red-200 text-red-850"
                  : toast.type === "info"
                    ? "bg-blue-50 border-blue-200 text-blue-850"
                    : "bg-emerald-50 border-emerald-200 text-emerald-850"
              }`}
            >
              {toast.type === "error" ? (
                <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
              ) : toast.type === "info" ? (
                <Info className="w-5 h-5 text-blue-600 shrink-0" />
              ) : (
                <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
              )}
              <span className="text-sm font-medium">{toast.message}</span>
              <button
                onClick={() => setToast(null)}
                className="ml-auto hover:bg-black/5 p-1 rounded-lg transition text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showHelp && (
          <motion.section
            id="guide-panel"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden bg-white rounded-3xl shadow-sm border border-slate-200 p-4 sm:p-6 mb-8 card-shadow"
          >
            {/* <div className="flex items-start justify-between gap-4 mb-4">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#3e6b39]" />
                Pickleball Queue Rotation Guide
              </h2>
              <button
                onClick={() => setShowHelp(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 transition text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div> */}

            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 text-sm text-slate-600">
              <div className="space-y-2">
                <div className="font-bold text-[#3e6b39] flex items-center gap-1.5">
                  <span className="bg-[#e2f13c] text-[#3e6b39] w-5 h-5 rounded-full inline-flex items-center justify-center text-[10px] font-black">
                    1
                  </span>
                  Add Players
                </div>
                <p className="leading-relaxed text-xs">
                  Add players by typing their name and pressing enter, or paste
                  a comma-separated list of names (e.g.{" "}
                  <i>&quot;Alice, Bob, Dave, Charlie, Eve&quot;</i>) to add them
                  all at once.
                </p>
              </div>

              <div className="space-y-2">
                <div className="font-bold text-[#3e6b39] flex items-center gap-1.5">
                  <span className="bg-[#e2f13c] text-[#3e6b39] w-5 h-5 rounded-full inline-flex items-center justify-center text-[10px] font-black">
                    2
                  </span>
                  Lock Partnerships
                </div>
                <p className="leading-relaxed text-xs">
                  Have a pair that always plays together? Check their name tags,
                  click <b>Lock Together</b>, and the auto-generator will always
                  team them up without breaking them apart.
                </p>
              </div>

              <div className="space-y-2">
                <div className="font-bold text-[#3e6b39] flex items-center gap-1.5">
                  <span className="bg-[#e2f13c] text-[#3e6b39] w-5 h-5 rounded-full inline-flex items-center justify-center text-[10px] font-black">
                    3
                  </span>
                  Fair Rotations
                </div>
                <p className="leading-relaxed text-xs">
                  The algorithm dynamically balances play count. It tracks who
                  has sat out and benched previously, prioritizing players with
                  fewer games to make sure rotation stays fair.
                </p>
              </div>

              <div className="space-y-2">
                <div className="font-bold text-[#3e6b39] flex items-center gap-1.5">
                  <span className="bg-[#e2f13c] text-[#3e6b39] w-5 h-5 rounded-full inline-flex items-center justify-center text-[10px] font-black">
                    4
                  </span>
                  Manual Overrides
                </div>
                <p className="leading-relaxed text-xs">
                  Need custom tweaks? <b>Drag</b> any player card into another
                  slot or sitting-out bench to swap them instantly, or use{" "}
                  <b>tap-to-select and swap</b> on mobile devices.
                </p>
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* ==========================================
          MAIN LAYOUT CONTENT
          ========================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* ==========================================
            LEFT COLUMN: CONTROLS & PLAYERS
            ========================================== */}
        <div className="lg:col-span-5 space-y-8">
          {/* PLAYER ENTRY CONTAINER */}
          <section
            id="player-manager-card"
            className="bg-white rounded-3xl p-4 sm:p-6 card-shadow border border-gray-200"
          >
            <h2 className="text-xl font-bold text-slate-950 mb-1 flex items-center gap-2">
              <Users className="w-5.5 h-5.5 text-[#3e6b39]" />
              Players Setup
            </h2>
            <p className="text-slate-500 text-xs mb-5">
              Minimum 4 players required to run rotations. Added players are
              listed as active roster chips.
            </p>

            <form onSubmit={handleAddPlayers} className="mb-6">
              <div className="relative flex items-center">
                <input
                  id="input-player-name"
                  type="text"
                  placeholder="Enter name or paste list (comma separated)..."
                  value={playerInput}
                  onChange={(e) => setPlayerInput(e.target.value)}
                  className="w-full pl-4 pr-28 py-3.5 bg-slate-50 border-2 border-slate-200 focus:border-[#3e6b39] focus:bg-white rounded-2xl text-sm font-medium outline-none transition text-slate-950 placeholder:text-slate-400 focus:ring-2 focus:ring-[#3e6b39]/20"
                />
                <button
                  id="btn-add-players"
                  type="submit"
                  className="absolute right-2 px-4 py-2 bg-[#e2f13c] hover:bg-[#d6e534] active:scale-97 text-[#3e6b39] text-xs font-bold rounded-xl transition flex items-center gap-1.5 shadow-sm hover:brightness-95"
                >
                  <UserPlus
                    className="w-4 h-4 text-[#3e6b39]"
                    strokeWidth={2.5}
                  />
                  Add
                </button>
              </div>
              <p className="text-slate-400 text-[10px] mt-1.5 px-1">
                Tip: Type <i>&quot;Dave, Alice, Charlie, Bob&quot;</i> to paste
                multiple players quickly.
              </p>
            </form>

            {/* PLAYER CHIPS PANEL */}
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <span className="text-xs font-bold text-slate-700 tracking-wider uppercase">
                  Roster ({players.length} Players)
                </span>

                {selectedForLock.length > 0 && (
                  <span className="text-xs text-emerald-600 font-medium">
                    {selectedForLock.length}/2 selected for lock
                  </span>
                )}
              </div>

              {players.length === 0 ? (
                <div className="text-center py-8 bg-slate-50 border border-dashed border-slate-200 rounded-2xl">
                  <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-slate-500 text-xs font-medium">
                    Roster is empty. Add names above.
                  </p>
                </div>
              ) : (
                <div
                  id="player-chips-list"
                  className="flex flex-wrap gap-2 max-h-64 overflow-y-auto p-1 bg-slate-50/50 rounded-2xl border border-slate-100"
                >
                  <AnimatePresence>
                    {players.map((player) => {
                      const isSelected = selectedForLock.includes(player.id);
                      const isLocked = isPlayerLocked(player.id);
                      const partner = getLockedPartner(player.id);
                      const stats = playerStats.get(player.id) || {
                        played: 0,
                        satOut: 0,
                        wins: 0,
                        losses: 0,
                      };

                      return (
                        <motion.div
                          id={`player-chip-${player.id}`}
                          key={player.id}
                          layout
                          initial={{ scale: 0.9, opacity: 0 }}
                          animate={{ scale: 1, opacity: 1 }}
                          exit={{ scale: 0.9, opacity: 0 }}
                          className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition border cursor-pointer select-none ${
                            isSelected
                              ? "bg-[#e2f13c]/35 border-[#e2f13c] text-[#3e6b39] shadow-sm"
                              : isLocked
                                ? "bg-[#3e6b39]/10 border-[#3e6b39]/20 text-[#3e6b39]"
                                : "bg-white hover:bg-[#f0f4f0] border-slate-200 text-slate-800"
                          }`}
                          onClick={() => handleToggleLockSelection(player.id)}
                        >
                          {/* Toggle selection indicator */}
                          <div
                            className={`w-3.5 h-3.5 rounded-md border flex items-center justify-center shrink-0 transition ${
                              isSelected
                                ? "bg-[#e2f13c] border-[#8a9600] text-[#3e6b39]"
                                : isLocked
                                  ? "bg-[#3e6b39] border-[#3e6b39] text-white"
                                  : "border-slate-300 bg-slate-50"
                            }`}
                          >
                            {isSelected && (
                              <Check
                                className="w-2.5 h-2.5 text-[#3e6b39]"
                                strokeWidth={4}
                              />
                            )}
                            {isLocked && <Lock className="w-2 h-2" />}
                          </div>

                          <div className="flex flex-col text-left">
                            <span className="font-semibold text-slate-900 leading-tight">
                              {player.name}
                            </span>
                            {isLocked && partner && (
                              <span className="text-[9px] text-[#3e6b39] font-bold">
                                Partner: {partner.name}
                              </span>
                            )}
                          </div>

                          <div
                            className="ml-1 bg-[#e2f13c] text-[#3e6b39] font-bold text-[9px] px-1.5 py-0.5 rounded-full shrink-0 font-mono leading-none border border-[#e2f13c]"
                            title={`Played: ${stats.played} matches | Sat Out: ${stats.satOut} | Wins: ${stats.wins} | Losses: ${stats.losses}`}
                          >
                            {stats.wins}W-
                            {stats.losses}L
                          </div>

                          <button
                            id={`btn-remove-player-${player.id}`}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemovePlayer(player.id);
                            }}
                            className="p-0.5 rounded-full hover:bg-black/5 transition text-slate-400 hover:text-slate-600 shrink-0"
                            title="Remove player"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              )}
            </div>

            {/* PARTNERSHIP ACTIONS */}
            {selectedForLock.length === 2 && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="mt-4 p-3 bg-[#e2f13c]/20 border border-[#e2f13c] rounded-2xl flex items-center justify-between gap-3"
              >
                <div className="text-xs text-[#3e6b39] font-bold">
                  <span className="font-extrabold">Pair up partners:</span> Lock{" "}
                  {getPlayerName(selectedForLock[0])} &{" "}
                  {getPlayerName(selectedForLock[1])} together?
                </div>
                <button
                  id="btn-lock-pair"
                  type="button"
                  onClick={handleCreateLock}
                  className="bg-[#3e6b39] hover:bg-[#2e5229] active:scale-97 text-white text-xs font-bold px-3 py-2 rounded-xl shadow-sm transition flex items-center gap-1.5 shrink-0"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Lock Together
                </button>
              </motion.div>
            )}
          </section>

          {/* ACTIVE LOCKS LIST */}
          {lockedPairs.length > 0 && (
            <section
              id="locked-pairs-card"
              className="bg-white rounded-3xl p-4 sm:p-6 card-shadow border border-gray-200"
            >
              <h2 className="text-base font-bold text-slate-900 mb-3 flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#3e6b39]" />
                Locked Partnerships ({lockedPairs.length})
              </h2>
              <div className="space-y-2">
                {lockedPairs.map((pair, index) => (
                  <div
                    id={`lock-pair-row-${index}`}
                    key={`lock-${index}`}
                    className="flex items-center justify-between p-3 bg-[#f0f4f0]/40 border border-[#3e6b39]/10 rounded-2xl text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <div className="bg-[#3e6b39]/10 text-[#3e6b39] p-1.5 rounded-lg">
                        <Lock className="w-3.5 h-3.5" />
                      </div>
                      <div className="font-bold text-slate-800">
                        {getPlayerName(pair[0])}{" "}
                        <span className="text-[#3e6b39] font-medium mx-1">
                          &amp;
                        </span>{" "}
                        {getPlayerName(pair[1])}
                      </div>
                    </div>
                    <button
                      id={`btn-unlock-${pair[0]}-${pair[1]}`}
                      onClick={() => handleUnlockPair(pair)}
                      className="text-red-500 hover:text-red-600 hover:bg-red-50 px-2.5 py-1.5 rounded-xl transition font-bold flex items-center gap-1 cursor-pointer"
                      title="Break Lock"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      Unlock
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* STATS OVERVIEW */}
          {players.length > 0 && (
            <section
              id="roster-stats-card"
              className="bg-white rounded-3xl p-4 sm:p-6 card-shadow border border-gray-200"
            >
              <h2 className="text-base font-bold text-slate-900 mb-1 flex items-center gap-2">
                <Award className="w-4.5 h-4.5 text-[#3e6b39]" />
                Play Count Leaderboard
              </h2>
              <p className="text-slate-500 text-[11px] mb-4">
                Dynamic play-counts updated in real-time. Matches generated
                attempt to balance this history.
              </p>

              <div className="overflow-x-auto rounded-2xl border border-slate-100 max-h-64 overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[#f0f4f0]/60 border-b border-slate-100 text-[#3e6b39] font-bold uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Player Name</th>
                      <th className="px-4 py-3 text-center">Played</th>
                      <th className="px-4 py-3 text-center">Wins - Losses</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {players
                      .map((p) => ({
                        id: p.id,
                        name: p.name,
                        stats: playerStats.get(p.id) || {
                          played: 0,
                          satOut: 0,
                          wins: 0,
                          losses: 0,
                        },
                      }))
                      .sort((a, b) => {
                        // Sort by least played first (lowest played)
                        if (a.stats.played !== b.stats.played)
                          return a.stats.played - b.stats.played;
                        // Put highest wins next
                        if (b.stats.wins !== a.stats.wins)
                          return b.stats.wins - a.stats.wins;
                        return b.stats.satOut - a.stats.satOut; // Then sat out descending
                      })
                      .map((item) => {
                        return (
                          <tr
                            key={item.id}
                            className="hover:bg-[#f0f4f0]/35 transition"
                          >
                            <td className="px-4 py-2.5 font-semibold text-slate-900">
                              {item.name}
                            </td>
                            <td className="px-4 py-2.5 text-center font-mono font-bold text-slate-800">
                              <span className="bg-[#e2f13c]/40 text-[#3e6b39] font-bold px-2 py-0.5 rounded-full font-mono text-[10px]">
                                {item.stats.played}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-center font-mono font-bold text-[#3e6b39]">
                              {item.stats.wins}W - {item.stats.losses}L
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>

        {/* ==========================================
            RIGHT COLUMN: COURTS & ROUND MATCHUPS
            ========================================== */}
        <div className="lg:col-span-7 space-y-8">
          {players.length < 4 ? (
            /* PLACEHOLDER WHEN NOT ENOUGH PLAYERS */
            <div
              id="courts-empty-state"
              className="bg-white rounded-3xl p-4 sm:p-8 card-shadow border border-gray-200 text-center flex flex-col items-center justify-center py-10 sm:py-16"
            >
              <div className="w-20 h-20 bg-[#f0f4f0] rounded-full flex items-center justify-center text-[#3e6b39] mb-6 border-4 border-[#e2f13c]">
                <svg
                  className="w-10 h-10 text-[#3e6b39]"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 9v3m0 0v3m0-3h3m-3 0H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z"
                  />
                </svg>
              </div>
              <h3 className="font-sans text-xl font-bold text-slate-900 mb-2">
                Build Your Court Lineup
              </h3>
              <p className="text-slate-500 text-sm max-w-md leading-relaxed mb-6">
                Pickleball requires a minimum of <b>4 players</b> (2v2) to
                generate court lineups. Add your playing squad in the left
                column to configure the game.
              </p>
              <div className="flex gap-4 text-xs font-bold text-[#3e6b39] bg-[#f0f4f0]/60 border border-[#3e6b39]/10 rounded-2xl px-4 py-3">
                <span className="flex items-center gap-1">
                  <CheckCircle className="w-4 h-4 text-[#3e6b39]" />{" "}
                  Auto-Rotations
                </span>
                <span className="flex items-center gap-1">
                  <CheckCircle className="w-4 h-4 text-[#3e6b39]" /> Fair
                  Sit-out
                </span>
                <span className="flex items-center gap-1">
                  <CheckCircle className="w-4 h-4 text-[#3e6b39]" /> Lock
                  Partners
                </span>
              </div>
            </div>
          ) : (
            /* LIST OF ROUNDS AND COURTS */
            <div className="space-y-8">
              <div className="flex items-center justify-between bg-white px-4 sm:px-6 py-4 rounded-3xl shadow-sm border border-slate-200 card-shadow">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                    <Grid className="w-5 h-5 text-[#3e6b39]" />
                    Rotations Dashboard
                  </h2>
                  <p className="text-xs text-slate-500">
                    Showing generated lineup rounds. Track benched rosters
                    fairly.
                  </p>
                </div>

                {/* Active Swap Info Banner */}
                {selectedSwapSlot && (
                  <div className="animate-pulse bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl flex items-center gap-2 shrink-0">
                    <ArrowRightLeft className="w-3.5 h-3.5 text-amber-600" />
                    <span className="text-[10px] font-bold text-amber-800 uppercase">
                      Swap Pending
                    </span>
                    <button
                      onClick={() => setSelectedSwapSlot(null)}
                      className="hover:bg-amber-100 p-0.5 rounded text-amber-700 font-bold text-[10px] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>

              {rounds.length === 0 ? (
                <div
                  id="rounds-no-matchups"
                  className="bg-[#f0f4f0]/40 rounded-3xl p-8 text-center border-2 border-dashed border-[#3e6b39]/20"
                >
                  <Shuffle className="w-10 h-10 text-[#3e6b39]/40 mx-auto mb-3" />
                  <p className="text-slate-600 font-bold mb-2 text-sm">
                    No rotation matchups generated yet
                  </p>
                  <p className="text-slate-400 text-xs mb-4">
                    Click below to generate the initial fair court round.
                  </p>
                  <button
                    id="btn-generate-initial"
                    onClick={() => generateMoreRounds(1)}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-[#e2f13c] hover:bg-[#d6e534] active:scale-97 text-[#3e6b39] border-2 border-[#3e6b39] text-xs font-black uppercase tracking-wider italic shadow-md transition rounded-xl"
                  >
                    <Shuffle
                      className="w-4 h-4 text-[#3e6b39]"
                      strokeWidth={2.5}
                    />
                    Generate Initial 1 Round
                  </button>
                </div>
              ) : (
                <div id="rounds-list-container" className="space-y-8">
                  {rounds.map((round) => {
                    const isRoundFinished =
                      round.courts.length > 0 &&
                      round.courts.every((c) => c.winner !== undefined);
                    const isCollapsed =
                      collapsedRounds[round.id] !== undefined
                        ? collapsedRounds[round.id]
                        : isRoundFinished;

                    const getRoundWinnerText = () => {
                      const finishedCourts = round.courts.filter(
                        (c) => c.winner !== undefined,
                      );
                      if (finishedCourts.length === 0) return "";

                      return finishedCourts
                        .map((court) => {
                          const team = court.winner!;
                          const pids = court[team];
                          const names = pids
                            .map((pid) => getPlayerName(pid))
                            .join(" & ");
                          const teamLabel =
                            team === "teamA" ? "Team A" : "Team B";
                          if (round.courts.length === 1) {
                            return `${teamLabel} (${names})`;
                          } else {
                            return `Court ${court.id}: ${teamLabel} (${names})`;
                          }
                        })
                        .join(" | ");
                    };

                    const winnerText = getRoundWinnerText();

                    return (
                      <motion.div
                        id={`round-card-${round.id}`}
                        key={`round-${round.id}`}
                        initial={{ opacity: 0, y: 15 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="bg-white rounded-3xl shadow-sm border border-slate-200 card-shadow overflow-hidden transition-all duration-300"
                      >
                        {/* Round Header */}
                        <div
                          onClick={() => {
                            setCollapsedRounds((prev) => ({
                              ...prev,
                              [round.id]: !isCollapsed,
                            }));
                          }}
                          className="bg-court-green border-b border-[#2e5229] px-4 sm:px-6 py-4 flex items-center justify-between gap-4 text-white cursor-pointer hover:bg-[#325d2d] transition-all duration-200 select-none"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <span className="bg-ball-yellow text-court-green w-8 h-8 rounded-xl font-black text-xs inline-flex items-center justify-center shrink-0">
                              R{round.id}
                            </span>
                            <div className="min-w-0 flex-1">
                              <h3 className="font-sans font-extrabold text-sm sm:text-base text-white truncate flex items-center gap-2">
                                Round {round.id} Lineup
                                {winnerText && (
                                  <span className="text-ball-yellow text-xs sm:text-sm font-normal truncate hidden xs:inline-flex items-center gap-1 bg-black/25 px-2 py-0.5 rounded-lg border border-ball-yellow/20 ml-2">
                                    <Award className="w-3.5 h-3.5 text-ball-yellow" />
                                    Winner: {winnerText}
                                  </span>
                                )}
                              </h3>
                              {winnerText && (
                                <div className="text-[11px] text-ball-yellow/90 font-bold mt-0.5 truncate flex items-center gap-1 xs:hidden">
                                  <Award className="w-3 h-3 text-ball-yellow" />
                                  {winnerText}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {/* <span className="text-[10px] text-white/85 font-bold uppercase tracking-wider hidden md:inline">
                              {isCollapsed
                                ? "Click to expand"
                                : "Click to collapse"}
                            </span> */}
                            <button
                              id={`btn-delete-round-${round.id}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteRound(round.id);
                              }}
                              className="p-1.5 hover:bg-white/10 text-white/70 hover:text-white rounded-lg transition cursor-pointer"
                              title="Delete Round"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>

                            <ChevronRight
                              className={`w-5 h-5 text-white/80 transition-transform duration-200 ${isCollapsed ? "" : "rotate-90"}`}
                            />
                          </div>
                        </div>

                        {/* Collapsible Round Content */}
                        <AnimatePresence initial={false}>
                          {!isCollapsed && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: "auto", opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={{ duration: 0.2, ease: "easeInOut" }}
                              className="overflow-hidden"
                            >
                              <div className="p-4 sm:p-6 space-y-4 sm:space-y-6">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                  {round.courts.map((court) => {
                                    // Check if locks are split in this round
                                    const teamALocked = lockedPairs.find(
                                      (pair) =>
                                        pair.includes(court.teamA[0]) &&
                                        pair.includes(court.teamA[1]),
                                    );
                                    const teamBLocked = lockedPairs.find(
                                      (pair) =>
                                        pair.includes(court.teamB[0]) &&
                                        pair.includes(court.teamB[1]),
                                    );

                                    return (
                                      <div
                                        id={`court-container-${round.id}-${court.id}`}
                                        key={`court-${court.id}`}
                                        className={`relative border-4 rounded-2xl p-4 text-white shadow-inner overflow-hidden flex flex-col justify-between min-h-[220px] sm:min-h-0 sm:aspect-[1.3] select-none card-shadow transition-all duration-300 ${
                                          court.winner
                                            ? "bg-slate-700 border-slate-800"
                                            : "bg-court-green border-[#254621]"
                                        }`}
                                      >
                                        {/* Court Lines overlay */}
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

                                        <div className="relative z-20 flex justify-between items-center bg-black/20 rounded-lg px-2.5 py-1 mb-2">
                                          <span className="text-[10px] font-black tracking-wider uppercase text-ball-yellow">
                                            Court {court.id}
                                          </span>
                                          {court.winner ? (
                                            <div className="flex items-center gap-1 bg-black/30 px-1.5 py-0.5 rounded text-[8px] font-black uppercase text-[#e2f13c] tracking-widest">
                                              <Award className="w-3 h-3 text-ball-yellow" />
                                              {court.winner === "teamA"
                                                ? "Team A"
                                                : "Team B"}{" "}
                                              won!
                                            </div>
                                          ) : (
                                            <span className="text-[9px] font-bold text-white/85">
                                              Doubles 2v2
                                            </span>
                                          )}
                                        </div>

                                        {/* Active Match Grid */}
                                        <div className="relative z-20 grid grid-cols-2 gap-x-12 gap-y-4 flex-1 items-center">
                                          {/* TEAM A (LEFT HALF) */}
                                          <div
                                            className={`flex flex-col gap-3 justify-center transition-all duration-300 ${court.winner && court.winner !== "teamA" ? "opacity-35 grayscale-[50%]" : "opacity-100"}`}
                                          >
                                            <button
                                              onClick={() =>
                                                handleSetCourtWinner(
                                                  round.id,
                                                  court.id,
                                                  "teamA",
                                                )
                                              }
                                              className={`py-1 px-1.5 rounded-lg transition-all font-black tracking-wider text-[9px] uppercase cursor-pointer flex items-center justify-center gap-1 ${
                                                court.winner === "teamA"
                                                  ? "bg-[#e2f13c] text-[#3e6b39] font-black ring-1 ring-[#e2f13c]/50 shadow-sm"
                                                  : court.winner === "teamB"
                                                    ? "bg-black/10 text-white/30 hover:bg-black/15"
                                                    : "bg-black/20 hover:bg-black/30 text-white/60 hover:text-white"
                                              }`}
                                              title="Tap to set Team A as Winner"
                                            >
                                              {court.winner === "teamA" && (
                                                <Award
                                                  className="w-3 h-3 text-[#3e6b39]"
                                                  strokeWidth={3}
                                                />
                                              )}
                                              Team A {teamALocked && "🔗"}
                                            </button>
                                            {court.teamA.map((pid, idx) => {
                                              const slot: SlotDetails = {
                                                roundId: round.id,
                                                type: "teamA",
                                                courtId: court.id,
                                                slotIndex: idx,
                                              };
                                              const isDragging =
                                                draggingSlot &&
                                                draggingSlot.roundId ===
                                                  round.id &&
                                                draggingSlot.type === "teamA" &&
                                                draggingSlot.courtId ===
                                                  court.id &&
                                                draggingSlot.slotIndex === idx;
                                              const isHovered =
                                                hoveredSlot &&
                                                hoveredSlot.roundId ===
                                                  round.id &&
                                                hoveredSlot.type === "teamA" &&
                                                hoveredSlot.courtId ===
                                                  court.id &&
                                                hoveredSlot.slotIndex === idx;
                                              const isSelectedForSwap =
                                                selectedSwapSlot &&
                                                selectedSwapSlot.roundId ===
                                                  round.id &&
                                                selectedSwapSlot.type ===
                                                  "teamA" &&
                                                selectedSwapSlot.courtId ===
                                                  court.id &&
                                                selectedSwapSlot.slotIndex ===
                                                  idx;

                                              const playerLock =
                                                lockedPairs.find((pair) =>
                                                  pair.includes(pid),
                                                );
                                              const isSplit = playerLock
                                                ? isPairSplitInRound(
                                                    playerLock,
                                                    round,
                                                  )
                                                : false;

                                              return (
                                                <div
                                                  id={`slot-A-${round.id}-${court.id}-${idx}`}
                                                  key={`A-${idx}`}
                                                  draggable="true"
                                                  onDragStart={(e) =>
                                                    handleDragStart(e, slot)
                                                  }
                                                  onDragOver={(e) =>
                                                    handleDragOver(e, slot)
                                                  }
                                                  onDrop={(e) =>
                                                    handleDrop(e, slot)
                                                  }
                                                  onDragEnd={handleDragEnd}
                                                  onClick={() =>
                                                    handleSlotTap(slot)
                                                  }
                                                  className={`relative px-2.5 py-2 rounded-xl text-center cursor-grab active:cursor-grabbing transition text-xs font-bold border-2 flex flex-col justify-center select-none ${
                                                    isDragging
                                                      ? "opacity-40 bg-black/25 border-white/20"
                                                      : isSelectedForSwap
                                                        ? "bg-amber-500 text-slate-950 border-amber-300 shadow-md ring-2 ring-amber-400 scale-102 font-black"
                                                        : isHovered
                                                          ? "bg-ball-yellow text-court-green border-ball-yellow scale-102 ring-2 ring-white/50 shadow-md"
                                                          : "bg-black/35 hover:bg-black/45 border-white/10 hover:border-white/25 text-white"
                                                  }`}
                                                >
                                                  <span className="truncate block pr-1.5">
                                                    {getPlayerName(pid)}
                                                  </span>
                                                  {playerLock && (
                                                    <span
                                                      className={`absolute top-1 right-1 shrink-0 ${isSplit ? "text-amber-400" : "text-ball-yellow"}`}
                                                      title={
                                                        isSplit
                                                          ? "Locked partner is split!"
                                                          : "Partners together!"
                                                      }
                                                    >
                                                      <Lock className="w-2.5 h-2.5" />
                                                    </span>
                                                  )}
                                                </div>
                                              );
                                            })}
                                          </div>

                                          {/* TEAM B (RIGHT HALF) */}
                                          <div
                                            className={`flex flex-col gap-3 justify-center transition-all duration-300 ${court.winner && court.winner !== "teamB" ? "opacity-35 grayscale-[50%]" : "opacity-100"}`}
                                          >
                                            <button
                                              onClick={() =>
                                                handleSetCourtWinner(
                                                  round.id,
                                                  court.id,
                                                  "teamB",
                                                )
                                              }
                                              className={`py-1 px-1.5 rounded-lg transition-all font-black tracking-wider text-[9px] uppercase cursor-pointer flex items-center justify-center gap-1 ${
                                                court.winner === "teamB"
                                                  ? "bg-[#e2f13c] text-[#3e6b39] font-black ring-1 ring-[#e2f13c]/50 shadow-sm"
                                                  : court.winner === "teamA"
                                                    ? "bg-black/10 text-white/30 hover:bg-black/15"
                                                    : "bg-black/20 hover:bg-black/30 text-white/60 hover:text-white"
                                              }`}
                                              title="Tap to set Team B as Winner"
                                            >
                                              {court.winner === "teamB" && (
                                                <Award
                                                  className="w-3 h-3 text-[#3e6b39]"
                                                  strokeWidth={3}
                                                />
                                              )}
                                              Team B {teamBLocked && "🔗"}
                                            </button>
                                            {court.teamB.map((pid, idx) => {
                                              const slot: SlotDetails = {
                                                roundId: round.id,
                                                type: "teamB",
                                                courtId: court.id,
                                                slotIndex: idx,
                                              };
                                              const isDragging =
                                                draggingSlot &&
                                                draggingSlot.roundId ===
                                                  round.id &&
                                                draggingSlot.type === "teamB" &&
                                                draggingSlot.courtId ===
                                                  court.id &&
                                                draggingSlot.slotIndex === idx;
                                              const isHovered =
                                                hoveredSlot &&
                                                hoveredSlot.roundId ===
                                                  round.id &&
                                                hoveredSlot.type === "teamB" &&
                                                hoveredSlot.courtId ===
                                                  court.id &&
                                                hoveredSlot.slotIndex === idx;
                                              const isSelectedForSwap =
                                                selectedSwapSlot &&
                                                selectedSwapSlot.roundId ===
                                                  round.id &&
                                                selectedSwapSlot.type ===
                                                  "teamB" &&
                                                selectedSwapSlot.courtId ===
                                                  court.id &&
                                                selectedSwapSlot.slotIndex ===
                                                  idx;

                                              const playerLock =
                                                lockedPairs.find((pair) =>
                                                  pair.includes(pid),
                                                );
                                              const isSplit = playerLock
                                                ? isPairSplitInRound(
                                                    playerLock,
                                                    round,
                                                  )
                                                : false;

                                              return (
                                                <div
                                                  id={`slot-B-${round.id}-${court.id}-${idx}`}
                                                  key={`B-${idx}`}
                                                  draggable="true"
                                                  onDragStart={(e) =>
                                                    handleDragStart(e, slot)
                                                  }
                                                  onDragOver={(e) =>
                                                    handleDragOver(e, slot)
                                                  }
                                                  onDrop={(e) =>
                                                    handleDrop(e, slot)
                                                  }
                                                  onDragEnd={handleDragEnd}
                                                  onClick={() =>
                                                    handleSlotTap(slot)
                                                  }
                                                  className={`relative px-2.5 py-2 rounded-xl text-center cursor-grab active:cursor-grabbing transition text-xs font-bold border-2 flex flex-col justify-center select-none ${
                                                    isDragging
                                                      ? "opacity-40 bg-black/25 border-white/20"
                                                      : isSelectedForSwap
                                                        ? "bg-amber-500 text-slate-950 border-amber-300 shadow-md ring-2 ring-amber-400 scale-102 font-black"
                                                        : isHovered
                                                          ? "bg-ball-yellow text-court-green border-ball-yellow scale-102 ring-2 ring-white/50 shadow-md"
                                                          : "bg-black/35 hover:bg-black/45 border-white/10 hover:border-white/25 text-white"
                                                  }`}
                                                >
                                                  <span className="truncate block pr-1.5">
                                                    {getPlayerName(pid)}
                                                  </span>
                                                  {playerLock && (
                                                    <span
                                                      className={`absolute top-1 right-1 shrink-0 ${isSplit ? "text-amber-400" : "text-ball-yellow"}`}
                                                      title={
                                                        isSplit
                                                          ? "Locked partner is split!"
                                                          : "Partners together!"
                                                      }
                                                    >
                                                      <Lock className="w-2.5 h-2.5" />
                                                    </span>
                                                  )}
                                                </div>
                                              );
                                            })}
                                          </div>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>

                                {/* Sitting Out Bench Area */}
                                <div className="bg-[#f0f4f0]/40 border border-[#3e6b39]/10 rounded-2xl p-4">
                                  <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-widest mb-3 flex items-center gap-1.5">
                                    <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                                    Bench / Sitting Out (
                                    {round.sittingOut.length})
                                  </h4>

                                  {round.sittingOut.length === 0 ? (
                                    <p className="text-slate-400 text-xs italic">
                                      Everyone is currently playing on court!
                                    </p>
                                  ) : (
                                    <div className="flex flex-wrap gap-2">
                                      {round.sittingOut.map((pid, idx) => {
                                        const slot: SlotDetails = {
                                          roundId: round.id,
                                          type: "sittingOut",
                                          slotIndex: idx,
                                        };
                                        const isDragging =
                                          draggingSlot &&
                                          draggingSlot.roundId === round.id &&
                                          draggingSlot.type === "sittingOut" &&
                                          draggingSlot.slotIndex === idx;
                                        const isHovered =
                                          hoveredSlot &&
                                          hoveredSlot.roundId === round.id &&
                                          hoveredSlot.type === "sittingOut" &&
                                          hoveredSlot.slotIndex === idx;
                                        const isSelectedForSwap =
                                          selectedSwapSlot &&
                                          selectedSwapSlot.roundId ===
                                            round.id &&
                                          selectedSwapSlot.type ===
                                            "sittingOut" &&
                                          selectedSwapSlot.slotIndex === idx;

                                        const playerLock = lockedPairs.find(
                                          (pair) => pair.includes(pid),
                                        );
                                        const isSplit = playerLock
                                          ? isPairSplitInRound(
                                              playerLock,
                                              round,
                                            )
                                          : false;

                                        return (
                                          <div
                                            id={`bench-slot-${round.id}-${idx}`}
                                            key={`bench-${idx}`}
                                            draggable="true"
                                            onDragStart={(e) =>
                                              handleDragStart(e, slot)
                                            }
                                            onDragOver={(e) =>
                                              handleDragOver(e, slot)
                                            }
                                            onDrop={(e) => handleDrop(e, slot)}
                                            onDragEnd={handleDragEnd}
                                            onClick={() => handleSlotTap(slot)}
                                            className={`relative px-3 py-2 rounded-xl text-xs font-bold border cursor-grab active:cursor-grabbing transition select-none flex items-center gap-1.5 ${
                                              isDragging
                                                ? "opacity-40 bg-slate-100 border-slate-200 text-slate-300"
                                                : isSelectedForSwap
                                                  ? "bg-amber-500 text-slate-950 border-amber-400 shadow-md ring-2 ring-amber-400 scale-102"
                                                  : isHovered
                                                    ? "bg-ball-yellow text-court-green border-ball-yellow scale-102 ring-2 ring-slate-200 shadow-md"
                                                    : "bg-white hover:bg-[#f0f4f0]/80 border-slate-200 text-slate-800 shadow-sm"
                                            }`}
                                          >
                                            {/* <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-ping absolute -top-0.5 -left-0.5 pointer-events-none opacity-0" />
                                            <span className="w-1.5 h-1.5 bg-red-500 rounded-full" /> */}
                                            <span>{getPlayerName(pid)}</span>
                                            {playerLock && (
                                              <span
                                                className={`${isSplit ? "text-amber-500" : "text-court-green"}`}
                                              >
                                                <Lock className="w-3 h-3" />
                                              </span>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </motion.div>
                    );
                  })}
                </div>
              )}

              {/* ACTION: GENERATE MORE ROUNDS */}
              {rounds.length > 0 && (
                <div className="flex justify-center pt-2">
                  <button
                    id="btn-generate-more"
                    onClick={() =>
                      generateMoreRounds(
                        getRoundsCountBasedOnPlayers(players.length),
                      )
                    }
                    className="inline-flex items-center gap-2 px-6 py-3.5 bg-[#e2f13c] hover:bg-[#d6e534] active:scale-97 text-[#3e6b39] border-2 border-[#3e6b39] text-xs font-black uppercase tracking-wider italic shadow-md transition rounded-xl cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-[#3e6b39]" strokeWidth={3} />
                    Generate another set of rounds (
                    {getRoundsCountBasedOnPlayers(players.length)} Round
                    {getRoundsCountBasedOnPlayers(players.length) > 1
                      ? "s"
                      : ""}
                    )
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ==========================================
          CONFIRM BOARD RESET DIALOG MODAL
          ========================================== */}
      <AnimatePresence>
        {showConfirmReset && (
          <motion.div
            id="reset-modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm"
          >
            <motion.div
              id="reset-modal-card"
              initial={{ scale: 0.95, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-slate-100"
            >
              <div className="flex items-center gap-3 text-red-600 mb-4">
                <div className="bg-red-50 p-2.5 rounded-2xl border border-red-100 shrink-0">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-black text-slate-900 tracking-tight">
                  Clear Session?
                </h3>
              </div>

              <p className="text-slate-500 text-sm leading-relaxed mb-6">
                Are you absolutely sure? This action will permanently remove all
                players, partnerships, history stats, and generated matchup
                rounds.
              </p>

              <div className="flex gap-3 justify-end">
                <button
                  id="btn-cancel-reset"
                  onClick={() => setShowConfirmReset(false)}
                  className="px-4 py-3 bg-slate-100 hover:bg-slate-200 rounded-xl text-sm font-semibold text-slate-700 transition"
                >
                  Cancel
                </button>
                <button
                  id="btn-confirm-reset"
                  onClick={handleResetAll}
                  className="px-5 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl text-sm font-bold shadow-md transition"
                >
                  Yes, Clear Everything
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ==========================================
          FOOTER INFO / RECENT LOGS
          ========================================== */}
      <footer
        id="app-credit-footer"
        className="mt-16 pt-8 border-t border-slate-200 text-center text-xs text-slate-400"
      >
        <p className="font-medium">
          Pickleball Queue Generator &bull; Clyde Joseph &bull; 2026
        </p>
        <p className="mt-1 text-[10px]">
          State is persistently saved locally in your browser. Fully functional
          offline. No sign-up required.
        </p>
      </footer>
    </div>
  );
}
