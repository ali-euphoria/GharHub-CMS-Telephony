import { Suspense, type ReactNode } from "react";
import { DashboardShell } from "@/components/shell/DashboardShell";

function ShellFallback() {
  return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Loading CMS…</div>;
}

// The shell reads the URL and browser storage, so it streams in after the static fallback.
export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <DashboardShell>{children}</DashboardShell>
    </Suspense>
  );
}
