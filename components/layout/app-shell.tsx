"use client";

import { useState } from "react";
import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Building2,
  CalendarDays,
  ChevronRight,
  FileBarChart2,
  FileSpreadsheet,
  LayoutGrid,
  Loader2,
  LogOut,
  Menu,
  ReceiptText,
  SlidersHorizontal,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { BrandLogo } from "@/components/ui/brand-logo";

const NAV_GROUPS = [
  {
    heading: "Overview",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutGrid },
      { href: "/notifications", label: "Expiry Alerts", icon: Bell },
    ],
  },
  {
    heading: "Workforce",
    items: [
      { href: "/suppliers", label: "Suppliers", icon: Building2 },
      { href: "/employees", label: "Employees", icon: Users },
      { href: "/attendance", label: "Shift Roster", icon: CalendarDays },
      { href: "/etas", label: "ETAS Import", icon: FileSpreadsheet },
    ],
  },
  {
    heading: "Compensation",
    items: [
      { href: "/payroll", label: "Payroll", icon: ReceiptText },
      { href: "/reports", label: "Reports", icon: FileBarChart2 },
    ],
  },
  {
    heading: "System",
    items: [{ href: "/settings", label: "Settings", icon: SlidersHorizontal }],
  },
] as const;

const ROUTE_TITLES: Record<string, { section: string; label: string }> = {
  "/dashboard": { section: "Overview", label: "Dashboard" },
  "/notifications": { section: "Overview", label: "Document Expiry Alerts" },
  "/suppliers": { section: "Workforce", label: "Suppliers & Pay Models" },
  "/employees": { section: "Workforce", label: "Employees" },
  "/employees/import": { section: "Employees", label: "Bulk Onboarding Import" },
  "/attendance": { section: "Workforce", label: "Monthly Shift Roster" },
  "/etas": { section: "Workforce", label: "ETAS Hours Import" },
  "/payroll": { section: "Compensation", label: "Monthly Payroll" },
  "/reports": { section: "Compensation", label: "Reports & Exports" },
  "/settings": { section: "System", label: "Settings" },
};

function getInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "AD"
  );
}

function getRouteLabel(href: string): string {
  const clean = href.split("?")[0]?.split("#")[0] ?? href;
  if (ROUTE_TITLES[clean]) return ROUTE_TITLES[clean].label;
  if (clean.startsWith("/employees/")) return "Employee Profile";
  return "page";
}

interface AppShellProps {
  user: {
    username: string;
    email: string;
    fullName: string | null;
    role: string;
  };
  companyName: string;
  todayLabel: string;
  unreadExpiryCount: number;
  children: React.ReactNode;
}

