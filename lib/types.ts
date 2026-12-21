export interface SessionPlayer {
  id: string;
  name: string;
  baselinePlayed?: number;
  orgPlayerId?: string;
}

export type LockedPair = [string, string];

export interface CourtMatchup {
  id: number;
  teamA: string[]; // 1 or 2 playerIds
  teamB: string[]; // 1 or 2 playerIds
  winner?: "teamA" | "teamB";
  startedInRound?: number;
}

export interface Round {
  id: number;
  courts: CourtMatchup[];
  sittingOut: string[]; // playerIds sitting out
}

export interface SlotDetails {
  roundId: number;
  type: "teamA" | "teamB" | "sittingOut";
  courtId?: number;
  slotIndex: number;
}

export type RoundRobinPhase =
  | "setup"
  | "round_robin"
  | "wildcard_pairing"
  | "elimination"
  | "completed";

export interface RoundRobinMatch {
  id: number;
  teamA: [string, string];
  teamB: [string, string];
  winner?: "teamA" | "teamB";
  scoreA?: number;
  scoreB?: number;
}

export interface RoundRobinRound {
  id: number;
  courts: RoundRobinMatch[];
  sittingOut: string[];
}

export interface EliminationTeam {
  id: string;
  name: string;
  playerIds: [string, string];
  seed: number;
  combinedWins: number;
  hasWildCard: boolean;
  wildCardPlayerIds: string[];
}

export interface EliminationMatch {
  id: string;
  roundIndex: number; // 0..N-1 for main bracket, -1 for 3rd place
  roundLabel: string;
  matchIndex: number;
  teamAId: string | null;
  teamBId: string | null;
  winnerTeamId?: string;
  scoreA?: number;
  scoreB?: number;
  isBye?: boolean;
  isBronze?: boolean;
  nextMatchId?: string;
  nextMatchSlot?: "teamAId" | "teamBId";
  loserNextMatchId?: string;
  loserNextMatchSlot?: "teamAId" | "teamBId";
}

export interface RoundRobinState {
  phase: RoundRobinPhase;
  players: SessionPlayer[];
  withdrawnPlayerIds: string[];
  courtCount: number;
  totalRounds: number;
  countTowardOrgStats: boolean;
  includeBronzeMatch: boolean;
  qualifierCount: number;
  wildCardSlots: number;
  wildCardMode: "lucky_draw" | "bye_or_comeback";
  rounds: RoundRobinRound[];
  directQualifierIds: string[];
  wildCardPlayerIds: string[];
  eliminationTeams: EliminationTeam[];
  eliminationMatches: EliminationMatch[];
  championTeamId?: string;
  runnerUpTeamId?: string;
  thirdPlaceTeamId?: string;
}

export interface QueueState {
  players: SessionPlayer[];
  lockedPairs: LockedPair[];
  rounds: Round[];
  courtCount: number;
  discriminationMode: boolean;
  discriminatedIds: string[];
  allowDiscriminationMixups: boolean;
  departedPlayerNames: Record<string, string>;
  roundRobin?: RoundRobinState;
}

export interface OrgSummary {
  id: string;
  name: string;
  slug: string;
  email: string;
  publicShareEnabled: boolean;
}

export interface OrgPlayerProfile {
  id: string;
  organizationId: string;
  name: string;
  wins: number;
  losses: number;
  gamesPlayed: number;
  winRate: number;
  rr: number;
  peakRr: number;
  winStreak: number;
  avatarUrl: string | null;
  createdAt: string;
}

export type SessionMode = "queue" | "round_robin";

export interface SessionSummary {
  id: string;
  mode?: SessionMode;
  title: string;
  status: "active" | "archived";
  shareToken: string;
  createdAt: string;
  updatedAt: string;
  playerCount: number;
  roundCount: number;
  gamesPlayed?: number;
}

export type AdPlacement = "home_footer" | "share_banner";

export interface PublicAdCreative {
  id: string;
  sponsorName: string;
  altText: string;
  desktopImageUrl: string;
  mobileImageUrl: string;
  clickUrl: string;
}

export interface AdCampaignAdmin {
  id: string;
  sponsorName: string;
  altText: string;
  targetUrl: string;
  desktopImageUrl: string;
  desktopStoragePath: string | null;
  mobileImageUrl: string;
  mobileStoragePath: string | null;
  placements: AdPlacement[];
  weight: number;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
  impressions: number;
  clicks: number;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}
