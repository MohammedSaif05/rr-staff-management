"use client";

import { useEffect, useRef, useState } from "react";
import { HelpCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface InfoHintProps {
  title?: string;
  text: string;
  example?: string;
  className?: string;
}

/**
 * Compact hover/click help popover matching the Obsidian + Alabaster theme.
 * Works cleanly on desktop mouse hover and click/tap without blocking forms.
 */
export function InfoHint({ title, text, example, className }: InfoHintProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <span
      ref={ref}
      className={cn("relative inline-flex items-center align-middle", className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={title ? `Help: ${title}` : "More information"}
        aria-expanded={open}
        className="inline-flex h-4 w-4 items-center justify-center rounded-full text-subtle transition-colors hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/35 cursor-pointer"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>

      {open && (
        <span
          role="tooltip"
          className="absolute bottom-full left-1/2 z-50 mb-2 w-64 -translate-x-1/2 rounded-[8px] border border-rail-border bg-rail p-3 text-left text-[11.5px] font-normal leading-relaxed text-[#e5e9f2] shadow-[0_14px_30px_-8px_rgba(14,17,22,0.45)] sm:w-72"
        >
          {title && (
            <span className="mb-1 block text-[11px] font-semibold text-white">
              {title}
            </span>
          )}
          <span className="block text-[#cbd3e1]">{text}</span>
          {example && (
            <span className="mt-2 block rounded-[5px] border border-white/10 bg-white/6 px-2 py-1.5 text-[11px] text-[#e7cf8f]">
              <strong className="font-semibold text-white">Example:</strong>{" "}
              {example}
            </span>
          )}
        </span>
      )}
    </span>
  );
}

