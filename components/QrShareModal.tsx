"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  Check,
  Copy,
  ExternalLink,
  Grid,
  Loader2,
  QrCode,
  Swords,
  Trophy,
  X,
} from "lucide-react";

interface QrShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  shareMode: "queue" | "round_robin" | "org";
  shareToken: string | null;
  isSyncing?: boolean;
  orgSlug?: string | null;
  orgName?: string | null;
  publicShareEnabled?: boolean;
  onTogglePublicShare?: (next: boolean) => void;
}

export function QrShareModal({
  isOpen,
  onClose,
  shareMode,
  shareToken,
  isSyncing = false,
  orgSlug,
  orgName,
  publicShareEnabled = true,
  onTogglePublicShare,
}: QrShareModalProps) {
  const [qrState, setQrState] = useState<{
    url: string;
    dataUrl: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "";

  const shareUrl =
    shareMode === "org"
      ? orgSlug
        ? `${origin}/org/${orgSlug}`
        : ""
      : shareToken
        ? `${origin}/share/${shareToken}`
        : "";

  const qrDataUrl = qrState && qrState.url === shareUrl ? qrState.dataUrl : "";

  useEffect(() => {
    if (!isOpen || !shareUrl) {
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(shareUrl, {
      width: 280,
      margin: 2,
      color: {
        dark: "#1f3a1c",
        light: "#ffffff",
      },
    })
      .then((url) => {
        if (!cancelled) setQrState({ url: shareUrl, dataUrl: url });
      })
      .catch(() => {
        if (!cancelled) setQrState(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, shareUrl]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const modeMeta =
    shareMode === "org"
      ? {
          badge: "Organization Hub",
          title: `Share ${orgName || "Club"} Standings & HoF`,
          subtitle:
            "Players scan to view all-time club Standings, Ranks & Hall of Fame",
          Icon: Trophy,
        }
      : shareMode === "round_robin"
        ? {
            badge: "Round Robin Session",
            title: "Share Live Round Robin",
            subtitle:
              "Players scan to follow this tournament's live rounds, bracket & standings",
            Icon: Swords,
          }
        : {
            badge: "Queue Session",
            title: "Share Live Queue Session",
            subtitle:
              "Players scan to follow this session's live courts, bench & standings",
            Icon: Grid,
          };

  const ModeIcon = modeMeta.Icon;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#3e6b39] text-[#e2f13c] flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#f0f4f0] text-[#3e6b39] text-[10px] font-black uppercase tracking-wider mb-0.5">
                <ModeIcon className="w-3 h-3" />
                {modeMeta.badge}
              </div>
              <h3 className="text-base font-extrabold text-slate-900 truncate">
                {modeMeta.title}
              </h3>
              <p className="text-xs text-slate-500">{modeMeta.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {orgSlug && onTogglePublicShare && (
          <div className="flex items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-2xl px-3.5 py-2.5">
            <div className="text-xs">
              <div className="font-bold text-slate-800">
                Public Read-Only Sharing
              </div>
              <div className="text-[11px] text-slate-500">
                {publicShareEnabled
                  ? `Anyone with the QR/link can view ${orgName || "this club"}`
                  : "Sharing is currently disabled for this organization"}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onTogglePublicShare(!publicShareEnabled)}
              className={`w-11 h-6 rounded-full p-0.5 transition cursor-pointer shrink-0 ${
                publicShareEnabled ? "bg-[#3e6b39]" : "bg-slate-300"
              }`}
            >
              <div
                className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  publicShareEnabled ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>
        )}

        {isSyncing && (
          <div className="flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-[#f0f4f0] text-[#3e6b39] text-xs font-bold">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Syncing latest session data...
          </div>
        )}

        {!shareUrl && !isSyncing ? (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900">
            Connect PostgreSQL (`DATABASE_URL`) to enable persistent QR share
            links.
          </div>
        ) : orgSlug && !publicShareEnabled ? (
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-500">
            Enable Public Read-Only Sharing above to generate a shareable QR
            code for your Organization.
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3">
            <div className="bg-white p-3 rounded-2xl border-2 border-[#3e6b39]/20 shadow-sm">
              {qrDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrDataUrl}
                  alt="Share QR Code"
                  className="w-44 h-44 sm:w-56 sm:h-56 rounded-xl"
                />
              ) : (
                <div className="w-44 h-44 sm:w-56 sm:h-56 flex items-center justify-center text-xs text-slate-400">
                  Generating QR...
                </div>
              )}
            </div>

            {shareUrl && (
              <div className="w-full flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  className="flex-1 bg-transparent text-xs text-slate-700 font-mono outline-none truncate"
                />
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#e2f13c] hover:bg-[#d6e534] text-[#3e6b39] text-[11px] font-bold cursor-pointer shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </>
                  )}
                </button>
                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600"
                  title="Open in new tab"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
