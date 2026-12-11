"use client";

import { PhoneOff, RefreshCw } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Button, Card, Empty } from "@/components/ui";
import { DirectionIcon, OutcomeLabel, RecordingIcon, StatusBadge } from "./badges";
import { ACTIVE_POLL_MS, ACTIVE_STATUSES } from "@/lib/telephony/constants";
import { useLookups, useTelephony } from "@/lib/telephony/store";
import type { CallRecord } from "@/lib/telephony/types";
import { cn, formatDateTime, formatDuration } from "@/lib/format";

const PAGE = 20;

/**
 * "Call history (from phone system)" (§3.5). Rows are already role-scoped by the caller.
 * Polls every 5s while any row is active, and stops when none are.
 */
export function CallHistoryTable({
  calls,
  title = "Call history (from phone system)",
  showCustomer = false,
  emptyText = "No calls yet.",
  actions,
  rowAction,
}: {
  calls: CallRecord[];
  title?: ReactNode;
  showCustomer?: boolean;
  emptyText?: string;
  actions?: ReactNode;
  rowAction?: (c: CallRecord) => ReactNode;
}) {
  const t = useTelephony();
  const { userName, customerName } = useLookups();
  const [limit, setLimit] = useState(PAGE);
  const [lastRefresh, setLastRefresh] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const anyActive = calls.some((c) => ACTIVE_STATUSES.includes(c.status));

  // In the demo the store is live, so polling just stamps the refresh time. With the real API this
  // effect re-fetches GET /api/telephony/calls with the same filters.
  useEffect(() => {
    if (!anyActive) return;
    const id = window.setInterval(() => setLastRefresh(Date.now()), ACTIVE_POLL_MS);
    return () => window.clearInterval(id);
  }, [anyActive]);

  const refresh = () => {
    setRefreshing(true);
    window.setTimeout(() => {
      setLastRefresh(Date.now());
      setRefreshing(false);
    }, 400);
  };

  const visible = calls.slice(0, limit);

  return (
    <Card
      title={
        <div className="flex items-center gap-2">
          {typeof title === "string" ? <h2 className="text-sm font-semibold text-slate-900">{title}</h2> : title}
          {anyActive && (
            <span className="flex items-center gap-1 text-xs text-emerald-700">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /> Live
            </span>
          )}
        </div>
      }
      action={
        <div className="flex items-center gap-2">
          {actions}
          <span className="hidden text-xs text-slate-400 sm:inline" suppressHydrationWarning>
            Updated {new Date(lastRefresh).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
          </span>
          <Button variant="ghost" size="sm" onClick={refresh} aria-label="Refresh call history">
            <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
          </Button>
        </div>
      }
    >
      {calls.length === 0 ? (
        <Empty icon={<PhoneOff className="h-8 w-8" />} title={emptyText} />
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-2.5">Date / time</th>
                  <th className="px-2 py-2.5" aria-label="Direction" />
                  {showCustomer && <th className="px-3 py-2.5">Customer</th>}
                  <th className="px-3 py-2.5">Agent</th>
                  <th className="px-3 py-2.5">Number</th>
                  <th className="px-3 py-2.5">Outcome</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Duration</th>
                  <th className="px-3 py-2.5" aria-label="Recording" />
                  {rowAction && <th className="px-4 py-2.5" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((c) => (
                  <tr
                    key={c.id}
                    tabIndex={0}
                    onClick={() => t.openDrawer(c.id)}
                    onKeyDown={(e) => e.key === "Enter" && t.openDrawer(c.id)}
                    className="cursor-pointer hover:bg-slate-50 focus:bg-slate-50 focus:outline-none"
                  >
                    <td className="whitespace-nowrap px-4 py-2.5 text-slate-700">{formatDateTime(c.startedAt)}</td>
                    <td className="px-2 py-2.5">
                      <DirectionIcon direction={c.direction} overflow={c.isOverflow} />
                    </td>
                    {showCustomer && <td className="max-w-44 truncate px-3 py-2.5 font-medium text-slate-900">{customerName(c.customerId)}</td>}
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-700">
                      {userName(c.answeredByUserId ?? c.agentId)}
                      {c.isOverflow && <span className="ml-1 text-xs text-amber-700">overflow</span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-slate-600">{c.number}</td>
                    <td className="px-3 py-2.5">{c.endedAt ? <OutcomeLabel code={c.outcomeCode} skipped={!!c.wrapupSkippedAt} /> : <span className="text-slate-400">—</span>}</td>
                    <td className="px-3 py-2.5">
                      <StatusBadge status={c.status} />
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-slate-700">{c.answeredAt ? formatDuration(c.durationSec) : "—"}</td>
                    <td className="px-3 py-2.5">
                      <RecordingIcon status={c.recordingStatus} />
                    </td>
                    {rowAction && (
                      <td className="px-4 py-2" onClick={(e) => e.stopPropagation()}>
                        <div className="flex justify-end gap-2">{rowAction(c)}</div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {calls.length > limit && (
            <div className="border-t border-slate-100 p-3 text-center">
              <Button variant="outline" size="sm" onClick={() => setLimit((l) => l + PAGE)}>
                Load more ({calls.length - limit} more)
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
