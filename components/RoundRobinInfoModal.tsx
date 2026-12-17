"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Award,
  ChevronLeft,
  ChevronRight,
  Crown,
  Dices,
  Flame,
  GitMerge,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  Swords,
  Users,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

interface RoundRobinInfoModalProps {
  open: boolean;
  onClose: () => void;
}

interface SimScene {
  id: number;
  badge: string;
  title: string;
  caption: string;
  durationMs: number;
}

const SIM_SCENES: SimScene[] = [
  {
    id: 0,
    badge: "Step 1 • Pre-Generated Rounds",
    title: "Rotating Partners & Different Opponents",
    caption:
      "All 6 players get pre-generated rounds. Every round mixes partners and opponents while rotating sit-outs fairly.",
    durationMs: 4400,
  },
  {
    id: 1,
    badge: "Step 2 • Round Robin Standings",
    title: "Wins, Win %, & Point Diff Rank Everyone",
    caption:
      "After Round Robin finishes, Top 3 auto-qualify for Elimination. Bottom 3 enter the Wild Card pool!",
    durationMs: 4400,
  },
  {
    id: 2,
    badge: "Step 3 • Wild Card Lucky Draw",
    title: "One Bubble Player Gets a Second Life!",
    caption:
      "A random Wild Card draw pulls Nina (0W-2L) back into Elimination — anyone still has a shot at the title.",
    durationMs: 4400,
  },
  {
    id: 3,
    badge: "Step 4 • Balanced Random Pairing",
    title: "Top Half + Bottom Half = Fair Matchups",
    caption:
      "Qualifiers split into Top Half (Maya, Leo) and Bottom Half (Chloe, Nina ✨), then randomly pair 1 Top + 1 Bottom.",
    durationMs: 4400,
  },
  {
    id: 4,
    badge: "Step 5 • Elimination Bracket",
    title: "Advancing Earns Extra Rounds & Wins",
    caption:
      "Eliminated players stop at their Round Robin count. Advancing teams play Semifinals & Finals for bonus wins!",
    durationMs: 4600,
  },
  {
    id: 5,
    badge: "Step 6 • Final Stats & Podium",
    title: "More Rounds Played = Top Final Stats",
    caption:
      "Final tournament stats combine Round Robin + Elimination — rewarding players who advance with the most games and wins.",
    durationMs: 5200,
  },
];

const WILDCARD_POOL = ["Kai", "Sam", "Nina"];

