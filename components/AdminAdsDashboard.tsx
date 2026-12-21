"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Calendar,
  Check,
  Copy,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  Lock,
  LogOut,
  Megaphone,
  MousePointerClick,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  AD_PLACEMENT_OPTIONS,
  computeCtr,
  getCampaignLifecycleStatus,
} from "@/lib/ads";
import type { AdCampaignAdmin, AdPlacement } from "@/lib/types";

interface AdminStatusPayload {
  authenticated: boolean;
  adminConfigured: boolean;
  dbConfigured: boolean;
  storageConfigured: boolean;
  adsenseConfigured: boolean;
  adsenseHomeSlotConfigured: boolean;
  adsenseShareSlotConfigured: boolean;
}

interface CampaignFormState {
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
  startsAt: string;
  endsAt: string;
  notes: string;
}

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocalValue(val: string): string | null {
  const trimmed = val.trim();
  if (!trimmed) return null;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function createEmptyForm(): CampaignFormState {
  return {
    sponsorName: "",
    altText: "",
    targetUrl: "",
    desktopImageUrl: "",
    desktopStoragePath: null,
    mobileImageUrl: "",
    mobileStoragePath: null,
    placements: ["share_banner", "home_footer"],
    weight: 1,
    isActive: true,
    startsAt: "",
    endsAt: "",
    notes: "",
  };
}

function formatDateShort(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function AdminAdsDashboard() {
  const [status, setStatus] = useState<AdminStatusPayload | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [passwordInput, setPasswordInput] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  const [campaigns, setCampaigns] = useState<AdCampaignAdmin[]>([]);
  const [loadingCampaigns, setLoadingCampaigns] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<
    "all" | "live" | "scheduled" | "paused" | "ended"
  >("all");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CampaignFormState>(createEmptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [savingForm, setSavingForm] = useState(false);
  const [uploadingVariant, setUploadingVariant] = useState<
    "desktop" | "mobile" | null
  >(null);

  const [deleteTarget, setDeleteTarget] = useState<AdCampaignAdmin | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error";
  } | null>(null);

  const notify = useCallback(
    (message: string, type: "success" | "error" = "success") => {
      setToast({ message, type });
      window.setTimeout(() => {
        setToast((curr) => (curr?.message === message ? null : curr));
      }, 3200);
    },
    [],
  );

  const loadCampaigns = useCallback(async () => {
    setLoadingCampaigns(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/admin/ads", { cache: "no-store" });
      const data = (await res.json()) as {
        campaigns?: AdCampaignAdmin[];
        error?: string;
      };
      if (!res.ok) {
        setLoadError(data.error || "Failed to load sponsor campaigns.");
        return;
      }
      setCampaigns(data.campaigns || []);
    } catch {
      setLoadError("Network error while fetching sponsor campaigns.");
    } finally {
      setLoadingCampaigns(false);
    }
  }, []);

  const refreshAdminState = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/auth", { cache: "no-store" });
      const data = (await res.json()) as AdminStatusPayload;
      setStatus(data);
      if (data.authenticated && data.dbConfigured) {
        await loadCampaigns();
      }
    } catch {
      setAuthError("Unable to reach admin authentication service.");
    } finally {
      setLoadingStatus(false);
    }
  }, [loadCampaigns]);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const res = await fetch("/api/admin/auth", { cache: "no-store" });
        const data = (await res.json()) as AdminStatusPayload;
        if (!active) return;
        setStatus(data);
        if (data.authenticated && data.dbConfigured) {
          setLoadingCampaigns(true);
          setLoadError(null);
          try {
            const adsRes = await fetch("/api/admin/ads", { cache: "no-store" });
            const adsData = (await adsRes.json()) as {
              campaigns?: AdCampaignAdmin[];
              error?: string;
            };
            if (!active) return;
            if (!adsRes.ok) {
              setLoadError(adsData.error || "Failed to load sponsor campaigns.");
            } else {
              setCampaigns(adsData.campaigns || []);
            }
          } catch {
            if (active) {
              setLoadError("Network error while fetching sponsor campaigns.");
            }
          } finally {
            if (active) setLoadingCampaigns(false);
          }
        }
      } catch {
        if (active) {
          setAuthError("Unable to reach admin authentication service.");
        }
      } finally {
        if (active) setLoadingStatus(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!passwordInput.trim()) {
      setAuthError("Enter your admin password.");
      return;
    }

    setSigningIn(true);
    try {
      const res = await fetch("/api/admin/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setAuthError(data.error || "Sign in failed.");
        return;
      }
      setPasswordInput("");
      await refreshAdminState();
    } catch {
      setAuthError("Network error while signing in.");
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await fetch("/api/admin/auth", { method: "DELETE" }).catch(() => {});
    setCampaigns([]);
    setStatus((prev) => (prev ? { ...prev, authenticated: false } : prev));
  };

  const openCreateModal = () => {
    setEditingId(null);
    setForm(createEmptyForm());
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (campaign: AdCampaignAdmin) => {
    setEditingId(campaign.id);
    setForm({
      sponsorName: campaign.sponsorName,
      altText: campaign.altText,
      targetUrl: campaign.targetUrl,
      desktopImageUrl: campaign.desktopImageUrl,
      desktopStoragePath: campaign.desktopStoragePath,
      mobileImageUrl: campaign.mobileImageUrl,
      mobileStoragePath: campaign.mobileStoragePath,
      placements: campaign.placements,
      weight: campaign.weight,
      isActive: campaign.isActive,
      startsAt: toDatetimeLocalValue(campaign.startsAt),
      endsAt: toDatetimeLocalValue(campaign.endsAt),
      notes: campaign.notes || "",
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleUploadBanner = async (
    variant: "desktop" | "mobile",
    file: File,
  ) => {
    setUploadingVariant(variant);
    setFormError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("variant", variant);

      const res = await fetch("/api/admin/ads/upload", {
        method: "POST",
        body: fd,
      });
      const data = (await res.json()) as {
        publicUrl?: string;
        storagePath?: string;
        error?: string;
      };
      if (!res.ok || !data.publicUrl) {
        setFormError(data.error || "Banner upload failed.");
        return;
      }

      if (variant === "desktop") {
        setForm((prev) => ({
          ...prev,
          desktopImageUrl: data.publicUrl!,
          desktopStoragePath: data.storagePath || null,
        }));
      } else {
        setForm((prev) => ({
          ...prev,
          mobileImageUrl: data.publicUrl!,
          mobileStoragePath: data.storagePath || null,
        }));
      }
      notify(
        `${variant === "desktop" ? "Desktop (728x90)" : "Mobile (320x100)"} banner uploaded.`,
      );
    } catch {
      setFormError("Network error while uploading banner.");
    } finally {
      setUploadingVariant(null);
    }
  };

  const handleTogglePlacement = (placement: AdPlacement) => {
    setForm((prev) => {
      const exists = prev.placements.includes(placement);
      const next = exists
        ? prev.placements.filter((p) => p !== placement)
        : [...prev.placements, placement];
      return { ...prev, placements: next };
    });
  };

  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.sponsorName.trim()) {
      setFormError("Sponsor name is required.");
      return;
    }
    if (!form.targetUrl.trim()) {
      setFormError("Destination URL is required.");
      return;
    }
    if (!form.desktopImageUrl.trim()) {
      setFormError("Desktop banner image (728x90) is required.");
      return;
    }
    if (!form.mobileImageUrl.trim()) {
      setFormError("Mobile banner image (320x100) is required.");
      return;
    }
    if (form.placements.length === 0) {
      setFormError("Select at least one placement.");
      return;
    }

    setSavingForm(true);
    try {
      const payload = {
        sponsorName: form.sponsorName.trim(),
        altText:
          form.altText.trim() || `${form.sponsorName.trim()} sponsor banner`,
        targetUrl: form.targetUrl.trim(),
        desktopImageUrl: form.desktopImageUrl.trim(),
        desktopStoragePath: form.desktopStoragePath,
        mobileImageUrl: form.mobileImageUrl.trim(),
        mobileStoragePath: form.mobileStoragePath,
        placements: form.placements,
        weight: Math.min(100, Math.max(1, Number(form.weight) || 1)),
        isActive: form.isActive,
        startsAt: fromDatetimeLocalValue(form.startsAt),
        endsAt: fromDatetimeLocalValue(form.endsAt),
        notes: form.notes.trim() || null,
      };

      const url = editingId ? `/api/admin/ads/${editingId}` : "/api/admin/ads";
      const method = editingId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        campaign?: AdCampaignAdmin;
        error?: string;
      };

      if (!res.ok || !data.campaign) {
        setFormError(data.error || "Failed to save sponsor campaign.");
        return;
      }

      if (editingId) {
        setCampaigns((prev) =>
          prev.map((c) => (c.id === editingId ? data.campaign! : c)),
        );
        notify(`Updated ${data.campaign.sponsorName}.`);
      } else {
        setCampaigns((prev) => [data.campaign!, ...prev]);
        notify(`Created campaign for ${data.campaign.sponsorName}.`);
      }

      setModalOpen(false);
    } catch {
      setFormError("Network error while saving campaign.");
    } finally {
      setSavingForm(false);
    }
  };

  const handleToggleActive = async (campaign: AdCampaignAdmin) => {
    setTogglingId(campaign.id);
    try {
      const res = await fetch(`/api/admin/ads/${campaign.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !campaign.isActive }),
      });
      const data = (await res.json()) as {
        campaign?: AdCampaignAdmin;
        error?: string;
      };
      if (!res.ok || !data.campaign) {
        notify(data.error || "Could not update campaign status.", "error");
        return;
      }
      setCampaigns((prev) =>
        prev.map((c) => (c.id === campaign.id ? data.campaign! : c)),
      );
      notify(
        data.campaign.isActive
          ? `Resumed ${data.campaign.sponsorName}.`
          : `Paused ${data.campaign.sponsorName}.`,
      );
    } catch {
      notify("Network error while updating status.", "error");
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/ads/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        notify(data.error || "Failed to delete campaign.", "error");
        return;
      }
      setCampaigns((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      notify(`Deleted ${deleteTarget.sponsorName}.`);
      setDeleteTarget(null);
    } catch {
      notify("Network error while deleting campaign.", "error");
    } finally {
      setDeleting(false);
    }
  };

  const handleCopySponsorReport = async (campaign: AdCampaignAdmin) => {
    const ctr = computeCtr(campaign.clicks, campaign.impressions);
    const range =
      campaign.startsAt || campaign.endsAt
        ? `${campaign.startsAt ? formatDateShort(campaign.startsAt) : "Start"} - ${campaign.endsAt ? formatDateShort(campaign.endsAt) : "Ongoing"}`
        : "Ongoing";
    const placementsText = campaign.placements
      .map((p) =>
        p === "share_banner" ? "Live Share Banner" : "Main App Footer",
      )
      .join(" + ");

    const report = [
      `Pickleball Queue Generator — Sponsor Performance Report`,
      `Sponsor: ${campaign.sponsorName}`,
      `Placements: ${placementsText}`,
      `Schedule: ${range}`,
      `Impressions: ${campaign.impressions.toLocaleString()}`,
      `Clicks: ${campaign.clicks.toLocaleString()}`,
      `CTR: ${ctr.toFixed(2)}%`,
    ].join("\n");

    try {
      await navigator.clipboard.writeText(report);
      setCopiedId(campaign.id);
      notify("Sponsor report copied to clipboard!");
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === campaign.id ? null : curr));
      }, 2000);
    } catch {
      notify("Unable to copy to clipboard.", "error");
    }
  };

  const summary = useMemo(() => {
    let liveCount = 0;
    let totalImpressions = 0;
    let totalClicks = 0;
    for (const c of campaigns) {
      if (getCampaignLifecycleStatus(c) === "live") liveCount += 1;
      totalImpressions += c.impressions;
      totalClicks += c.clicks;
    }
    return {
      liveCount,
      totalCount: campaigns.length,
      totalImpressions,
      totalClicks,
      overallCtr: computeCtr(totalClicks, totalImpressions),
    };
  }, [campaigns]);

  const filteredCampaigns = useMemo(() => {
    if (filterStatus === "all") return campaigns;
    return campaigns.filter(
      (c) => getCampaignLifecycleStatus(c) === filterStatus,
    );
  }, [campaigns, filterStatus]);

  if (loadingStatus) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 text-sm font-bold text-[#3e6b39] p-6">
        <div className="w-10 h-10 rounded-full border-4 border-[#3e6b39]/20 border-t-[#3e6b39] animate-spin" />
        <span>Loading Sponsor Ads Manager...</span>
      </div>
    );
  }

  // LOGIN GATE
  if (!status?.authenticated) {
    return (
      <main className="min-h-screen flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 card-shadow overflow-hidden">
          <div className="bg-[#3e6b39] text-white px-6 py-5 border-b border-[#254621] flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#e2f13c] text-[#3e6b39] flex items-center justify-center shadow-sm shrink-0">
              <Shield className="w-5 h-5" strokeWidth={2.5} />
            </div>
            <div>
              <h1 className="text-lg font-black tracking-tight">
                Sponsor Ads Admin
              </h1>
              <p className="text-xs text-white/80">
                Pickleball Queue Generator
              </p>
            </div>
          </div>

          <div className="p-6 space-y-5">
            {!status?.adminConfigured && (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 space-y-1.5">
                <div className="flex items-center gap-1.5 font-extrabold">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  ADMIN_PASSWORD Not Set
                </div>
                <p className="leading-relaxed">
                  Add <code className="font-mono font-bold">ADMIN_PASSWORD</code>{" "}
                  (and <code className="font-mono font-bold">AUTH_SECRET</code>)
                  to your environment variables, then restart/redeploy to unlock
                  this dashboard.
                </p>
              </div>
            )}

            <form onSubmit={handleSignIn} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-extrabold uppercase tracking-wider text-slate-600"
                >
                  Admin Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="admin-password"
                    type="password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Enter admin password"
                    autoFocus
                    disabled={!status?.adminConfigured || signingIn}
                    className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-50 border border-slate-200 focus:border-[#3e6b39] focus:bg-white text-sm outline-none transition"
                  />
                </div>
              </div>

              {authError && (
                <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={!status?.adminConfigured || signingIn}
                className="w-full py-3 px-4 rounded-xl bg-[#3e6b39] hover:bg-[#31572d] disabled:bg-slate-200 disabled:text-slate-400 text-white font-extrabold text-sm shadow-sm transition cursor-pointer"
              >
                {signingIn ? "Signing In..." : "Sign In to Ads Manager"}
              </button>
            </form>

            <div className="pt-2 border-t border-slate-100 text-center">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-[#3e6b39] transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Pickleball Queue Generator
              </Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-6xl mx-auto px-3.5 sm:px-6 py-5 sm:py-8 space-y-6">
      {/* TOAST */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-2xl shadow-xl border text-xs font-extrabold flex items-center gap-2 ${
              toast.type === "error"
                ? "bg-rose-600 text-white border-rose-700"
                : "bg-[#3e6b39] text-white border-[#254621]"
            }`}
          >
            {toast.type === "error" ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <Check className="w-4 h-4 text-[#e2f13c] shrink-0" />
            )}
            <span>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* HERO HEADER */}
      <header className="relative bg-gradient-to-br from-[#244421] via-[#3e6b39] to-[#2c5228] text-white rounded-3xl p-5 sm:p-7 shadow-xl border border-[#254621] overflow-hidden">
        <div className="absolute -top-16 -right-16 w-56 h-56 rounded-full bg-[#e2f13c]/15 blur-3xl pointer-events-none" />
        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#e2f13c] text-[#233d20] text-[10px] font-black uppercase tracking-wider">
                <Megaphone className="w-3 h-3" />
                Hybrid Ads Manager
              </span>
              <Link
                href="/"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 text-[10px] font-bold transition"
              >
                <ArrowLeft className="w-3 h-3 text-[#e2f13c]" />
                Back to App
              </Link>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Direct Sponsor Campaigns
            </h1>
            <p className="text-xs sm:text-sm text-white/80">
              Manage 728&times;90 desktop &amp; 320&times;100 mobile sponsor
              banners, schedules, rotation weights, and ROI reports.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openCreateModal}
              disabled={!status.dbConfigured}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#e2f13c] hover:bg-[#d6e534] disabled:bg-white/20 disabled:text-white/50 text-[#233d20] font-black text-xs uppercase tracking-wider shadow-sm transition cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={3} />
              New Sponsor
            </button>
            <button
              type="button"
              onClick={() => void loadCampaigns()}
              disabled={loadingCampaigns || !status.dbConfigured}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/15 text-xs font-bold transition cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#e2f13c] ${
                  loadingCampaigns ? "animate-spin" : ""
                }`}
              />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-black/25 hover:bg-black/40 border border-white/15 text-xs font-bold transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 text-white/80" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* KPI SUMMARY CARDS */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 card-shadow">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Live Sponsors</span>
            <Megaphone className="w-4 h-4 text-[#3e6b39]" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl sm:text-3xl font-black text-slate-900">
              {summary.liveCount}
            </span>
            <span className="text-xs font-bold text-slate-400">
              / {summary.totalCount} total
            </span>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 card-shadow">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Total Impressions</span>
            <Eye className="w-4 h-4 text-[#3e6b39]" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-black text-slate-900 font-mono">
            {summary.totalImpressions.toLocaleString()}
          </div>
        </div>

        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 card-shadow">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Total Clicks</span>
            <MousePointerClick className="w-4 h-4 text-[#3e6b39]" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-black text-slate-900 font-mono">
            {summary.totalClicks.toLocaleString()}
          </div>
        </div>

        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 card-shadow">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>Average CTR</span>
            <BarChart3 className="w-4 h-4 text-[#3e6b39]" />
          </div>
          <div className="mt-2 text-2xl sm:text-3xl font-black text-[#3e6b39] font-mono">
            {summary.overallCtr.toFixed(2)}%
          </div>
        </div>
      </section>

      {/* SYSTEM & FALLBACK STATUS STRIP */}
      <section className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 card-shadow flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-bold ${
              status.dbConfigured
                ? "bg-[#f0f4f0] text-[#3e6b39] border border-[#3e6b39]/20"
                : "bg-rose-50 text-rose-700 border border-rose-200"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                status.dbConfigured ? "bg-emerald-500" : "bg-rose-500"
              }`}
            />
            Database: {status.dbConfigured ? "Connected" : "Not Configured"}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-bold ${
              status.storageConfigured
                ? "bg-[#f0f4f0] text-[#3e6b39] border border-[#3e6b39]/20"
                : "bg-amber-50 text-amber-800 border border-amber-200"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                status.storageConfigured ? "bg-emerald-500" : "bg-amber-500"
              }`}
            />
            Banner Upload:{" "}
            {status.storageConfigured
              ? "Supabase Storage Ready"
              : "Paste Image URL Mode"}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-bold ${
              status.adsenseConfigured
                ? "bg-[#f0f4f0] text-[#3e6b39] border border-[#3e6b39]/20"
                : "bg-slate-100 text-slate-600 border border-slate-200"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                status.adsenseConfigured ? "bg-emerald-500" : "bg-slate-400"
              }`}
            />
            AdSense Fallback:{" "}
            {status.adsenseConfigured
              ? `Active (${[
                  status.adsenseShareSlotConfigured ? "Share" : null,
                  status.adsenseHomeSlotConfigured ? "Home" : null,
                ]
                  .filter(Boolean)
                  .join(" + ") || "Slots pending"})`
              : "Hidden until configured"}
          </span>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-bold text-slate-500">
          <Link href="/privacy" className="hover:text-[#3e6b39] underline">
            /privacy
          </Link>
          <a
            href="/ads.txt"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[#3e6b39] underline"
          >
            /ads.txt
          </a>
        </div>
      </section>

      {/* ERROR CALLOUT */}
      {loadError && (
        <div className="rounded-3xl bg-rose-50 border border-rose-200 p-4 sm:p-5 text-xs sm:text-sm text-rose-800 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-extrabold">Could not load campaigns</p>
            <p>{loadError}</p>
          </div>
        </div>
      )}

      {/* FILTER BAR & CAMPAIGN LIST */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex flex-wrap gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs">
            {(["all", "live", "scheduled", "paused", "ended"] as const).map(
              (tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilterStatus(tab)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold capitalize transition cursor-pointer ${
                    filterStatus === tab
                      ? "bg-[#3e6b39] text-white shadow-xs"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {tab}
                </button>
              ),
            )}
          </div>
          <span className="text-xs font-semibold text-slate-500">
            Showing {filteredCampaigns.length} of {campaigns.length} campaigns
          </span>
        </div>

        {loadingCampaigns && campaigns.length === 0 ? (
          <div className="bg-white rounded-3xl p-10 border border-slate-200 text-center text-sm font-bold text-slate-400">
            Loading campaigns...
          </div>
        ) : filteredCampaigns.length === 0 ? (
          <div className="bg-white rounded-3xl p-10 border border-slate-200 card-shadow text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#f0f4f0] text-[#3e6b39] flex items-center justify-center mx-auto">
              <Megaphone className="w-6 h-6" />
            </div>
            <h2 className="text-base font-black text-slate-900">
              {campaigns.length === 0
                ? "No sponsor campaigns yet"
                : `No ${filterStatus} campaigns`}
            </h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {campaigns.length === 0
                ? "Add your first local pickleball club, paddle brand, or tournament sponsor banner. Until a sponsor is active or AdSense is configured, ad slots stay cleanly hidden."
                : "Try switching the status filter above or create a new sponsor campaign."}
            </p>
            {campaigns.length === 0 && status.dbConfigured && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#3e6b39] hover:bg-[#31572d] text-white text-xs font-extrabold cursor-pointer transition"
              >
                <Plus className="w-4 h-4 text-[#e2f13c]" />
                Add First Sponsor
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredCampaigns.map((c) => {
              const lifecycle = getCampaignLifecycleStatus(c);
              const ctr = computeCtr(c.clicks, c.impressions);
              const badgeStyles = {
                live: "bg-emerald-100 text-emerald-800 border-emerald-200",
                scheduled: "bg-sky-100 text-sky-800 border-sky-200",
                paused: "bg-amber-100 text-amber-800 border-amber-200",
                ended: "bg-slate-100 text-slate-600 border-slate-200",
              }[lifecycle];

              return (
                <article
                  key={c.id}
                  className="bg-white rounded-3xl p-4 sm:p-6 border border-slate-200 card-shadow space-y-4"
                >
                  {/* Top Row */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-lg font-black text-slate-900 truncate">
                          {c.sponsorName}
                        </h3>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${badgeStyles}`}
                        >
                          {lifecycle}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#f0f4f0] text-[#3e6b39] border border-[#3e6b39]/20">
                          Weight {c.weight}x
                        </span>
                      </div>

                      <a
                        href={c.targetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#3e6b39] hover:underline break-all"
                      >
                        <span>{c.targetUrl}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>

                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {c.placements.map((p) => (
                          <span
                            key={p}
                            className="px-2.5 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold"
                          >
                            {p === "share_banner"
                              ? "Public Share (/share)"
                              : "Main App Footer (Guests)"}
                          </span>
                        ))}
                        {(c.startsAt || c.endsAt) && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-600 text-[11px] font-semibold">
                            <Calendar className="w-3 h-3 text-slate-400" />
                            {c.startsAt
                              ? formatDateShort(c.startsAt)
                              : "Immediate"}{" "}
                            &rarr;{" "}
                            {c.endsAt ? formatDateShort(c.endsAt) : "No end"}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleToggleActive(c)}
                        disabled={togglingId === c.id}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                          c.isActive
                            ? "bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200"
                            : "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200"
                        }`}
                      >
                        {c.isActive ? (
                          <>
                            <Pause className="w-3.5 h-3.5" />
                            Pause
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5" />
                            Resume
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleCopySponsorReport(c)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#f0f4f0] hover:bg-[#e3ece3] text-[#3e6b39] border border-[#3e6b39]/20 text-xs font-extrabold transition cursor-pointer"
                        title="Copy shareable sponsor performance report"
                      >
                        {copiedId === c.id ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Report
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditModal(c)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-extrabold transition cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Edit
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleteTarget(c)}
                        className="inline-flex items-center justify-center p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition cursor-pointer"
                        title="Delete campaign"
                        aria-label={`Delete ${c.sponsorName}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Banner Previews */}
                  <div className="grid grid-cols-1 lg:grid-cols-[1fr_240px] gap-3 bg-[#f0f4f0]/70 rounded-2xl p-3 border border-slate-200/80">
                    <div className="space-y-1">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                        Desktop Banner (728&times;90)
                      </span>
                      <div className="rounded-xl overflow-hidden bg-white border border-slate-200 max-w-[728px]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={c.desktopImageUrl}
                          alt={`${c.sponsorName} desktop preview`}
                          className="w-full aspect-[728/90] object-cover"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                        Mobile Banner (320&times;100)
                      </span>
                      <div className="rounded-xl overflow-hidden bg-white border border-slate-200 max-w-[240px]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={c.mobileImageUrl}
                          alt={`${c.sponsorName} mobile preview`}
                          className="w-full aspect-[320/100] object-cover"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Performance + Notes */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                    <div className="grid grid-cols-3 gap-2 sm:gap-3">
                      <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80">
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          Impressions
                        </div>
                        <div className="text-sm font-mono font-black text-slate-900">
                          {c.impressions.toLocaleString()}
                        </div>
                      </div>
                      <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80">
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          Clicks
                        </div>
                        <div className="text-sm font-mono font-black text-slate-900">
                          {c.clicks.toLocaleString()}
                        </div>
                      </div>
                      <div className="px-3 py-2 rounded-xl bg-[#f0f4f0] border border-[#3e6b39]/20">
                        <div className="text-[10px] font-bold uppercase text-[#3e6b39]">
                          CTR
                        </div>
                        <div className="text-sm font-mono font-black text-[#3e6b39]">
                          {ctr.toFixed(2)}%
                        </div>
                      </div>
                    </div>

                    {c.notes && (
                      <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200/70 rounded-xl px-3 py-2 max-w-md">
                        <span className="font-bold text-slate-700">
                          Notes:{" "}
                        </span>
                        {c.notes}
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* CREATE / EDIT CAMPAIGN MODAL */}
      <AnimatePresence>
        {modalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              className="bg-white rounded-3xl w-full max-w-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[92vh] flex flex-col"
            >
              <div className="bg-[#3e6b39] text-white px-5 py-4 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#e2f13c] text-[#3e6b39] flex items-center justify-center">
                    <Megaphone className="w-4 h-4" strokeWidth={2.5} />
                  </div>
                  <div>
                    <h2 className="text-base font-black tracking-tight">
                      {editingId
                        ? "Edit Sponsor Campaign"
                        : "New Sponsor Campaign"}
                    </h2>
                    <p className="text-[11px] text-white/75">
                      Upload 728&times;90 desktop &amp; 320&times;100 mobile
                      banner images
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer transition"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                onSubmit={handleSaveCampaign}
                className="p-5 sm:p-6 space-y-4 overflow-y-auto"
              >
                {formError && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-700">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="block text-xs font-extrabold text-slate-700">
                      Sponsor Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.sponsorName}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, sponsorName: e.target.value }))
                      }
                      placeholder="e.g. Manila Paddle Co."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:border-[#3e6b39] focus:bg-white text-sm outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-extrabold text-slate-700">
                      Destination URL *
                    </label>
                    <input
                      type="url"
                      required
                      value={form.targetUrl}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, targetUrl: e.target.value }))
                      }
                      placeholder="https://sponsor-site.com/?utm_source=pbqueue"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:border-[#3e6b39] focus:bg-white text-sm outline-none"
                    />
                  </div>
                </div>

                {/* Placements */}
                <div className="space-y-2">
                  <label className="block text-xs font-extrabold text-slate-700">
                    Placements *
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {AD_PLACEMENT_OPTIONS.map((opt) => {
                      const checked = form.placements.includes(opt.value);
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => handleTogglePlacement(opt.value)}
                          className={`text-left p-3 rounded-2xl border transition cursor-pointer ${
                            checked
                              ? "bg-[#f0f4f0] border-[#3e6b39] ring-1 ring-[#3e6b39]/30"
                              : "bg-slate-50 border-slate-200 hover:bg-slate-100"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-black text-slate-900">
                              {opt.label}
                            </span>
                            <span
                              className={`w-4 h-4 rounded-md flex items-center justify-center border ${
                                checked
                                  ? "bg-[#3e6b39] border-[#3e6b39] text-[#e2f13c]"
                                  : "bg-white border-slate-300"
                              }`}
                            >
                              {checked && <Check className="w-3 h-3" strokeWidth={3} />}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-1">
                            {opt.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Desktop Banner Upload / URL */}
                <div className="space-y-2 rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-[#3e6b39]" />
                      Desktop Banner Image (728&times;90 px) *
                    </label>
                    {status.storageConfigured && (
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#3e6b39] hover:bg-[#31572d] text-white text-[11px] font-extrabold cursor-pointer transition">
                        <Upload className="w-3.5 h-3.5 text-[#e2f13c]" />
                        {uploadingVariant === "desktop"
                          ? "Uploading..."
                          : "Upload File"}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="hidden"
                          disabled={uploadingVariant !== null}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadBanner("desktop", f);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    )}
                  </div>
                  <input
                    type="url"
                    required
                    value={form.desktopImageUrl}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        desktopImageUrl: e.target.value,
                        desktopStoragePath: null,
                      }))
                    }
                    placeholder="https://... (728x90 PNG, JPG, WebP, or GIF)"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 focus:border-[#3e6b39] text-xs outline-none"
                  />
                  {form.desktopImageUrl && (
                    <div className="rounded-xl overflow-hidden border border-slate-200 bg-white">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={form.desktopImageUrl}
                        alt="Desktop banner preview"
                        className="w-full aspect-[728/90] object-cover"
                      />
                    </div>
                  )}
                </div>

                {/* Mobile Banner Upload / URL */}
                <div className="space-y-2 rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-[#3e6b39]" />
                      Mobile Banner Image (320&times;100 px) *
                    </label>
                    {status.storageConfigured && (
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#3e6b39] hover:bg-[#31572d] text-white text-[11px] font-extrabold cursor-pointer transition">
                        <Upload className="w-3.5 h-3.5 text-[#e2f13c]" />
                        {uploadingVariant === "mobile"
                          ? "Uploading..."
                          : "Upload File"}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="hidden"
                          disabled={uploadingVariant !== null}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadBanner("mobile", f);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    )}
                  </div>
                  <input
                    type="url"
                    required
                    value={form.mobileImageUrl}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        mobileImageUrl: e.target.value,
                        mobileStoragePath: null,
                      }))
                    }
                    placeholder="https://... (320x100 PNG, JPG, WebP, or GIF)"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 focus:border-[#3e6b39] text-xs outline-none"
                  />
                  {form.mobileImageUrl && (
                    <div className="rounded-xl overflow-hidden border border-slate-200 bg-white max-w-[320px]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={form.mobileImageUrl}
                        alt="Mobile banner preview"
                        className="w-full aspect-[320/100] object-cover"
                      />
                    </div>
                  )}
                </div>

                {/* Weight, Schedule, Alt Text */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-extrabold text-slate-700">
                      Rotation Weight (1-100)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={form.weight}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          weight: Number(e.target.value) || 1,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 focus:border-[#3e6b39] text-sm outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-extrabold text-slate-700">
                      Starts At (optional)
                    </label>
                    <input
                      type="datetime-local"
                      value={form.startsAt}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, startsAt: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 focus:border-[#3e6b39] text-xs outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-extrabold text-slate-700">
                      Ends At (optional)
                    </label>
                    <input
                      type="datetime-local"
                      value={form.endsAt}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, endsAt: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 focus:border-[#3e6b39] text-xs outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-xs font-extrabold text-slate-700">
                      Alt Text (accessibility)
                    </label>
                    <input
                      type="text"
                      value={form.altText}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, altText: e.target.value }))
                      }
                      placeholder="Auto-filled from sponsor name if blank"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 focus:border-[#3e6b39] text-xs outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-extrabold text-slate-700">
                      Internal Billing / Contact Notes
                    </label>
                    <input
                      type="text"
                      value={form.notes}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, notes: e.target.value }))
                      }
                      placeholder="e.g. Paid $50 via Stripe link, renew Feb 1"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 focus:border-[#3e6b39] text-xs outline-none"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2.5 cursor-pointer select-none pt-1">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, isActive: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#3e6b39] rounded"
                  />
                  <span className="text-xs font-extrabold text-slate-800">
                    Campaign Active (serve immediately when within schedule)
                  </span>
                </label>

                <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-extrabold text-slate-700 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingForm || uploadingVariant !== null}
                    className="px-5 py-2.5 rounded-xl bg-[#3e6b39] hover:bg-[#31572d] disabled:bg-slate-300 text-white text-xs font-extrabold shadow-sm transition cursor-pointer"
                  >
                    {savingForm
                      ? "Saving..."
                      : editingId
                        ? "Save Changes"
                        : "Create Campaign"}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* DELETE CONFIRMATION MODAL */}
      <AnimatePresence>
        {deleteTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-slate-200 space-y-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    Delete Campaign?
                  </h3>
                  <p className="text-xs text-slate-500">
                    {deleteTarget.sponsorName}
                  </p>
                </div>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                This permanently removes the campaign, its{" "}
                <strong>{deleteTarget.impressions.toLocaleString()}</strong>{" "}
                impressions,{" "}
                <strong>{deleteTarget.clicks.toLocaleString()}</strong> clicks,
                and any uploaded banner files from storage.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  disabled={deleting}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-extrabold text-slate-700 cursor-pointer transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmDelete()}
                  disabled={deleting}
                  className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold cursor-pointer transition"
                >
                  {deleting ? "Deleting..." : "Delete Permanently"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
