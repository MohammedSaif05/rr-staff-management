"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCircle2, Download, ExternalLink } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { ExpiryAlertsSummary, ExpiryAlertItem } from "@/services/expiry-notification.service";

export function NotificationsClient({
  initialData,
}: {
  initialData: ExpiryAlertsSummary;
}) {
  const router = useRouter();
  const [data, setData] = useState(initialData);
  const [severityFilter, setSeverityFilter] = useState<string>("ALL");
  const [docFilter, setDocFilter] = useState<string>("ALL");
  const [ackId, setAckId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return data.items.filter((it) => {
      if (severityFilter !== "ALL" && it.severity !== severityFilter) return false;
      if (docFilter !== "ALL" && it.docType !== docFilter) return false;
      return true;
    });
  }, [data.items, severityFilter, docFilter]);

  async function handleAcknowledge(item: ExpiryAlertItem) {
    setAckId(item.id);
    try {
      const res = await fetch("/api/notifications/acknowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId: item.employeeId,
          docType: item.docType,
          expiryDate: item.expiryDate,
        }),
      });
      if (res.ok) {
        setData((prev) => ({
          ...prev,
          unreadCount: Math.max(0, prev.unreadCount - (item.acknowledged ? 0 : 1)),
          items: prev.items.map((it) =>
            it.id === item.id
              ? { ...it, acknowledged: true, acknowledgedAt: new Date().toISOString() }
              : it
          ),
        }));
        router.refresh();
      }
    } finally {
      setAckId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-bold tracking-[-0.02em] text-foreground">
            Document Expiry Alerts
          </h1>
          <p className="mt-1 text-[13.5px] text-muted">
            Passport, QID / Visa, and MOI documents expiring within{" "}
            <span className="font-semibold text-foreground">{data.leadDays} days</span>{" "}
            or already expired.
          </p>
        </div>
        <a
          href="/api/notifications/export"
          className="inline-flex h-9 items-center gap-1.5 rounded-[7px] border border-border-strong bg-surface px-3.5 text-[13px] font-medium text-foreground hover:bg-surface-hover"
        >
          <Download className="h-4 w-4 text-brand" />
          Export Excel
        </a>
      </div>

      {/* Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-[11.5px] font-medium uppercase tracking-[0.04em] text-muted">
              Unread Alerts
            </div>
            <div className="mt-1 text-[26px] font-bold tabular-nums text-foreground">
              {data.unreadCount}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-[11.5px] font-medium uppercase tracking-[0.04em] text-danger">
              Expired
            </div>
            <div className="mt-1 text-[26px] font-bold tabular-nums text-danger">
              {data.expiredCount}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-[11.5px] font-medium uppercase tracking-[0.04em] text-warning">
              Critical (≤ 7 days)
            </div>
            <div className="mt-1 text-[26px] font-bold tabular-nums text-warning">
              {data.criticalCount}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-[11.5px] font-medium uppercase tracking-[0.04em] text-brand">
              Expiring Soon
            </div>
            <div className="mt-1 text-[26px] font-bold tabular-nums text-brand">
              {data.soonCount}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        {(["ALL", "EXPIRED", "CRITICAL", "EXPIRING_SOON"] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSeverityFilter(s)}
            className={`rounded-[6px] border px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
              severityFilter === s
                ? "border-brand bg-brand text-white"
                : "border-border-strong bg-surface text-secondary hover:bg-surface-hover"
            }`}
          >
            {s === "ALL"
              ? "All Urgency"
              : s === "EXPIRED"
                ? "Expired"
                : s === "CRITICAL"
                  ? "Critical (≤7d)"
                  : "Expiring Soon"}
          </button>
        ))}
        <div className="mx-1 h-5 w-px bg-border" />
        {(["ALL", "PASSPORT", "QID", "MOI"] as const).map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setDocFilter(d)}
            className={`rounded-[6px] border px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
              docFilter === d
                ? "border-[#101218] bg-[#101218] text-white"
                : "border-border-strong bg-surface text-secondary hover:bg-surface-hover"
            }`}
          >
            {d === "ALL" ? "All Documents" : d}
          </button>
        ))}
      </div>

      {/* Alert List */}
      <Card>
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-success-soft text-success">
                <Bell className="h-5 w-5" />
              </div>
              <p className="text-[14px] font-semibold text-foreground">
                No expiring documents match this filter
              </p>
              <p className="mt-1 text-[12.5px] text-muted">
                All active workers&apos; Passports, QIDs, and MOI dates are clear within the next {data.leadDays} days.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-border bg-surface-muted/70 text-[11px] font-semibold uppercase tracking-[0.05em] text-muted">
                  <tr>
                    <th className="px-4 py-3">Urgency</th>
                    <th className="px-4 py-3">T-Card</th>
                    <th className="px-4 py-3">Employee</th>
                    <th className="px-4 py-3">Supplier</th>
                    <th className="px-4 py-3">Document</th>
                    <th className="px-4 py-3">Document No</th>
                    <th className="px-4 py-3">Expiry Date</th>
                    <th className="px-4 py-3 text-right">Days Left</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {filtered.map((item) => (
                    <tr key={item.id} className="hover:bg-surface-hover/50">
                      <td className="px-4 py-3">
                        {item.severity === "EXPIRED" ? (
                          <Badge variant="danger">Expired</Badge>
                        ) : item.severity === "CRITICAL" ? (
                          <Badge variant="warning">Critical</Badge>
                        ) : (
                          <Badge variant="brand">Soon</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] font-medium text-foreground">
                        {item.tCardNo}
                      </td>
                      <td className="px-4 py-3 font-medium text-foreground">
                        {item.fullName}
                      </td>
                      <td className="px-4 py-3 text-muted">{item.supplierName}</td>
                      <td className="px-4 py-3 font-semibold text-foreground">
                        {item.docType}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] text-muted">
                        {item.documentNumber ?? "—"}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-foreground">
                        {item.expiryDate}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                        <span
                          className={
                            item.daysRemaining < 0
                              ? "text-danger"
                              : item.daysRemaining <= 7
                                ? "text-warning"
                                : "text-foreground"
                          }
                        >
                          {item.daysRemaining < 0
                            ? `${Math.abs(item.daysRemaining)}d overdue`
                            : item.daysRemaining === 0
                              ? "Today"
                              : `${item.daysRemaining}d`}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/employees/${item.employeeId}`}
                            className="inline-flex h-7 items-center gap-1 rounded-[6px] border border-border-strong bg-surface px-2.5 text-[11.5px] font-medium text-foreground hover:bg-surface-hover"
                          >
                            Update
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                          {item.acknowledged ? (
                            <span className="inline-flex items-center gap-1 px-2 text-[11.5px] text-success font-medium">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Reviewed
                            </span>
                          ) : (
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={ackId === item.id}
                              onClick={() => handleAcknowledge(item)}
                              className="h-7 px-2.5 text-[11.5px]"
                            >
                              {ackId === item.id ? "Saving…" : "Acknowledge"}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
