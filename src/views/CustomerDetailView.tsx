"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Empty } from "@/components/ui";
import { CustomerProfile } from "@/components/customers/CustomerProfile";
import { useTelephony } from "@/lib/telephony/store";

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

  return (
    <div className="space-y-2">
      <Link href="/dashboard/customers" className="text-sm text-slate-500 hover:text-slate-800">
        ← Customers
      </Link>
      <CustomerProfile customer={customer} />
    </div>
  );
}
