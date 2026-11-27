"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, ExternalLink, QrCode, X } from "lucide-react";

interface QrShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  sessionShareToken: string | null;
  orgSlug?: string | null;
  orgName?: string | null;
  publicShareEnabled?: boolean;
  onTogglePublicShare?: (next: boolean) => void;
}

export function QrShareModal({
  isOpen,
  onClose,
  sessionShareToken,
  orgSlug,
  orgName,
  publicShareEnabled = true,
  onTogglePublicShare,
}: QrShareModalProps) {
  const [activeTab, setActiveTab] = useState<"session" | "org">(
    sessionShareToken ? "session" : "org",
  );
  const [qrState, setQrState] = useState<{
    url: string;
    dataUrl: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "";

  const shareUrl =
    activeTab === "org" && orgSlug
      ? `${origin}/org/${orgSlug}`
      : sessionShareToken
        ? `${origin}/share/${sessionShareToken}`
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

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-2 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#3e6b39] text-[#e2f13c] flex items-center justify-center">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Share via QR Code
              </h3>
              <p className="text-xs text-slate-500">
                Players can scan to view read-only matchups &amp; standings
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

        {orgSlug && sessionShareToken && (
          <div className="grid grid-cols-2 gap-1.5 bg-[#f0f4f0] p-1 rounded-2xl">
            <button
              type="button"
              onClick={() => setActiveTab("session")}
              className={`py-2 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeTab === "session"
                  ? "bg-[#3e6b39] text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Live Queue Session
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("org")}
              className={`py-2 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeTab === "org"
                  ? "bg-[#3e6b39] text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Org Standings &amp; HoF
            </button>
          </div>
        )}

        {orgSlug && onTogglePublicShare && (
          <div className="flex items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-2xl px-3.5 py-2.5">
            <div className="text-xs">
              <div className="font-bold text-slate-800">
                Public Read-Only Sharing
              </div>
              <div className="text-[11px] text-slate-500">
                {publicShareEnabled
                  ? `Anyone with the link/QR can view ${orgName || "this org"}`
                  : "Sharing is currently disabled"}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onTogglePublicShare(!publicShareEnabled)}
              className={`w-11 h-6 rounded-full p-0.5 transition cursor-pointer ${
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

        {!shareUrl ? (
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
          </div>
        )}
      </div>
    </div>
  );
}
