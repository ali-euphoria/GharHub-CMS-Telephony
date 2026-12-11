"use client";

import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { Drawer } from "@/components/ui";
import { CustomerHeader } from "./CustomerHeader";
import { CustomerProfile } from "./CustomerProfile";
import { useTelephony } from "@/lib/telephony/store";

/** Slide-over with the customer's details: opens over the current page, so nothing the agent was doing is lost. */
export function CustomerPanel() {
  const t = useTelephony();
  const customer = t.data.customers.find((c) => c.id === t.panelCustomerId) ?? null;
  return (
    <Drawer
      open={!!customer}
      onClose={t.closeCustomerPanel}
      size="lg"
      title={
        customer && (
          <div className="space-y-2">
            <CustomerHeader customer={customer} />
            <Link
              href={`/dashboard/customers/${customer.id}`}
              onClick={t.closeCustomerPanel}
              className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700 hover:underline"
            >
              Open full page <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        )
      }
    >
      {customer && <CustomerProfile customer={customer} layout="panel" />}
    </Drawer>
  );
}
