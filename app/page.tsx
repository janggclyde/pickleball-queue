"use client";

import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
} from "react";
import Link from "next/link";
import {
  Plus,
  Minus,
  Trash2,
  Users,
  Shuffle,
  Lock,
  Unlock,
  RefreshCw,
  Swords,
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
  Building2,
  Flag,
  LogOut,
  QrCode,
  Trophy,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import type {
  CourtMatchup,
  LockedPair,
  OrgPlayerProfile,
  OrgSummary,
  QueueState,
  Round,
  RoundRobinState,
  SessionPlayer,
  SessionSummary,
  SlotDetails,
} from "@/lib/types";
import type { HallOfFameSummary } from "@/lib/org-stats";
import {
  buildCourtsFromPool,
  removePlayerNonDestructively,
} from "@/lib/rotation";
import { createEmptyRoundRobinState } from "@/lib/round-robin";
import { OrgAuthModal } from "@/components/OrgAuthModal";
import { OrgHubPanel } from "@/components/OrgHubPanel";
import { QrShareModal } from "@/components/QrShareModal";
import { RoundRobinPanel } from "@/components/RoundRobinPanel";
import { AdSlot } from "@/components/AdSlot";

interface Toast {
  message: string;
  type: "success" | "error" | "info";
}

export default function PickleballQueueGenerator() {
  // ==========================================
  // STATE
  // ==========================================
  const [players, setPlayers] = useState<SessionPlayer[]>([]);
  const [lockedPairs, setLockedPairs] = useState<LockedPair[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [courtCount, setCourtCount] = useState<number>(1);
  const [departedPlayerNames, setDepartedPlayerNames] = useState<
    Record<string, string>
  >({});
  const [playerInput, setPlayerInput] = useState("");
  const [selectedForLock, setSelectedForLock] = useState<string[]>([]);

  // Discrimination Mode State
  const [discriminationMode, setDiscriminationMode] = useState(false);
  const [discriminatedIds, setDiscriminatedIds] = useState<string[]>([]);
  const [allowDiscriminationMixups, setAllowDiscriminationMixups] =
    useState(true);
  const [isSelectingDiscriminated, setIsSelectingDiscriminated] =
    useState(false);

  // Organization & Database State
  const [capabilities, setCapabilities] = useState({
    dbConfigured: false,
    storageConfigured: false,
  });
  const [organization, setOrganization] = useState<OrgSummary | null>(null);
  const [queueSessionId, setQueueSessionId] = useState<string | null>(null);
  const [queueShareToken, setQueueShareToken] = useState<string | null>(null);
  const [queueTitle, setQueueTitle] = useState<string>("Active Queue");
  const [rrSessionId, setRrSessionId] = useState<string | null>(null);
  const [rrShareToken, setRrShareToken] = useState<string | null>(null);
  const [rrTitle, setRrTitle] = useState<string>("Active Round Robin");
  const [isSyncingQr, setIsSyncingQr] = useState(false);
  const [finishTargetMode, setFinishTargetMode] = useState<
    "queue" | "round_robin"
  >("queue");
  const [orgStandings, setOrgStandings] = useState<OrgPlayerProfile[]>([]);
  const [orgHallOfFame, setOrgHallOfFame] = useState<HallOfFameSummary | null>(
    null,
  );
  const [orgSessions, setOrgSessions] = useState<SessionSummary[]>([]);
  const [roundRobinState, setRoundRobinState] = useState<RoundRobinState>(() =>
    createEmptyRoundRobinState(),
  );
  const [appView, setAppView] = useState<"queue" | "round_robin" | "org">(
    "queue",
  );
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [dismissedMobileOrgBanner, setDismissedMobileOrgBanner] =
    useState(false);
  const [generatingAvatarIds, setGeneratingAvatarIds] = useState<
    Record<string, boolean>
  >({});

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
  const skipNextQueueDbSaveRef = useRef(true);
  const skipNextRrDbSaveRef = useRef(true);

  useEffect(() => {
    if (!pastMatchesScrollRef.current || !isPastMatchesOpen) return;
    const el = pastMatchesScrollRef.current;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [rounds.length, isPastMatchesOpen]);

  // ==========================================
  // HELPER FUNCTIONS & TOASTS
  // ==========================================
  const showToastNotification = useCallback(
    (message: string, type: "success" | "error" | "info" = "success") => {
      setToast({ message, type });
    },
    [],
  );

  // Clear toast after 3 seconds
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  const applyQueueOnlyState = useCallback((state: QueueState) => {
    setPlayers(state.players || []);
    setLockedPairs(state.lockedPairs || []);
    setRounds(state.rounds || []);
    setCourtCount(state.courtCount >= 1 ? state.courtCount : 1);
    setDiscriminationMode(Boolean(state.discriminationMode));
    setDiscriminatedIds(state.discriminatedIds || []);
    setAllowDiscriminationMixups(
      state.allowDiscriminationMixups === undefined
        ? true
        : Boolean(state.allowDiscriminationMixups),
    );
    setDepartedPlayerNames(state.departedPlayerNames || {});
    setSelectedForLock([]);
    setSelectedSwapSlot(null);
    if ((state.players?.length || 0) >= 4 || (state.rounds?.length || 0) > 0) {
      setActiveMobileTab("courts");
    } else {
      setActiveMobileTab("players");
    }
  }, []);

  const applyRoundRobinOnlyState = useCallback(
    (rr: RoundRobinState | undefined) => {
      setRoundRobinState(rr ? rr : createEmptyRoundRobinState());
    },
    [],
  );

  const refreshOrgData = useCallback(async () => {
    try {
      const res = await fetch("/api/org/players", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setOrgStandings(data.standings || []);
      setOrgHallOfFame(data.hallOfFame || null);
      setOrgSessions(data.sessions || []);
    } catch (err) {
      console.error("Failed to refresh org data:", err);
    }
  }, []);

  const loadCurrentDbSession = useCallback(async () => {
    try {
      const res = await fetch("/api/sessions/current", { cache: "no-store" });
      if (!res.ok) return false;
      const data = await res.json();
      if (!data.dbConfigured) return false;

      const qSession = data.queueSession || data.session;
      const rSession = data.roundRobinSession;
      if (!qSession) return false;

      skipNextQueueDbSaveRef.current = true;
      setQueueSessionId(qSession.id);
      setQueueShareToken(qSession.shareToken);
      setQueueTitle(qSession.title || "Active Queue");
      applyQueueOnlyState(qSession.state);

      skipNextRrDbSaveRef.current = true;
      if (rSession) {
        setRrSessionId(rSession.id);
        setRrShareToken(rSession.shareToken);
        setRrTitle(rSession.title || "Active Round Robin");
        applyRoundRobinOnlyState(rSession.state?.roundRobin);
      } else {
        setRrSessionId(null);
        setRrShareToken(null);
        setRrTitle("Active Round Robin");
        applyRoundRobinOnlyState(undefined);
      }
      return true;
    } catch (err) {
      console.error("Error loading DB session:", err);
      return false;
    }
  }, [applyQueueOnlyState, applyRoundRobinOnlyState]);

  // ==========================================
  // HYDRATION, LOCAL STORAGE & DATABASE LOAD
  // ==========================================
  useEffect(() => {
    let active = true;

    async function hydrate() {
      try {
        const authRes = await fetch("/api/auth/me", { cache: "no-store" });
        const authData = authRes.ok
          ? await authRes.json()
          : {
              organization: null,
              capabilities: {
                dbConfigured: false,
                storageConfigured: false,
              },
            };

        if (!active) return;
        setCapabilities(authData.capabilities);
        setOrganization(authData.organization);

        let loadedFromDb = false;
        if (authData.capabilities?.dbConfigured) {
          loadedFromDb = await loadCurrentDbSession();
          if (authData.organization) {
            await refreshOrgData();
          }
        }

        if (!loadedFromDb && active) {
          const scope = authData.organization
            ? `pb_org_${authData.organization.id}`
            : "pb_guest";
          const readScoped = (suffix: string) =>
            localStorage.getItem(`${scope}_${suffix}`) ??
            (!authData.organization
              ? localStorage.getItem(`pb_${suffix}`)
              : null);

          const storedPlayers = readScoped("players");
          const storedLocks = readScoped("locks");
          const storedRounds = readScoped("rounds");
          const storedCourtCount = readScoped("court_count");
          const storedDiscriminationMode = readScoped("discrimination_mode");
          const storedDiscriminatedIds = readScoped("discriminated_ids");
          const storedDiscriminationMixups = readScoped(
            "discrimination_mixups",
          );
          const storedDeparted = readScoped("departed_players");

          const parsedPlayers: SessionPlayer[] = storedPlayers
            ? JSON.parse(storedPlayers)
            : [];
          const parsedRounds: Round[] = storedRounds
            ? JSON.parse(storedRounds)
            : [];

          setPlayers(parsedPlayers);
          if (parsedPlayers.length >= 4 || parsedRounds.length > 0) {
            setActiveMobileTab("courts");
          }
          if (storedLocks) setLockedPairs(JSON.parse(storedLocks));
          if (storedRounds) {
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
            setAllowDiscriminationMixups(
              JSON.parse(storedDiscriminationMixups),
            );
          }
          if (storedDeparted) {
            setDepartedPlayerNames(JSON.parse(storedDeparted));
          }
          const storedRoundRobin = readScoped("round_robin");
          if (storedRoundRobin) {
            setRoundRobinState(JSON.parse(storedRoundRobin));
          }
        }
      } catch (err) {
        console.error("Error hydrating session:", err);
        showToastNotification(
          "Failed to load your saved session. Storage might be restricted.",
          "error",
        );
      } finally {
        if (active) setMounted(true);
      }
    }

    hydrate();
    return () => {
      active = false;
    };
  }, [loadCurrentDbSession, refreshOrgData, showToastNotification]);

  const storageScopePrefix = organization
    ? `pb_org_${organization.id}`
    : "pb_guest";

  // Save Queue Board changes to scoped localStorage + debounced Database sync (mode: "queue")
  useEffect(() => {
    if (!mounted) return;

    try {
      localStorage.setItem(
        `${storageScopePrefix}_players`,
        JSON.stringify(players),
      );
      localStorage.setItem(
        `${storageScopePrefix}_locks`,
        JSON.stringify(lockedPairs),
      );
      localStorage.setItem(
        `${storageScopePrefix}_rounds`,
        JSON.stringify(rounds),
      );
      localStorage.setItem(
        `${storageScopePrefix}_court_count`,
        JSON.stringify(courtCount),
      );
      localStorage.setItem(
        `${storageScopePrefix}_discrimination_mode`,
        JSON.stringify(discriminationMode),
      );
      localStorage.setItem(
        `${storageScopePrefix}_discriminated_ids`,
        JSON.stringify(discriminatedIds),
      );
      localStorage.setItem(
        `${storageScopePrefix}_discrimination_mixups`,
        JSON.stringify(allowDiscriminationMixups),
      );
      localStorage.setItem(
        `${storageScopePrefix}_departed_players`,
        JSON.stringify(departedPlayerNames),
      );
    } catch (err) {
      console.error("Error saving Queue localStorage data:", err);
    }

    if (!capabilities.dbConfigured) return;
    if (skipNextQueueDbSaveRef.current) {
      skipNextQueueDbSaveRef.current = false;
      return;
    }

    const queuePayload: QueueState = {
      players,
      lockedPairs,
      rounds,
      courtCount,
      discriminationMode,
      discriminatedIds,
      allowDiscriminationMixups,
      departedPlayerNames,
    };

    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/sessions/current", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "queue",
            sessionId: queueSessionId,
            title: queueTitle,
            state: queuePayload,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.session?.id) setQueueSessionId(data.session.id);
          if (data.session?.shareToken) {
            setQueueShareToken(data.session.shareToken);
          }
          if (organization) {
            refreshOrgData();
          }
        }
      } catch (err) {
        console.error("Failed to sync Queue session to database:", err);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [
    players,
    lockedPairs,
    rounds,
    courtCount,
    discriminationMode,
    discriminatedIds,
    allowDiscriminationMixups,
    departedPlayerNames,
    mounted,
    capabilities.dbConfigured,
    queueSessionId,
    queueTitle,
    organization,
    refreshOrgData,
    storageScopePrefix,
  ]);

  // Save Round Robin changes to scoped localStorage + debounced Database sync (mode: "round_robin")
  useEffect(() => {
    if (!mounted) return;

    try {
      localStorage.setItem(
        `${storageScopePrefix}_round_robin`,
        JSON.stringify(roundRobinState),
      );
    } catch (err) {
      console.error("Error saving Round Robin localStorage data:", err);
    }

    if (!capabilities.dbConfigured) return;
    if (skipNextRrDbSaveRef.current) {
      skipNextRrDbSaveRef.current = false;
      return;
    }

    const rrPayload: QueueState = {
      players: [],
      lockedPairs: [],
      rounds: [],
      courtCount: 1,
      discriminationMode: false,
      discriminatedIds: [],
      allowDiscriminationMixups: true,
      departedPlayerNames: {},
      roundRobin: roundRobinState,
    };

    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/sessions/current", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "round_robin",
            sessionId: rrSessionId,
            title: rrTitle,
            state: rrPayload,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.session?.id) setRrSessionId(data.session.id);
          if (data.session?.shareToken) {
            setRrShareToken(data.session.shareToken);
          }
          if (organization && roundRobinState.countTowardOrgStats) {
            refreshOrgData();
          }
        }
      } catch (err) {
        console.error("Failed to sync Round Robin session to database:", err);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [
    roundRobinState,
    mounted,
    capabilities.dbConfigured,
    rrSessionId,
    rrTitle,
    organization,
    refreshOrgData,
    storageScopePrefix,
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

  // Helper to resolve player name by ID safely (checking active players, org members, and departed names)
  const getPlayerName = (id: string) => {
    const player = players.find((p) => p.id === id);
    if (player) return player.name;
    const orgMember = orgStandings.find((m) => m.id === id);
    if (orgMember) return orgMember.name;
    if (departedPlayerNames[id]) return departedPlayerNames[id];
    return "Unknown Player";
  };

  const isPlayerDeparted = (id: string) => {
    return (
      !players.some((p) => p.id === id) && Boolean(departedPlayerNames[id])
    );
  };

  // ==========================================
  // PLAYER & ORGANIZATION ACTIONS
  // ==========================================
  const handleAddPlayers = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    const trimmedInput = playerInput.trim();
    if (!trimmedInput) return;

    // Handle comma-separated bulk addition
    const newNames = trimmedInput
      .split(",")
      .map((name) => name.trim())
      .filter((name) => name.length > 0);

    if (newNames.length === 0) return;

    // Check for duplicates in active session roster
    const existingNamesLower = players.map((p) => p.name.toLowerCase());
    const uniqueRequestedNames: string[] = [];
    const duplicates: string[] = [];

    newNames.forEach((name) => {
      if (
        existingNamesLower.includes(name.toLowerCase()) ||
        uniqueRequestedNames.some(
          (vn) => vn.toLowerCase() === name.toLowerCase(),
        )
      ) {
        duplicates.push(name);
      } else {
        uniqueRequestedNames.push(name);
      }
    });

    if (uniqueRequestedNames.length === 0) {
      if (duplicates.length > 0) {
        showToastNotification(
          `Skipped duplicates: ${duplicates.join(", ")}`,
          "info",
        );
      }
      return;
    }

    // Compute baseline virtual play count for late arrivals so they enter fairly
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

    let validNewPlayers: SessionPlayer[] = [];

    // When signed into an Organization, persist/match members in the Org Roster first
    if (organization && capabilities.dbConfigured) {
      try {
        const res = await fetch("/api/org/players", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ names: uniqueRequestedNames }),
        });
        if (res.ok) {
          const data = await res.json();
          const allOrgMembers: OrgPlayerProfile[] = [
            ...(data.existing || []),
            ...(data.created || []),
          ];
          validNewPlayers = allOrgMembers.map((m) => ({
            id: m.id,
            name: m.name,
            baselinePlayed: lateArrivalBaseline,
            orgPlayerId: m.id,
          }));
          refreshOrgData();
        }
      } catch (err) {
        console.error("Failed to create org members:", err);
      }
    }

    if (validNewPlayers.length === 0) {
      validNewPlayers = uniqueRequestedNames.map((name) => ({
        id: `player_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
        name,
        baselinePlayed: lateArrivalBaseline,
      }));
    }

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
        // Place late-arriving players into any open 1v1/2v1 court slots first, then bench
        const remainingIds = validNewPlayers.map((p) => p.id);
        setRounds((prev) => {
          if (prev.length === 0) return prev;
          const updated = prev.map((r) => ({
            ...r,
            courts: r.courts.map((c) => ({
              ...c,
              teamA: [...c.teamA],
              teamB: [...c.teamB],
            })),
            sittingOut: [...r.sittingOut],
          }));
          const lastIdx = updated.length - 1;
          const currentRound = updated[lastIdx];

          for (const court of currentRound.courts) {
            if (court.winner !== undefined) continue;
            while (court.teamA.length < 2 && remainingIds.length > 0) {
              court.teamA.push(remainingIds.shift()!);
            }
            while (court.teamB.length < 2 && remainingIds.length > 0) {
              court.teamB.push(remainingIds.shift()!);
            }
          }

          currentRound.sittingOut = [
            ...currentRound.sittingOut,
            ...remainingIds,
          ];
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
    const result = removePlayerNonDestructively({
      playerId: id,
      players,
      rounds,
      lockedPairs,
      courtCount,
      discriminationMode,
      discriminatedIds,
      departedPlayerNames,
    });

    setPlayers(result.nextPlayers);
    setRounds(result.nextRounds);
    setLockedPairs(result.nextLockedPairs);
    setSelectedForLock((prev) => prev.filter((sid) => sid !== id));
    setDiscriminatedIds(result.nextDiscriminatedIds);
    setCourtCount(result.nextCourtCount);
    setDepartedPlayerNames(result.nextDepartedPlayerNames);
    setSelectedSwapSlot(null);

    if (result.nextPlayers.length < 2 && result.nextRounds.length === 0) {
      setActiveMobileTab("players");
    }

    showToastNotification(result.toastMessage, result.toastType);
  };

  const handleOpenQrShare = useCallback(async () => {
    setShowQrModal(true);
    if (!capabilities.dbConfigured || appView === "org") {
      return;
    }

    setIsSyncingQr(true);
    try {
      if (appView === "round_robin") {
        const rrPayload: QueueState = {
          players: [],
          lockedPairs: [],
          rounds: [],
          courtCount: 1,
          discriminationMode: false,
          discriminatedIds: [],
          allowDiscriminationMixups: true,
          departedPlayerNames: {},
          roundRobin: roundRobinState,
        };
        const res = await fetch("/api/sessions/current", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "round_robin",
            sessionId: rrSessionId,
            title: rrTitle,
            state: rrPayload,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.session?.id) setRrSessionId(data.session.id);
          if (data.session?.shareToken) setRrShareToken(data.session.shareToken);
        }
      } else {
        const queuePayload: QueueState = {
          players,
          lockedPairs,
          rounds,
          courtCount,
          discriminationMode,
          discriminatedIds,
          allowDiscriminationMixups,
          departedPlayerNames,
        };
        const res = await fetch("/api/sessions/current", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "queue",
            sessionId: queueSessionId,
            title: queueTitle,
            state: queuePayload,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.session?.id) setQueueSessionId(data.session.id);
          if (data.session?.shareToken) {
            setQueueShareToken(data.session.shareToken);
          }
        }
      }
    } catch (err) {
      console.error("Failed to flush session before QR share:", err);
    } finally {
      setIsSyncingQr(false);
    }
  }, [
    capabilities.dbConfigured,
    appView,
    roundRobinState,
    rrSessionId,
    rrTitle,
    players,
    lockedPairs,
    rounds,
    courtCount,
    discriminationMode,
    discriminatedIds,
    allowDiscriminationMixups,
    departedPlayerNames,
    queueSessionId,
    queueTitle,
  ]);

  const openFinishSessionModal = (mode: "queue" | "round_robin") => {
    setFinishTargetMode(mode);
    setShowConfirmReset(true);
  };

  const handleResetAll = async () => {
    const modeToFinish = finishTargetMode;

    if (capabilities.dbConfigured) {
      try {
        if (modeToFinish === "round_robin") {
          const rrPayload: QueueState = {
            players: [],
            lockedPairs: [],
            rounds: [],
            courtCount: 1,
            discriminationMode: false,
            discriminatedIds: [],
            allowDiscriminationMixups: true,
            departedPlayerNames: {},
            roundRobin: roundRobinState,
          };
          await fetch("/api/sessions/current", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              mode: "round_robin",
              sessionId: rrSessionId,
              title: rrTitle,
              state: rrPayload,
            }),
          });

          const res = await fetch("/api/sessions/new", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ mode: "round_robin" }),
          });
          if (res.ok) {
            const data = await res.json();
            skipNextRrDbSaveRef.current = true;
            setRrSessionId(data.session.id);
            setRrShareToken(data.session.shareToken);
            setRrTitle(data.session.title);
            applyRoundRobinOnlyState(data.session.state?.roundRobin);
            if (organization) refreshOrgData();
          }
        } else {
          const queuePayload: QueueState = {
            players,
            lockedPairs,
            rounds,
            courtCount,
            discriminationMode,
            discriminatedIds,
            allowDiscriminationMixups,
            departedPlayerNames,
          };
          await fetch("/api/sessions/current", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              mode: "queue",
              sessionId: queueSessionId,
              title: queueTitle,
              state: queuePayload,
            }),
          });

          const res = await fetch("/api/sessions/new", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ mode: "queue" }),
          });
          if (res.ok) {
            const data = await res.json();
            skipNextQueueDbSaveRef.current = true;
            setQueueSessionId(data.session.id);
            setQueueShareToken(data.session.shareToken);
            setQueueTitle(data.session.title);
            applyQueueOnlyState(data.session.state);
            if (organization) refreshOrgData();
          }
        }
      } catch (err) {
        console.error("Failed to archive/start new session:", err);
      }
    }

    if (modeToFinish === "round_robin") {
      setRoundRobinState(createEmptyRoundRobinState());
    } else {
      setPlayers([]);
      setLockedPairs([]);
      setRounds([]);
      setCourtCount(1);
      setDepartedPlayerNames({});
      setSelectedForLock([]);
      setDiscriminationMode(false);
      setDiscriminatedIds([]);
      setAllowDiscriminationMixups(true);
      setIsSelectingDiscriminated(false);
      setPlayerInput("");
      setSelectedSwapSlot(null);
      setIsPastMatchesOpen(false);
      setActiveMobileTab("players");
    }

    setShowConfirmReset(false);
    showToastNotification(
      organization
        ? `${modeToFinish === "round_robin" ? "Round Robin" : "Queue"} session finished & archived! Organization standings preserved.`
        : `${modeToFinish === "round_robin" ? "Round Robin" : "Queue"} session finished! Ready for a fresh start.`,
      "success",
    );
  };

  const handleOrgAuthenticated = async (org: OrgSummary) => {
    // Clear previous guest tokens immediately before loading Org's own sessions
    setQueueSessionId(null);
    setQueueShareToken(null);
    setRrSessionId(null);
    setRrShareToken(null);
    setOrganization(org);
    setAppView("queue");
    await loadCurrentDbSession();
    await refreshOrgData();
    showToastNotification(`Signed in to ${org.name}!`, "success");
  };

  const handleOrgLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    // Clear Org session tokens immediately before loading Guest's isolated sessions
    setQueueSessionId(null);
    setQueueShareToken(null);
    setRrSessionId(null);
    setRrShareToken(null);
    setOrganization(null);
    setOrgStandings([]);
    setOrgHallOfFame(null);
    setOrgSessions([]);
    setAppView("queue");
    await loadCurrentDbSession();
    showToastNotification("Signed out of Organization.", "info");
  };

  const handleAddOrgPlayersFromHub = async (namesInput: string) => {
    const names = namesInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (names.length === 0) return;

    const res = await fetch("/api/org/players", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ names }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToastNotification(data.error || "Failed to add members.", "error");
      return;
    }
    await refreshOrgData();
    showToastNotification(
      `Added ${data.created?.length ?? 0} member(s) to ${organization?.name || "Organization"}.`,
      "success",
    );
  };

  const handleRenameOrgPlayer = async (playerId: string, name: string) => {
    const res = await fetch(`/api/org/players/${playerId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) {
      showToastNotification("Failed to rename member.", "error");
      return;
    }
    setPlayers((prev) =>
      prev.map((p) =>
        p.orgPlayerId === playerId || p.id === playerId ? { ...p, name } : p,
      ),
    );
    await refreshOrgData();
    showToastNotification(`Renamed member to "${name}".`, "success");
  };

  const handleDeleteOrgPlayer = async (playerId: string) => {
    const res = await fetch(`/api/org/players/${playerId}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      showToastNotification("Failed to delete member.", "error");
      return;
    }
    if (players.some((p) => p.id === playerId || p.orgPlayerId === playerId)) {
      const target = players.find(
        (p) => p.id === playerId || p.orgPlayerId === playerId,
      );
      if (target) handleRemovePlayer(target.id);
    }
    await refreshOrgData();
    showToastNotification("Removed member from Organization.", "info");
  };

  const handleUploadPlayerAvatar = async (playerId: string, file: File) => {
    setGeneratingAvatarIds((prev) => ({ ...prev, [playerId]: true }));
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch(`/api/org/players/${playerId}/avatar`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        showToastNotification(
          data.error || "Failed to upload player photo.",
          "error",
        );
        return;
      }
      await refreshOrgData();
      showToastNotification(
        `Updated player card photo for ${data.player.name}!`,
        "success",
      );
    } catch {
      showToastNotification("Failed to upload photo.", "error");
    } finally {
      setGeneratingAvatarIds((prev) => ({ ...prev, [playerId]: false }));
    }
  };

  const checkInOrgMembers = (membersToCheckIn: OrgPlayerProfile[]) => {
    const existingOrgIds = new Set(players.map((p) => p.orgPlayerId || p.id));
    const fresh = membersToCheckIn.filter((m) => !existingOrgIds.has(m.id));
    if (fresh.length === 0) return;

    let lateBaseline = 0;
    if (rounds.length > 0 && players.length > 0) {
      const counts = players.map((p) => p.baselinePlayed ?? 0);
      lateBaseline = Math.min(...counts);
    }

    const newSessionPlayers: SessionPlayer[] = fresh.map((m) => ({
      id: m.id,
      name: m.name,
      baselinePlayed: lateBaseline,
      orgPlayerId: m.id,
    }));

    const updatedPlayers = [...players, ...newSessionPlayers];
    setPlayers(updatedPlayers);

    if (updatedPlayers.length >= 4 && rounds.length === 0) {
      generateMoreRounds(1, updatedPlayers, []);
    } else if (rounds.length > 0) {
      const remainingIds = newSessionPlayers.map((p) => p.id);
      setRounds((prev) => {
        if (prev.length === 0) return prev;
        const updated = prev.map((r) => ({
          ...r,
          courts: r.courts.map((c) => ({
            ...c,
            teamA: [...c.teamA],
            teamB: [...c.teamB],
          })),
          sittingOut: [...r.sittingOut],
        }));
        const currentRound = updated[updated.length - 1];
        for (const court of currentRound.courts) {
          if (court.winner !== undefined) continue;
          while (court.teamA.length < 2 && remainingIds.length > 0) {
            court.teamA.push(remainingIds.shift()!);
          }
          while (court.teamB.length < 2 && remainingIds.length > 0) {
            court.teamB.push(remainingIds.shift()!);
          }
        }
        currentRound.sittingOut = [...currentRound.sittingOut, ...remainingIds];
        return updated;
      });
    }

    showToastNotification(
      `Checked in ${fresh.length} member(s) into active session.`,
      "success",
    );
  };

  const handleToggleCheckIn = (member: OrgPlayerProfile) => {
    const existing = players.find(
      (p) => p.orgPlayerId === member.id || p.id === member.id,
    );
    if (existing) {
      handleRemovePlayer(existing.id);
    } else {
      checkInOrgMembers([member]);
    }
  };

  const handleUpdateOrgSettings = async (updates: {
    name?: string;
    publicShareEnabled?: boolean;
    email?: string;
    currentPassword?: string;
    newPassword?: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    const res = await fetch("/api/org", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data.error || "Failed to update organization settings.";
      showToastNotification(msg, "error");
      return { ok: false, error: msg };
    }
    setOrganization(data.organization);
    showToastNotification(
      updates.email || updates.newPassword
        ? "Account credentials updated."
        : "Organization settings updated.",
      "success",
    );
    return { ok: true };
  };

  const handleSyncRoundRobinPodium = useCallback(
    async (completedRr: RoundRobinState) => {
      if (
        !organization ||
        !capabilities.dbConfigured ||
        !completedRr.countTowardOrgStats
      ) {
        return;
      }

      try {
        skipNextRrDbSaveRef.current = true;
        const payload: QueueState = {
          players: [],
          lockedPairs: [],
          rounds: [],
          courtCount: 1,
          discriminationMode: false,
          discriminatedIds: [],
          allowDiscriminationMixups: true,
          departedPlayerNames: {},
          roundRobin: completedRr,
        };
        const res = await fetch("/api/sessions/current", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "round_robin",
            sessionId: rrSessionId,
            title: rrTitle,
            state: payload,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.session?.id) setRrSessionId(data.session.id);
          if (data.session?.shareToken) {
            setRrShareToken(data.session.shareToken);
          }
          await refreshOrgData();
          showToastNotification(
            "Player ranks updated based on tournament results!",
            "success",
          );
        }
      } catch (err) {
        console.error("Failed to sync podium ranks:", err);
      }
    },
    [
      organization,
      capabilities.dbConfigured,
      rrSessionId,
      rrTitle,
      refreshOrgData,
      showToastNotification,
    ],
  );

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

  const generateMoreRounds = (
    countToGenerate = 1,
    overridePlayers = players,
    overrideRounds = rounds,
    overrideDiscriminationMode = discriminationMode,
    overrideDiscriminatedIds = discriminatedIds,
    overrideAllowMixups = allowDiscriminationMixups,
    overrideCourtCount = courtCount,
  ) => {
    if (overridePlayers.length < 2) {
      showToastNotification(
        "Need at least 2 players to generate rounds (1v1 / 2v1 / 2v2).",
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
      Math.min(overrideCourtCount, Math.floor(overridePlayers.length / 4) || 1),
    );

    for (let r = 0; r < countToGenerate; r++) {
      const nextRoundId = tempRounds.length + 1;

      if (tempRounds.length === 0) {
        const courtIds = Array.from(
          { length: effectiveCourtCount },
          (_, i) => i + 1,
        );
        const { generatedCourts, remainingSittingOutIds } = buildCourtsFromPool(
          {
            availablePlayers: overridePlayers,
            courtsToFillIds: courtIds,
            historyRounds: [],
            allPlayers: overridePlayers,
            roundIdForStarted: nextRoundId,
            lockedPairs,
            activeDiscriminationMode: overrideDiscriminationMode,
            activeDiscriminatedIds: overrideDiscriminatedIds,
            activeAllowMixups: overrideAllowMixups,
          },
        );

        tempRounds.push({
          id: nextRoundId,
          courts: generatedCourts,
          sittingOut: remainingSittingOutIds,
        });
      } else {
        const prevRound = tempRounds[tempRounds.length - 1];
        const finishedCourts = prevRound.courts.filter(
          (c) => c.winner !== undefined,
        );
        const ongoingCourts = prevRound.courts.filter(
          (c) => c.winner === undefined,
        );

        const archivedPrevRound: Round = {
          ...prevRound,
          courts: finishedCourts,
        };
        tempRounds[tempRounds.length - 1] = archivedPrevRound;

        const busyPlayerIds = new Set(
          ongoingCourts.flatMap((c) => [...c.teamA, ...c.teamB]),
        );
        const availablePlayers = overridePlayers.filter(
          (p) => !busyPlayerIds.has(p.id),
        );

        const ongoingCourtIdSet = new Set(ongoingCourts.map((c) => c.id));
        const allTargetCourtIds = Array.from(
          { length: Math.max(effectiveCourtCount, ongoingCourts.length) },
          (_, i) => i + 1,
        );
        const courtsToFillIds = allTargetCourtIds.filter(
          (id) => !ongoingCourtIdSet.has(id),
        );

        const { generatedCourts, remainingSittingOutIds } = buildCourtsFromPool(
          {
            availablePlayers,
            courtsToFillIds,
            historyRounds: tempRounds,
            allPlayers: overridePlayers,
            roundIdForStarted: nextRoundId,
            lockedPairs,
            activeDiscriminationMode: overrideDiscriminationMode,
            activeDiscriminatedIds: overrideDiscriminatedIds,
            activeAllowMixups: overrideAllowMixups,
          },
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
          .filter((p): p is SessionPlayer => Boolean(p));

        if (benchPlayers.length >= 4) {
          const usedIds = new Set(currentRound.courts.map((c) => c.id));
          let newCourtId = 1;
          while (usedIds.has(newCourtId)) newCourtId++;

          const { generatedCourts, remainingSittingOutIds } =
            buildCourtsFromPool({
              availablePlayers: benchPlayers,
              courtsToFillIds: [newCourtId],
              historyRounds: rounds.slice(0, -1),
              allPlayers: players,
              roundIdForStarted: currentRound.id,
              lockedPairs,
              activeDiscriminationMode: discriminationMode,
              activeDiscriminatedIds: discriminatedIds,
              activeAllowMixups: allowDiscriminationMixups,
            });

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

  // Remove a court and return its players to the current bench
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

    const { generatedCourts, remainingSittingOutIds } = buildCourtsFromPool({
      availablePlayers,
      courtsToFillIds,
      historyRounds: rounds.slice(0, -1),
      allPlayers: players,
      roundIdForStarted: currentRound.id,
      lockedPairs,
      activeDiscriminationMode: nextMode,
      activeDiscriminatedIds: nextIds,
      activeAllowMixups: nextAllowMixups,
    });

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
      className="font-sans max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-3 sm:pt-6 lg:py-8 pb-28 lg:pb-8"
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

        <div className="relative flex flex-col xs:flex-row xs:items-center justify-between gap-2.5 sm:gap-6">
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

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 justify-end">
            <button
              id="btn-qr-share"
              type="button"
              onClick={handleOpenQrShare}
              className="inline-flex items-center justify-center gap-1.5 bg-white/10 hover:bg-white/20 transition px-2.5 py-2 sm:px-3.5 sm:py-2.5 rounded-xl text-[11px] sm:text-xs font-semibold uppercase tracking-wider border border-white/20 text-white shadow-sm cursor-pointer min-h-[36px]"
              title="Share current view via QR code"
            >
              <QrCode className="w-4 h-4 text-[#e2f13c] shrink-0" />
              <span className="hidden md:inline">QR Share</span>
            </button>

            {organization ? (
              <button
                id="btn-org-logout"
                type="button"
                onClick={handleOrgLogout}
                className="inline-flex items-center justify-center gap-1.5 bg-black/25 hover:bg-black/40 transition px-2.5 py-2 sm:px-3.5 sm:py-2.5 rounded-xl text-[11px] sm:text-xs font-semibold border border-white/15 text-white shadow-sm cursor-pointer min-h-[36px]"
                title={`Signed in as ${organization.email} — click to sign out`}
              >
                <Building2 className="w-4 h-4 text-[#e2f13c] shrink-0" />
                <span className="max-w-[96px] sm:max-w-[140px] truncate">
                  {organization.name}
                </span>
                <LogOut className="w-3.5 h-3.5 text-white/70 shrink-0" />
              </button>
            ) : (
              <button
                id="btn-org-signin"
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="inline-flex items-center justify-center gap-1.5 bg-[#e2f13c] hover:bg-[#d6e534] transition px-2.5 py-2 sm:px-3.5 sm:py-2.5 rounded-xl text-[11px] sm:text-xs font-extrabold uppercase tracking-wider border border-[#2f552b] text-[#3e6b39] shadow-sm cursor-pointer min-h-[36px]"
                title="Sign in or create an Organization for Standings, Ranks, Hall of Fame & Player Cards"
              >
                <Building2 className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Organization</span>
              </button>
            )}

            <button
              id="btn-toggle-help"
              onClick={() => setShowHelp(!showHelp)}
              className="inline-flex items-center justify-center gap-1.5 sm:gap-2 bg-white/10 hover:bg-white/20 transition px-2.5 py-2 sm:px-3.5 sm:py-2.5 rounded-xl text-[11px] sm:text-xs font-semibold uppercase tracking-wider border border-white/20 text-white shadow-sm cursor-pointer min-h-[36px]"
              title={showHelp ? "Hide Guide" : "How it works"}
            >
              <HelpCircle className="w-4 h-4 text-[#e2f13c] shrink-0" />
              <span className="hidden sm:inline">
                {showHelp ? "Hide" : "Guide"}
              </span>
            </button>

            {((appView === "queue" &&
              (players.length > 0 || rounds.length > 0)) ||
              (appView === "round_robin" &&
                (roundRobinState.players.length > 0 ||
                  roundRobinState.phase !== "setup"))) && (
              <button
                id="btn-trigger-reset-confirm"
                onClick={() =>
                  openFinishSessionModal(
                    appView === "round_robin" ? "round_robin" : "queue",
                  )
                }
                className="inline-flex items-center justify-center gap-1.5 sm:gap-2 bg-white/15 hover:bg-[#e2f13c] hover:text-[#3e6b39] hover:border-[#e2f13c] active:scale-98 transition px-2.5 py-2 sm:px-3.5 sm:py-2.5 rounded-xl text-[11px] sm:text-xs font-bold uppercase tracking-wider border border-white/20 text-white shadow-sm cursor-pointer min-h-[36px]"
                title="Finish current session and start a new one"
              >
                <Flag className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Finish Session</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* MOBILE ORGANIZATION SIGN-IN BANNER (Guests only, < sm) */}
      {!organization && !dismissedMobileOrgBanner && (
        <div className="sm:hidden mb-4 bg-gradient-to-r from-[#f0f4f0] via-white to-[#f7fbe0] border-2 border-[#3e6b39]/25 rounded-2xl p-3 shadow-xs flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#3e6b39] text-[#e2f13c] flex items-center justify-center shrink-0 shadow-xs">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-black text-slate-900 leading-tight truncate">
                Run a Club or Organization?
              </div>
              <div className="text-[11px] text-slate-600 leading-tight truncate mt-0.5">
                Track Standings, Ranks &amp; Player Cards
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              className="px-3 py-2 rounded-xl bg-[#e2f13c] hover:bg-[#d6e534] text-[#3e6b39] border border-[#3e6b39] text-[11px] font-black uppercase tracking-wide cursor-pointer whitespace-nowrap"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setDismissedMobileOrgBanner(true)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label="Dismiss organization banner"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* PRIMARY VIEW SWITCHER (Queue Board, Round Robin, Org Hub) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 mb-4 sm:mb-6 bg-white p-2 sm:px-3.5 sm:py-2.5 rounded-2xl border border-slate-200 shadow-2xs">
        <div
          className={`grid ${organization ? "grid-cols-3" : "grid-cols-2"} sm:flex items-center gap-1.5 w-full sm:w-auto`}
        >
          <button
            type="button"
            onClick={() => setAppView("queue")}
            className={`inline-flex items-center justify-center sm:justify-start gap-1.5 px-3 sm:px-3.5 py-2.5 sm:py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              appView === "queue"
                ? "bg-[#3e6b39] text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Grid
              className={`w-3.5 h-3.5 shrink-0 ${appView === "queue" ? "text-[#e2f13c]" : "text-[#3e6b39]"}`}
            />
            <span className="truncate">Queue Board</span>
          </button>

          <button
            type="button"
            onClick={() => setAppView("round_robin")}
            className={`inline-flex items-center justify-center sm:justify-start gap-1.5 px-3 sm:px-3.5 py-2.5 sm:py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              appView === "round_robin"
                ? "bg-[#3e6b39] text-white shadow-xs"
                : "text-slate-600 hover:bg-slate-100"
            }`}
          >
            <Swords
              className={`w-3.5 h-3.5 shrink-0 ${appView === "round_robin" ? "text-[#e2f13c]" : "text-[#3e6b39]"}`}
            />
            <span className="truncate">Round Robin</span>
            {roundRobinState.phase !== "setup" && (
              <span className="ml-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-black uppercase bg-[#e2f13c] text-[#3e6b39] shrink-0">
                Live
              </span>
            )}
          </button>

          {organization && (
            <button
              type="button"
              onClick={() => {
                setAppView("org");
                refreshOrgData();
              }}
              className={`inline-flex items-center justify-center sm:justify-start gap-1.5 px-3 sm:px-3.5 py-2.5 sm:py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                appView === "org"
                  ? "bg-[#3e6b39] text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Trophy
                className={`w-3.5 h-3.5 shrink-0 ${appView === "org" ? "text-[#e2f13c]" : "text-[#3e6b39]"}`}
              />
              <span className="sm:hidden truncate">Org Hub</span>
              <span className="hidden sm:inline">
                Standings, Ranks &amp; Hall of Fame
              </span>
              <span className="ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-[#e2f13c] text-[#3e6b39] shrink-0">
                {orgStandings.length}
              </span>
            </button>
          )}
        </div>
        {appView === "queue" && (
          <div className="text-[11px] font-semibold text-slate-500 hidden sm:block">
            {queueTitle}
          </div>
        )}
        {appView === "round_robin" && (
          <div className="text-[11px] font-semibold text-slate-500 hidden sm:block">
            {rrTitle}
          </div>
        )}
      </div>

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
      {appView === "round_robin" ? (
        <RoundRobinPanel
          state={roundRobinState}
          onChange={setRoundRobinState}
          queuePlayers={players}
          isOrgSignedIn={Boolean(organization)}
          orgRoster={orgStandings}
          onOpenQrShare={handleOpenQrShare}
          onFinishSession={() => openFinishSessionModal("round_robin")}
          onPodiumReached={handleSyncRoundRobinPodium}
          onNotify={showToastNotification}
        />
      ) : appView === "org" && organization ? (
        <OrgHubPanel
          organization={organization}
          standings={orgStandings}
          hallOfFame={orgHallOfFame}
          sessions={orgSessions}
          generatingAvatarIds={generatingAvatarIds}
          storageConfigured={capabilities.storageConfigured}
          onAddOrgPlayers={handleAddOrgPlayersFromHub}
          onRenameOrgPlayer={handleRenameOrgPlayer}
          onDeleteOrgPlayer={handleDeleteOrgPlayer}
          onUploadAvatar={handleUploadPlayerAvatar}
          onUpdateOrgSettings={handleUpdateOrgSettings}
        />
      ) : (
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
              <div className="flex items-start justify-between gap-2 mb-1">
                <h2 className="text-xl font-bold text-slate-950 flex items-center gap-2">
                  <Users className="w-5.5 h-5.5 text-[#3e6b39]" />
                  Players Setup
                </h2>
                {organization && orgStandings.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setAppView("org");
                      refreshOrgData();
                    }}
                    className="text-[11px] font-bold text-[#3e6b39] bg-[#f0f4f0] hover:bg-[#e2f13c]/40 px-2.5 py-1 rounded-xl border border-[#3e6b39]/20 transition cursor-pointer shrink-0"
                  >
                    Check In Members ({orgStandings.length})
                  </button>
                )}
              </div>
              <p className="text-slate-500 text-xs mb-5">
                4+ players auto-start 2v2 doubles (2–3 players supported for 1v1
                / 2v1). Added players are listed as active roster chips.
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
                  Tip: Type <i>&quot;Dave, Alice, Charlie, Bob&quot;</i> to
                  paste multiple players quickly.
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
                        const isDiscriminated = isPlayerDiscriminated(
                          player.id,
                        );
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
                        <span className="font-extrabold">
                          Pair up partners:
                        </span>{" "}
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
                          <th className="px-4 py-3 text-center">
                            Wins - Losses
                          </th>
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
                      Add players to the roster and generate rounds to track
                      games played, wins, losses, and bench rotations.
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
            {players.length < 2 && rounds.length === 0 ? (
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
                  Add <b>4+ players</b> to auto-start 2v2 doubles, or{" "}
                  <b>2–3 players</b> for 1v1 / 2v1 games.{" "}
                  <span className="hidden lg:inline">
                    Add your playing squad in the left column to configure the
                    game.
                  </span>
                  <span className="lg:hidden">
                    You currently have <b>{players.length}</b> player
                    {players.length === 1 ? "" : "s"}.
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

                    <button
                      id="btn-queue-finish-session"
                      type="button"
                      onClick={() => openFinishSessionModal("queue")}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#e2f13c] hover:bg-[#d6e534] text-[#3e6b39] border border-[#3e6b39] text-[11px] font-black uppercase tracking-wide cursor-pointer shadow-2xs transition"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      Finish Session
                    </button>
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
                      className="inline-flex items-center gap-2 px-6 py-3 bg-[#e2f13c] hover:bg-[#d6e534] active:scale-97 text-[#3e6b39] border-2 border-[#3e6b39] text-xs font-black uppercase tracking-wider italic shadow-md transition rounded-xl cursor-pointer"
                    >
                      <Shuffle
                        className="w-4 h-4 text-[#3e6b39]"
                        strokeWidth={2.5}
                      />
                      {players.length === 2
                        ? "Generate Initial 1 Round (1v1)"
                        : players.length === 3
                          ? "Generate Initial 1 Round (2v1)"
                          : "Generate Initial 1 Round"}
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
                                              const matchType =
                                                getCourtMatchType(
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
                                                          {matchType ===
                                                          "winners"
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
                                                                title={
                                                                  isPlayerDeparted(
                                                                    pid,
                                                                  )
                                                                    ? "Removed from active lineup"
                                                                    : undefined
                                                                }
                                                                className={`${
                                                                  isPlayerDiscriminated(
                                                                    pid,
                                                                  )
                                                                    ? "bg-gradient-to-r from-amber-800 via-orange-600 to-amber-700 bg-clip-text text-transparent font-extrabold"
                                                                    : ""
                                                                } ${
                                                                  isPlayerDeparted(
                                                                    pid,
                                                                  )
                                                                    ? "opacity-70 italic"
                                                                    : ""
                                                                }`}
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
                                                                title={
                                                                  isPlayerDeparted(
                                                                    pid,
                                                                  )
                                                                    ? "Removed from active lineup"
                                                                    : undefined
                                                                }
                                                                className={`${
                                                                  isPlayerDiscriminated(
                                                                    pid,
                                                                  )
                                                                    ? "bg-gradient-to-r from-amber-800 via-orange-600 to-amber-700 bg-clip-text text-transparent font-extrabold"
                                                                    : ""
                                                                } ${
                                                                  isPlayerDeparted(
                                                                    pid,
                                                                  )
                                                                    ? "opacity-70 italic"
                                                                    : ""
                                                                }`}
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
                                transition={{
                                  duration: 0.2,
                                  ease: "easeInOut",
                                }}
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
                                                  {court.teamA.length === 1 &&
                                                  court.teamB.length === 1
                                                    ? "Singles 1v1"
                                                    : court.teamA.length +
                                                          court.teamB.length ===
                                                        3
                                                      ? `Cutthroat ${court.teamA.length}v${court.teamB.length}`
                                                      : "Doubles 2v2"}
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
                                          <div className="relative z-20 grid grid-cols-2 gap-x-4 sm:gap-x-12 gap-y-4 flex-1 items-center">
                                            {/* TEAM A (LEFT HALF) */}
                                            <div
                                              className={`flex flex-col gap-2 sm:gap-3 justify-center transition-all duration-300 ${court.winner && court.winner !== "teamA" ? "opacity-35 grayscale-[50%]" : "opacity-100"}`}
                                            >
                                              <button
                                                onClick={() =>
                                                  handleSetCourtWinner(
                                                    round.id,
                                                    court.id,
                                                    "teamA",
                                                  )
                                                }
                                                className={`py-1.5 px-1.5 rounded-lg transition-all font-black tracking-wider text-[9px] uppercase cursor-pointer flex items-center justify-center gap-1 ${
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
                                                  draggingSlot.type ===
                                                    "teamA" &&
                                                  draggingSlot.courtId ===
                                                    court.id &&
                                                  draggingSlot.slotIndex ===
                                                    idx;
                                                const isHovered =
                                                  hoveredSlot &&
                                                  hoveredSlot.roundId ===
                                                    round.id &&
                                                  hoveredSlot.type ===
                                                    "teamA" &&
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
                                              className={`flex flex-col gap-2 sm:gap-3 justify-center transition-all duration-300 ${court.winner && court.winner !== "teamB" ? "opacity-35 grayscale-[50%]" : "opacity-100"}`}
                                            >
                                              <button
                                                onClick={() =>
                                                  handleSetCourtWinner(
                                                    round.id,
                                                    court.id,
                                                    "teamB",
                                                  )
                                                }
                                                className={`py-1.5 px-1.5 rounded-lg transition-all font-black tracking-wider text-[9px] uppercase cursor-pointer flex items-center justify-center gap-1 ${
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
                                                  draggingSlot.type ===
                                                    "teamB" &&
                                                  draggingSlot.courtId ===
                                                    court.id &&
                                                  draggingSlot.slotIndex ===
                                                    idx;
                                                const isHovered =
                                                  hoveredSlot &&
                                                  hoveredSlot.roundId ===
                                                    round.id &&
                                                  hoveredSlot.type ===
                                                    "teamB" &&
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
                                            draggingSlot.type ===
                                              "sittingOut" &&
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
                                              onDrop={(e) =>
                                                handleDrop(e, slot)
                                              }
                                              onDragEnd={handleDragEnd}
                                              onClick={() =>
                                                handleSlotTap(slot)
                                              }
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
                      aria-disabled={
                        Boolean(unfinishedRound) || players.length < 2
                      }
                      className={`w-full sm:w-auto justify-center inline-flex items-center gap-2 px-6 py-4 sm:py-3.5 border-2 text-xs font-black uppercase tracking-wider italic shadow-md transition rounded-2xl sm:rounded-xl cursor-pointer ${
                        unfinishedRound || players.length < 2
                          ? "bg-slate-100 hover:bg-slate-200 text-slate-500 border-slate-300 shadow-none"
                          : "bg-[#e2f13c] hover:bg-[#d6e534] active:scale-98 text-[#3e6b39] border-[#3e6b39]"
                      }`}
                    >
                      <Plus
                        className={`w-4 h-4 ${unfinishedRound || players.length < 2 ? "text-slate-400" : "text-[#3e6b39]"}`}
                        strokeWidth={3}
                      />
                      Generate Next Round (Round {rounds.length + 1})
                    </button>
                    {players.length < 2 ? (
                      <p className="text-[11px] font-semibold text-slate-500 text-center">
                        Add at least 2 players above to generate Round{" "}
                        {rounds.length + 1} (Past Matches are preserved above).
                      </p>
                    ) : unfinishedRound ? (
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
      )}

      {/* ==========================================
          MOBILE BOTTOM TAB NAVIGATION BAR (< lg)
          ========================================== */}
      {appView === "queue" && (
        <nav
          id="mobile-bottom-nav"
          aria-label="Mobile navigation"
          className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-4px_20px_rgba(0,0,0,0.06)] lg:hidden"
        >
          <div className="max-w-md mx-auto grid grid-cols-3 gap-1 px-3 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))]">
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
      )}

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
              <div className="flex items-center gap-3 text-[#3e6b39] mb-4">
                <div className="bg-[#f0f4f0] p-2.5 rounded-2xl border border-[#3e6b39]/20 shrink-0">
                  <Flag className="w-6 h-6" />
                </div>
                <h3 className="text-xl font-black text-slate-900 tracking-tight">
                  Finish{" "}
                  {finishTargetMode === "round_robin"
                    ? "Round Robin"
                    : "Queue"}{" "}
                  Session?
                </h3>
              </div>

              <p className="text-slate-500 text-sm leading-relaxed mb-6">
                {organization
                  ? `This finishes the current ${finishTargetMode === "round_robin" ? "Round Robin" : "Queue"} session (archiving it to Past Sessions if games were played) without affecting your other modes. Your Organization's Standings, Ranks, and Hall of Fame are preserved.`
                  : `This wraps up the current ${finishTargetMode === "round_robin" ? "Round Robin" : "Queue"} session and clears it so you can start fresh, without affecting your other modes.`}
              </p>

              <div className="flex gap-3 justify-end">
                <button
                  id="btn-cancel-reset"
                  onClick={() => setShowConfirmReset(false)}
                  className="px-4 py-3 bg-slate-100 hover:bg-slate-200 rounded-xl text-sm font-semibold text-slate-700 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  id="btn-confirm-reset"
                  onClick={handleResetAll}
                  className="inline-flex items-center gap-2 px-5 py-3 bg-[#3e6b39] hover:bg-[#31572d] text-white rounded-xl text-sm font-bold shadow-md transition cursor-pointer"
                >
                  <Flag className="w-4 h-4 text-[#e2f13c]" />
                  Finish Session
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ORGANIZATION AUTH & QR SHARE MODALS */}
      <OrgAuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        dbConfigured={capabilities.dbConfigured}
        onAuthenticated={handleOrgAuthenticated}
      />

      <QrShareModal
        isOpen={showQrModal}
        onClose={() => setShowQrModal(false)}
        shareMode={appView}
        shareToken={
          appView === "round_robin" ? rrShareToken : queueShareToken
        }
        isSyncing={isSyncingQr}
        orgSlug={organization?.slug}
        orgName={organization?.name}
        publicShareEnabled={organization?.publicShareEnabled ?? true}
        onTogglePublicShare={
          organization
            ? (next) => handleUpdateOrgSettings({ publicShareEnabled: next })
            : undefined
        }
      />

      {/* ==========================================
          GUEST-ONLY SPONSOR / AD FOOTER SLOT
          (Automatically hidden for signed-in Organizations)
          ========================================== */}
      <AdSlot
        placement="home_footer"
        disabled={Boolean(organization)}
        className="mt-10"
      />

      {/* ==========================================
          FOOTER INFO / RECENT LOGS
          ========================================== */}
      <footer
        id="app-credit-footer"
        className="mt-12 pt-8 border-t border-slate-200 text-center text-xs text-slate-400"
      >
        <p className="font-medium">
          Pickleball Queue Generator &bull; Clyde Joseph &bull; 2026 &bull;{" "}
          <Link
            href="/privacy"
            className="underline decoration-slate-300 hover:text-[#3e6b39] transition"
          >
            Privacy Policy
          </Link>
        </p>
        <p className="mt-1 text-[10px]">
          {capabilities.dbConfigured
            ? "Sessions, player W-Ls, and Organization rankings are persisted to PostgreSQL."
            : "State is persistently saved locally in your browser. Add DATABASE_URL for cloud & Organization sync."}
        </p>
      </footer>
    </div>
  );
}
