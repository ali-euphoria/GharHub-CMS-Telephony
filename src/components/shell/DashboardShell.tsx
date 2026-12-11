"use client";

import { FlaskConical, Headset, LayoutDashboard, Loader2, PhoneCall, Settings, Users } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Badge, Button, Modal } from "@/components/ui";
import { Softphone } from "@/components/telephony/Softphone";
import { WrapUpModal } from "@/components/telephony/WrapUpModal";
import { CallDetailDrawer } from "@/components/telephony/CallDetailDrawer";
import { canAdminTelephony, canUseTelephony, ROLE_LABEL } from "@/lib/telephony/permissions";
import { useTelephony, type OutboundResult } from "@/lib/telephony/store";
import { cn } from "@/lib/format";

export function DashboardShell({ children }: { children: ReactNode }) {
  const t = useTelephony();
  const router = useRouter();
  const pathname = usePathname();
  const { setNavigator } = t;

  useEffect(() => {
    setNavigator((id) => router.push(`/dashboard/customers/${id}`));
  }, [router, setNavigator]);

  if (!t.ready) {
    return (
      <div className="flex min-h-screen items-center justify-center text-slate-500">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Loading CMS…
      </div>
    );
  }

  const tel = canUseTelephony(t.user.role);
  const nav = [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, show: true },
    { href: "/dashboard/customers", label: "Customers", icon: Users, show: true },
    { href: "/dashboard/calls", label: "My Calls", icon: PhoneCall, show: tel },
    { href: "/dashboard/telephony", label: "Telephony", icon: Settings, show: canAdminTelephony(t.user.role) },
  ].filter((n) => n.show);

  const isActive = (href: string) => (href === "/dashboard" ? pathname === href : pathname.startsWith(href));

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="flex h-14 items-center gap-2 border-b border-slate-200 px-4">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-emerald-600 text-sm font-bold text-white">G</div>
          <span className="font-semibold text-slate-900">GharHub CMS</span>
        </div>
        <nav className="flex-1 space-y-0.5 p-2">
          {nav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={cn(
                "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium",
                isActive(n.href) ? "bg-emerald-50 text-emerald-800" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
              )}
            >
              <n.icon className="h-4 w-4" />
              {n.label}
            </Link>
          ))}
        </nav>
        <p className="border-t border-slate-200 p-4 text-xs text-slate-400">Telephony Phase 0 · UI demo</p>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex min-h-14 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-slate-200 bg-white/95 px-4 py-2 backdrop-blur md:flex-nowrap md:px-6">
          <nav className="order-last flex w-full gap-1 overflow-x-auto md:hidden">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} className={cn("whitespace-nowrap rounded px-2 py-1 text-sm", isActive(n.href) ? "bg-emerald-50 text-emerald-800" : "text-slate-600")}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="hidden md:block" />
          <div className="flex items-center gap-2">
            {tel && <SimulatorMenu />}
            <UserSwitcher />
          </div>
        </header>
        <main className="flex-1 p-4 pb-28 md:p-6 md:pb-28">{children}</main>
      </div>

      {tel && (
        <>
          <Softphone />
          <WrapUpModal />
          <CallDetailDrawer />
          <NavigationPrompt />
        </>
      )}
      <Toaster />
    </div>
  );
}

