"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  /** Monogram fallback when /logo.png is unavailable */
  initials?: string;
  /** Size preset tuned for the 500x500 transparent gold crest */
  size?: "sm" | "md" | "sidebar" | "hero";
  /** Dark obsidian surface renders transparent gold crest directly (no white box) */
  surface?: "dark" | "light";
  className?: string;
}

const SIZE_MAP: Record<NonNullable<BrandLogoProps["size"]>, string> = {
  sm: "h-12 w-12",
  md: "h-20 w-20",
  sidebar: "h-[104px] w-[104px]",
  hero: "h-44 w-44 xl:h-52 xl:w-52",
};

/**
 * Renders the transparent 500x500 Refined Radiance gold crest (`/logo.png`).
 * Placed directly on dark obsidian surfaces so the metallic gold stands out sharply.
 */
export function BrandLogo({
  initials = "RR",
  size = "sidebar",
  surface = "dark",
  className,
}: BrandLogoProps) {
  const [failed, setFailed] = useState(false);

  if (!failed) {
    return (
      <div
        className={cn(
          "relative flex shrink-0 items-center justify-center",
          surface === "light" &&
            "rounded-[12px] bg-rail p-2 shadow-[0_6px_18px_-6px_rgba(14,17,22,0.35)]",
          SIZE_MAP[size],
          className
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/logo.png"
          alt="Refined Radiance Cleaning logo"
          onError={() => setFailed(true)}
          className={cn(
            "h-full w-full object-contain",
            surface === "dark" &&
              "drop-shadow-[0_4px_14px_rgba(218,170,48,0.22)]"
          )}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-[12px] bg-brand text-2xl font-bold tracking-tight text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]",
        SIZE_MAP[size],
        className
      )}
    >
      {initials}
    </div>
  );
}
