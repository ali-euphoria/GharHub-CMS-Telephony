"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge, Card, inputCls } from "@/components/ui";
import { PageHeader } from "@/components/shell/PageHeader";
import { CallButton } from "@/components/telephony/CallButton";
import { OUTCOME_LABEL } from "@/lib/telephony/constants";
import { useLookups, useTelephony } from "@/lib/telephony/store";
import { cn, formatDateTime } from "@/lib/format";

export function CustomersView() {
  const t = useTelephony();
  const { userName } = useLookups();
  const [q, setQ] = useState("");
  const list = t.data.customers.filter((c) => {
    const s = q.trim().toLowerCase();
    return !s || c.name.toLowerCase().includes(s) || c.id.toLowerCase().includes(s) || c.city.toLowerCase().includes(s) || c.phones.some((p) => p.replace(/\s/g, "").includes(s.replace(/\s/g, "")));
  });

  return (
    <>
      <PageHeader title="Customers" subtitle={`${t.data.customers.length} customers and leads`} />
      <Card
        title={
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input className={cn(inputCls, "pl-8")} placeholder="Search name, ID, city or phone" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                <th className="px-4 py-2.5">Customer</th>
                <th className="px-3 py-2.5">City</th>
                <th className="px-3 py-2.5">Assigned</th>
                <th className="px-3 py-2.5">Last call</th>
                <th className="px-4 py-2.5">Phone</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((c) => {
                const last = t.scopedCalls.find((x) => x.customerId === c.id);
                return (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <Link href={`/dashboard/customers/${c.id}`} className="font-medium text-slate-900 hover:text-emerald-700 hover:underline">
                        {c.name}
                      </Link>
                      <span className="ml-2 text-xs text-slate-400">{c.id}</span>
                      {c.isLead && (
                        <Badge tone="violet" className="ml-2">
                          Lead
                        </Badge>
                      )}
                    </td>
                    <td className="px-3 py-3 text-slate-600">{c.city}</td>
                    <td className="px-3 py-3 text-slate-600">{userName(c.assignedAgentId)}</td>
                    <td className="px-3 py-3 text-slate-600">
                      {last ? (
                        <>
                          {formatDateTime(last.startedAt)}
                          <span className="block text-xs text-slate-400">{last.outcomeCode ? OUTCOME_LABEL[last.outcomeCode] : last.endedAt ? "No wrap-up" : "In progress"}</span>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-2">
                      <div className="flex flex-wrap gap-1.5">
                        {c.phones.map((p) => (
                          <CallButton key={p} customerId={c.id} phone={p} showNumber source="customer_list" />
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
