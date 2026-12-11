"use client";

import {
  AlertTriangle,
  ChevronDown,
  ClipboardCheck,
  ExternalLink,
  Headphones,
  Loader2,
  Mic,
  MicOff,
  Phone,
  PhoneIncoming,
  PhoneOff,
  PlugZap,
  Settings2,
  Unplug,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, Button, filterCls } from "@/components/ui";
import { CallerCard } from "./CallerCard";
import { useLookups, useTelephony } from "@/lib/telephony/store";
import { canUseTelephony } from "@/lib/telephony/permissions";
import { useNow } from "@/lib/use-now";
import { cn, formatDuration } from "@/lib/format";

type View =
  | "not_configured"
  | "no_extension"
  | "disconnected"
  | "connecting"
  | "mic_blocked"
  | "ready"
  | "outbound_ringing"
  | "inbound_ringing"
  | "on_call"
  | "wrapup"
  | "error";

const DOT: Record<View, string> = {
  not_configured: "bg-slate-400",
  no_extension: "bg-slate-400",
  disconnected: "bg-slate-400",
  connecting: "bg-blue-500",
  mic_blocked: "bg-red-500",
  ready: "bg-emerald-500",
  outbound_ringing: "bg-blue-500 animate-pulse",
  inbound_ringing: "bg-blue-500 animate-pulse",
  on_call: "bg-emerald-500 animate-pulse",
  wrapup: "bg-amber-500",
  error: "bg-red-500",
};

const LABEL: Record<View, string> = {
  not_configured: "Not configured",
  no_extension: "No extension",
  disconnected: "Offline",
  connecting: "Connecting…",
  mic_blocked: "Mic blocked",
  ready: "Ready",
  outbound_ringing: "Ringing…",
  inbound_ringing: "Incoming call",
  on_call: "On call",
  wrapup: "Wrap-up pending",
  error: "Error",
};

