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

export interface QueueState {
  players: SessionPlayer[];
  lockedPairs: LockedPair[];
  rounds: Round[];
  courtCount: number;
  discriminationMode: boolean;
  discriminatedIds: string[];
  allowDiscriminationMixups: boolean;
  departedPlayerNames: Record<string, string>;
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

export interface SessionSummary {
  id: string;
  title: string;
  status: "active" | "archived";
  shareToken: string;
  createdAt: string;
  updatedAt: string;
  playerCount: number;
  roundCount: number;
}
