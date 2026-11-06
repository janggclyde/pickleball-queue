"use client";

import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
} from "react";
import {
  Plus,
  Minus,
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
  baselinePlayed?: number;
}

type LockedPair = [string, string];

interface CourtMatchup {
  id: number;
  teamA: [string, string]; // [player1Id, player2Id]
  teamB: [string, string]; // [player1Id, player2Id]
  winner?: "teamA" | "teamB";
  startedInRound?: number;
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
  const [courtCount, setCourtCount] = useState<number>(1);
  const [playerInput, setPlayerInput] = useState("");
  const [selectedForLock, setSelectedForLock] = useState<string[]>([]);

  // Discrimination Mode State
  const [discriminationMode, setDiscriminationMode] = useState(false);
  const [discriminatedIds, setDiscriminatedIds] = useState<string[]>([]);
  const [allowDiscriminationMixups, setAllowDiscriminationMixups] =
    useState(true);
  const [isSelectingDiscriminated, setIsSelectingDiscriminated] =
    useState(false);

  // Interactive UI States
  const [mounted, setMounted] = useState(false);
  const [showConfirmReset, setShowConfirmReset] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [activeMobileTab, setActiveMobileTab] = useState<
    "courts" | "players" | "stats"
  >("players");
  const [isPastMatchesOpen, setIsPastMatchesOpen] = useState(false);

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

