"use client";

import React, { useState } from "react";
import { Building2, Loader2, Lock, Mail, X } from "lucide-react";
import type { OrgSummary } from "@/lib/types";

interface OrgAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  dbConfigured: boolean;
  onAuthenticated: (org: OrgSummary) => void;
}

export function OrgAuthModal({
  isOpen,
  onClose,
  dbConfigured,
  onAuthenticated,
}: OrgAuthModalProps) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [orgName, setOrgName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const endpoint =
        mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          ...(mode === "register" && orgName.trim()
            ? { name: orgName.trim() }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed.");
        return;
      }
      onAuthenticated(data.organization);
      onClose();
      setEmail("");
      setPassword("");
      setOrgName("");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[#3e6b39] text-[#e2f13c] flex items-center justify-center shadow-sm">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-slate-900">
                {mode === "register"
                  ? "Create Organization"
                  : "Access Organization"}
              </h3>
              <p className="text-xs text-slate-500">
                Track Standings, Ranks, Hall of Fame &amp; Player Cards
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 bg-[#f0f4f0] p-1 rounded-2xl">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`py-2 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
              mode === "login"
                ? "bg-[#3e6b39] text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setError(null);
            }}
            className={`py-2 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
              mode === "register"
                ? "bg-[#3e6b39] text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Create New Org
          </button>
        </div>

        {!dbConfigured && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs text-amber-900 leading-relaxed">
            <strong>Database not configured yet:</strong> Add{" "}
            <code className="font-mono bg-amber-100 px-1 rounded">
              DATABASE_URL
            </code>{" "}
            (Supabase PostgreSQL) to your{" "}
            <code className="font-mono bg-amber-100 px-1 rounded">.env</code>{" "}
            and push the schema with{" "}
            <code className="font-mono bg-amber-100 px-1 rounded">
              yarn drizzle-kit push
            </code>{" "}
            to enable Organization accounts.
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === "register" && (
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                Organization Name{" "}
                <span className="text-slate-400 font-normal normal-case">
                  (optional — defaults from email)
                </span>
              </label>
              <div className="relative">
                <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="e.g. Sunday Dink Club"
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 focus:border-[#3e6b39] focus:bg-white rounded-xl text-sm outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
              Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                placeholder="club@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 focus:border-[#3e6b39] focus:bg-white rounded-xl text-sm outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                minLength={6}
                placeholder="Minimum 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 focus:border-[#3e6b39] focus:bg-white rounded-xl text-sm outline-none"
              />
            </div>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-3 py-2 text-xs font-medium">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !dbConfigured}
            className="w-full py-3 rounded-xl bg-[#e2f13c] hover:bg-[#d6e534] disabled:opacity-50 text-[#3e6b39] border-2 border-[#3e6b39] text-xs font-black uppercase tracking-wider shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {mode === "register"
              ? "Create & Enter Organization"
              : "Sign In to Organization"}
          </button>
        </form>
      </div>
    </div>
  );
}
