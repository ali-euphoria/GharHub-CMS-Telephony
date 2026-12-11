"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Badge, Button, Card, Empty, inputCls } from "@/components/ui";
import { CustomerHeader } from "@/components/customers/CustomerHeader";
import { CallStrip, ContactHistory, CustomerCallHistory } from "@/components/telephony/CustomerCallPanel";
import { CallButton } from "@/components/telephony/CallButton";
import { canUseTelephony } from "@/lib/telephony/permissions";
import { useTelephony } from "@/lib/telephony/store";
import { formatDate, formatPKR } from "@/lib/format";

export function CustomerDetailView() {
  const { id } = useParams<{ id: string }>();
  const t = useTelephony();
  const customer = t.data.customers.find((c) => c.id === id);

  if (!customer) {
    return (
      <Empty title="Customer not found">
        <Link href="/dashboard/customers" className="text-emerald-700 hover:underline">
          Back to customers
        </Link>
      </Empty>
    );
  }

  const quotes = t.data.quotes.filter((q) => q.customerId === customer.id);
  const orders = t.data.orders.filter((o) => o.customerId === customer.id);
  const tel = canUseTelephony(t.user.role);

  return (
    <div className="space-y-5">
      <div>
        <Link href="/dashboard/customers" className="text-sm text-slate-500 hover:text-slate-800">
          ← Customers
        </Link>
        <div className="mt-2">
          <CustomerHeader customer={customer} />
        </div>
      </div>

      {tel ? (
        <CallStrip customer={customer} />
      ) : (
        <div className="flex flex-wrap gap-3">
          {customer.phones.map((p) => (
            <CallButton key={p} customerId={customer.id} phone={p} showNumber />
          ))}
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-[1fr_22rem]">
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

/** A small editable field so the "agent is mid-edit" case on inbound Answer can be demonstrated. */
function CustomerNotes() {
  const { setUnsavedChanges, toast } = useTelephony();
  const [saved, setSaved] = useState("");
  const [value, setValue] = useState("");
  const dirty = value !== saved;
  useEffect(() => {
    setUnsavedChanges(dirty);
    return () => setUnsavedChanges(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty]);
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
