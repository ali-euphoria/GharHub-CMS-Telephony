"use client";

import { MapPin } from "lucide-react";
import { Badge } from "@/components/ui";
import { useLookups } from "@/lib/telephony/store";
import type { Customer } from "@/lib/telephony/types";

export function CustomerHeader({ customer }: { customer: Customer }) {
  const { userName } = useLookups();
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold text-slate-900">{customer.name}</h1>
        <span className="text-sm text-slate-400">{customer.id}</span>
        {customer.isLead && <Badge tone="violet">Lead</Badge>}
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500">
        <span className="flex items-center gap-1">
          <MapPin className="h-3.5 w-3.5" /> {customer.city || "—"}
        </span>
        <span>Assigned to {userName(customer.assignedAgentId)}</span>
        <span className="flex flex-wrap gap-1">
          {customer.tags.map((t) => (
            <Badge key={t}>{t}</Badge>
          ))}
        </span>
      </div>
    </div>
  );
}
