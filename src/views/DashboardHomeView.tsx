"use client";

import { ArrowRight, CalendarClock, PhoneMissed } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge, Card, Empty } from "@/components/ui";
import { PageHeader } from "@/components/shell/PageHeader";
import { CustomerHeader } from "@/components/customers/CustomerHeader";
import { CallStrip, CustomerCallHistory } from "@/components/telephony/CustomerCallPanel";
import { CallButton } from "@/components/telephony/CallButton";
import { canUseTelephony } from "@/lib/telephony/permissions";
import { callbacksDue, missedCalls } from "@/lib/telephony/queries";
import { useTelephony } from "@/lib/telephony/store";
import { useNow } from "@/lib/use-now";
import { cn, formatRelative } from "@/lib/format";

/**
 * Dashboard home. Its customer view used a tel: link before; it now uses the same CallButton,
 * call strip and call history as the Customers page (§2.1, §3.5).
 */
export function DashboardHomeView() {
  const t = useTelephony();
  const now = useNow(true, 30_000);
  const tel = canUseTelephony(t.user.role);
  const mine = t.data.customers.filter((c) => t.user.role !== "sales_agent" || c.assignedAgentId === t.user.id);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = t.data.customers.find((c) => c.id === selectedId) ?? mine[0] ?? null;
  const due = callbacksDue(t.scopedCalls);
  const dueIds = new Map(due.map((c) => [c.customerId, c.nextCallAt!]));
  const missed = missedCalls(t.scopedCalls);

  return (
    <>
      <PageHeader title={`Good day, ${t.user.name.split(" ")[0]}`} subtitle={tel ? "Your customers and today's calls" : "Your customers"} />

      {tel && (
        <div className="mb-5 grid gap-3 sm:grid-cols-2">
          <Link href="/dashboard/calls?tab=callbacks" className="flex items-center justify-between rounded-lg border border-slate-200 bg-white p-4 hover:border-emerald-300">
            <span className="flex items-center gap-3">
              <CalendarClock className="h-5 w-5 text-emerald-600" />
              <span>
                <span className="block text-2xl font-semibold text-slate-900">{due.length}</span>
                <span className="text-sm text-slate-500">Callbacks due today or overdue</span>
              </span>
            </span>
            <ArrowRight className="h-4 w-4 text-slate-400" />
          </Link>
          <Link href="/dashboard/calls?tab=missed" className="flex items-center justify-between rounded-lg border border-slate-200 bg-white p-4 hover:border-emerald-300">
            <span className="flex items-center gap-3">
              <PhoneMissed className="h-5 w-5 text-amber-600" />
              <span>
                <span className="block text-2xl font-semibold text-slate-900">{missed.length}</span>
                <span className="text-sm text-slate-500">Missed calls to return</span>
              </span>
            </span>
            <ArrowRight className="h-4 w-4 text-slate-400" />
          </Link>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[18rem_1fr]">
        <Card title="My customers">
          <ul className="max-h-[32rem] divide-y divide-slate-100 overflow-y-auto">
            {mine.map((c) => (
              <li key={c.id}>
                <button
                  onClick={() => setSelectedId(c.id)}
                  className={cn("flex w-full cursor-pointer items-start justify-between gap-2 px-4 py-3 text-left", selected?.id === c.id ? "bg-emerald-50" : "hover:bg-slate-50")}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-slate-900">{c.name}</span>
                    <span className="block text-xs text-slate-500">{c.city}</span>
                  </span>
                  {dueIds.has(c.id) && (
                    <Badge tone={Date.parse(dueIds.get(c.id)!) < now ? "red" : "amber"}>{formatRelative(dueIds.get(c.id)!, now)}</Badge>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </Card>

        {selected ? (
          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <CustomerHeader customer={selected} />
              <Link href={`/dashboard/customers/${selected.id}`} className="text-sm font-medium text-emerald-700 hover:underline">
                Full profile →
              </Link>
            </div>
            {tel ? (
              <>
                <CallStrip customer={selected} />
                <CustomerCallHistory customer={selected} />
              </>
            ) : (
              <Card title="Phone numbers">
                <div className="flex flex-wrap gap-3 p-4">
                  {selected.phones.map((p) => (
                    <CallButton key={p} customerId={selected.id} phone={p} showNumber />
                  ))}
                </div>
              </Card>
            )}
          </div>
        ) : (
          <Empty title="No customers assigned to you yet." />
        )}
      </div>
    </>
  );
}
