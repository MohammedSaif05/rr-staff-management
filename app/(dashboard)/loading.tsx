import { Loader2 } from "lucide-react";

export default function DashboardRouteLoading() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2 animate-pulse">
          <div className="h-7 w-48 rounded-[6px] bg-border" />
          <div className="h-4 w-72 rounded-[5px] bg-border/70" />
        </div>
        <div className="flex items-center gap-2 rounded-full border border-brand-border bg-brand-soft px-3.5 py-1.5 text-[12px] font-semibold text-brand">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Loading page…
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 animate-pulse">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-[104px] rounded-[10px] border border-border bg-surface p-5"
          >
            <div className="h-3 w-24 rounded bg-border/70" />
            <div className="mt-3 h-7 w-28 rounded bg-border" />
            <div className="mt-2 h-3 w-32 rounded bg-border/60" />
          </div>
        ))}
      </div>

      <div className="rounded-[10px] border border-border bg-surface overflow-hidden animate-pulse">
        <div className="h-11 border-b border-border bg-surface-muted/80" />
        {[1, 2, 3, 4, 5, 6].map((r) => (
          <div
            key={r}
            className="flex items-center gap-4 border-b border-border-subtle px-5 py-3.5 last:border-0"
          >
            <div className="h-4 w-20 rounded bg-border/80" />
            <div className="h-4 w-44 rounded bg-border/70" />
            <div className="h-4 w-28 rounded bg-border/60" />
            <div className="ml-auto h-4 w-24 rounded bg-border/70" />
          </div>
        ))}
      </div>
    </div>
  );
}