export function RoundRobinInfoModal({
  open,
  onClose,
}: RoundRobinInfoModalProps) {
  const [activeTab, setActiveTab] = useState<"simulation" | "mechanics">(
    "simulation",
  );
  const [sceneIdx, setSceneIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [progress, setProgress] = useState(0);
  const [rouletteIdx, setRouletteIdx] = useState(0);
  const [rouletteLocked, setRouletteLocked] = useState(false);

  const elapsedRef = useRef(0);
  const sceneIdxRef = useRef(0);

  // Sync ref when sceneIdx changes
  useEffect(() => {
    sceneIdxRef.current = sceneIdx;
  }, [sceneIdx]);

  // Reset when modal opens
  useEffect(() => {
    if (!open) return;
    elapsedRef.current = 0;
    sceneIdxRef.current = 0;
    setSceneIdx(0);
    setProgress(0);
    setIsPlaying(true);
    setActiveTab("simulation");
  }, [open]);

  // Clean timer loop (never calls setState inside another state updater)
  useEffect(() => {
    if (!open || activeTab !== "simulation" || !isPlaying) return;

    const tickMs = 50;
    const timer = window.setInterval(() => {
      const currentScene = SIM_SCENES[sceneIdxRef.current];
      elapsedRef.current += tickMs;

      if (elapsedRef.current >= currentScene.durationMs) {
        elapsedRef.current = 0;
        const nextIdx = (sceneIdxRef.current + 1) % SIM_SCENES.length;
        sceneIdxRef.current = nextIdx;
        setSceneIdx(nextIdx);
        setProgress(0);
      } else {
        setProgress(
          Math.min(100, (elapsedRef.current / currentScene.durationMs) * 100),
        );
      }
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [open, activeTab, isPlaying]);

  // Wild Card roulette animation during Scene 2 (index 2)
  useEffect(() => {
    if (!open || sceneIdx !== 2) {
      setRouletteLocked(false);
      return;
    }
    setRouletteLocked(false);
    let step = 0;
    const spin = window.setInterval(() => {
      step += 1;
      if (step >= 10) {
        setRouletteIdx(2); // Land on Nina
        setRouletteLocked(true);
        window.clearInterval(spin);
      } else {
        setRouletteIdx(step % WILDCARD_POOL.length);
      }
    }, 150);
    return () => window.clearInterval(spin);
  }, [open, sceneIdx]);

  if (!open) return null;

  const scene = SIM_SCENES[sceneIdx] ?? SIM_SCENES[0];

  const jumpToScene = (idx: number) => {
    const safe = (idx + SIM_SCENES.length) % SIM_SCENES.length;
    elapsedRef.current = 0;
    sceneIdxRef.current = safe;
    setSceneIdx(safe);
    setProgress(0);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/65 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl w-full max-w-3xl max-h-[90vh] flex flex-col border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#3e6b39] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-[#e2f13c] text-[#3e6b39] flex items-center justify-center shrink-0">
              <Swords className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-black leading-tight truncate">
                Round Robin + Elimination Guide
              </h3>
              <p className="text-[11px] text-white/80 truncate">
                Interactive simulation &amp; complete tournament mechanics
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white/15 cursor-pointer shrink-0"
            aria-label="Close guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-slate-100 flex items-center gap-2 shrink-0 bg-slate-50/70">
          <button
            type="button"
            onClick={() => setActiveTab("simulation")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              activeTab === "simulation"
                ? "bg-[#3e6b39] text-white shadow-xs"
                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
            }`}
          >
            <Play className="w-3.5 h-3.5" />
            Sample Simulation Preview
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("mechanics")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer ${
              activeTab === "mechanics"
                ? "bg-[#3e6b39] text-white shadow-xs"
                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            Full Mechanics Breakdown
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {activeTab === "simulation" ? (
            <div className="space-y-4">
              {/* Video-style Animated Stage */}
              <div className="rounded-3xl bg-gradient-to-br from-[#1d341a] via-[#2b4d27] to-[#1a2e18] text-white border-2 border-[#3e6b39] overflow-hidden shadow-lg">
                {/* Top HUD */}
                <div className="px-4 py-3 bg-black/25 flex items-center justify-between gap-2 border-b border-white/10">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#e2f13c]">
                    <span className="w-2 h-2 rounded-full bg-[#e2f13c] animate-pulse" />
                    {scene.badge}
                  </span>
                  <span className="text-[11px] font-bold text-white/70">
                    Scene {sceneIdx + 1} / {SIM_SCENES.length}
                  </span>
                </div>

                {/* Animated Scene Canvas */}
                <div className="p-4 sm:p-6 min-h-[300px] flex flex-col justify-between gap-4">
                  <div>
                    <h4 className="text-lg sm:text-xl font-black tracking-tight">
                      {scene.title}
                    </h4>
                    <p className="text-xs text-white/80 mt-1">
                      {scene.caption}
                    </p>
                  </div>

                  <AnimatePresence mode="wait">
                    <motion.div
                      key={scene.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.25 }}
                      className="flex-1 flex items-center"
                    >
                      {scene.id === 0 && (
                        <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                          {[
                            {
                              r: "Round 1",
                              a: "Maya & Leo",
                              b: "Chloe & Sam",
                              out: "Kai, Nina",
                            },
                            {
                              r: "Round 2",
                              a: "Maya & Chloe",
                              b: "Kai & Nina",
                              out: "Leo, Sam",
                            },
                            {
                              r: "Round 3",
                              a: "Leo & Kai",
                              b: "Sam & Nina",
                              out: "Maya, Chloe",
                            },
                          ].map((item, i) => (
                            <motion.div
                              key={item.r}
                              initial={{ opacity: 0, scale: 0.94 }}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={{ delay: i * 0.14 }}
                              className="relative bg-[#3e6b39] rounded-2xl p-3 border-2 border-[#254621] space-y-2 overflow-hidden"
                            >
                              <div className="absolute inset-0 border border-white/20 rounded-xl m-1 pointer-events-none" />
                              <div className="relative z-10 flex items-center justify-between text-[10px] font-black uppercase text-[#e2f13c]">
                                <span>{item.r}</span>
                                <span>Court 1</span>
                              </div>
                              <div className="relative z-10 bg-[#e2f13c] text-[#3e6b39] rounded-xl px-2.5 py-1.5 font-black flex items-center justify-between">
                                <span className="truncate">{item.a}</span>
                                <span className="text-[9px] ml-1 shrink-0">
                                  WIN ✓
                                </span>
                              </div>
                              <div className="relative z-10 bg-black/30 rounded-xl px-2.5 py-1.5 font-semibold text-white/80 truncate">
                                {item.b}
                              </div>
                              <div className="relative z-10 text-[10px] text-white/65">
                                Resting: {item.out}
                              </div>
                            </motion.div>
                          ))}
                        </div>
                      )}

                      {scene.id === 1 && (
                        <div className="w-full bg-black/25 rounded-2xl p-3.5 border border-white/10 space-y-1.5 text-xs">
                          {[
                            { name: "Maya", rec: "2W - 0L", q: "Auto-Qualify" },
                            { name: "Leo", rec: "2W - 0L", q: "Auto-Qualify" },
                            { name: "Chloe", rec: "1W - 1L", q: "Auto-Qualify" },
                            { name: "Kai", rec: "1W - 1L", q: "Wild Card Pool" },
                            { name: "Sam", rec: "0W - 2L", q: "Wild Card Pool" },
                            { name: "Nina", rec: "0W - 2L", q: "Wild Card Pool" },
                          ].map((row, idx) => (
                            <motion.div
                              key={row.name}
                              initial={{ opacity: 0, x: -10 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ delay: idx * 0.07 }}
                              className={`flex items-center justify-between px-3 py-1.5 rounded-xl ${
                                idx < 3
                                  ? "bg-emerald-500/20 border border-emerald-400/30"
                                  : "bg-white/5 border border-white/10 text-white/75"
                              }`}
                            >
                              <div className="flex items-center gap-2 font-bold">
                                <span className="w-5 text-[10px] text-[#e2f13c]">
                                  #{idx + 1}
                                </span>
                                <span>{row.name}</span>
                              </div>
                              <div className="flex items-center gap-2.5">
                                <span className="font-mono text-[11px]">
                                  {row.rec}
                                </span>
                                <span
                                  className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                                    idx < 3
                                      ? "bg-[#e2f13c] text-[#3e6b39]"
                                      : "bg-white/10 text-white/75"
                                  }`}
                                >
                                  {row.q}
                                </span>
                              </div>
                            </motion.div>
                          ))}
                        </div>
                      )}

                      {scene.id === 2 && (
                        <div className="w-full flex flex-col items-center justify-center gap-3 py-2">
                          <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-white/75">
                            <span>Wild Card Pool:</span>
                            {WILDCARD_POOL.map((name, idx) => {
                              const active = rouletteIdx === idx;
                              return (
                                <span
                                  key={name}
                                  className={`px-3 py-1 rounded-xl font-black transition-all ${
                                    active
                                      ? "bg-[#e2f13c] text-[#3e6b39] scale-110 shadow-md"
                                      : rouletteLocked
                                        ? "bg-white/10 line-through opacity-50"
                                        : "bg-white/10 text-white/80"
                                  }`}
                                >
                                  {name}
                                  {rouletteLocked && active ? " ✨" : ""}
                                </span>
                              );
                            })}
                          </div>
                          <motion.div
                            animate={{
                              scale: rouletteLocked ? 1 : 0.96,
                              opacity: rouletteLocked ? 1 : 0.75,
                            }}
                            transition={{
                              type: "spring",
                              stiffness: 260,
                              damping: 18,
                            }}
                            className="bg-gradient-to-r from-amber-400/25 via-[#e2f13c]/25 to-amber-400/25 border-2 border-[#e2f13c] rounded-2xl px-6 py-4 text-center shadow-lg"
                          >
                            <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-widest text-[#e2f13c]">
                              <Dices className="w-4 h-4" />
                              {rouletteLocked
                                ? "Wild Card Winner!"
                                : "Drawing Wild Card..."}
                            </div>
                            <div className="text-xl sm:text-2xl font-black mt-1">
                              {rouletteLocked
                                ? "Nina Enters Elimination!"
                                : WILDCARD_POOL[rouletteIdx]}
                            </div>
                            <div className="text-[11px] text-white/80 mt-0.5">
                              {rouletteLocked
                                ? "Kai & Sam finish with 2 Round Robin games"
                                : "Selecting lucky player from non-qualifiers"}
                            </div>
                          </motion.div>
                        </div>
                      )}

                      {scene.id === 3 && (
                        <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <motion.div
                            initial={{ opacity: 0, x: -14 }}
                            animate={{ opacity: 1, x: 0 }}
                            className="bg-white/10 border border-[#e2f13c]/60 rounded-2xl p-4 space-y-2"
                          >
                            <div className="flex items-center justify-between text-[10px] font-black uppercase text-[#e2f13c]">
                              <span>Elimination Team 1</span>
                              <span>Top + Wild Card ✨</span>
                            </div>
                            <div className="text-base font-black">
                              Maya (#1) + Nina (WC ✨)
                            </div>
                            <p className="text-[11px] text-white/75">
                              Combined RR Wins: 2W — Balanced pairing!
                            </p>
                          </motion.div>
                          <motion.div
                            initial={{ opacity: 0, x: 14 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: 0.14 }}
                            className="bg-white/10 border border-white/20 rounded-2xl p-4 space-y-2"
                          >
                            <div className="flex items-center justify-between text-[10px] font-black uppercase text-emerald-300">
                              <span>Elimination Team 2</span>
                              <span>Top + Bottom Half</span>
                            </div>
                            <div className="text-base font-black">
                              Leo (#2) + Chloe (#3)
                            </div>
                            <p className="text-[11px] text-white/75">
                              Combined RR Wins: 3W — Fair head-to-head!
                            </p>
                          </motion.div>
                        </div>
                      )}

                      {scene.id === 4 && (
                        <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <div className="bg-black/25 border border-white/15 rounded-2xl p-3.5 space-y-2">
                            <div className="text-[10px] font-black uppercase text-white/60">
                              Eliminated Early (Stopped at RR)
                            </div>
                            <div className="flex justify-between py-1 border-b border-white/10 text-white/65">
                              <span>Kai</span>
                              <span>2 Games (1W-1L)</span>
                            </div>
                            <div className="flex justify-between py-1 text-white/65">
                              <span>Sam</span>
                              <span>2 Games (0W-2L)</span>
                            </div>
                          </div>
                          <motion.div
                            initial={{ scale: 0.96 }}
                            animate={{ scale: 1 }}
                            className="bg-emerald-500/20 border-2 border-[#e2f13c] rounded-2xl p-3.5 space-y-2"
                          >
                            <div className="flex items-center justify-between text-[10px] font-black uppercase text-[#e2f13c]">
                              <span>Championship Final (+Extra Rounds!)</span>
                              <GitMerge className="w-3.5 h-3.5" />
                            </div>
                            <div className="bg-[#e2f13c] text-[#3e6b39] rounded-xl px-3 py-2 font-black flex items-center justify-between">
                              <span>Maya &amp; Nina ✨</span>
                              <span>11 - 9 🏆</span>
                            </div>
                            <div className="bg-black/25 rounded-xl px-3 py-1.5 font-semibold text-white/80 flex items-center justify-between">
                              <span>Leo &amp; Chloe</span>
                              <span>9</span>
                            </div>
                          </motion.div>
                        </div>
                      )}

                      {scene.id === 5 && (
                        <div className="w-full bg-black/25 rounded-2xl p-3.5 border border-white/15 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between text-[10px] font-black uppercase text-[#e2f13c] px-2">
                            <span>Final Combined Stats (RR + Elimination)</span>
                            <span>Games &bull; Record</span>
                          </div>
                          {[
                            {
                              name: "Maya 🏆",
                              badge: "Champion",
                              detail: "3G • 3W-0L (100%)",
                              highlight: true,
                            },
                            {
                              name: "Leo 🥈",
                              badge: "Finalist",
                              detail: "3G • 2W-1L (67%)",
                              highlight: false,
                            },
                            {
                              name: "Nina ✨🏆",
                              badge: "Wild Card Champ!",
                              detail: "3G • 1W-2L (+1 Elim W)",
                              highlight: true,
                            },
                            {
                              name: "Chloe 🥈",
                              badge: "Finalist",
                              detail: "3G • 1W-2L (33%)",
                              highlight: false,
                            },
                            {
                              name: "Kai",
                              badge: "Eliminated in RR",
                              detail: "2G • 1W-1L",
                              highlight: false,
                            },
                          ].map((p, idx) => (
                            <motion.div
                              key={p.name}
                              initial={{ opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: idx * 0.07 }}
                              className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl ${
                                p.highlight
                                  ? "bg-[#e2f13c]/20 border border-[#e2f13c]/50"
                                  : "bg-white/5"
                              }`}
                            >
                              <div className="flex items-center gap-1.5 font-bold min-w-0">
                                <span className="truncate">{p.name}</span>
                                <span className="hidden sm:inline text-[10px] px-1.5 py-0.5 rounded-md bg-white/10 text-white/80 shrink-0">
                                  {p.badge}
                                </span>
                              </div>
                              <span className="font-mono text-[11px] font-bold shrink-0">
                                {p.detail}
                              </span>
                            </motion.div>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  </AnimatePresence>
                </div>

                {/* Progress Bars + Video Controls */}
                <div className="px-4 py-3 bg-black/35 border-t border-white/10 space-y-2.5">
                  <div className="grid grid-cols-6 gap-1.5">
                    {SIM_SCENES.map((s, idx) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => jumpToScene(idx)}
                        className="h-1.5 rounded-full bg-white/20 overflow-hidden cursor-pointer"
                        title={s.title}
                      >
                        <div
                          className="h-full bg-[#e2f13c] transition-[width] duration-75"
                          style={{
                            width:
                              idx < sceneIdx
                                ? "100%"
                                : idx === sceneIdx
                                  ? `${progress}%`
                                  : "0%",
                          }}
                        />
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setIsPlaying((p) => !p)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#e2f13c] text-[#3e6b39] text-xs font-black cursor-pointer"
                      >
                        {isPlaying ? (
                          <>
                            <Pause className="w-3.5 h-3.5" />
                            Pause
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5" />
                            Play
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          jumpToScene(0);
                          setIsPlaying(true);
                        }}
                        className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                        title="Restart simulation"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => jumpToScene(sceneIdx - 1)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        Prev
                      </button>
                      <button
                        type="button"
                        onClick={() => jumpToScene(sceneIdx + 1)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
                      >
                        Next
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-[#f0f4f0] rounded-2xl p-3.5 border border-[#3e6b39]/15 text-xs text-slate-700 flex items-start gap-2.5">
                <Flame className="w-4 h-4 text-[#3e6b39] shrink-0 mt-0.5" />
                <p>
                  <strong className="text-slate-900">
                    Why advancing matters:
                  </strong>{" "}
                  Players who qualify for Elimination (or win the Wild Card!)
                  keep playing additional bracket rounds. Every Elimination win
                  and game counts toward the tournament&apos;s final stats board
                  — and optionally toward your Organization&apos;s RR &amp;
                  Standings.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="flex items-center gap-2 font-black text-slate-900">
                  <Swords className="w-4 h-4 text-[#3e6b39]" />
                  1. Pre-Generated Round Robin
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Rounds are auto-generated from your player count (defaulting
                  to a full rotating-partner cycle, with a custom round slider).
                  Our scheduler minimizes repeated partners and opponents while
                  rotating sit-outs evenly.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="flex items-center gap-2 font-black text-slate-900">
                  <Award className="w-4 h-4 text-[#3e6b39]" />
                  2. Fast Scoring &amp; Tiebreakers
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Tap Team A or Team B on the court card to record Win/Loss
                  instantly, or optionally enter exact scores (e.g. 11–7).
                  Rankings break ties by:{" "}
                  <strong>Wins → Win % → Point Diff → Head-to-Head</strong>.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-1.5">
                <div className="flex items-center gap-2 font-black text-amber-950">
                  <Dices className="w-4 h-4 text-amber-600" />
                  3. Wild Card Entry (or Adaptive Bye)
                </div>
                <p className="text-amber-900/80 leading-relaxed">
                  Top players auto-qualify for Elimination (up to Top 16 /
                  configurable team count or All Players), and 1–2{" "}
                  <strong>Wild Card</strong> spots are randomly drawn from the
                  remaining players for a thrilling second chance!
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5">
                <div className="flex items-center gap-2 font-black text-slate-900">
                  <Shuffle className="w-4 h-4 text-[#3e6b39]" />
                  4. Balanced Random Pairing
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Elimination qualifiers are split into{" "}
                  <strong>Top Half</strong> (strongest W/L) and{" "}
                  <strong>Bottom Half</strong>, then randomly paired 1 Top + 1
                  Bottom so every team is competitive. You can reshuffle or swap
                  before locking the bracket.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-1.5 sm:col-span-2">
                <div className="flex items-center gap-2 font-black text-emerald-950">
                  <Crown className="w-4 h-4 text-[#3e6b39]" />
                  5. Single Elimination, Extra Rounds &amp; Live Sharing
                </div>
                <p className="text-emerald-950/80 leading-relaxed">
                  Fixed teams battle through Quarterfinals, Semifinals, an
                  optional 3rd-Place Bronze match, and the Championship Final.
                  Advancing teams play more rounds to rack up the highest total
                  wins &amp; stats on the final board — and everything streams
                  live on the QR Share link.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
