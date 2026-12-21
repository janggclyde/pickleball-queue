"use client";

import React, { useEffect, useRef, useState } from "react";
import { getAdSenseClientId, getPublicAdSenseSlotId } from "@/lib/ads";
import type { AdPlacement, PublicAdCreative } from "@/lib/types";

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

interface AdSlotProps {
  placement: AdPlacement;
  disabled?: boolean;
  className?: string;
}

export function AdSlot({
  placement,
  disabled = false,
  className = "",
}: AdSlotProps) {
  const [result, setResult] = useState<{
    placement: AdPlacement;
    status: "direct" | "fallback";
    creative: PublicAdCreative | null;
  } | null>(null);
  const containerRef = useRef<HTMLElement | null>(null);
  const trackedAdIdsRef = useRef<Set<string>>(new Set());
  const adsensePushedRef = useRef(false);

  const adsenseClientId = getAdSenseClientId();
  const adsenseSlotId = getPublicAdSenseSlotId(placement);
  const canShowAdSense = Boolean(adsenseClientId && adsenseSlotId);

  const activeResult =
    !disabled && result && result.placement === placement ? result : null;
  const status = activeResult ? activeResult.status : "loading";
  const creative = activeResult ? activeResult.creative : null;

  // Fetch an eligible direct sponsor banner for this placement
  useEffect(() => {
    if (disabled) return;

    let cancelled = false;

    async function loadAd() {
      try {
        const res = await fetch(
          `/api/ads/serve?placement=${encodeURIComponent(placement)}`,
          { cache: "no-store" },
        );
        if (!res.ok) {
          if (!cancelled) {
            setResult({ placement, status: "fallback", creative: null });
          }
          return;
        }
        const data = (await res.json()) as { ad?: PublicAdCreative | null };
        if (cancelled) return;

        if (data.ad) {
          setResult({ placement, status: "direct", creative: data.ad });
        } else {
          setResult({ placement, status: "fallback", creative: null });
        }
      } catch {
        if (!cancelled) {
          setResult({ placement, status: "fallback", creative: null });
        }
      }
    }

    void loadAd();
    return () => {
      cancelled = true;
    };
  }, [placement, disabled]);

  // Track a direct banner impression once it enters the viewport
  useEffect(() => {
    if (disabled || status !== "direct" || !creative) return;
    if (trackedAdIdsRef.current.has(creative.id)) return;

    const recordImpression = () => {
      if (trackedAdIdsRef.current.has(creative.id)) return;
      trackedAdIdsRef.current.add(creative.id);
      void fetch(`/api/ads/${encodeURIComponent(creative.id)}/impression`, {
        method: "POST",
        keepalive: true,
      }).catch(() => {});
    };

    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      recordImpression();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          recordImpression();
          observer.disconnect();
        }
      },
      { threshold: 0.4 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [disabled, status, creative]);

  // Initialize Google AdSense unit when falling back to AdSense
  useEffect(() => {
    if (disabled || status !== "fallback" || !canShowAdSense) {
      adsensePushedRef.current = false;
      return;
    }
    if (adsensePushedRef.current) return;
    adsensePushedRef.current = true;

    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
    } catch {
      // Ad blockers or uninitialized script can safely no-op
    }

    return () => {
      adsensePushedRef.current = false;
    };
  }, [disabled, status, canShowAdSense]);

  if (disabled || status === "loading") {
    return null;
  }

  if (status === "direct" && creative) {
    return (
      <aside
        ref={containerRef}
        aria-label={`Sponsored by ${creative.sponsorName}`}
        className={`w-full flex flex-col items-center ${className}`}
      >
        <div className="w-full max-w-[728px] flex flex-col items-center gap-1.5">
          <div className="w-full max-w-[320px] sm:max-w-[728px] flex items-center justify-between px-1">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#f0f4f0] border border-[#3e6b39]/20 text-[9px] font-black uppercase tracking-widest text-[#3e6b39]">
              Sponsored
            </span>
            <span className="text-[10px] font-semibold text-slate-400 truncate max-w-[200px] sm:max-w-[360px]">
              {creative.sponsorName}
            </span>
          </div>

          <a
            href={creative.clickUrl}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="group block w-full max-w-[320px] sm:max-w-[728px] rounded-2xl overflow-hidden bg-white border border-slate-200/90 card-shadow hover:border-[#3e6b39]/50 transition"
          >
            {/* Desktop Banner (728x90) */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={creative.desktopImageUrl}
              alt={creative.altText}
              width={728}
              height={90}
              loading="lazy"
              className="hidden sm:block w-full aspect-[728/90] object-cover group-hover:scale-[1.005] transition-transform duration-200"
            />
            {/* Mobile Banner (320x100) */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={creative.mobileImageUrl}
              alt={creative.altText}
              width={320}
              height={100}
              loading="lazy"
              className="block sm:hidden w-full aspect-[320/100] object-cover group-hover:scale-[1.005] transition-transform duration-200"
            />
          </a>
        </div>
      </aside>
    );
  }

  // Fallback: Google AdSense (only when explicitly configured)
  if (status === "fallback" && canShowAdSense && adsenseSlotId) {
    return (
      <aside
        aria-label="Advertisement"
        className={`w-full flex flex-col items-center ${className}`}
      >
        <div className="w-full max-w-[728px] flex flex-col items-center gap-1">
          <span className="self-start px-1 text-[9px] font-bold uppercase tracking-widest text-slate-400">
            Advertisement
          </span>
          <div className="w-full overflow-hidden rounded-2xl bg-white/70 border border-slate-200/70 min-h-[90px]">
            <ins
              className="adsbygoogle"
              style={{ display: "block" }}
              data-ad-client={adsenseClientId}
              data-ad-slot={adsenseSlotId}
              data-ad-format="horizontal"
              data-full-width-responsive="true"
            />
          </div>
        </div>
      </aside>
    );
  }

  // Hidden completely when no direct sponsor is active and AdSense is not configured
  return null;
}
