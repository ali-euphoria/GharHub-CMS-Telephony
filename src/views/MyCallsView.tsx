"use client";

import { CheckCircle2, Download } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { Badge, Button, Card, Empty, filterCls, Tabs } from "@/components/ui";
import { PageHeader } from "@/components/shell/PageHeader";
import { CallHistoryTable } from "@/components/telephony/CallHistoryTable";
import { CallButton } from "@/components/telephony/CallButton";
import { OUTCOME_LABEL, OUTCOMES, CALL_STATUS } from "@/lib/telephony/constants";
import { canExportCalls, canSeeAllCalls, canUseTelephony, scopeCalls } from "@/lib/telephony/permissions";
import { callbacksDue, callsToCsv, dataQuality, filterCalls, missedCalls, summarize, type CallFilters } from "@/lib/telephony/queries";
import { useLookups, useTelephony } from "@/lib/telephony/store";
import type { CallStatus } from "@/lib/telephony/types";
import { useNow } from "@/lib/use-now";
import { cn, formatDateTime, formatRelative, formatTalkTime } from "@/lib/format";

type Tab = "all" | "missed" | "callbacks";

export function MyCallsView() {
  return (
    <Suspense>
      <CallsView />
    </Suspense>
  );
}

function CallsView() {
  const t = useTelephony();
  const { userName, customerName } = useLookups();
  const now = useNow(true, 30_000);
  const router = useRouter();
  const params = useSearchParams();
  const tab = (["all", "missed", "callbacks"].includes(params.get("tab") ?? "") ? params.get("tab") : "all") as Tab;
  const setTab = (v: Tab) => router.replace(v === "all" ? "/dashboard/calls" : `/dashboard/calls?tab=${v}`);

  const [filters, setFilters] = useState<CallFilters>({ range: "today", direction: "", outcome: "", status: "" });
  const [agentId, setAgentId] = useState("");
  const manager = canSeeAllCalls(t.user.role);

  // Role scoping first (agents can't widen it), then the agent filter for managers.
  const scoped = useMemo(() => scopeCalls(t.data.calls, t.user, manager ? agentId || null : null), [t.data.calls, t.user, manager, agentId]);
  const inRange = useMemo(() => filterCalls(scoped, filters), [scoped, filters]);
  const tiles = summarize(inRange, scoped);
  const missed = missedCalls(scoped);
  const due = callbacksDue(scoped);
  const quality = manager ? dataQuality(inRange, t.data.contacts.filter((c) => !agentId || c.userId === agentId)) : null;

  if (!canUseTelephony(t.user.role)) return <Empty title="Telephony isn't available for your role." />;

  const set = (patch: Partial<CallFilters>) => setFilters((f) => ({ ...f, ...patch }));

  const exportCsv = () => {
    const csv = callsToCsv(inRange, userName, customerName);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `calls-${filters.range}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <PageHeader
        title={manager ? "Calls" : "My calls"}
        subtitle={manager ? "All agents' calls from the phone system" : "Your calls from the phone system"}
        actions={
          canExportCalls(t.user.role) && tab === "all" ? (
            <Button variant="outline" size="sm" onClick={exportCsv} disabled={!inRange.length}>
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
          ) : null
        }
      />

      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-end gap-2">
        <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5 text-sm">
          {(["today", "week", "month", "custom"] as const).map((r) => (
            <button
              key={r}
              onClick={() => set({ range: r })}
              className={cn("cursor-pointer rounded px-3 py-1.5", filters.range === r ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100")}
            >
              {{ today: "Today", week: "This week", month: "This month", custom: "Custom" }[r]}
            </button>
          ))}
        </div>
        {filters.range === "custom" && (
          <>
            <input type="date" className={filterCls} value={filters.from ?? ""} onChange={(e) => set({ from: e.target.value })} aria-label="From date" />
            <input type="date" className={filterCls} value={filters.to ?? ""} onChange={(e) => set({ to: e.target.value })} aria-label="To date" />
          </>
        )}
        <select className={filterCls} value={filters.direction} onChange={(e) => set({ direction: e.target.value as CallFilters["direction"] })} aria-label="Direction">
          <option value="">All directions</option>
          <option value="outbound">Outbound</option>
          <option value="inbound">Inbound</option>
        </select>
        <select className={filterCls} value={filters.outcome} onChange={(e) => set({ outcome: e.target.value as CallFilters["outcome"] })} aria-label="Outcome">
          <option value="">All outcomes</option>
          <option value="none">No wrap-up</option>
          {OUTCOMES.map((o) => (
            <option key={o.code} value={o.code}>
              {o.label}
            </option>
          ))}
        </select>
        <select className={filterCls} value={filters.status} onChange={(e) => set({ status: e.target.value as CallStatus | "" })} aria-label="Status">
          <option value="">All statuses</option>
          {(Object.keys(CALL_STATUS) as CallStatus[]).map((s) => (
            <option key={s} value={s}>
              {CALL_STATUS[s].label}
            </option>
          ))}
        </select>
        {manager && (
          <select className={filterCls} value={agentId} onChange={(e) => setAgentId(e.target.value)} aria-label="Agent">
            <option value="">All agents</option>
            {t.users
              .filter((u) => u.role !== "creator")
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
          </select>
        )}
      </div>

      {/* Summary tiles */}
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Tile label="Calls made" value={tiles.callsMade} />
        <Tile label="Connected" value={tiles.connected} />
        <Tile label="Talk time" value={formatTalkTime(tiles.talkTimeSec)} />
        <Tile label="Missed inbound" value={tiles.missedInbound} tone={tiles.missedInbound ? "amber" : undefined} />
        <Tile label="Callbacks due today" value={tiles.callbacksDueToday} tone={tiles.callbacksDueToday ? "amber" : undefined} />
        <Tile
          label="Calls with wrap-up"
          value={tiles.wrapUpPct === null ? "—" : `${tiles.wrapUpPct}%`}
          tone={tiles.wrapUpPct !== null && tiles.wrapUpPct < 95 ? "red" : "green"}
          hint="Target above 95%"
        />
      </div>

      {quality && (
        <div className="mb-5 flex flex-wrap gap-x-6 gap-y-1 rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm">
          <span className="font-medium text-slate-700">Data quality</span>
          <Q label="Contacts via softphone" v={quality.softphoneSharePct} target={90} />
          <Q label="Answered calls recorded" v={quality.recordingPct} target={100} />
          <Q label="Reached customer" v={quality.connectRatePct} />
        </div>
      )}

      <div className="mb-4">
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "all", label: "All calls", count: inRange.length },
            { value: "missed", label: "Missed calls", count: missed.length },
            { value: "callbacks", label: "Callbacks due", count: due.length },
          ]}
        />
      </div>

      {tab === "all" && <CallHistoryTable calls={inRange} title="Calls" showCustomer emptyText="No calls match these filters." />}

      {tab === "missed" && (
        <CallHistoryTable
          calls={missed}
          title="Missed inbound calls"
          showCustomer
          emptyText="No missed calls to return. Nice work."
          rowAction={(c) => (
            <>
              {c.customerId ? (
                <CallButton customerId={c.customerId} phone={c.number} source="missed_call_callback" />
              ) : (
                <Badge tone="grey">Unknown number</Badge>
              )}
              <Button variant="outline" size="sm" onClick={() => t.markMissedHandled(c.id)}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Mark handled
              </Button>
            </>
          )}
        />
      )}

      {tab === "callbacks" && (
        <Card title="Callbacks due today and overdue">
          {due.length === 0 ? (
            <Empty title="No callbacks due." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {due.map((c) => {
                const overdue = Date.parse(c.nextCallAt!) < now;
                const customer = t.data.customers.find((x) => x.id === c.customerId);
                return (
                  <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                    <div className="w-36 shrink-0">
                      <span className={cn("font-medium", overdue ? "text-red-700" : "text-slate-900")}>{formatDateTime(c.nextCallAt)}</span>
                      <span className={cn("block text-xs", overdue ? "text-red-600" : "text-slate-500")}>{formatRelative(c.nextCallAt!, now)}</span>
                    </div>
                    <button className="min-w-0 flex-1 cursor-pointer text-left" onClick={() => t.openDrawer(c.id)}>
                      <span className="font-medium text-slate-900">{customerName(c.customerId)}</span>
                      <span className="ml-2 text-xs text-slate-500">{c.outcomeCode && OUTCOME_LABEL[c.outcomeCode]}</span>
                      {c.wrapupNotes && <span className="block truncate text-slate-600">{c.wrapupNotes}</span>}
                      {manager && <span className="block text-xs text-slate-400">{userName(c.wrapupByUserId)}</span>}
                    </button>
                    {customer && (
                      <div className="flex flex-wrap gap-1.5">
                        {customer.phones.map((p) => (
                          <CallButton key={p} customerId={customer.id} phone={p} showNumber source="callback" />
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}
    </>
  );
}

function Tile({ label, value, tone, hint }: { label: string; value: string | number; tone?: "amber" | "red" | "green"; hint?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={cn("mt-1 text-2xl font-semibold tabular-nums", tone === "amber" ? "text-amber-700" : tone === "red" ? "text-red-700" : tone === "green" ? "text-emerald-700" : "text-slate-900")}>
        {value}
      </p>
      {hint && <p className="text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

function Q({ label, v, target }: { label: string; v: number | null; target?: number }) {
  const bad = target !== undefined && v !== null && v < target;
  return (
    <span className="text-slate-600">
      {label}: <b className={bad ? "text-red-700" : "text-slate-900"}>{v === null ? "—" : `${v}%`}</b>
      {target !== undefined && <span className="text-xs text-slate-400"> (target {target}%)</span>}
    </span>
  );
}