function UserSwitcher() {
  const t = useTelephony();
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="hidden text-slate-500 sm:inline">Signed in as</span>
      <select
        className="rounded-md border border-slate-300 bg-white py-1.5 pl-2 pr-7 text-sm font-medium text-slate-800"
        value={t.user.id}
        onChange={(e) => t.switchUser(e.target.value)}
        aria-label="Switch demo user"
      >
        {t.users.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name} — {ROLE_LABEL[u.role]}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Demo-only controls standing in for real SIP / PBX events. */
function SimulatorMenu() {
  const t = useTelephony();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [open]);

  const s = t.simulator;
  const results: { v: OutboundResult; l: string }[] = [
    { v: "random", l: "Random" },
    { v: "answer", l: "Customer answers" },
    { v: "no_answer", l: "No answer (15s)" },
    { v: "busy", l: "Busy" },
    { v: "unreachable", l: "Phone off / unreachable" },
    { v: "gateway_down", l: "Gateway unreachable" },
  ];
  const act = (fn: () => void) => {
    fn();
    setOpen(false);
  };

  return (
    <div className="relative" ref={ref}>
      <Button variant="outline" size="sm" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <FlaskConical className="h-3.5 w-3.5" /> Simulator
      </Button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-80 space-y-4 rounded-lg border border-slate-200 bg-white p-4 text-sm shadow-xl">
          <p className="text-xs text-slate-500">Demo controls that stand in for real phone-system events.</p>
          <div>
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">Incoming call</p>
            <div className="grid grid-cols-3 gap-1.5">
              <Button size="sm" variant="secondary" onClick={() => act(() => t.simulateInbound("known"))}>
                Customer
              </Button>
              <Button size="sm" variant="secondary" onClick={() => act(() => t.simulateInbound("unknown"))}>
                Unknown
              </Button>
              <Button size="sm" variant="secondary" onClick={() => act(() => t.simulateInbound("overflow"))}>
                Overflow
              </Button>
            </div>
          </div>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Next outbound call</span>
            <select className="w-full rounded-md border border-slate-300 px-2 py-1.5" value={s.nextOutbound} onChange={(e) => t.setSimulator({ nextOutbound: e.target.value as OutboundResult })}>
              {results.map((r) => (
                <option key={r.v} value={r.v}>
                  {r.l}
                </option>
              ))}
            </select>
          </label>
          <div className="space-y-1.5">
            <Toggle label="Microphone blocked" checked={s.micBlocked} onChange={(v) => t.setSimulator({ micBlocked: v })} />
            <Toggle label="Phone system not configured" checked={s.notConfigured} onChange={(v) => t.setSimulator({ notConfigured: v })} />
            <Toggle label="Recordings fail" checked={s.recordingFails} onChange={(v) => t.setSimulator({ recordingFails: v })} />
          </div>
          <div className="flex gap-2 border-t border-slate-100 pt-3">
            <Button size="sm" variant="outline" onClick={() => act(t.simulateNetworkDrop)}>
              Drop network
            </Button>
            <Button size="sm" variant="ghost" className="ml-auto text-red-600" onClick={() => act(t.resetDemo)}>
              Reset demo data
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-2">
      <span className="text-slate-700">{label}</span>
      <input type="checkbox" className="h-4 w-4 accent-emerald-600" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function Toaster() {
  const { toasts } = useTelephony();
  return (
    <div className="pointer-events-none fixed left-1/2 top-4 z-[70] flex w-full max-w-sm -translate-x-1/2 flex-col gap-2 px-4" aria-live="polite">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={cn(
            "pointer-events-auto rounded-lg border px-4 py-2.5 text-sm shadow-lg",
            t.tone === "error" ? "border-red-200 bg-red-50 text-red-800" : t.tone === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-slate-200 bg-white text-slate-800",
          )}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}

/** §3.3: on Answer we open the customer, but warn first if the agent has unsaved edits. */
function NavigationPrompt() {
  const t = useTelephony();
  if (!t.pendingNavigation) return null;
  return (
    <Modal
      open
      onClose={() => t.resolveNavigation("stay")}
      title="You have unsaved changes"
      description="The caller's customer page is ready. Where do you want to open it?"
      footer={
        <>
          <Button variant="ghost" onClick={() => t.resolveNavigation("stay")}>
            Stay here
          </Button>
          <Button variant="outline" onClick={() => t.resolveNavigation("here")}>
            Discard &amp; open here
          </Button>
          <Button onClick={() => t.resolveNavigation("new_tab")}>Open in new tab</Button>
        </>
      }
    >
      <p className="flex items-center gap-2 text-sm text-slate-600">
        <Headset className="h-4 w-4 text-emerald-600" /> The call is connected. Your edits on this page are kept if you open the customer in a new tab.
      </p>
      <Badge tone="amber" className="mt-3">
        Unsaved edits
      </Badge>
    </Modal>
  );
}
