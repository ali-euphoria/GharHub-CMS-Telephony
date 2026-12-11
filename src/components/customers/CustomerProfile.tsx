"use client";

import { useState } from "react";
import { Badge, Button, Card, Empty, inputCls } from "@/components/ui";
import { CustomerHeader } from "./CustomerHeader";
import { CallStrip, ContactHistory, CustomerCallHistory } from "@/components/telephony/CustomerCallPanel";
import { CallButton } from "@/components/telephony/CallButton";
import { canUseTelephony } from "@/lib/telephony/permissions";
import { useTelephony } from "@/lib/telephony/store";
import type { Customer } from "@/lib/telephony/types";
import { cn, formatDate, formatPKR } from "@/lib/format";

/** Customer details, shared by the full customer page and the slide-over panel. */
export function CustomerProfile({ customer, layout = "page" }: { customer: Customer; layout?: "page" | "panel" }) {
  const t = useTelephony();
  const quotes = t.data.quotes.filter((q) => q.customerId === customer.id);
  const orders = t.data.orders.filter((o) => o.customerId === customer.id);
  const tel = canUseTelephony(t.user.role);

  return (
    <div className="space-y-5">
      {layout === "page" && <CustomerHeader customer={customer} />}

      {tel ? (
        <CallStrip customer={customer} />
      ) : (
        <div className="flex flex-wrap gap-3">
          {customer.phones.map((p) => (
            <CallButton key={p} customerId={customer.id} phone={p} showNumber />
          ))}
        </div>
      )}

      <div className={cn("grid gap-5", layout === "page" && "xl:grid-cols-[1fr_22rem]")}>
        <div className="min-w-0 space-y-5">
          <CustomerCallHistory customer={customer} />
          <ContactHistory customer={customer} />
        </div>
        <div className="space-y-5">
          <CustomerNotes key={customer.id} />
          <Card title="Quotes & orders">
            {quotes.length + orders.length === 0 ? (
              <Empty title="No quotes or orders yet." />
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {quotes.map((q) => (
                  <li key={q.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                    <span>
                      <span className="font-medium text-slate-900">{q.id}</span> <span className="text-slate-600">{q.title}</span>
                      <span className="block text-xs text-slate-400">
                        {formatDate(q.createdAt)} · {formatPKR(q.amount)}
                      </span>
                    </span>
                    <Badge tone={q.status === "accepted" ? "green" : q.status === "sent" ? "blue" : "grey"}>{q.status}</Badge>
                  </li>
                ))}
                {orders.map((o) => (
                  <li key={o.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                    <span>
                      <span className="font-medium text-slate-900">{o.id}</span> <span className="text-slate-600">Order</span>
                      <span className="block text-xs text-slate-400">
                        {formatDate(o.createdAt)} · {formatPKR(o.amount)}
                      </span>
                    </span>
                    <Badge tone={o.status === "delivered" ? "green" : o.status === "cancelled" ? "red" : "amber"}>{o.status}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

/** Free-text notes about the customer. */
function CustomerNotes() {
  const { toast } = useTelephony();
  const [saved, setSaved] = useState("");
  const [value, setValue] = useState("");
  const dirty = value !== saved;
  return (
    <Card title="Customer notes" action={dirty && <Badge tone="amber">Unsaved</Badge>}>
      <div className="space-y-2 p-4">
        <textarea rows={3} className={inputCls} placeholder="Site details, preferences…" value={value} onChange={(e) => setValue(e.target.value)} />
        <Button
          size="sm"
          disabled={!dirty}
          onClick={() => {
            setSaved(value);
            toast("Notes saved", "success");
          }}
        >
          Save notes
        </Button>
      </div>
    </Card>
  );
}