export function Softphone() {
  const t = useTelephony();
  const { customerName, sims } = useLookups();
  const [showAudio, setShowAudio] = useState(false);
  const call = t.activeCall;
  const now = useNow(!!call);

  const view: View = (() => {
    if (t.softphone === "not_configured") return "not_configured";
    if (t.softphone === "no_extension") return "no_extension";
    if (call) {
      if (call.direction === "inbound" && call.status === "ringing") return "inbound_ringing";
      if (call.status === "answered") return "on_call";
      return "outbound_ringing";
    }
    if (t.softphone === "error") return "error";
    if (t.pendingWrapUp) return "wrapup";
    if (t.softphone === "mic_blocked") return "mic_blocked";
    if (t.softphone === "connecting") return "connecting";
    if (t.softphone === "ready") return "ready";
    return "disconnected";
  })();

  // Flash the tab title on inbound ring (§3.2).
  useEffect(() => {
    if (view !== "inbound_ringing") return;
    const original = document.title;
    let on = false;
    const id = window.setInterval(() => {
      on = !on;
      document.title = on ? "📞 Incoming call" : original;
    }, 900);
    return () => {
      window.clearInterval(id);
      document.title = original;
    };
  }, [view]);

  // Expand automatically when something needs attention.
  const { setCollapsed, collapsed } = t;
  useEffect(() => {
    if (view === "inbound_ringing" || view === "error") setCollapsed(false);
  }, [view, setCollapsed]);

  if (!t.ready || !canUseTelephony(t.user.role)) return null;

  const since = (iso: string | null) => (iso ? formatDuration((now - Date.parse(iso)) / 1000) : "0:00");
  const timer = call ? (call.status === "answered" ? since(call.answeredAt) : since(call.startedAt)) : null;
  const sim = call ? sims.get(call.simId) : null;

  if (collapsed) {
    return (
      <button
        onClick={() => t.setCollapsed(false)}
        className="fixed bottom-4 right-4 z-40 flex cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-white py-2 pl-3 pr-4 text-sm font-medium text-slate-800 shadow-lg hover:bg-slate-50"
        aria-label={`Open softphone (${LABEL[view]})`}
      >
        <span className={cn("h-2.5 w-2.5 rounded-full", DOT[view])} />
        {view === "inbound_ringing" ? <PhoneIncoming className="h-4 w-4 text-blue-600" /> : <Phone className="h-4 w-4 text-slate-500" />}
        <span>{LABEL[view]}</span>
        {timer && <span className="tabular-nums text-slate-500">{timer}</span>}
      </button>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-40 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl" aria-live="polite">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
        <div className="flex items-center gap-2 text-sm">
          <span className={cn("h-2.5 w-2.5 rounded-full", DOT[view])} />
          <span className="font-semibold text-slate-900">{LABEL[view]}</span>
          {t.extension && <span className="text-xs text-slate-500">Ext {t.extension.number}</span>}
        </div>
        <div className="flex items-center gap-1">
          {t.softphone === "ready" && !call && (
            <button onClick={() => setShowAudio((v) => !v)} className="cursor-pointer rounded p-1 text-slate-500 hover:bg-slate-200" aria-label="Audio devices" aria-pressed={showAudio}>
              <Settings2 className="h-4 w-4" />
            </button>
          )}
          <button onClick={() => t.setCollapsed(true)} className="cursor-pointer rounded p-1 text-slate-500 hover:bg-slate-200" aria-label="Collapse softphone">
            <ChevronDown className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="space-y-3 p-4">
        {view === "not_configured" && (
          <Notice tone="grey" title="Phone system not configured">
            FreePBX is not connected yet, so calling is turned off. Ask an admin to finish the telephony setup.
          </Notice>
        )}

        {view === "no_extension" && (
          <Notice tone="grey" title="No extension assigned">
            You need a phone extension to make and receive calls. Ask a manager to assign one in Telephony settings.
          </Notice>
        )}

        {view === "disconnected" && (
          <>
            <p className="text-sm text-slate-600">You&apos;re offline. Connect to make and receive calls.</p>
            <Button variant="call" className="w-full" onClick={() => t.connect()}>
              <PlugZap className="h-4 w-4" /> Connect
            </Button>
          </>
        )}

        {view === "connecting" && (
          <div className="flex items-center gap-3 py-2 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600" /> Registering extension {t.extension?.number}…
          </div>
        )}

        {view === "mic_blocked" && (
          <>
            <Notice tone="red" title="Microphone is blocked">
              <ol className="mt-1 list-decimal space-y-0.5 pl-4">
                <li>Click the lock / site-settings icon left of the address bar (Chrome or Edge).</li>
                <li>Set <b>Microphone</b> to <b>Allow</b>.</li>
                <li>Check a headset or mic is plugged in, then press Retry.</li>
              </ol>
            </Notice>
            <Button variant="primary" className="w-full" onClick={() => t.connect()}>
              Retry
            </Button>
          </>
        )}

        {view === "ready" && (
          <>
            <p className="text-sm text-slate-600">Ready for calls. Use a Call button next to any customer number.</p>
            {showAudio && <AudioPicker />}
            <Button variant="outline" size="sm" className="w-full" onClick={t.disconnect}>
              <Unplug className="h-3.5 w-3.5" /> Disconnect
            </Button>
          </>
        )}

        {view === "outbound_ringing" && call && (
          <>
            <CallHeader name={customerName(call.customerId)} number={call.number} sim={sim?.label} />
            <div className="flex items-center justify-between rounded-md bg-blue-50 px-3 py-2 text-sm text-blue-800">
              <span className="flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                {call.status === "initiating" ? "Connecting…" : "Ringing…"}
              </span>
              <span className="tabular-nums">{timer}</span>
            </div>
            <Button variant="danger" className="w-full" onClick={t.hangUp}>
              <PhoneOff className="h-4 w-4" /> Hang up
            </Button>
          </>
        )}

        {view === "inbound_ringing" && call && (
          <>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-medium text-blue-700">
                <PhoneIncoming className="h-4 w-4 animate-bounce" /> Incoming call
              </span>
              {call.isOverflow ? <Badge tone="amber">Overflow</Badge> : <Badge tone="blue">Primary</Badge>}
            </div>
            <CallerCard call={call} />
            <div className="grid grid-cols-2 gap-2">
              <Button variant="danger" onClick={t.decline}>
                <PhoneOff className="h-4 w-4" /> Decline
              </Button>
              <Button variant="call" onClick={t.answer}>
                <Phone className="h-4 w-4" /> Answer
              </Button>
            </div>
          </>
        )}

        {view === "on_call" && call && (
          <>
            <CallHeader name={customerName(call.customerId)} number={call.number} sim={sim?.label} />
            <div className="flex items-center justify-between rounded-md bg-emerald-50 px-3 py-2">
              <span className="flex items-center gap-2 text-sm font-medium text-emerald-800">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
                </span>
                Recording
              </span>
              <span className="text-lg font-semibold tabular-nums text-emerald-900">{timer}</span>
            </div>
            {t.muted && <p className="text-center text-xs font-medium text-amber-700">You are muted — the customer can&apos;t hear you</p>}
            <div className="grid grid-cols-2 gap-2">
              <Button variant={t.muted ? "secondary" : "outline"} onClick={t.toggleMute} aria-pressed={t.muted}>
                {t.muted ? <MicOff className="h-4 w-4 text-amber-700" /> : <Mic className="h-4 w-4" />}
                {t.muted ? "Unmute" : "Mute"}
              </Button>
              <Button variant="danger" onClick={t.hangUp}>
                <PhoneOff className="h-4 w-4" /> Hang up
              </Button>
            </div>
            {call.customerId && (
              <Link href={`/dashboard/customers/${call.customerId}`} className="flex items-center justify-center gap-1.5 text-sm font-medium text-emerald-700 hover:underline">
                Open customer <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            )}
          </>
        )}

        {view === "wrapup" && t.pendingWrapUp && (
          <>
            <Notice tone="amber" title="Complete wrap-up">
              Your last call with <b>{customerName(t.pendingWrapUp.customerId)}</b> needs an outcome before you can place another call.
            </Notice>
            <Button className="w-full" onClick={t.openWrapUp}>
              <ClipboardCheck className="h-4 w-4" /> Open wrap-up
            </Button>
          </>
        )}

        {view === "error" && (
          <>
            <Notice tone="red" title={t.softphoneError ?? "Something went wrong"}>
              {t.pendingWrapUp ? "Log the outcome in the wrap-up, then try again." : "Check the connection and try again."}
            </Notice>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" onClick={t.dismissError}>
                Dismiss
              </Button>
              <Button
                onClick={() => {
                  t.dismissError();
                  if (t.pendingWrapUp) t.openWrapUp();
                  else t.connect();
                }}
              >
                {t.pendingWrapUp ? "Open wrap-up" : "Retry"}
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function CallHeader({ name, number, sim }: { name: string; number: string; sim?: string }) {
  return (
    <div>
      <p className="truncate text-base font-semibold text-slate-900">{name}</p>
      <p className="text-sm tabular-nums text-slate-600">{number}</p>
      {sim && <p className="mt-0.5 text-xs text-slate-500">via {sim}</p>}
    </div>
  );
}

function Notice({ tone, title, children }: { tone: "grey" | "red" | "amber"; title: string; children: React.ReactNode }) {
  const cls = {
    grey: "border-slate-200 bg-slate-50 text-slate-700",
    red: "border-red-200 bg-red-50 text-red-800",
    amber: "border-amber-200 bg-amber-50 text-amber-900",
  }[tone];
  return (
    <div className={cn("rounded-md border p-3 text-sm", cls)} role={tone === "red" ? "alert" : undefined}>
      <p className="flex items-center gap-1.5 font-semibold">
        {tone !== "grey" && <AlertTriangle className="h-4 w-4" />}
        {title}
      </p>
      <div className="mt-1 text-[13px] leading-relaxed opacity-90">{children}</div>
    </div>
  );
}

function AudioPicker() {
  const t = useTelephony();
  return (
    <div className="space-y-2 rounded-md border border-slate-200 p-3">
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
        <Headphones className="h-3.5 w-3.5" /> Audio devices
      </p>
      <label className="block text-xs text-slate-600">
        Microphone
        <select className={cn("mt-1 block w-full", filterCls)} value={t.inputId} onChange={(e) => t.setDevice("input", e.target.value)}>
          {t.inputs.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-xs text-slate-600">
        Speaker / headset
        <select className={cn("mt-1 block w-full", filterCls)} value={t.outputId} onChange={(e) => t.setDevice("output", e.target.value)}>
          {t.outputs.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
