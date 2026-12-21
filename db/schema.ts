import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import type { AdPlacement, QueueState } from "@/lib/types";

export const organizations = pgTable(
  "organizations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    publicShareEnabled: boolean("public_share_enabled").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("organizations_slug_idx").on(table.slug),
    uniqueIndex("organizations_email_idx").on(table.email),
  ],
);

export const orgPlayers = pgTable(
  "org_players",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    wins: integer("wins").default(0).notNull(),
    losses: integer("losses").default(0).notNull(),
    gamesPlayed: integer("games_played").default(0).notNull(),
    rr: integer("rr").default(0).notNull(),
    peakRr: integer("peak_rr").default(0).notNull(),
    winStreak: integer("win_streak").default(0).notNull(),
    avatarUrl: text("avatar_url"),
    avatarStoragePath: text("avatar_storage_path"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("org_players_org_idx").on(table.organizationId)],
);

export const queueSessions = pgTable(
  "queue_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id").references(() => organizations.id, {
      onDelete: "cascade",
    }),
    guestToken: text("guest_token"),
    shareToken: text("share_token").notNull(),
    mode: text("mode").default("queue").notNull(), // "queue" | "round_robin"
    title: text("title").notNull(),
    status: text("status").default("active").notNull(), // "active" | "archived"
    stateJson: jsonb("state_json").$type<QueueState>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("queue_sessions_share_token_idx").on(table.shareToken),
    index("queue_sessions_org_idx").on(table.organizationId),
    index("queue_sessions_guest_idx").on(table.guestToken),
  ],
);

export const orgMatchResults = pgTable(
  "org_match_results",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => queueSessions.id, { onDelete: "cascade" }),
    roundId: integer("round_id").notNull(),
    courtId: integer("court_id").notNull(),
    winner: text("winner").notNull(), // "teamA" | "teamB"
    winnerOrgPlayerIds: jsonb("winner_org_player_ids")
      .$type<string[]>()
      .notNull(),
    loserOrgPlayerIds: jsonb("loser_org_player_ids")
      .$type<string[]>()
      .notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("org_match_results_org_idx").on(table.organizationId),
    index("org_match_results_session_idx").on(table.sessionId),
  ],
);

export const adCampaigns = pgTable(
  "ad_campaigns",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sponsorName: text("sponsor_name").notNull(),
    altText: text("alt_text").notNull(),
    targetUrl: text("target_url").notNull(),
    desktopImageUrl: text("desktop_image_url").notNull(),
    desktopStoragePath: text("desktop_storage_path"),
    mobileImageUrl: text("mobile_image_url").notNull(),
    mobileStoragePath: text("mobile_storage_path"),
    placements: jsonb("placements").$type<AdPlacement[]>().notNull(),
    weight: integer("weight").default(1).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    impressions: integer("impressions").default(0).notNull(),
    clicks: integer("clicks").default(0).notNull(),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("ad_campaigns_active_idx").on(table.isActive)],
);