export function AppShell({
  user,
  companyName,
  todayLabel,
  unreadExpiryCount,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  // Clear loader as soon as navigation completes to a new pathname
  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  // Safety timeout so loader can never get stuck if navigation is cancelled
  useEffect(() => {
    if (!pendingHref) return;
    const t = window.setTimeout(() => setPendingHref(null), 15000);
    return () => window.clearTimeout(t);
  }, [pendingHref]);

  // Catch any internal link click across the entire dashboard (sidebar, header, cards, tables)
  useEffect(() => {
    function handleDocumentClick(e: MouseEvent) {
      if (e.defaultPrevented) return;
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.hasAttribute("download") || anchor.target === "_blank") return;

      const rawHref = anchor.getAttribute("href");
      if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:")) {
        return;
      }

      try {
        const url = new URL(anchor.href, window.location.href);
        if (url.origin !== window.location.origin) return;
        if (url.pathname.startsWith("/api/")) return;
        if (url.pathname === pathname) return;
        setPendingHref(url.pathname);
      } catch {
        // Ignore malformed hrefs
      }
    }

    document.addEventListener("click", handleDocumentClick, true);
    return () => document.removeEventListener("click", handleDocumentClick, true);
  }, [pathname]);

  const isNavigating = Boolean(pendingHref && pendingHref !== pathname);
  const pendingLabel = pendingHref ? getRouteLabel(pendingHref) : "";

  const displayName = user.fullName || user.username;
  const routeMeta =
    ROUTE_TITLES[pathname] ??
    (pathname.startsWith("/employees/")
      ? { section: "Employees", label: "Employee Profile" }
      : { section: "Workspace", label: "Console" });

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace("/login");
      router.refresh();
    }
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-rail text-rail-text">
      <Link
        href="/dashboard"
        onClick={() => setMobileMenuOpen(false)}
        className="flex flex-col items-center gap-2 border-b border-rail-border px-4 py-5 text-center transition-colors hover:bg-rail-elevated/40"
      >
        <BrandLogo initials="RR" size="sidebar" surface="dark" />
        <div className="min-w-0">
          <div className="text-[15px] font-semibold tracking-[-0.01em] text-white">
            {companyName}
          </div>
          <div className="mt-0.5 flex items-center justify-center gap-1.5 text-[11px] font-medium text-rail-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            <span>Workforce &amp; Payroll · QAR</span>
          </div>
        </div>
      </Link>

      <nav
        className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
        aria-label="Main navigation"
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.heading}>
            <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.09em] text-[#646d82]">
              {group.heading}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const isActive =
                  pathname === item.href || pathname.startsWith(`${item.href}/`);
                const isPendingThis =
                  pendingHref === item.href ||
                  Boolean(pendingHref && pendingHref.startsWith(`${item.href}/`));
                const Icon = item.icon;
                const showBadge =
                  item.href === "/notifications" && unreadExpiryCount > 0;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "group relative flex items-center justify-between gap-2 rounded-[7px] px-2.5 py-[7px] text-[13px] font-medium transition-colors",
                      isActive || isPendingThis
                        ? "bg-rail-elevated text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]"
                        : "text-rail-muted hover:bg-rail-elevated/60 hover:text-rail-text"
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {(isActive || isPendingThis) && (
                        <span
                          className="absolute left-0 top-1/2 h-4 w-[2.5px] -translate-y-1/2 rounded-r bg-[#608bff]"
                          aria-hidden="true"
                        />
                      )}
                      {isPendingThis ? (
                        <Loader2
                          className="h-[15px] w-[15px] shrink-0 animate-spin text-[#7aa2ff]"
                          strokeWidth={2.2}
                        />
                      ) : (
                        <Icon
                          className={cn(
                            "h-[15px] w-[15px] shrink-0 transition-colors",
                            isActive
                              ? "text-[#7aa2ff]"
                              : "text-[#646d82] group-hover:text-rail-text"
                          )}
                          strokeWidth={isActive ? 2.1 : 1.75}
                        />
                      )}
                      <span className="truncate">{item.label}</span>
                    </div>
                    {showBadge && (
                      <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#101218] tabular-nums">
                        {unreadExpiryCount > 99 ? "99+" : unreadExpiryCount}
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-rail-border p-3 space-y-2">
        <div className="flex items-center gap-2.5 rounded-[7px] bg-rail-elevated/70 px-2.5 py-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#2b3142] text-[11px] font-semibold text-white">
            {getInitials(displayName)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[12px] font-semibold text-white">
              {displayName}
            </div>
            <div className="truncate text-[10.5px] text-rail-muted">
              {user.email}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="flex w-full items-center justify-center gap-1.5 rounded-[7px] border border-rail-border bg-transparent px-3 py-1.5 text-[12px] font-medium text-rail-muted transition-colors hover:border-[#343a4d] hover:bg-rail-elevated hover:text-white disabled:opacity-50 cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          {loggingOut ? "Signing out…" : "Sign out"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-background">
      {/* Top Indeterminate Progress Bar */}
      {isNavigating && (
        <div
          className="fixed inset-x-0 top-0 z-[100] h-[3px] overflow-hidden bg-brand/15"
          role="progressbar"
          aria-label={`Loading ${pendingLabel}`}
        >
          <div className="h-full w-1/2 animate-rr-nav-bar rounded-full bg-gradient-to-r from-brand via-[#608bff] to-[#d4af37]" />
        </div>
      )}

      <aside className="hidden w-[240px] shrink-0 lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0e1116]/60 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-[256px] max-w-[82vw] flex-col shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-3.5 rounded-md p-1 text-rail-muted hover:bg-rail-elevated hover:text-white"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-[56px] items-center justify-between gap-4 border-b border-border bg-surface/92 px-4 backdrop-blur-md lg:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md p-1.5 text-muted hover:bg-surface-hover lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-1.5 text-[12.5px]">
              <span className="hidden text-subtle sm:inline">
                {routeMeta.section}
              </span>
              <ChevronRight className="hidden h-3.5 w-3.5 text-border-strong sm:inline" />
              <span className="font-semibold tracking-[-0.01em] text-foreground">
                {routeMeta.label}
              </span>
              {isNavigating && (
                <span className="ml-2 inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-semibold text-brand">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Loading…
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/notifications"
              className="relative flex h-8 w-8 items-center justify-center rounded-[6px] border border-border-strong bg-surface text-secondary transition-colors hover:bg-surface-hover hover:text-foreground"
              aria-label="Document expiry alerts"
              title="Document Expiry Alerts"
            >
              <Bell className="h-4 w-4" />
              {unreadExpiryCount > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-[#101218] tabular-nums">
                  {unreadExpiryCount > 99 ? "99+" : unreadExpiryCount}
                </span>
              )}
            </Link>
            <Link
              href="/etas"
              className="hidden h-8 items-center gap-1.5 rounded-[6px] border border-border-strong bg-surface px-2.5 text-[12px] font-medium text-secondary transition-colors hover:bg-surface-hover hover:text-foreground md:inline-flex"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-brand" />
              ETAS Import
            </Link>
            <Link
              href="/attendance"
              className="hidden h-8 items-center gap-1.5 rounded-[6px] bg-brand px-2.5 text-[12px] font-semibold text-white transition-colors hover:bg-brand-hover sm:inline-flex"
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Shift Roster
            </Link>
            <div className="hidden h-5 w-px bg-border sm:block" />
            <div className="hidden items-center gap-1.5 rounded-[6px] bg-surface-muted px-2.5 py-1 text-[11.5px] font-medium tabular-nums text-muted border border-border-subtle sm:flex">
              <span>{todayLabel}</span>
              <span className="text-subtle">· Doha</span>
            </div>
          </div>
        </header>

        <main className="relative mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 lg:px-7">
          {isNavigating && (
            <div
              className="absolute inset-0 z-20 flex items-start justify-center bg-background/70 pt-24 backdrop-blur-[1.5px] transition-opacity"
              aria-live="polite"
            >
              <div className="flex items-center gap-3 rounded-[10px] border border-border bg-surface px-5 py-3 shadow-[0_12px_32px_-8px_rgba(14,17,22,0.16)]">
                <Loader2 className="h-4.5 w-4.5 animate-spin text-brand" />
                <div className="text-[13px]">
                  <span className="font-semibold text-foreground">
                    Opening {pendingLabel}
                  </span>
                  <span className="ml-1.5 text-muted">Please wait…</span>
                </div>
              </div>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