  // Scroll ref for Past Matches container
  const pastMatchesScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pastMatchesScrollRef.current || !isPastMatchesOpen) return;
    const el = pastMatchesScrollRef.current;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [rounds.length, isPastMatchesOpen]);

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
        const storedCourtCount = localStorage.getItem("pb_court_count");
        const storedDiscriminationMode = localStorage.getItem(
          "pb_discrimination_mode",
        );
        const storedDiscriminatedIds = localStorage.getItem(
          "pb_discriminated_ids",
        );
        const storedDiscriminationMixups = localStorage.getItem(
          "pb_discrimination_mixups",
        );

        if (storedPlayers) {
          const parsedPlayers: Player[] = JSON.parse(storedPlayers);
          setPlayers(parsedPlayers);
          if (parsedPlayers.length >= 4) {
            setActiveMobileTab("courts");
          }
        }
        if (storedLocks) setLockedPairs(JSON.parse(storedLocks));
        if (storedRounds) {
          const parsedRounds: Round[] = JSON.parse(storedRounds);
          setRounds(parsedRounds);
          if (!storedCourtCount && parsedRounds.length > 0) {
            const lastRoundCourts =
              parsedRounds[parsedRounds.length - 1].courts.length;
            if (lastRoundCourts > 1) setCourtCount(lastRoundCourts);
          }
        }
        if (storedCourtCount) {
          const parsedCount = JSON.parse(storedCourtCount);
          if (typeof parsedCount === "number" && parsedCount >= 1) {
            setCourtCount(parsedCount);
          }
        }
        if (storedDiscriminationMode) {
          setDiscriminationMode(JSON.parse(storedDiscriminationMode));
        }
        if (storedDiscriminatedIds) {
          setDiscriminatedIds(JSON.parse(storedDiscriminatedIds));
        }
        if (storedDiscriminationMixups !== null) {
          setAllowDiscriminationMixups(JSON.parse(storedDiscriminationMixups));
        }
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
      localStorage.setItem("pb_court_count", JSON.stringify(courtCount));
      localStorage.setItem(
        "pb_discrimination_mode",
        JSON.stringify(discriminationMode),
      );
      localStorage.setItem(
        "pb_discriminated_ids",
        JSON.stringify(discriminatedIds),
      );
      localStorage.setItem(
        "pb_discrimination_mixups",
        JSON.stringify(allowDiscriminationMixups),
      );
    } catch (err) {
      console.error("Error saving localStorage data:", err);
      setTimeout(() => {
        showToastNotification(
          "Storage limit reached! Cannot save changes.",
          "error",
        );
      }, 0);
    }
  }, [
    players,
    lockedPairs,
    rounds,
    courtCount,
    discriminationMode,
    discriminatedIds,
    allowDiscriminationMixups,
    mounted,
  ]);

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

    // Compute baseline virtual play count for late arrivals so they enter fairly
    // at the current rotation pace without hogging consecutive catch-up games
    let lateArrivalBaseline = 0;
    if (rounds.length > 0 && players.length > 0) {
      const actualPlayedCounts = new Map<string, number>();
      players.forEach((p) => actualPlayedCounts.set(p.id, 0));
      rounds.forEach((round) => {
        round.courts.forEach((court) => {
          court.teamA.forEach((pid) => {
            if (actualPlayedCounts.has(pid)) {
              actualPlayedCounts.set(
                pid,
                (actualPlayedCounts.get(pid) || 0) + 1,
              );
            }
          });
          court.teamB.forEach((pid) => {
            if (actualPlayedCounts.has(pid)) {
              actualPlayedCounts.set(
                pid,
                (actualPlayedCounts.get(pid) || 0) + 1,
              );
            }
          });
        });
      });
      const effectiveCounts = players.map(
        (p) => (p.baselinePlayed ?? 0) + (actualPlayedCounts.get(p.id) || 0),
      );
      lateArrivalBaseline = Math.min(...effectiveCounts);
    }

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
          baselinePlayed: lateArrivalBaseline,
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
        setActiveMobileTab("courts");
        showToastNotification(
          `Welcome! Auto-generated initial 1 round of matchups.`,
          "info",
        );
      } else if (rounds.length > 0) {
        // Place late-arriving players onto the current round's bench immediately
        const newIds = validNewPlayers.map((p) => p.id);
        setRounds((prev) => {
          if (prev.length === 0) return prev;
          const updated = [...prev];
          const lastIdx = updated.length - 1;
          updated[lastIdx] = {
            ...updated[lastIdx],
            sittingOut: [...updated[lastIdx].sittingOut, ...newIds],
          };
          return updated;
        });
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

    const remainingPlayersCount = players.length - 1;
    const maxPossibleCourts = Math.max(
      1,
      Math.floor(remainingPlayersCount / 4),
    );
    if (courtCount > maxPossibleCourts) {
      setCourtCount(maxPossibleCourts);
    }

    // Remove from players list (and reset late-arrival baselines if rounds will be cleared)
    setPlayers((prev) =>
      prev
        .filter((p) => p.id !== id)
        .map((p) => (rounds.length > 0 ? { ...p, baselinePlayed: 0 } : p)),
    );

    // Remove from locked pairs
    setLockedPairs((prev) => prev.filter((pair) => !pair.includes(id)));

    // Remove from selected lock candidates
    setSelectedForLock((prev) => prev.filter((sid) => sid !== id));

    // Remove from discrimination mode selection
    setDiscriminatedIds((prev) => prev.filter((did) => did !== id));

    // Clear and rebuild rounds without this player to avoid orphan references
    // Or we can filter them out. Let's filter from rounds if rounds exist, or clear rounds.
    // It is safer to clear rounds when player count drops below 4 or when a player is removed,
    // or we can dynamically clean rounds. Let's clean the rounds by removing any matches containing them,
    // or benching them, or simply resetting rounds since lineup changes fundamentally alter rotation structure.
    if (remainingPlayersCount < 4) {
      setActiveMobileTab("players");
    }

    if (rounds.length > 0) {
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
    setCourtCount(1);
    setSelectedForLock([]);
    setDiscriminationMode(false);
    setDiscriminatedIds([]);
    setAllowDiscriminationMixups(true);
    setIsSelectingDiscriminated(false);
    setPlayerInput("");
    setSelectedSwapSlot(null);
    setIsPastMatchesOpen(false);
    setActiveMobileTab("players");
    setShowConfirmReset(false);
    showToastNotification(
      "All players, rounds, and locked pairs have been cleared.",
      "info",
    );
  };

  // ==========================================
  // DISCRIMINATION MODE
  // ==========================================
  const isPlayerDiscriminated = useCallback(
    (id: string) => discriminationMode && discriminatedIds.includes(id),
    [discriminationMode, discriminatedIds],
  );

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
  // Track whether the current active round has at least one finished court ready to advance
  const currentActiveRound =
    rounds.length > 0 ? rounds[rounds.length - 1] : null;
  const finishedCourtsInCurrent = useMemo(
    () =>
      currentActiveRound
        ? currentActiveRound.courts.filter((c) => c.winner !== undefined)
        : [],
    [currentActiveRound],
  );
  const ongoingCourtsInCurrent = useMemo(
    () =>
      currentActiveRound
        ? currentActiveRound.courts.filter((c) => c.winner === undefined)
        : [],
    [currentActiveRound],
  );
  // A round blocks advancing only if NO court in the current round has selected a winner yet
  const unfinishedRound = useMemo(
    () =>
      currentActiveRound && finishedCourtsInCurrent.length === 0
        ? currentActiveRound
        : undefined,
    [currentActiveRound, finishedCourtsInCurrent],
  );

  // Determine whether a court is an All-Winners or All-Losers bracket match
  // based on each player's most recent decided match prior to when this court's match started
  const getCourtMatchType = useCallback(
    (
      roundIndex: number,
      court: CourtMatchup,
    ): "winners" | "losers" | "standard" => {
      const effectiveRoundIdx =
        court.startedInRound !== undefined
          ? rounds.findIndex((r) => r.id === court.startedInRound)
          : roundIndex;
      const searchFromIdx =
        effectiveRoundIdx !== -1 ? effectiveRoundIdx : roundIndex;

      if (players.length <= 4 || searchFromIdx <= 0) return "standard";

      const courtPlayerIds = [...court.teamA, ...court.teamB];
      const priorOutcomes = courtPlayerIds.map((pid) => {
        for (let i = searchFromIdx - 1; i >= 0; i--) {
          const prevRound = rounds[i];
          if (!prevRound) continue;
          for (const prevCourt of prevRound.courts) {
            if (!prevCourt.winner) continue;
            if (prevCourt.teamA.includes(pid)) {
              return prevCourt.winner === "teamA" ? "W" : "L";
            }
            if (prevCourt.teamB.includes(pid)) {
              return prevCourt.winner === "teamB" ? "W" : "L";
            }
          }
        }
        return "U";
      });

      if (priorOutcomes.every((o) => o === "W")) return "winners";
      if (priorOutcomes.every((o) => o === "L")) return "losers";
      return "standard";
    },
    [players.length, rounds],
  );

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

    showToastNotification(
      `Winner recorded for Court ${courtId} in Round ${roundId}!`,
      "success",
    );
  };

  // Core multi-court matchmaking builder: selects 4*K players from availablePlayers,
  // splits them into K homogeneous courts (Winners vs Losers / Discrimination Mode pods),
  // and forms balanced 2v2 teams on each court.
  const buildCourtsFromPool = (
    availablePlayers: Player[],
    courtsToFillIds: number[],
    historyRounds: Round[],
    allPlayers: Player[],
    roundIdForStarted: number,
    activeDiscriminationMode: boolean,
    activeDiscriminatedIds: string[],
    activeAllowMixups: boolean,
  ): {
    generatedCourts: CourtMatchup[];
    remainingSittingOutIds: string[];
  } => {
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
    const getPairKey = (idA: string, idB: string) =>
      idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`;

    // 1. Calculate running stats, recent W/L status, fatigue streaks, and partner history
    const playerStatsMap = new Map<
      string,
      {
        actualPlayed: number;
        effectivePlayed: number;
        satOut: number;
        lastOutcome: "W" | "L" | "U";
        lastPartnerId: string | null;
        consecutivePlayed: number;
        consecutiveSatOut: number;
        waitScore: number;
      }
    >();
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
        const [a0, a1] = court.teamA;
        const [b0, b1] = court.teamB;

        const pairKeyA = getPairKey(a0, a1);
        const pairKeyB = getPairKey(b0, b1);
        partnerCounts.set(pairKeyA, (partnerCounts.get(pairKeyA) || 0) + 1);
        partnerCounts.set(pairKeyB, (partnerCounts.get(pairKeyB) || 0) + 1);

        [
          [a0, b0],
          [a0, b1],
          [a1, b0],
          [a1, b1],
        ].forEach(([pX, pY]) => {
          const oppKey = getPairKey(pX, pY);
          opponentCounts.set(oppKey, (opponentCounts.get(oppKey) || 0) + 1);
        });

        court.teamA.forEach((id) => {
          const stats = playerStatsMap.get(id);
          if (stats) {
            stats.actualPlayed++;
            stats.lastPartnerId = id === a0 ? a1 : a0;
            if (court.winner === "teamA") stats.lastOutcome = "W";
            else if (court.winner === "teamB") stats.lastOutcome = "L";
          }
        });

        court.teamB.forEach((id) => {
          const stats = playerStatsMap.get(id);
          if (stats) {
            stats.actualPlayed++;
            stats.lastPartnerId = id === b0 ? b1 : b0;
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

    // Compute effective play counts and backwards consecutive play / rest streaks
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

    // 2. Prepare entities from availablePlayers (locked pairs are size-2 units, solo players are size-1 units)
    const activeLockedPairs = lockedPairs.filter(
      ([idA, idB]) =>
        availablePlayers.some((p) => p.id === idA) &&
        availablePlayers.some((p) => p.id === idB),
    );
    const lockedIds = new Set(activeLockedPairs.flat());

    type EntityUnit = {
      id: string;
      players: Player[];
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

    // Sort entities by play priority so subset enumeration visits high-priority combinations first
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

    // 3. Select activeSpots (4 * numCourts) players from availablePlayers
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

    // Streak cap based on available pool size vs active spots:
    // For 1 court (4 spots): P >= 9 -> 1, P >= 6 -> 2, P === 5 -> 4, P <= 4 -> Infinity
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
      if (wCount === 4 || lCount === 4) return 60; // Pure All-Winners or All-Losers court
      if (uCount === 4) return 55; // 4 unplayed players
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
      return 10; // 2 Winners + 2 Losers mixed court
    };

    const getMultiCourtPoolScore = (
      wCount: number,
      lCount: number,
      uCount: number,
    ) => {
      if (numCourts === 1) {
        return getSingleCourtPoolScore(wCount, lCount, uCount);
      }
      // Greedily pack homogeneous 4-player courts from W, L, U and sum their scores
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

    // Discrimination Mode pod grouping parameters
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
    let chosenCourtPlayers: Player[] = [];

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
            // For multiple courts, multiples of 4 form pure pod courts (0 violations).
            // Remainder on the mixed court is penalized unless all available members of a pod are already included.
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

    // 4. Split the chosen entities into `numCourts` individual 4-player court groups
    // while keeping locked pairs together, separating Discrimination Mode pods,
    // and grouping Winners onto one court and Losers onto another court.
    const scoreFourPlayerGroup = (groupPlayers: Player[]) => {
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
    ): Player[][] => {
      if (courtsNeeded <= 1) {
        return [poolEntities.flatMap((e) => e.players)];
      }

      // Enumerate all ways to form the next 4-player court that includes poolEntities[0]
      // (fixing poolEntities[0] avoids evaluating symmetric court permutations)
      const firstEnt = poolEntities[0];
      const restEntities = poolEntities.slice(1);
      const candidateFirstCourts: Array<{
        pickedIndices: number[];
        courtPlayers: Player[];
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
        // Fallback slice into chunks of 4 players
        const flat = poolEntities.flatMap((e) => e.players);
        const chunks: Player[][] = [];
        for (let i = 0; i < courtsNeeded; i++) {
          chunks.push(flat.slice(i * 4, (i + 1) * 4));
        }
        return chunks;
      }

      if (courtsNeeded === 2) {
        // Evaluate exact 2-court split (at most 35 candidates)
        let bestSplit: Player[][] = [];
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

      // For 3+ courts, pick the best next 4-player court and recurse on the remaining entities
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

    const courtGroups = splitEntitiesIntoCourts(
      chosenSubsetEntities,
      numCourts,
    );

    // Order the court groups so Winners courts (or Tagged pods) appear on lower court numbers first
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

    // 5. Form balanced 2v2 teams within each 4-player court while rotating unlocked partners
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
          // 1) Never split locked pairs that are on the court
          let lockedViolations = 0;
          activeLockedPairs.forEach(([idA, idB]) => {
            if (courtIdSet.has(idA) && courtIdSet.has(idB)) {
              const togetherOnT1 = t1.includes(idA) && t1.includes(idB);
              const togetherOnT2 = t2.includes(idA) && t2.includes(idB);
              if (!togetherOnT1 && !togetherOnT2) lockedViolations++;
            }
          });

          // 2) On mixed Discrimination Mode courts (e.g. 2 tagged + 2 untagged), split evenly across both teams (1+1 vs 1+1)
          const taggedT1 =
            (activeDiscriminatedSet.has(t1[0]) ? 1 : 0) +
            (activeDiscriminatedSet.has(t1[1]) ? 1 : 0);
          const taggedT2 =
            (activeDiscriminatedSet.has(t2[0]) ? 1 : 0) +
            (activeDiscriminatedSet.has(t2[1]) ? 1 : 0);
          const taggedBalanceDiff = isDiscriminationActive
            ? Math.abs(taggedT1 - taggedT2)
            : 0;

          // 3) On mixed W/L courts (e.g. 2W + 2L), balance into 1W + 1L vs 1W + 1L
          const weightT1 = getOutcomeWeight(t1[0]) + getOutcomeWeight(t1[1]);
          const weightT2 = getOutcomeWeight(t2[0]) + getOutcomeWeight(t2[1]);
          const balanceDiff = Math.abs(weightT1 - weightT2);

          // 4) For unlocked teammates, rotate partners (avoid immediate & frequent repeat partnerships)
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

          // 5) Secondary variety: minimize repeat opponent pairings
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

        const teamA: [string, string] = best.flipA
          ? [rawTeamA[0], rawTeamA[1]]
          : [rawTeamA[1], rawTeamA[0]];
        const teamB: [string, string] = best.flipB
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
  };

  const generateMoreRounds = (
    countToGenerate = 1,
    overridePlayers = players,
    overrideRounds = rounds,
    overrideDiscriminationMode = discriminationMode,
    overrideDiscriminatedIds = discriminatedIds,
    overrideAllowMixups = allowDiscriminationMixups,
    overrideCourtCount = courtCount,
  ) => {
    if (overridePlayers.length < 4) {
      showToastNotification(
        "Need at least 4 players to generate rounds.",
        "error",
      );
      return;
    }

    // Require selecting the winner on at least one active court before generating the next round
    if (overrideRounds.length > 0) {
      const lastRound = overrideRounds[overrideRounds.length - 1];
      const anyCourtFinished = lastRound.courts.some(
        (c) => c.winner !== undefined,
      );
      if (!anyCourtFinished) {
        setCollapsedRounds((prev) => ({
          ...prev,
          [lastRound.id]: false,
        }));
        showToastNotification(
          lastRound.courts.length > 1
            ? `Please select a winner on at least one court in Round ${lastRound.id} before generating the next match.`
            : `Please select a winner for Round ${lastRound.id} before generating the next round.`,
          "info",
        );
        return;
      }
    }

    let tempRounds = [...overrideRounds];
    const effectiveCourtCount = Math.max(
      1,
      Math.min(overrideCourtCount, Math.floor(overridePlayers.length / 4)),
    );

    for (let r = 0; r < countToGenerate; r++) {
      const nextRoundId = tempRounds.length + 1;

      if (tempRounds.length === 0) {
        // Initial round generation: fill all configured courts (1..effectiveCourtCount)
        const courtIds = Array.from(
          { length: effectiveCourtCount },
          (_, i) => i + 1,
        );
        const { generatedCourts, remainingSittingOutIds } = buildCourtsFromPool(
          overridePlayers,
          courtIds,
          [],
          overridePlayers,
          nextRoundId,
          overrideDiscriminationMode,
          overrideDiscriminatedIds,
          overrideAllowMixups,
        );

        tempRounds.push({
          id: nextRoundId,
          courts: generatedCourts,
          sittingOut: remainingSittingOutIds,
        });
      } else {
        // Advancing from an existing round:
        // Courts with a winner selected are archived into the completed round,
        // while unfinished courts continue playing in the new round!
        const prevRound = tempRounds[tempRounds.length - 1];
        const finishedCourts = prevRound.courts.filter(
          (c) => c.winner !== undefined,
        );
        const ongoingCourts = prevRound.courts.filter(
          (c) => c.winner === undefined,
        );

        // Archive only the finished court(s) in the previous round so ongoing courts aren't double-counted
        const archivedPrevRound: Round = {
          ...prevRound,
          courts: finishedCourts,
        };
        tempRounds[tempRounds.length - 1] = archivedPrevRound;

        // Players on ongoing courts stay on their courts; everyone else is available for the new match(es)
        const busyPlayerIds = new Set(
          ongoingCourts.flatMap((c) => [...c.teamA, ...c.teamB]),
        );
        const availablePlayers = overridePlayers.filter(
          (p) => !busyPlayerIds.has(p.id),
        );

        // Determine which court IDs need new matchups
        const ongoingCourtIdSet = new Set(ongoingCourts.map((c) => c.id));
        const allTargetCourtIds = Array.from(
          { length: Math.max(effectiveCourtCount, ongoingCourts.length) },
          (_, i) => i + 1,
        );
        const courtsToFillIds = allTargetCourtIds.filter(
          (id) => !ongoingCourtIdSet.has(id),
        );

        const { generatedCourts, remainingSittingOutIds } = buildCourtsFromPool(
          availablePlayers,
          courtsToFillIds,
          tempRounds,
          overridePlayers,
          nextRoundId,
          overrideDiscriminationMode,
          overrideDiscriminatedIds,
          overrideAllowMixups,
        );

        const combinedCourts = [...ongoingCourts, ...generatedCourts].sort(
          (a, b) => a.id - b.id,
        );

        tempRounds.push({
          id: nextRoundId,
          courts: combinedCourts,
          sittingOut: remainingSittingOutIds,
        });
      }
    }

    setRounds(tempRounds);
  };

  // Add another court immediately (pulls 4 players from the current bench if a round is active)
  const handleAddCourt = () => {
    const nextCourtCount = courtCount + 1;
    const requiredPlayers = nextCourtCount * 4;

    if (players.length < requiredPlayers) {
      showToastNotification(
        `Need at least ${requiredPlayers} players to open Court ${nextCourtCount} (4 players per court).`,
        "info",
      );
      return;
    }

    setCourtCount(nextCourtCount);

    if (rounds.length > 0) {
      const lastIdx = rounds.length - 1;
      const currentRound = rounds[lastIdx];

      if (currentRound.sittingOut.length >= 4) {
        const benchPlayers = currentRound.sittingOut
          .map((id) => players.find((p) => p.id === id))
          .filter((p): p is Player => Boolean(p));

        if (benchPlayers.length >= 4) {
          const usedIds = new Set(currentRound.courts.map((c) => c.id));
          let newCourtId = 1;
          while (usedIds.has(newCourtId)) newCourtId++;

          const { generatedCourts, remainingSittingOutIds } =
            buildCourtsFromPool(
              benchPlayers,
              [newCourtId],
              rounds.slice(0, -1),
              players,
              currentRound.id,
              discriminationMode,
              discriminatedIds,
              allowDiscriminationMixups,
            );

          if (generatedCourts.length > 0) {
            const updatedRound: Round = {
              ...currentRound,
              courts: [...currentRound.courts, ...generatedCourts].sort(
                (a, b) => a.id - b.id,
              ),
              sittingOut: remainingSittingOutIds,
            };
            const updatedRounds = [...rounds];
            updatedRounds[lastIdx] = updatedRound;
            setRounds(updatedRounds);
            showToastNotification(
              `Added Court ${newCourtId}! 4 players pulled from the bench.`,
              "success",
            );
            return;
          }
        }
      }
    }

    showToastNotification(`Added Court ${nextCourtCount}!`, "success");
  };

  // Remove a court and return its 4 players to the current bench
  const handleRemoveCourt = (targetCourtId?: number) => {
    if (
      courtCount <= 1 &&
      (!currentActiveRound || currentActiveRound.courts.length <= 1)
    ) {
      return;
    }

    const nextCourtCount = Math.max(1, courtCount - 1);
    setCourtCount(nextCourtCount);
    setSelectedSwapSlot(null);

    if (rounds.length > 0) {
      const lastIdx = rounds.length - 1;
      const currentRound = rounds[lastIdx];

      if (currentRound.courts.length > 1) {
        // Choose which court to remove: explicit targetCourtId, or highest-numbered unfinished court, or last court
        let courtToRemove =
          targetCourtId !== undefined
            ? currentRound.courts.find((c) => c.id === targetCourtId)
            : undefined;

        if (!courtToRemove) {
          const unfinished = [...currentRound.courts]
            .reverse()
            .find((c) => c.winner === undefined);
          courtToRemove =
            unfinished || currentRound.courts[currentRound.courts.length - 1];
        }

        const returnedPlayers = [
          ...courtToRemove.teamA,
          ...courtToRemove.teamB,
        ];
        const remainingCourts = currentRound.courts
          .filter((c) => c.id !== courtToRemove!.id)
          .map((c, idx) => ({
            ...c,
            id: idx + 1,
          }));

        const updatedRound: Round = {
          ...currentRound,
          courts: remainingCourts,
          sittingOut: [...currentRound.sittingOut, ...returnedPlayers],
        };

        const updatedRounds = [...rounds];
        updatedRounds[lastIdx] = updatedRound;
        setRounds(updatedRounds);
        showToastNotification(
          `Removed Court ${courtToRemove.id}. Players returned to the bench.`,
          "info",
        );
        return;
      }
    }

    showToastNotification(`Court count set to ${nextCourtCount}.`, "info");
  };

  // Refresh any newly generated unfinished courts in the current round when Discrimination Mode settings change
  const refreshCurrentRoundForDiscrimination = (
    nextMode: boolean,
    nextIds: string[],
    nextAllowMixups: boolean,
  ) => {
    if (players.length < 4 || rounds.length === 0) return;

    const lastIdx = rounds.length - 1;
    const currentRound = rounds[lastIdx];

    // Refresh courts that started in this round and don't have a winner yet
    const refreshableCourts = currentRound.courts.filter(
      (c) =>
        c.winner === undefined &&
        (c.startedInRound ?? currentRound.id) === currentRound.id,
    );
    if (refreshableCourts.length === 0) return;

    const keptCourts = currentRound.courts.filter(
      (c) =>
        !(
          c.winner === undefined &&
          (c.startedInRound ?? currentRound.id) === currentRound.id
        ),
    );
    const busyIds = new Set(
      keptCourts.flatMap((c) => [...c.teamA, ...c.teamB]),
    );
    const availablePlayers = players.filter((p) => !busyIds.has(p.id));
    const courtsToFillIds = refreshableCourts.map((c) => c.id);

    const { generatedCourts, remainingSittingOutIds } = buildCourtsFromPool(
      availablePlayers,
      courtsToFillIds,
      rounds.slice(0, -1),
      players,
      currentRound.id,
      nextMode,
      nextIds,
      nextAllowMixups,
    );

    const updatedRound: Round = {
      ...currentRound,
      courts: [...keptCourts, ...generatedCourts].sort((a, b) => a.id - b.id),
      sittingOut: remainingSittingOutIds,
    };

    const updatedRounds = [...rounds];
    updatedRounds[lastIdx] = updatedRound;
    setRounds(updatedRounds);
  };

  const handleToggleDiscriminationMode = () => {
    const next = !discriminationMode;
    setDiscriminationMode(next);

    if (next) {
      // If turning on and no players are selected yet, enter player-selection mode automatically
      if (discriminatedIds.length === 0) {
        setIsSelectingDiscriminated(true);
        setSelectedForLock([]);
        showToastNotification(
          "Discrimination Mode ON! Tap players in the roster to add them.",
          "info",
        );
      } else {
        showToastNotification(
          `Discrimination Mode ON (${discriminatedIds.length} selected).`,
          "success",
        );
      }
    } else {
      setIsSelectingDiscriminated(false);
      showToastNotification(
        "Discrimination Mode OFF. Selection saved for later.",
        "info",
      );
    }

    refreshCurrentRoundForDiscrimination(
      next,
      discriminatedIds,
      allowDiscriminationMixups,
    );
  };

  const handleToggleDiscriminatedPlayer = (id: string) => {
    const exists = discriminatedIds.includes(id);
    const next = exists
      ? discriminatedIds.filter((did) => did !== id)
      : [...discriminatedIds, id];
    setDiscriminatedIds(next);

    if (discriminationMode) {
      refreshCurrentRoundForDiscrimination(
        discriminationMode,
        next,
        allowDiscriminationMixups,
      );
    }
  };

  const handleToggleDiscriminationMixups = () => {
    const next = !allowDiscriminationMixups;
    setAllowDiscriminationMixups(next);

    showToastNotification(
      next
        ? "Allow Mix-ups ON: Equalizes games played first, mixing 1 player when needed."
        : "Allow Mix-ups OFF: Strict group separation prioritized.",
      "info",
    );

    if (discriminationMode) {
      refreshCurrentRoundForDiscrimination(
        discriminationMode,
        discriminatedIds,
        next,
      );
    }
  };

  const handleClearDiscriminated = () => {
    setDiscriminatedIds([]);
    if (discriminationMode) {
      refreshCurrentRoundForDiscrimination(
        discriminationMode,
        [],
        allowDiscriminationMixups,
      );
    }
  };

  // Delete a specific round
  const handleDeleteRound = (roundId: number) => {
    const filtered = rounds
      .filter((r) => r.id !== roundId)
      .map((r, index) => ({
        ...r,
        id: index + 1,
      }));

    setRounds(filtered);

    // Keep late-arrival baselines consistent if rounds are deleted or cleared
    if (filtered.length === 0) {
      setPlayers((prev) =>
        prev.map((p) => (p.baselinePlayed ? { ...p, baselinePlayed: 0 } : p)),
      );
    } else {
      const remainingPlayed = new Map<string, number>();
      players.forEach((p) => remainingPlayed.set(p.id, 0));
      filtered.forEach((rd) => {
        rd.courts.forEach((c) => {
          c.teamA.forEach((pid) => {
            if (remainingPlayed.has(pid)) {
              remainingPlayed.set(pid, (remainingPlayed.get(pid) || 0) + 1);
            }
          });
          c.teamB.forEach((pid) => {
            if (remainingPlayed.has(pid)) {
              remainingPlayed.set(pid, (remainingPlayed.get(pid) || 0) + 1);
            }
          });
        });
      });

      const activeEffectiveCounts = players
        .filter((p) => (remainingPlayed.get(p.id) || 0) > 0)
        .map((p) => (p.baselinePlayed ?? 0) + (remainingPlayed.get(p.id) || 0));

      const minActiveEffective =
        activeEffectiveCounts.length > 0
          ? Math.min(...activeEffectiveCounts)
          : 0;

      setPlayers((prev) =>
        prev.map((p) => {
          const playedInRemaining = remainingPlayed.get(p.id) || 0;
          if (
            playedInRemaining === 0 &&
            (p.baselinePlayed ?? 0) > minActiveEffective
          ) {
            return { ...p, baselinePlayed: minActiveEffective };
          }
          return p;
        }),
      );
    }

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
      className="font-sans max-w-7xl mx-auto px-3.5 pt-3 pb-24 sm:px-6 sm:pt-6 lg:px-8 lg:py-8"
    >
      {/* ==========================================
          HEADER / BRANDING HERO (COMPACT APP BAR ON MOBILE)
          ========================================== */}
      <header
        id="pb-hero-header"
        className="relative bg-[#3e6b39] text-white rounded-2xl sm:rounded-3xl px-3.5 py-3 sm:p-6 lg:p-8 mb-4 sm:mb-8 overflow-hidden shadow-lg sm:shadow-xl border border-[#2f552b]"
      >
        <div className="absolute top-0 right-0 w-64 h-64 bg-[#e2f13c]/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
        <div className="absolute bottom-0 left-0 w-48 h-48 bg-black/10 rounded-full blur-2xl pointer-events-none -ml-10 -mb-10" />

        <div className="relative flex flex-row items-center justify-between gap-3 sm:gap-6">
          <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
            <div className="w-9 h-9 sm:w-12 sm:h-12 bg-[#e2f13c] rounded-full flex items-center justify-center shadow-inner shrink-0 relative scale-102 hover:rotate-45 transition-transform duration-500">
              <div className="absolute w-1 h-1 bg-black/25 rounded-full left-2 top-2 sm:left-2.5 sm:top-2.5" />
              <div className="absolute w-1 h-1 bg-black/25 rounded-full right-2 bottom-2 sm:right-2.5 sm:bottom-2.5" />
              <div className="absolute w-1 h-1 bg-black/25 rounded-full left-2 bottom-2 sm:left-2.5 sm:bottom-2.5" />
              <div className="absolute w-1 h-1 bg-black/25 rounded-full right-2 top-2 sm:right-2.5 sm:top-2.5" />
              <div className="hidden sm:block absolute w-1 h-1 bg-black/20 rounded-full left-5 top-5" />
            </div>
            <div className="min-w-0">
              <div className="hidden sm:inline-flex items-center gap-2 bg-black/20 px-3 py-1 rounded-full text-xs font-semibold text-[#e2f13c] border border-white/10 mb-2">
                {/* <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse" /> */}
                BETA
              </div>
              <div className="flex items-center gap-1.5">
                <h1 className="font-sans text-base sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-white truncate">
                  Pickleball Queue
                  <span className="hidden sm:inline"> Generator</span>
                </h1>
                <span className="sm:hidden bg-black/20 px-1.5 py-0.5 rounded-md text-[9px] font-bold text-[#e2f13c] border border-white/10 shrink-0">
                  BETA
                </span>
              </div>
              <p className="text-[#e2f13c] text-[10px] sm:text-xs font-bold uppercase tracking-widest mt-0.5 sm:mt-1 truncate">
                Fair Rotations &amp; Court Lineups
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <button
              id="btn-toggle-help"
              onClick={() => setShowHelp(!showHelp)}
              className="inline-flex items-center gap-1.5 sm:gap-2 bg-white/10 hover:bg-white/20 transition px-2.5 py-2 sm:px-4 sm:py-2.5 rounded-xl text-[11px] sm:text-xs font-semibold uppercase tracking-wider border border-white/20 text-white shadow-sm cursor-pointer"
              title={showHelp ? "Hide Guide" : "How it works"}
            >
              <HelpCircle className="w-4 h-4 text-[#e2f13c] shrink-0" />
              <span className="hidden xs:inline sm:inline">
                {showHelp ? "Hide" : "Guide"}
              </span>
            </button>

            {players.length > 0 && (
              <button
                id="btn-trigger-reset-confirm"
                onClick={() => setShowConfirmReset(true)}
                className="inline-flex items-center gap-1.5 sm:gap-2 bg-white/15 hover:bg-red-600 hover:border-red-500 active:scale-98 transition px-2.5 py-2 sm:px-4 sm:py-2.5 rounded-xl text-[11px] sm:text-xs font-semibold uppercase tracking-wider border border-white/20 text-white shadow-sm cursor-pointer"
                title="Reset Board"
              >
                <RefreshCw className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Reset Board</span>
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
                  Smart W/L &amp; Rest Rotations
                </div>
                <p className="leading-relaxed text-xs">
                  Balances total games played, groups recent winners with
                  winners and losers with losers, rotates unlocked partners, and
                  avoids consecutive matches as the roster grows.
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
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-8 items-start">
        {/* ==========================================
            LEFT COLUMN: CONTROLS & PLAYERS
            ========================================== */}
        <div
          className={`lg:col-span-5 space-y-4 sm:space-y-6 lg:space-y-8 ${
            activeMobileTab === "courts" ? "hidden lg:block" : "block"
          }`}
        >
          {/* PLAYER ENTRY CONTAINER */}
          <motion.section
            layout="position"
            transition={{ duration: 0.25, ease: "easeInOut" }}
            id="player-manager-card"
            className={`bg-white rounded-3xl p-4 sm:p-6 card-shadow border border-gray-200 overflow-hidden ${
              activeMobileTab === "players" ? "block" : "hidden lg:block"
            }`}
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
                  placeholder="Enter name/s"
                  value={playerInput}
                  onChange={(e) => setPlayerInput(e.target.value)}
                  className="w-full pl-4 pr-24 py-3.5 bg-slate-50 border-2 border-slate-200 focus:border-[#3e6b39] focus:bg-white rounded-2xl text-base sm:text-sm font-medium outline-none transition text-slate-950 placeholder:text-slate-400 focus:ring-2 focus:ring-[#3e6b39]/20"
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

            {/* DISCRIMINATION MODE PANEL */}
            <div className="relative mt-2 mb-5 pt-4 px-3.5 pb-3.5 rounded-2xl border transition-all duration-200 bg-gradient-to-r from-amber-50/70 via-orange-50/50 to-amber-50/70 border-amber-200/80">
              <span className="absolute -top-2.5 left-3.5 px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-300 shadow-2xs select-none">
                Experimental
              </span>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold text-slate-900 tracking-tight">
                      Discrimination Mode
                    </span>
                    {discriminationMode && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-900 border border-amber-300/80">
                        {
                          discriminatedIds.filter((id) =>
                            players.some((p) => p.id === id),
                          ).length
                        }{" "}
                        selected
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {discriminationMode
                      ? isSelectingDiscriminated
                        ? "Tap players below to toggle their name shade"
                        : "Shaded players are grouped together on court"
                      : "Group selected players into their own matchups"}
                  </p>
                </div>

                <button
                  id="btn-toggle-discrimination-mode"
                  type="button"
                  role="switch"
                  aria-checked={discriminationMode}
                  onClick={handleToggleDiscriminationMode}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    discriminationMode
                      ? "bg-gradient-to-r from-amber-500 to-orange-500"
                      : "bg-slate-200"
                  }`}
                  title="Toggle Discrimination Mode"
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                      discriminationMode ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              <AnimatePresence initial={false}>
                {discriminationMode && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.25, ease: "easeInOut" }}
                    className="overflow-hidden"
                  >
                    <div className="mt-3 pt-2.5 border-t border-amber-200/60 space-y-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <span className="text-[11px] font-bold text-slate-800 block">
                            Allow Mix-ups for Fair Play Counts
                          </span>
                          <span className="text-[10px] text-slate-500 block">
                            {allowDiscriminationMixups
                              ? "Mixes in players when needed to keep games played equal"
                              : "Strict separation — keeps groups apart even with uneven counts"}
                          </span>
                        </div>
                        <button
                          id="btn-toggle-discrimination-mixups"
                          type="button"
                          role="switch"
                          aria-checked={allowDiscriminationMixups}
                          onClick={handleToggleDiscriminationMixups}
                          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                            allowDiscriminationMixups
                              ? "bg-amber-500"
                              : "bg-slate-200"
                          }`}
                          title="Toggle Allow Mix-ups in Discrimination Mode"
                        >
                          <span
                            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                              allowDiscriminationMixups
                                ? "translate-x-4"
                                : "translate-x-0"
                            }`}
                          />
                        </button>
                      </div>

                      {players.length > 0 && (
                        <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                          <button
                            id="btn-toggle-select-discriminated"
                            type="button"
                            onClick={() => {
                              setIsSelectingDiscriminated((prev) => {
                                const next = !prev;
                                if (next) setSelectedForLock([]);
                                return next;
                              });
                            }}
                            className={`text-[11px] font-bold px-3 py-1.5 rounded-xl transition flex items-center gap-1.5 cursor-pointer ${
                              isSelectingDiscriminated
                                ? "bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-sm"
                                : "bg-white hover:bg-amber-50 text-amber-900 border border-amber-300"
                            }`}
                          >
                            {isSelectingDiscriminated
                              ? "Done Selecting Players"
                              : "Select Players"}
                          </button>

                          {discriminatedIds.length > 0 && (
                            <button
                              id="btn-clear-discriminated"
                              type="button"
                              onClick={handleClearDiscriminated}
                              className="text-[11px] font-semibold text-amber-800/80 hover:text-amber-950 px-2 py-1 rounded-lg hover:bg-amber-100/60 transition cursor-pointer"
                            >
                              Clear Selection
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* PLAYER CHIPS PANEL */}
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <span className="text-xs font-bold text-slate-700 tracking-wider uppercase">
                  Roster ({players.length} Players)
                </span>

                {discriminationMode && isSelectingDiscriminated ? (
                  <span className="text-xs text-amber-700 font-bold">
                    Tap chips to shade
                  </span>
                ) : (
                  selectedForLock.length > 0 && (
                    <span className="text-xs text-emerald-600 font-medium">
                      {selectedForLock.length}/2 selected for lock
                    </span>
                  )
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
                <motion.div
                  layout
                  transition={{ duration: 0.25, ease: "easeInOut" }}
                  id="player-chips-list"
                  className="flex flex-wrap gap-2 max-h-64 overflow-y-auto scroll-smooth p-1 bg-slate-50/50 rounded-2xl border border-slate-100"
                >
                  <AnimatePresence initial={false}>
                    {players.map((player) => {
                      const isSelected = selectedForLock.includes(player.id);
                      const isLocked = isPlayerLocked(player.id);
                      const partner = getLockedPartner(player.id);
                      const isDiscriminated = isPlayerDiscriminated(player.id);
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
                          initial={{ scale: 0.92, opacity: 0, y: 6 }}
                          animate={{ scale: 1, opacity: 1, y: 0 }}
                          exit={{ scale: 0.92, opacity: 0, y: -6 }}
                          transition={{ duration: 0.2, ease: "easeOut" }}
                          className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition border cursor-pointer select-none ${
                            isSelected
                              ? "bg-[#e2f13c]/35 border-[#e2f13c] text-[#3e6b39] shadow-sm"
                              : isDiscriminated
                                ? "bg-gradient-to-r from-amber-100/95 via-orange-50/95 to-amber-100/85 border-amber-300 text-amber-950 shadow-sm hover:from-amber-200/80 hover:to-orange-100/80"
                                : isLocked
                                  ? "bg-[#3e6b39]/10 border-[#3e6b39]/20 text-[#3e6b39]"
                                  : "bg-white hover:bg-[#f0f4f0] border-slate-200 text-slate-800"
                          }`}
                          onClick={() => {
                            if (
                              discriminationMode &&
                              isSelectingDiscriminated
                            ) {
                              handleToggleDiscriminatedPlayer(player.id);
                            } else {
                              handleToggleLockSelection(player.id);
                            }
                          }}
                        >
                          {/* Toggle selection indicator */}
                          {discriminationMode && isSelectingDiscriminated ? (
                            <div
                              className={`w-3.5 h-3.5 rounded-md border flex items-center justify-center shrink-0 transition ${
                                isDiscriminated
                                  ? "bg-gradient-to-br from-amber-500 to-orange-500 border-amber-600 text-white"
                                  : "border-amber-300 bg-white"
                              }`}
                            >
                              {isDiscriminated && (
                                <Check
                                  className="w-2.5 h-2.5 text-white"
                                  strokeWidth={4}
                                />
                              )}
                            </div>
                          ) : (
                            <div
                              className={`w-3.5 h-3.5 rounded-md border flex items-center justify-center shrink-0 transition ${
                                isSelected
                                  ? "bg-[#e2f13c] border-[#8a9600] text-[#3e6b39]"
                                  : isLocked
                                    ? "bg-[#3e6b39] border-[#3e6b39] text-white"
                                    : isDiscriminated
                                      ? "border-amber-400 bg-amber-200/60"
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
                          )}

                          <div className="flex flex-col text-left">
                            <span
                              className={`leading-tight ${
                                isDiscriminated
                                  ? "bg-gradient-to-r from-amber-800 via-orange-600 to-amber-700 bg-clip-text text-transparent font-extrabold"
                                  : "font-semibold text-slate-900"
                              }`}
                            >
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
                </motion.div>
              )}
            </div>

            {/* PARTNERSHIP ACTIONS */}
            <AnimatePresence initial={false}>
              {selectedForLock.length === 2 && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.22, ease: "easeInOut" }}
                  className="overflow-hidden"
                >
                  <div className="mt-4 p-3 bg-[#e2f13c]/20 border border-[#e2f13c] rounded-2xl flex items-center justify-between gap-3">
                    <div className="text-xs text-[#3e6b39] font-bold">
                      <span className="font-extrabold">Pair up partners:</span>{" "}
                      Lock {getPlayerName(selectedForLock[0])} &{" "}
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
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.section>

          {/* ACTIVE LOCKS LIST */}
          <AnimatePresence initial={false}>
            {lockedPairs.length > 0 && (
              <motion.section
                layout="position"
                initial={{ height: 0, opacity: 0, y: -8 }}
                animate={{ height: "auto", opacity: 1, y: 0 }}
                exit={{ height: 0, opacity: 0, y: -8 }}
                transition={{ duration: 0.25, ease: "easeInOut" }}
                id="locked-pairs-card"
                className={`bg-white rounded-3xl p-4 sm:p-6 card-shadow border border-gray-200 overflow-hidden ${
                  activeMobileTab === "players" ? "block" : "hidden lg:block"
                }`}
              >
                <h2 className="text-base font-bold text-slate-900 mb-3 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#3e6b39]" />
                  Locked Partnerships ({lockedPairs.length})
                </h2>
                <div className="space-y-2">
                  <AnimatePresence initial={false}>
                    {lockedPairs.map((pair, index) => (
                      <motion.div
                        layout
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: "easeOut" }}
                        id={`lock-pair-row-${index}`}
                        key={`lock-${pair[0]}-${pair[1]}`}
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
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              </motion.section>
            )}
          </AnimatePresence>

          {/* STATS OVERVIEW */}
          <AnimatePresence initial={false}>
            {players.length > 0 ? (
              <motion.section
                layout="position"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{ duration: 0.25, ease: "easeInOut" }}
                id="roster-stats-card"
                className={`bg-white rounded-3xl p-4 sm:p-6 card-shadow border border-gray-200 overflow-hidden ${
                  activeMobileTab === "stats" ? "block" : "hidden lg:block"
                }`}
              >
                <h2 className="text-base font-bold text-slate-900 mb-1 flex items-center gap-2">
                  <Award className="w-4.5 h-4.5 text-[#3e6b39]" />
                  Play Count Leaderboard
                </h2>
                <p className="text-slate-500 text-[11px] mb-4">
                  Dynamic play-counts updated in real-time. Matches generated
                  attempt to balance this history.
                </p>

                <div className="overflow-x-auto rounded-2xl border border-slate-100 max-h-[62vh] lg:max-h-64 overflow-y-auto scroll-smooth">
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
                            <motion.tr
                              layout="position"
                              transition={{ duration: 0.2, ease: "easeOut" }}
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
                            </motion.tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </motion.section>
            ) : (
              activeMobileTab === "stats" && (
                <div
                  id="stats-empty-state-mobile"
                  className="lg:hidden bg-white rounded-3xl p-6 card-shadow border border-gray-200 text-center flex flex-col items-center justify-center py-12"
                >
                  <div className="w-16 h-16 bg-[#f0f4f0] rounded-full flex items-center justify-center text-[#3e6b39] mb-4 border-2 border-[#e2f13c]">
                    <Award className="w-8 h-8 text-[#3e6b39]" />
                  </div>
                  <h3 className="font-sans text-lg font-bold text-slate-900 mb-1.5">
                    No Player Stats Yet
                  </h3>
                  <p className="text-slate-500 text-xs max-w-xs leading-relaxed mb-5">
                    Add players to the roster and generate rounds to track games
                    played, wins, losses, and bench rotations.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveMobileTab("players")}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#e2f13c] hover:bg-[#d6e534] text-[#3e6b39] text-xs font-extrabold uppercase tracking-wider rounded-xl border border-[#3e6b39]/30 shadow-xs transition cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    Add Players
                  </button>
                </div>
              )
            )}
          </AnimatePresence>
        </div>

        {/* ==========================================
            RIGHT COLUMN: COURTS & ROUND MATCHUPS
            ========================================== */}
        <div
          className={`lg:col-span-7 space-y-4 sm:space-y-6 lg:space-y-8 ${
            activeMobileTab === "courts" ? "block" : "hidden lg:block"
          }`}
        >
          {players.length < 4 ? (
            /* PLACEHOLDER WHEN NOT ENOUGH PLAYERS */
            <div
              id="courts-empty-state"
              className="bg-white rounded-3xl p-5 sm:p-8 card-shadow border border-gray-200 text-center flex flex-col items-center justify-center py-10 sm:py-16"
            >
              <div className="w-16 h-16 sm:w-20 sm:h-20 bg-[#f0f4f0] rounded-full flex items-center justify-center text-[#3e6b39] mb-5 sm:mb-6 border-4 border-[#e2f13c]">
                <svg
                  className="w-8 h-8 sm:w-10 sm:h-10 text-[#3e6b39]"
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
              <p className="text-slate-500 text-sm max-w-md leading-relaxed mb-5">
                Pickleball requires a minimum of <b>4 players</b> (2v2) to
                generate court lineups.{" "}
                <span className="hidden lg:inline">
                  Add your playing squad in the left column to configure the
                  game.
                </span>
                <span className="lg:hidden">
                  You currently have <b>{players.length}</b> of 4 required
                  players.
                </span>
              </p>
              <button
                type="button"
                onClick={() => setActiveMobileTab("players")}
                className="lg:hidden mb-5 inline-flex items-center gap-2 px-5 py-3 bg-[#e2f13c] hover:bg-[#d6e534] active:scale-97 text-[#3e6b39] border-2 border-[#3e6b39] text-xs font-black uppercase tracking-wider rounded-xl shadow-sm transition cursor-pointer"
              >
                <UserPlus className="w-4 h-4" strokeWidth={2.5} />
                Go to Players Setup ({players.length}/4)
              </button>
              <div className="flex flex-wrap justify-center gap-3 sm:gap-4 text-xs font-bold text-[#3e6b39] bg-[#f0f4f0]/60 border border-[#3e6b39]/10 rounded-2xl px-4 py-3">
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
            <div className="space-y-4 sm:space-y-6 lg:space-y-8">
              <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 bg-white px-4 sm:px-6 py-3.5 sm:py-4 rounded-2xl sm:rounded-3xl shadow-sm border border-slate-200 card-shadow">
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
                    <Grid className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-[#3e6b39]" />
                    Rotations Dashboard
                  </h2>
                  <p className="text-[11px] sm:text-xs text-slate-500 hidden xs:block">
                    Showing generated lineup rounds. Track benched rosters
                    fairly.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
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

                  {/* Court Count & Add/Remove Controls */}
                  <div className="inline-flex items-center gap-1.5 bg-[#f0f4f0]/80 border border-[#3e6b39]/15 px-2.5 py-1.5 rounded-2xl">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#3e6b39] px-1">
                      Courts:{" "}
                      {currentActiveRound
                        ? currentActiveRound.courts.length
                        : courtCount}
                    </span>
                    {(courtCount > 1 ||
                      (currentActiveRound &&
                        currentActiveRound.courts.length > 1)) && (
                      <button
                        id="btn-header-remove-court"
                        type="button"
                        onClick={() => handleRemoveCourt()}
                        className="p-1 rounded-lg bg-white hover:bg-red-50 text-slate-600 hover:text-red-600 border border-slate-200 hover:border-red-200 transition cursor-pointer"
                        title="Remove a court and return its players to the bench"
                      >
                        <Minus className="w-3.5 h-3.5" strokeWidth={2.5} />
                      </button>
                    )}
                    <button
                      id="btn-header-add-court"
                      type="button"
                      onClick={handleAddCourt}
                      aria-disabled={players.length < (courtCount + 1) * 4}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                        players.length >= (courtCount + 1) * 4
                          ? "bg-[#3e6b39] hover:bg-[#2e5229] text-white shadow-2xs"
                          : "bg-white/70 text-slate-400 border border-slate-200/80"
                      }`}
                      title={
                        players.length >= (courtCount + 1) * 4
                          ? `Add Court ${courtCount + 1}`
                          : `Need ${(courtCount + 1) * 4} players for ${courtCount + 1} courts (${(courtCount + 1) * 4 - players.length} more needed)`
                      }
                    >
                      <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
                      Add Court
                    </button>
                  </div>
                </div>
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
                <div id="rounds-list-container" className="space-y-6">
                  {/* PAST MATCHES (COLLAPSIBLE DRAWER / PILL) */}
                  {rounds.length > 1 &&
                    (() => {
                      const pastRounds = rounds.slice(0, -1);
                      const hasMultipleCourtsInHistory =
                        courtCount > 1 ||
                        rounds.some((r) => r.courts.length > 1);

                      return (
                        <div
                          id="past-matches-section"
                          className="bg-court-green border border-[#2e5229] rounded-2xl sm:rounded-3xl p-3 sm:p-4 shadow-sm card-shadow transition-all"
                        >
                          <button
                            id="btn-toggle-past-matches"
                            type="button"
                            onClick={() =>
                              setIsPastMatchesOpen((prev) => !prev)
                            }
                            className="w-full flex items-center justify-between gap-2 px-1 py-0.5 text-left cursor-pointer select-none"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="text-xs font-extrabold uppercase tracking-wider text-white/95">
                                Past Matches ({pastRounds.length})
                              </span>
                              <span className="text-[10px] font-bold bg-black/20 text-[#e2f13c] px-2 py-0.5 rounded-full border border-white/10 truncate">
                                {isPastMatchesOpen
                                  ? "Hide history"
                                  : `Round 1${pastRounds.length > 1 ? `–${pastRounds[pastRounds.length - 1].id}` : ""}`}
                              </span>
                            </div>
                            <ChevronRight
                              className={`w-4 h-4 text-white/85 shrink-0 transition-transform duration-200 ${
                                isPastMatchesOpen ? "rotate-90" : ""
                              }`}
                            />
                          </button>

                          <AnimatePresence initial={false}>
                            {isPastMatchesOpen && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: "auto", opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{
                                  duration: 0.22,
                                  ease: "easeInOut",
                                }}
                                className="overflow-hidden"
                              >
                                <div
                                  id="past-matches-scroll"
                                  ref={pastMatchesScrollRef}
                                  className="mt-3 max-h-[210px] overflow-y-auto pr-1 space-y-2 scroll-smooth"
                                >
                                  {pastRounds.map((pastRound) => {
                                    const pastRoundIndex = rounds.findIndex(
                                      (r) => r.id === pastRound.id,
                                    );

                                    return (
                                      <div
                                        id={`past-round-card-${pastRound.id}`}
                                        key={`past-round-${pastRound.id}`}
                                        className="bg-white rounded-2xl border border-slate-200/90 p-3 shadow-2xs flex flex-col gap-2"
                                      >
                                        <div className="flex items-center justify-between gap-2">
                                          <div className="flex items-center gap-2 min-w-0">
                                            <span className="text-xs font-bold text-slate-800">
                                              Round {pastRound.id}
                                            </span>
                                            {pastRound.courts.length === 1 &&
                                              !hasMultipleCourtsInHistory &&
                                              (() => {
                                                const singleMatchType =
                                                  getCourtMatchType(
                                                    pastRoundIndex,
                                                    pastRound.courts[0],
                                                  );
                                                return singleMatchType !==
                                                  "standard" ? (
                                                  <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600">
                                                    {singleMatchType ===
                                                    "winners"
                                                      ? "Winners"
                                                      : "Losers"}
                                                  </span>
                                                ) : null;
                                              })()}
                                          </div>

                                          <button
                                            id={`btn-delete-round-${pastRound.id}`}
                                            onClick={() =>
                                              handleDeleteRound(pastRound.id)
                                            }
                                            className="p-1 hover:bg-red-50 text-slate-400 hover:text-red-500 rounded-lg transition cursor-pointer shrink-0"
                                            title="Delete Round"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </div>

                                        <div className="space-y-2">
                                          {pastRound.courts.map((court) => {
                                            const matchType = getCourtMatchType(
                                              pastRoundIndex,
                                              court,
                                            );
                                            const showCourtBadge =
                                              hasMultipleCourtsInHistory ||
                                              pastRound.courts.length > 1 ||
                                              court.id > 1;

                                            return (
                                              <div
                                                key={`past-court-${pastRound.id}-${court.id}`}
                                                className="space-y-1"
                                              >
                                                {showCourtBadge && (
                                                  <div className="flex items-center gap-1.5">
                                                    <span className="text-[9px] font-extrabold uppercase tracking-wider text-[#3e6b39] bg-[#f0f4f0] px-1.5 py-0.5 rounded">
                                                      Court {court.id}
                                                    </span>
                                                    {matchType !==
                                                      "standard" && (
                                                      <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                                        {matchType === "winners"
                                                          ? "Winners"
                                                          : "Losers"}
                                                      </span>
                                                    )}
                                                  </div>
                                                )}

                                                <div className="grid grid-cols-11 items-center gap-1.5 text-xs">
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      handleSetCourtWinner(
                                                        pastRound.id,
                                                        court.id,
                                                        "teamA",
                                                      )
                                                    }
                                                    className={`col-span-5 px-2.5 py-1.5 rounded-xl border text-left transition flex items-center justify-between gap-1.5 cursor-pointer ${
                                                      court.winner === "teamA"
                                                        ? "bg-emerald-50/90 hover:bg-emerald-100/80 border-emerald-300 text-emerald-950 font-bold shadow-2xs"
                                                        : court.winner ===
                                                            "teamB"
                                                          ? "bg-slate-50/60 hover:bg-slate-100 border-slate-200/70 text-slate-400"
                                                          : "bg-slate-50 hover:bg-slate-100 border-slate-200/80 text-slate-600"
                                                    }`}
                                                    title="Click to toggle Team A as Winner"
                                                  >
                                                    <span className="truncate text-[11px]">
                                                      {court.teamA.map(
                                                        (pid, i) => (
                                                          <React.Fragment
                                                            key={pid}
                                                          >
                                                            {i > 0 && " & "}
                                                            <span
                                                              className={
                                                                isPlayerDiscriminated(
                                                                  pid,
                                                                )
                                                                  ? "bg-gradient-to-r from-amber-800 via-orange-600 to-amber-700 bg-clip-text text-transparent font-extrabold"
                                                                  : ""
                                                              }
                                                            >
                                                              {getPlayerName(
                                                                pid,
                                                              )}
                                                            </span>
                                                          </React.Fragment>
                                                        ),
                                                      )}
                                                    </span>
                                                    {court.winner ===
                                                      "teamA" && (
                                                      <Award className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                                    )}
                                                  </button>

                                                  <div className="col-span-1 text-center text-[9px] font-black uppercase text-slate-400">
                                                    vs
                                                  </div>

                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      handleSetCourtWinner(
                                                        pastRound.id,
                                                        court.id,
                                                        "teamB",
                                                      )
                                                    }
                                                    className={`col-span-5 px-2.5 py-1.5 rounded-xl border text-left transition flex items-center justify-between gap-1.5 cursor-pointer ${
                                                      court.winner === "teamB"
                                                        ? "bg-emerald-50/90 hover:bg-emerald-100/80 border-emerald-300 text-emerald-950 font-bold shadow-2xs"
                                                        : court.winner ===
                                                            "teamA"
                                                          ? "bg-slate-50/60 hover:bg-slate-100 border-slate-200/70 text-slate-400"
                                                          : "bg-slate-50 hover:bg-slate-100 border-slate-200/80 text-slate-600"
                                                    }`}
                                                    title="Click to toggle Team B as Winner"
                                                  >
                                                    <span className="truncate text-[11px]">
                                                      {court.teamB.map(
                                                        (pid, i) => (
                                                          <React.Fragment
                                                            key={pid}
                                                          >
                                                            {i > 0 && " & "}
                                                            <span
                                                              className={
                                                                isPlayerDiscriminated(
                                                                  pid,
                                                                )
                                                                  ? "bg-gradient-to-r from-amber-800 via-orange-600 to-amber-700 bg-clip-text text-transparent font-extrabold"
                                                                  : ""
                                                              }
                                                            >
                                                              {getPlayerName(
                                                                pid,
                                                              )}
                                                            </span>
                                                          </React.Fragment>
                                                        ),
                                                      )}
                                                    </span>
                                                    {court.winner ===
                                                      "teamB" && (
                                                      <Award className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                                    )}
                                                  </button>
                                                </div>
                                              </div>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })()}

                  {/* CURRENT MATCH CARD */}
                  {(() => {
                    const roundIndex = rounds.length - 1;
                    const round = rounds[roundIndex];
                    const isCollapsed = collapsedRounds[round.id] ?? false;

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
                        layout="position"
                        id={`round-card-${round.id}`}
                        key={`round-${round.id}`}
                        initial={{ opacity: 0, y: 15 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25, ease: "easeOut" }}
                        className="bg-white rounded-3xl shadow-sm border border-slate-200 card-shadow overflow-hidden"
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
                            <div className="min-w-0 flex-1">
                              <h3 className="font-sans font-extrabold text-sm sm:text-base text-white truncate flex items-center gap-2">
                                Current Match &bull; Round {round.id}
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
                                    const matchType = getCourtMatchType(
                                      roundIndex,
                                      court,
                                    );

                                    return (
                                      <div
                                        id={`court-container-${round.id}-${court.id}`}
                                        key={`court-${court.id}`}
                                        className={`relative border-4 rounded-2xl p-3 sm:p-4 text-white shadow-inner overflow-hidden flex flex-col justify-between min-h-[200px] sm:min-h-0 sm:aspect-[1.3] select-none card-shadow transition-all duration-300 ${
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
                                          <div className="flex items-center gap-1.5">
                                            <span className="text-[10px] font-black tracking-wider uppercase text-ball-yellow">
                                              Court {court.id}
                                            </span>
                                            {court.winner &&
                                              matchType !== "standard" && (
                                                <span className="text-[8px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/10 text-white/80">
                                                  {matchType === "winners"
                                                    ? "Winners Match"
                                                    : "Losers Match"}
                                                </span>
                                              )}
                                          </div>
                                          <div className="flex items-center gap-1.5">
                                            {court.winner ? (
                                              <div className="flex items-center gap-1 bg-black/30 px-1.5 py-0.5 rounded text-[8px] font-black uppercase text-[#e2f13c] tracking-widest">
                                                <Award className="w-3 h-3 text-ball-yellow" />
                                                {court.winner === "teamA"
                                                  ? "Team A"
                                                  : "Team B"}{" "}
                                                won!
                                              </div>
                                            ) : matchType === "winners" ? (
                                              <span className="inline-flex items-center gap-1 bg-[#e2f13c]/20 text-[#e2f13c] border border-[#e2f13c]/40 px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider">
                                                <Sparkles className="w-2.5 h-2.5 text-[#e2f13c]" />
                                                Winners Match
                                              </span>
                                            ) : matchType === "losers" ? (
                                              <span className="inline-flex items-center gap-1 bg-white/15 text-white/90 border border-white/25 px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider">
                                                Losers Match
                                              </span>
                                            ) : (
                                              <span className="text-[9px] font-bold text-white/85">
                                                Doubles 2v2
                                              </span>
                                            )}
                                            {round.courts.length > 1 && (
                                              <button
                                                id={`btn-remove-court-${court.id}`}
                                                type="button"
                                                onClick={() =>
                                                  handleRemoveCourt(court.id)
                                                }
                                                className="p-0.5 rounded hover:bg-red-500/80 text-white/60 hover:text-white transition cursor-pointer"
                                                title={`Remove Court ${court.id} and return players to bench`}
                                              >
                                                <X className="w-3.5 h-3.5" />
                                              </button>
                                            )}
                                          </div>
                                        </div>

                                        {/* Active Match Grid: Horizontal Court on all screens */}
                                        <div className="relative z-20 grid grid-cols-2 gap-x-6 sm:gap-x-12 gap-y-4 flex-1 items-center">
                                          {/* TEAM A (LEFT HALF) */}
                                          <div
                                            className={`flex flex-col gap-2.5 sm:gap-3 justify-center transition-all duration-300 ${court.winner && court.winner !== "teamA" ? "opacity-35 grayscale-[50%]" : "opacity-100"}`}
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
                                              const isDiscriminated =
                                                isPlayerDiscriminated(pid);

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
                                                        ? "bg-amber-400 text-slate-950 border-white shadow-md ring-2 ring-white scale-102 font-black"
                                                        : isHovered
                                                          ? "bg-ball-yellow text-court-green border-ball-yellow scale-102 ring-2 ring-white/50 shadow-md"
                                                          : isDiscriminated
                                                            ? "bg-gradient-to-r from-amber-500/35 via-orange-400/30 to-amber-500/35 hover:from-amber-500/45 hover:to-amber-500/45 border-amber-300/55 hover:border-amber-200/75 text-amber-50 shadow-sm"
                                                            : "bg-black/35 hover:bg-black/45 border-white/10 hover:border-white/25 text-white"
                                                  }`}
                                                >
                                                  <span
                                                    className={`truncate block pr-1.5 ${
                                                      isDiscriminated &&
                                                      !isSelectedForSwap &&
                                                      !isHovered
                                                        ? "bg-gradient-to-r from-amber-200 via-yellow-100 to-orange-200 bg-clip-text text-transparent font-extrabold"
                                                        : ""
                                                    }`}
                                                  >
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
                                            className={`flex flex-col gap-2.5 sm:gap-3 justify-center transition-all duration-300 ${court.winner && court.winner !== "teamB" ? "opacity-35 grayscale-[50%]" : "opacity-100"}`}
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
                                              const isDiscriminated =
                                                isPlayerDiscriminated(pid);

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
                                                        ? "bg-amber-400 text-slate-950 border-white shadow-md ring-2 ring-white scale-102 font-black"
                                                        : isHovered
                                                          ? "bg-ball-yellow text-court-green border-ball-yellow scale-102 ring-2 ring-white/50 shadow-md"
                                                          : isDiscriminated
                                                            ? "bg-gradient-to-r from-amber-500/35 via-orange-400/30 to-amber-500/35 hover:from-amber-500/45 hover:to-amber-500/45 border-amber-300/55 hover:border-amber-200/75 text-amber-50 shadow-sm"
                                                            : "bg-black/35 hover:bg-black/45 border-white/10 hover:border-white/25 text-white"
                                                  }`}
                                                >
                                                  <span
                                                    className={`truncate block pr-1.5 ${
                                                      isDiscriminated &&
                                                      !isSelectedForSwap &&
                                                      !isHovered
                                                        ? "bg-gradient-to-r from-amber-200 via-yellow-100 to-orange-200 bg-clip-text text-transparent font-extrabold"
                                                        : ""
                                                    }`}
                                                  >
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

                                  {/* IN-GRID ADD COURT CARD (COMPACT PILL ON MOBILE, FULL CARD ON DESKTOP) */}
                                  {(round.courts.length === 1 ||
                                    players.length >=
                                      (round.courts.length + 1) * 4) &&
                                    (() => {
                                      const nextCourtNum =
                                        round.courts.length + 1;
                                      const neededTotal = nextCourtNum * 4;
                                      const canAddNow =
                                        players.length >= neededTotal &&
                                        round.sittingOut.length >= 4;
                                      const playersShort = Math.max(
                                        0,
                                        neededTotal - players.length,
                                      );

                                      return (
                                        <button
                                          id="btn-grid-add-court"
                                          type="button"
                                          onClick={handleAddCourt}
                                          aria-disabled={!canAddNow}
                                          className={`relative border-2 border-dashed rounded-2xl p-3.5 sm:p-5 flex flex-row sm:flex-col items-center justify-start sm:justify-center text-left sm:text-center gap-3.5 sm:gap-0 min-h-0 sm:min-h-[220px] sm:aspect-[1.3] select-none transition-all duration-200 ${
                                            canAddNow
                                              ? "bg-[#f0f4f0]/50 hover:bg-[#f0f4f0] border-[#3e6b39]/35 hover:border-[#3e6b39] text-[#3e6b39] cursor-pointer group shadow-2xs"
                                              : "bg-slate-50/70 border-slate-200 text-slate-400 cursor-not-allowed"
                                          }`}
                                        >
                                          <div
                                            className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center shrink-0 sm:mb-3 transition-transform duration-200 ${
                                              canAddNow
                                                ? "bg-[#e2f13c] text-[#3e6b39] border-2 border-[#3e6b39] group-hover:scale-105 shadow-sm"
                                                : "bg-slate-100 text-slate-400 border border-slate-200"
                                            }`}
                                          >
                                            <Plus
                                              className="w-5 h-5 sm:w-6 sm:h-6"
                                              strokeWidth={2.5}
                                            />
                                          </div>
                                          <div className="flex flex-col min-w-0">
                                            <span
                                              className={`text-sm font-extrabold tracking-tight ${
                                                canAddNow
                                                  ? "text-slate-900"
                                                  : "text-slate-500"
                                              }`}
                                            >
                                              Add Court {nextCourtNum}
                                            </span>
                                            <span className="text-[11px] mt-0.5 sm:mt-1 sm:max-w-[210px] leading-snug sm:leading-relaxed">
                                              {canAddNow
                                                ? `Pull 4 players from the bench onto Court ${nextCourtNum}`
                                                : playersShort > 0
                                                  ? `Add ${playersShort} more player${playersShort === 1 ? "" : "s"} (${neededTotal}+ total) to open Court ${nextCourtNum}`
                                                  : `Need 4 bench players to open Court ${nextCourtNum}`}
                                            </span>
                                          </div>
                                        </button>
                                      );
                                    })()}
                                </div>

                                {/* Sitting Out Bench Area */}
                                <div className="bg-[#f0f4f0]/40 border border-[#3e6b39]/10 rounded-2xl p-4">
                                  <h4 className="text-xs font-extrabold text-slate-700 uppercase tracking-widest mb-3 flex items-center gap-1.5">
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
                                        const isDiscriminated =
                                          isPlayerDiscriminated(pid);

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
                                                  ? "bg-amber-400 text-slate-950 border-amber-500 shadow-md ring-2 ring-amber-400 scale-102 font-black"
                                                  : isHovered
                                                    ? "bg-ball-yellow text-court-green border-ball-yellow scale-102 ring-2 ring-slate-200 shadow-md"
                                                    : isDiscriminated
                                                      ? "bg-gradient-to-r from-amber-100/95 via-orange-50/95 to-amber-100/85 hover:from-amber-200/80 hover:to-orange-100/80 border-amber-300 text-amber-950 shadow-sm"
                                                      : "bg-white hover:bg-[#f0f4f0]/80 border-slate-200 text-slate-800 shadow-sm"
                                            }`}
                                          >
                                            <span
                                              className={
                                                isDiscriminated &&
                                                !isSelectedForSwap &&
                                                !isHovered
                                                  ? "bg-gradient-to-r from-amber-800 via-orange-600 to-amber-700 bg-clip-text text-transparent font-extrabold"
                                                  : ""
                                              }
                                            >
                                              {getPlayerName(pid)}
                                            </span>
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
                  })()}
                </div>
              )}

              {/* ACTION: GENERATE NEXT ROUND */}
              {rounds.length > 0 && (
                <div className="flex flex-col items-center gap-2 pt-1 sm:pt-2">
                  <button
                    id="btn-generate-more"
                    onClick={() => generateMoreRounds(1)}
                    aria-disabled={Boolean(unfinishedRound)}
                    className={`w-full sm:w-auto justify-center inline-flex items-center gap-2 px-6 py-4 sm:py-3.5 border-2 text-xs font-black uppercase tracking-wider italic shadow-md transition rounded-2xl sm:rounded-xl cursor-pointer ${
                      unfinishedRound
                        ? "bg-slate-100 hover:bg-slate-200 text-slate-500 border-slate-300 shadow-none"
                        : "bg-[#e2f13c] hover:bg-[#d6e534] active:scale-98 text-[#3e6b39] border-[#3e6b39]"
                    }`}
                  >
                    <Plus
                      className={`w-4 h-4 ${unfinishedRound ? "text-slate-400" : "text-[#3e6b39]"}`}
                      strokeWidth={3}
                    />
                    Generate Next Round (Round {rounds.length + 1})
                  </button>
                  {unfinishedRound ? (
                    <p className="text-[11px] font-semibold text-slate-500 text-center">
                      {currentActiveRound &&
                      currentActiveRound.courts.length > 1
                        ? `Select a winner on at least one court in Round ${unfinishedRound.id} above to generate the next match.`
                        : `Select a winner in Round ${unfinishedRound.id} above to generate Round ${rounds.length + 1}.`}
                    </p>
                  ) : (
                    ongoingCourtsInCurrent.length > 0 && (
                      <p className="text-[11px] font-semibold text-[#3e6b39] text-center">
                        Rotating{" "}
                        {finishedCourtsInCurrent
                          .map((c) => `Court ${c.id}`)
                          .join(", ")}{" "}
                        &bull;{" "}
                        {ongoingCourtsInCurrent
                          .map((c) => `Court ${c.id}`)
                          .join(", ")}{" "}
                        will continue playing
                      </p>
                    )
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ==========================================
          MOBILE BOTTOM TAB NAVIGATION BAR (< lg)
          ========================================== */}
      <nav
        id="mobile-bottom-nav"
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] lg:hidden"
      >
        <div className="max-w-md mx-auto grid grid-cols-3 gap-1 px-3 py-1.5">
          <button
            id="mobile-tab-courts"
            type="button"
            onClick={() => setActiveMobileTab("courts")}
            className={`relative flex flex-col items-center justify-center py-1.5 px-2 rounded-xl transition cursor-pointer select-none ${
              activeMobileTab === "courts"
                ? "bg-[#3e6b39] text-white shadow-xs"
                : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            }`}
          >
            <div className="flex items-center gap-1.5">
              <Grid
                className={`w-4 h-4 ${
                  activeMobileTab === "courts"
                    ? "text-[#e2f13c]"
                    : "text-slate-500"
                }`}
              />
              <span
                className={`text-[10px] font-mono font-extrabold px-1.5 py-0.5 rounded-full leading-none ${
                  activeMobileTab === "courts"
                    ? "bg-[#e2f13c] text-[#3e6b39]"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {rounds.length > 0
                  ? `R${rounds.length}`
                  : `${currentActiveRound ? currentActiveRound.courts.length : courtCount}C`}
              </span>
            </div>
            <span className="text-[11px] font-extrabold tracking-tight mt-0.5">
              Courts
            </span>
          </button>

          <button
            id="mobile-tab-players"
            type="button"
            onClick={() => setActiveMobileTab("players")}
            className={`relative flex flex-col items-center justify-center py-1.5 px-2 rounded-xl transition cursor-pointer select-none ${
              activeMobileTab === "players"
                ? "bg-[#3e6b39] text-white shadow-xs"
                : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            }`}
          >
            <div className="flex items-center gap-1.5">
              <Users
                className={`w-4 h-4 ${
                  activeMobileTab === "players"
                    ? "text-[#e2f13c]"
                    : "text-slate-500"
                }`}
              />
              <span
                className={`text-[10px] font-mono font-extrabold px-1.5 py-0.5 rounded-full leading-none ${
                  activeMobileTab === "players"
                    ? "bg-[#e2f13c] text-[#3e6b39]"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {players.length}
              </span>
            </div>
            <span className="text-[11px] font-extrabold tracking-tight mt-0.5">
              Players
            </span>
          </button>

          <button
            id="mobile-tab-stats"
            type="button"
            onClick={() => setActiveMobileTab("stats")}
            className={`relative flex flex-col items-center justify-center py-1.5 px-2 rounded-xl transition cursor-pointer select-none ${
              activeMobileTab === "stats"
                ? "bg-[#3e6b39] text-white shadow-xs"
                : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            }`}
          >
            <div className="flex items-center gap-1.5">
              <Award
                className={`w-4 h-4 ${
                  activeMobileTab === "stats"
                    ? "text-[#e2f13c]"
                    : "text-slate-500"
                }`}
              />
              <span
                className={`text-[10px] font-mono font-extrabold px-1.5 py-0.5 rounded-full leading-none ${
                  activeMobileTab === "stats"
                    ? "bg-[#e2f13c] text-[#3e6b39]"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {rounds.length}
              </span>
            </div>
            <span className="text-[11px] font-extrabold tracking-tight mt-0.5">
              Stats
            </span>
          </button>
        </div>
      </nav>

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
