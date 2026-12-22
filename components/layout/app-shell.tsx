"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CalendarCheck2,
  ChevronRight,
  Clock,
  FileBarChart2,
  LayoutGrid,
  LogOut,
  Menu,
  Plus,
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
    items: [{ href: "/dashboard", label: "Dashboard", icon: LayoutGrid }],
  },
  {
    heading: "Workforce",
    items: [
      { href: "/employees", label: "Employees", icon: Users },
      { href: "/attendance", label: "Attendance", icon: CalendarCheck2 },
      { href: "/overtime", label: "Overtime", icon: Clock },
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
  "/employees": { section: "Workforce", label: "Employees" },
  "/employees/import": { section: "Employees", label: "Bulk Import" },
  "/attendance": { section: "Workforce", label: "Daily Attendance" },
  "/overtime": { section: "Workforce", label: "Overtime" },
  "/payroll": { section: "Compensation", label: "Monthly Payroll" },
  "/reports": { section: "Compensation", label: "Reports & Exports" },
  "/settings": { section: "System", label: "Settings" },
};

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "AD";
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
  children: React.ReactNode;
}

export function AppShell({
  user,
  companyName,
  todayLabel,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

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
      {/* Workspace Brand Header — prominent gold crest on obsidian */}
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
            <span>Payroll Ops · QAR</span>
          </div>
        </div>
      </Link>

      {/* Grouped Navigation */}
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
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "group relative flex items-center gap-2.5 rounded-[7px] px-2.5 py-[7px] text-[13px] font-medium transition-colors",
                      isActive
                        ? "bg-rail-elevated text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]"
                        : "text-rail-muted hover:bg-rail-elevated/60 hover:text-rail-text"
                    )}
                  >
                    {isActive && (
                      <span
                        className="absolute left-0 top-1/2 h-4 w-[2.5px] -translate-y-1/2 rounded-r bg-[#608bff]"
                        aria-hidden="true"
                      />
                    )}
                    <Icon
                      className={cn(
                        "h-[15px] w-[15px] shrink-0 transition-colors",
                        isActive
                          ? "text-[#7aa2ff]"
                          : "text-[#646d82] group-hover:text-rail-text"
                      )}
                      strokeWidth={isActive ? 2.1 : 1.75}
                    />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Operator Footer */}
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
      {/* Desktop Obsidian Rail */}
      <aside className="hidden w-[240px] shrink-0 lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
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

      {/* Main Content Plane */}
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
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/attendance"
              className="hidden h-8 items-center gap-1.5 rounded-[6px] border border-border-strong bg-surface px-2.5 text-[12px] font-medium text-secondary transition-colors hover:bg-surface-hover hover:text-foreground md:inline-flex"
            >
              <CalendarCheck2 className="h-3.5 w-3.5 text-brand" />
              Daily Sheet
            </Link>
            <Link
              href="/employees/import"
              className="hidden h-8 items-center gap-1 rounded-[6px] bg-brand px-2.5 text-[12px] font-semibold text-white transition-colors hover:bg-brand-hover sm:inline-flex"
            >
              <Plus className="h-3.5 w-3.5" />
              Import Staff
            </Link>
            <div className="hidden h-5 w-px bg-border sm:block" />
            <div className="flex items-center gap-1.5 rounded-[6px] bg-surface-muted px-2.5 py-1 text-[11.5px] font-medium tabular-nums text-muted border border-border-subtle">
              <span>{todayLabel}</span>
              <span className="text-subtle">· Doha</span>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 py-6 lg:px-7">
          {children}
        </main>
      </div>
    </div>
  );
}
