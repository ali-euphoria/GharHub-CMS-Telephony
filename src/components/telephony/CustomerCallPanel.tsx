"use client";

import { CalendarClock, History, PhoneCall } from "lucide-react";
import { Badge, Card, Empty } from "@/components/ui";
import { CallButton } from "./CallButton";
import { CallHistoryTable } from "./CallHistoryTable";
import { OUTCOME_LABEL } from "@/lib/telephony/constants";
import { canUseTelephony } from "@/lib/telephony/permissions";
import { useLookups, useTelephony } from "@/lib/telephony/store";
import type { Customer } from "@/lib/telephony/types";
import { useNow } from "@/lib/use-now";
import { cn, formatDateTime, formatDuration, formatRelative } from "@/lib/format";

/** Call strip (§3.5): one CallButton per stored number, last call and next scheduled call. */
export function CallStrip({ customer }: { customer: Customer }) {
  const t = useTelephony();
  const { userName } = useLookups();
  const now = useNow(true, 30_000);
  if (!canUseTelephony(t.user.role)) return null;
  const calls = t.scopedCalls.filter((c) => c.customerId === customer.id);
  const last = calls[0];
  const next = calls.filter((c) => c.wrapupCompletedAt).sort((a, b) => Date.parse(b.wrapupCompletedAt!) - Date.parse(a.wrapupCompletedAt!))[0]?.nextCallAt;
  const overdue = next && Date.parse(next) < now;

  return (
    <div className="grid gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 md:grid-cols-[1.4fr_1fr_1fr]">
      <div className="bg-white p-4">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <PhoneCall className="h-3.5 w-3.5" /> Call
        </p>
        <div className="flex flex-wrap gap-2">
          {customer.phones.map((p) => (
            <CallButton key={p} customerId={customer.id} phone={p} showNumber />
          ))}
        </div>
      </div>
      <div className="bg-white p-4">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <History className="h-3.5 w-3.5" /> Last call
        </p>
        {last ? (
          <button onClick={() => t.openDrawer(last.id)} className="cursor-pointer text-left text-sm hover:underline">
            <span className="font-medium text-slate-900">{last.outcomeCode ? OUTCOME_LABEL[last.outcomeCode] : last.endedAt ? "No wrap-up" : "In progress"}</span>
            <span className="block text-slate-500">
              {formatDateTime(last.startedAt)} · {userName(last.answeredByUserId ?? last.agentId)}
              {last.answeredAt && ` · ${formatDuration(last.durationSec)}`}
            </span>
          </button>
        ) : (
          <p className="text-sm text-slate-500">Never called</p>
        )}
      </div>
      <div className="bg-white p-4">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <CalendarClock className="h-3.5 w-3.5" /> Next call
        </p>
        {next ? (
          <p className="text-sm">
            <span className={cn("font-medium", overdue ? "text-red-700" : "text-slate-900")}>{formatDateTime(next)}</span>
            <span className={cn("block", overdue ? "text-red-600" : "text-slate-500")}>{formatRelative(next, now)}</span>
          </p>
        ) : (
          <p className="text-sm text-slate-500">Nothing scheduled</p>
        )}
      </div>
    </div>
  );
}

export function CustomerCallHistory({ customer }: { customer: Customer }) {
  const t = useTelephony();
  if (!canUseTelephony(t.user.role)) return null;
  const calls = t.scopedCalls.filter((c) => c.customerId === customer.id);
  return <CallHistoryTable calls={calls} emptyText="No phone-system calls with this customer yet." />;
}

/** The existing Contact / "Have you called?" history. Softphone wrap-ups land here automatically. */
export function ContactHistory({ customer }: { customer: Customer }) {
  const t = useTelephony();
  const { userName } = useLookups();
  const entries = t.data.contacts.filter((c) => c.customerId === customer.id);
  return (
    <Card title="Contact history">
      {entries.length === 0 ? (
        <Empty title="No contact logged yet." />
      ) : (
        <ul className="divide-y divide-slate-100">
          {entries.slice(0, 12).map((e) => (
            <li key={e.id} className="flex gap-3 px-4 py-3 text-sm">
              <div className="w-28 shrink-0 text-slate-500">{formatDateTime(e.at)}</div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-slate-900">{e.outcomeLabel}</span>
                  {e.pbxCallId ? (
                    <button
                      onClick={() => canUseTelephony(t.user.role) && t.openDrawer(e.pbxCallId!)}
                      className="cursor-pointer"
                      aria-label={`Open call ${e.pbxCallId}`}
                    >
                      <Badge tone="green">Softphone · {e.pbxCallId}</Badge>
                    </button>
                  ) : (
                    <Badge>Manual</Badge>
                  )}
                </div>
                {e.notes && <p className="mt-0.5 text-slate-600">{e.notes}</p>}
                <p className="mt-0.5 text-xs text-slate-400">
                  {userName(e.userId)}
                  {e.durationSec != null && e.durationSec > 0 && ` · ${formatDuration(e.durationSec)}`}
                  {e.nextCallAt && ` · next call ${formatDateTime(e.nextCallAt)}`}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
