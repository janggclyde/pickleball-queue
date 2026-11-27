"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Award, Crown, RefreshCw, Trophy, Users } from "lucide-react";
import type { HallOfFameSummary } from "@/lib/org-stats";
import type { OrgPlayerProfile, QueueState } from "@/lib/types";
import { PlayerCard } from "./PlayerCard";
import { ValorantRankBadge } from "./ValorantRankBadge";

interface PublicShowcaseProps {
  endpoint: string;
}

interface PublicPayload {
  organization?: {
    name: string;
    slug: string;
    standings?: OrgPlayerProfile[];
    hallOfFame?: HallOfFameSummary;
  } | null;
  standings?: OrgPlayerProfile[];
  hallOfFame?: HallOfFameSummary;
  session?: {
    id: string;
    title: string;
    updatedAt: string;
    state: QueueState;
  } | null;
  activeSession?: {
    id: string;
    title: string;
    updatedAt: string;
    state: QueueState;
  } | null;
  error?: string;
}

export function PublicShowcaseView({ endpoint }: PublicShowcaseProps) {
  const [data, setData] = useState<PublicPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(
    async (withLoading = true) => {
      if (withLoading) setLoading(true);
      try {
        const res = await fetch(endpoint, { cache: "no-store" });
        const json = (await res.json()) as PublicPayload;
        if (!res.ok) {
          setError(json.error || "Unable to load shared view.");
        } else {
          setError(null);
          setData(json);
        }
      } catch {
        setError("Network error while loading shared view.");
      } finally {
        setLoading(false);
      }
    },
    [endpoint],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(endpoint, { cache: "no-store" });
        const json = (await res.json()) as PublicPayload;
        if (cancelled) return;
        if (!res.ok) {
          setError(json.error || "Unable to load shared view.");
        } else {
          setError(null);
          setData(json);
        }
      } catch {
        if (!cancelled) setError("Network error while loading shared view.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [endpoint]);

  if (loading && !data) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm font-bold text-[#3e6b39]">
        Loading live pickleball view...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center gap-4">
        <h1 className="text-xl font-black text-slate-900">
          {error || "Not Found"}
        </h1>
        <Link
          href="/"
          className="px-4 py-2 rounded-xl bg-[#3e6b39] text-white text-xs font-bold"
        >
          Back to Queue Generator
        </Link>
      </div>
    );
  }

  const session = data.session || data.activeSession || null;
  const org = data.organization || null;
  const standings = data.standings || org?.standings || [];
  const hallOfFame = data.hallOfFame || org?.hallOfFame || null;

  const resolveName = (id: string): string => {
    if (!session) return id;
    return (
      session.state.players.find((p) => p.id === id)?.name ||
      session.state.departedPlayerNames?.[id] ||
      "Player"
    );
  };

  const currentRound =
    session && session.state.rounds.length > 0
      ? session.state.rounds[session.state.rounds.length - 1]
      : null;

  return (
    <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      <header className="bg-[#3e6b39] text-white rounded-3xl p-5 sm:p-6 shadow-md flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest text-[#e2f13c]">
            Read-Only Live View
          </span>
          <h1 className="text-2xl font-black tracking-tight">
            {org?.name || session?.title || "Pickleball Queue"}
          </h1>
          {session && (
            <p className="text-xs text-white/80 mt-0.5">
              {session.title} &bull; Updated{" "}
              {new Date(session.updatedAt).toLocaleTimeString()}
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fetchData(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
          <Link
            href="/"
            className="px-3.5 py-2 rounded-xl bg-[#e2f13c] text-[#3e6b39] text-xs font-black"
          >
            Open App
          </Link>
        </div>
      </header>

      {/* Live Session Matchups */}
      {session && (
        <section className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 card-shadow space-y-4">
          <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-[#3e6b39]" />
            {currentRound
              ? `Current Match • Round ${currentRound.id}`
              : "Active Queue"}
          </h2>

          {!currentRound ? (
            <p className="text-xs text-slate-500">
              No rounds generated yet ({session.state.players.length} players
              checked in).
            </p>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {currentRound.courts.map((court) => (
                  <div
                    key={court.id}
                    className="bg-[#3e6b39] text-white rounded-2xl p-4 border-2 border-[#254621] space-y-3"
                  >
                    <div className="flex items-center justify-between text-xs font-black uppercase text-[#e2f13c]">
                      <span>Court {court.id}</span>
                      {court.winner && (
                        <span>
                          {court.winner === "teamA" ? "Team A" : "Team B"} Won!
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-xs font-bold">
                      <div className="bg-black/25 rounded-xl p-3 space-y-1">
                        <div className="text-[10px] uppercase text-white/60">
                          Team A
                        </div>
                        {court.teamA.map((pid) => (
                          <div key={pid}>{resolveName(pid)}</div>
                        ))}
                      </div>
                      <div className="bg-black/25 rounded-xl p-3 space-y-1">
                        <div className="text-[10px] uppercase text-white/60">
                          Team B
                        </div>
                        {court.teamB.map((pid) => (
                          <div key={pid}>{resolveName(pid)}</div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {currentRound.sittingOut.length > 0 && (
                <div className="bg-[#f0f4f0] rounded-2xl p-3.5 text-xs">
                  <span className="font-extrabold uppercase tracking-wider text-slate-600 mr-2">
                    Sitting Out:
                  </span>
                  <span className="font-semibold text-slate-800">
                    {currentRound.sittingOut.map(resolveName).join(", ")}
                  </span>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Hall of Fame */}
      {hallOfFame && hallOfFame.podium.length > 0 && (
        <section className="bg-gradient-to-br from-[#233d20] via-[#3e6b39] to-[#1e351b] rounded-3xl p-5 sm:p-6 text-white shadow-lg space-y-4">
          <div className="flex items-center gap-2">
            <Crown className="w-5 h-5 text-[#e2f13c]" />
            <h2 className="text-lg font-black">Hall of Fame</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {hallOfFame.podium.map((player, idx) => (
              <PlayerCard
                key={player.id}
                player={player}
                rankPosition={idx + 1}
              />
            ))}
          </div>
          {hallOfFame.awards.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
              {hallOfFame.awards.map((award) => (
                <PlayerCard
                  key={award.key}
                  player={award.player}
                  awardTitle={award.title}
                  awardMetric={award.metricLabel}
                  compact
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Standings */}
      {standings.length > 0 && (
        <section className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200 card-shadow space-y-3">
          <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <Award className="w-5 h-5 text-[#3e6b39]" />
            Standings
          </h2>

          {/* Mobile Standings Cards (< md) */}
          <div className="md:hidden space-y-2.5">
            {standings.map((p, idx) => (
              <div
                key={`mobile-${p.id}`}
                className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3 flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-xs font-black text-slate-400 w-5 text-center shrink-0">
                    #{idx + 1}
                  </span>
                  <div className="w-9 h-9 rounded-xl overflow-hidden bg-slate-800 text-white flex items-center justify-center font-black text-xs shrink-0">
                    {p.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={p.avatarUrl}
                        alt={p.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      p.name.slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">
                      {p.name}
                    </div>
                    <div className="mt-0.5">
                      <ValorantRankBadge rr={p.rr} size="sm" />
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-mono font-bold text-slate-800">
                    {p.wins}W-{p.losses}L
                  </div>
                  <div className="text-[11px] font-mono font-extrabold text-[#3e6b39]">
                    {p.winRate}% WR
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Standings Table (md+) */}
          <div className="hidden md:block overflow-x-auto rounded-2xl border border-slate-100">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#f0f4f0] text-[#3e6b39] font-extrabold uppercase">
                <tr>
                  <th className="px-4 py-3">#</th>
                  <th className="px-4 py-3">Player</th>
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3 text-center">W - L</th>
                  <th className="px-4 py-3 text-center">Win Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {standings.map((p, idx) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5 font-black text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="px-4 py-2.5 font-bold text-slate-900">
                      <div className="flex items-center gap-2">
                        {p.avatarUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={p.avatarUrl}
                            alt={p.name}
                            className="w-7 h-7 rounded-lg object-cover"
                          />
                        )}
                        {p.name}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <ValorantRankBadge rr={p.rr} size="sm" />
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono font-bold">
                      {p.wins}W - {p.losses}L
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono font-bold text-[#3e6b39]">
                      {p.winRate}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}
