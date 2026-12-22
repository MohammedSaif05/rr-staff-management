export default function DashboardLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex items-end justify-between">
        <div className="space-y-2">
          <div className="h-7 w-40 rounded-[6px] bg-border" />
          <div className="h-4 w-64 rounded-[5px] bg-border/70" />
        </div>
        <div className="flex gap-2">
          <div className="h-9 w-32 rounded-[7px] bg-border" />
          <div className="h-9 w-28 rounded-[7px] bg-border" />
        </div>
      </div>
      <div className="h-[108px] rounded-[10px] border border-border bg-surface" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          <div className="h-[180px] rounded-[10px] border border-border bg-surface" />
          <div className="h-[220px] rounded-[10px] border border-border bg-surface" />
        </div>
        <div className="space-y-5 lg:col-span-4">
          <div className="h-[320px] rounded-[10px] border border-border bg-surface" />
          <div className="h-[140px] rounded-[10px] bg-rail/80" />
        </div>
      </div>
    </div>
  );
}
