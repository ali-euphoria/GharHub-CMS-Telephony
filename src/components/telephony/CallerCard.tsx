"use client";

import { UserRound, HelpCircle } from "lucide-react";
import { Badge } from "@/components/ui";
import { OUTCOME_LABEL } from "@/lib/telephony/constants";
import { useLookups, useTelephony } from "@/lib/telephony/store";
import type { CallRecord } from "@/lib/telephony/types";
import { formatDate, formatDateTime, formatPKR } from "@/lib/format";

/**
 * Inbound caller context (§3.3). In production this comes from
 * GET /api/telephony/calls/:id/caller-context, called by the widget with the inbound call ID.
 */
export function CallerCard({ call }: { call: CallRecord }) {
  const { data } = useTelephony();
  const { customers, sims } = useLookups();
  const customer = call.customerId ? customers.get(call.customerId) : null;
  const sim = sims.get(call.simId);

  if (!customer) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-200 text-slate-500">
            <HelpCircle className="h-5 w-5" />
          </div>
          <div>
            <p className="font-semibold text-slate-900">Unknown caller</p>
            <p className="text-sm tabular-nums text-slate-600">{call.number}</p>
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Dialled <span className="font-medium text-slate-700">{sim?.label}</span>. You can link this number to a customer or create a lead in the wrap-up.
        </p>
      </div>
    );
  }

  const lastOrder = data.orders.filter((o) => o.customerId === customer.id).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))[0];
  const lastCall = data.calls
    .filter((c) => c.customerId === customer.id && c.id !== call.id && c.outcomeCode)
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))[0];

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
          <UserRound className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <p className="truncate font-semibold text-slate-900">{customer.name}</p>
          <p className="text-sm tabular-nums text-slate-600">
            {call.number} · <span className="text-slate-400">{customer.id}</span>
          </p>
        </div>
      </div>
      {customer.tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {customer.isLead && <Badge tone="violet">Lead</Badge>}
          {customer.tags.map((t) => (
            <Badge key={t}>{t}</Badge>
          ))}
        </div>
      )}
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        <dt className="text-slate-500">Last order</dt>
        <dd className="text-slate-800">{lastOrder ? `${formatDate(lastOrder.createdAt)} · ${formatPKR(lastOrder.amount)} · ${lastOrder.status}` : "No orders yet"}</dd>
        <dt className="text-slate-500">Last call</dt>
        <dd className="text-slate-800">{lastCall ? `${OUTCOME_LABEL[lastCall.outcomeCode!]} · ${formatDateTime(lastCall.startedAt)}` : "First call"}</dd>
        <dt className="text-slate-500">Dialled</dt>
        <dd className="text-slate-800">{sim?.label}</dd>
      </dl>
    </div>
  );
}
