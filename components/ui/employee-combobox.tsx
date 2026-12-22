"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface EmployeeOption {
  id: string;
  employeeCode: string;
  fullName: string;
  department?: string | null;
}

interface EmployeeComboboxProps {
  id?: string;
  employees: EmployeeOption[];
  value: string;
  onChange: (employeeId: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

function getInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "EM"
  );
}

/**
 * Production-grade searchable employee dropdown built for 100–500+ staff.
 * Supports instant filtering by name, ID code, or department plus full
 * keyboard navigation (ArrowUp, ArrowDown, Enter, Escape).
 */
export function EmployeeCombobox({
  id,
  employees,
  value,
  onChange,
  placeholder = "Select an employee…",
  disabled = false,
  className,
}: EmployeeComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const selected = useMemo(
    () => employees.find((e) => e.id === value) ?? null,
    [employees, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.fullName.toLowerCase().includes(q) ||
        e.employeeCode.toLowerCase().includes(q) ||
        (e.department?.toLowerCase().includes(q) ?? false)
    );
  }, [employees, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (open) {
      // Focus search box cleanly on next paint
      const raf = requestAnimationFrame(() => inputRef.current?.focus());
      return () => cancelAnimationFrame(raf);
    }
    setQuery("");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onDocClick(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  function scrollIntoView(index: number) {
    const list = listRef.current;
    if (!list) return;
    const item = list.children[index] as HTMLElement | undefined;
    item?.scrollIntoView({ block: "nearest" });
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (!open) {
      if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = Math.min(filtered.length - 1, activeIndex + 1);
      setActiveIndex(next);
      scrollIntoView(next);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = Math.max(0, activeIndex - 1);
      setActiveIndex(prev);
      scrollIntoView(prev);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const choice = filtered[activeIndex];
      if (choice) {
        onChange(choice.id);
        setOpen(false);
      }
    }
  }

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <button
        id={id}
        type="button"
        disabled={disabled || employees.length === 0}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={handleKeyDown}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn(
          "flex h-9 w-full items-center justify-between gap-2 rounded-[7px] border border-border-strong bg-surface px-3 text-left text-[13px] shadow-[0_1px_1px_rgba(14,17,22,0.025)] transition-colors hover:border-[#b9c1cf] focus-visible:outline-none focus-visible:border-brand focus-visible:ring-[3px] focus-visible:ring-brand/15 disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-muted cursor-pointer",
          open && "border-brand ring-[3px] ring-brand/15"
        )}
      >
        {selected ? (
          <span className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 rounded-[4px] border border-border-subtle bg-surface-muted px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-secondary">
              {selected.employeeCode}
            </span>
            <span className="truncate font-medium text-foreground">
              {selected.fullName}
            </span>
          </span>
        ) : (
          <span className="truncate text-subtle">
            {employees.length === 0 ? "No employees available" : placeholder}
          </span>
        )}
        <ChevronDown
          className={cn(
            "h-4 w-4 shrink-0 text-subtle transition-transform",
            open && "rotate-180 text-brand"
          )}
        />
      </button>

      {open && (
        <div
          className="absolute left-0 right-0 z-50 mt-1.5 overflow-hidden rounded-[9px] border border-border bg-surface shadow-[0_16px_38px_-10px_rgba(14,17,22,0.22),0_2px_6px_rgba(14,17,22,0.06)]"
          role="dialog"
          aria-label="Search employees"
        >
          {/* Search Input inside dropdown */}
          <div className="flex items-center gap-2 border-b border-border bg-surface-muted/60 px-3 py-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-subtle" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Search name, ID code, or department…"
              className="w-full bg-transparent text-[12.5px] text-foreground placeholder:text-subtle focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="rounded p-0.5 text-subtle hover:bg-surface-hover hover:text-foreground cursor-pointer"
                aria-label="Clear search"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {/* Options list */}
          <ul
            ref={listRef}
            role="listbox"
            className="max-h-60 overflow-y-auto py-1"
          >
            {filtered.length === 0 ? (
              <li className="px-3 py-6 text-center text-[12px] text-muted">
                No employees match &ldquo;{query}&rdquo;
              </li>
            ) : (
              filtered.map((emp, idx) => {
                const isSelected = emp.id === value;
                const isActive = idx === activeIndex;
                return (
                  <li
                    key={emp.id}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => {
                      onChange(emp.id);
                      setOpen(false);
                    }}
                    className={cn(
                      "flex cursor-pointer items-center justify-between gap-2.5 px-3 py-2 text-[12.5px] transition-colors",
                      isActive ? "bg-brand-soft/80" : "hover:bg-surface-hover",
                      isSelected && "font-semibold"
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={cn(
                          "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold",
                          isSelected
                            ? "bg-brand text-white"
                            : "border border-border bg-surface-muted text-secondary"
                        )}
                      >
                        {getInitials(emp.fullName)}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-foreground">
                          {emp.fullName}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-subtle">
                          <span className="font-mono font-medium text-secondary">
                            {emp.employeeCode}
                          </span>
                          {emp.department && (
                            <>
                              <span>·</span>
                              <span className="truncate">{emp.department}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-brand" />
                    )}
                  </li>
                );
              })
            )}
          </ul>

          <div className="flex items-center justify-between border-t border-border-subtle bg-surface-muted/40 px-3 py-1.5 text-[10.5px] text-subtle">
            <span className="tabular-nums">
              {filtered.length} of {employees.length} shown
            </span>
            <span>↑↓ navigate · ↵ select · esc close</span>
          </div>
        </div>
      )}
    </div>
  );
}

