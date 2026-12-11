"use client";

import {
  AlertTriangle,
  ArrowRightLeft,
  ChevronDown,
  ClipboardCheck,
  Delete,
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
  UserRound,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Badge, Button, filterCls, inputCls } from "@/components/ui";
import { CallerCard } from "./CallerCard";
import { useLookups, useTelephony } from "@/lib/telephony/store";
import { canUseTelephony, ROLE_LABEL } from "@/lib/telephony/permissions";
import { DIALER_SOURCE, PRESENCE_LABEL } from "@/lib/telephony/constants";
import { normalizeDialed, phoneKey } from "@/lib/telephony/rules";
import type { CallRecord, TransferType } from "@/lib/telephony/types";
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
  | "transferring"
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
  transferring: "bg-amber-500 animate-pulse",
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
  transferring: "Transferring…",
  wrapup: "Wrap-up pending",
  error: "Error",
};

export function Softphone() {
  const t = useTelephony();
  const { customerName: lookupName, sims } = useLookups();
  const customerName = (id: string | null) => (id || call?.direction !== "outbound" ? lookupName(id) : "Unknown number");
  const [showAudio, setShowAudio] = useState(false);
  const [transferFor, setTransferFor] = useState<string | null>(null);
  const call = t.activeCall;
  const now = useNow(!!call);

  const view: View = (() => {
    if (t.softphone === "not_configured") return "not_configured";
    if (t.softphone === "no_extension") return "no_extension";
    if (call) {
      if (call.direction === "inbound" && call.status === "ringing") return "inbound_ringing";
      if (call.status === "answered") return t.transfer ? "transferring" : "on_call";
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
    if (view === "inbound_ringing" || view === "error" || view === "transferring") setCollapsed(false);
  }, [view, setCollapsed]);

  if (!t.ready || !canUseTelephony(t.user.role)) return null;

  const since = (iso: string | null) => (iso ? formatDuration((now - Date.parse(iso)) / 1000) : "0:00");
  const timer = call ? (call.status === "answered" ? since(call.answeredAt) : since(call.startedAt)) : null;
  const sim = call ? sims.get(call.simId) : null;

  if (collapsed) {
    return (
      <button
        onClick={() => t.setCollapsed(false)}
        className="fixed bottom-4 right-4 z-[55] flex cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-white py-2 pl-3 pr-4 text-sm font-medium text-slate-800 shadow-lg hover:bg-slate-50"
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
    <div className="fixed bottom-4 right-4 z-[55] w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl" aria-live="polite">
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
            {showAudio && <AudioPicker />}
            <DialPad />
            <button onClick={t.disconnect} className="mx-auto flex cursor-pointer items-center gap-1 text-xs text-slate-500 hover:text-slate-800">
              <Unplug className="h-3 w-3" /> Disconnect
            </button>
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
              {call.transferredFromUserId ? (
                <Badge tone="violet">Transfer</Badge>
              ) : call.isOverflow ? (
                <Badge tone="amber">Overflow</Badge>
              ) : (
                <Badge tone="blue">Primary</Badge>
              )}
            </div>
            <TransferNote call={call} />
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

        {view === "on_call" && call && transferFor === call.id && <TransferPicker onClose={() => setTransferFor(null)} />}

        {view === "transferring" && call && t.transfer && <ConsultView customer={customerName(call.customerId)} />}

        {view === "on_call" && call && transferFor !== call.id && (
          <>
            <CallHeader name={customerName(call.customerId)} number={call.number} sim={sim?.label} />
            <TransferNote call={call} />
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
            <div className="grid grid-cols-3 gap-2">
              <Button variant={t.muted ? "secondary" : "outline"} className="h-auto flex-col gap-0.5 px-1 py-2 text-xs" onClick={t.toggleMute} aria-pressed={t.muted}>
                {t.muted ? <MicOff className="h-4 w-4 text-amber-700" /> : <Mic className="h-4 w-4" />}
                {t.muted ? "Unmute" : "Mute"}
              </Button>
              <Button variant="outline" className="h-auto flex-col gap-0.5 px-1 py-2 text-xs" onClick={() => setTransferFor(call.id)}>
                <ArrowRightLeft className="h-4 w-4" /> Transfer
              </Button>
              <Button variant="danger" className="h-auto flex-col gap-0.5 px-1 py-2 text-xs" onClick={t.hangUp}>
                <PhoneOff className="h-4 w-4" /> Hang up
              </Button>
            </div>
            {call.customerId && (
              <Button variant="ghost" size="sm" className="w-full text-emerald-700" onClick={() => t.openCustomerPanel(call.customerId!)}>
                <UserRound className="h-4 w-4" /> Show customer
              </Button>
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

const KEYS: [string, string][] = [
  ["1", ""],
  ["2", "ABC"],
  ["3", "DEF"],
  ["4", "GHI"],
  ["5", "JKL"],
  ["6", "MNO"],
  ["7", "PQRS"],
  ["8", "TUV"],
  ["9", "WXYZ"],
  ["*", ""],
  ["0", "+"],
  ["#", ""],
];

/** Dial any number or search customers by name/number. Calls placed here can skip their wrap-up. */
function DialPad() {
  const t = useTelephony();
  const [value, setValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const q = value.trim();
  const isNumber = q !== "" && /^[\d\s+*#()-]+$/.test(q);
  const dialed = normalizeDialed(q);
  const blocked = t.callBlocked();

  const matches = useMemo(() => {
    if (!q) return [];
    const lower = q.toLowerCase();
    // Drop the 0 / 92 prefix so a partly typed number matches stored +92 numbers.
    const key = phoneKey(q).replace(/^(?:92|0)/, "");
    return t.data.customers
      .flatMap((c) => {
        const byName = !isNumber && c.name.toLowerCase().includes(lower);
        return c.phones.filter((ph) => byName || (isNumber && key.length >= 3 && phoneKey(ph).includes(key))).map((ph) => ({ c, ph }));
      })
      .slice(0, 4);
  }, [q, isNumber, t.data.customers]);

  const press = (k: string) => {
    setValue((v) => v + k);
    inputRef.current?.focus();
  };
  const dial = () => {
    if (!isNumber || !dialed.valid || blocked) return;
    t.placeCall(null, dialed.display, DIALER_SOURCE);
    setValue("");
  };

  return (
    <div className="space-y-3">
      <div className="relative">
        <input
          ref={inputRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && dial()}
          placeholder="Enter a name or number"
          aria-label="Name or number to call"
          className="w-full border-0 border-b border-slate-200 bg-transparent px-8 py-1.5 text-center text-lg tabular-nums text-slate-900 placeholder:text-sm placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none"
        />
        {value && (
          <button onClick={() => setValue((v) => v.slice(0, -1))} className="absolute right-0 top-1.5 cursor-pointer rounded p-1 text-slate-400 hover:text-slate-700" aria-label="Delete last digit">
            <Delete className="h-4 w-4" />
          </button>
        )}
      </div>

      {matches.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-md border border-slate-200 text-sm">
          {matches.map(({ c, ph }) => (
            <li key={c.id + ph}>
              <button
                disabled={!!blocked}
                onClick={() => {
                  t.placeCall(c.id, ph, DIALER_SOURCE);
                  setValue("");
                }}
                className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span className="min-w-0 truncate font-medium text-slate-800">{c.name}</span>
                <span className="flex shrink-0 items-center gap-1.5 tabular-nums text-xs text-slate-500">
                  {ph} <Phone className="h-3.5 w-3.5 text-emerald-600" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {isNumber && !dialed.valid && <p className="text-center text-xs text-slate-500">Keep typing — enter the full number</p>}
      {q && !isNumber && matches.length === 0 && <p className="text-center text-xs text-slate-500">No customer with that name</p>}

      <div className="mx-auto grid w-56 grid-cols-3 gap-x-5 gap-y-2">
        {KEYS.map(([k, sub]) => (
          <button
            key={k}
            onClick={() => press(k)}
            className="flex h-12 w-12 cursor-pointer flex-col items-center justify-center justify-self-center rounded-full border border-slate-200 text-slate-800 hover:bg-slate-100 active:bg-slate-200"
            aria-label={`Dial ${k}`}
          >
            <span className="text-lg leading-none">{k}</span>
            {sub && <span className="text-[9px] font-medium tracking-widest text-slate-400">{sub}</span>}
          </button>
        ))}
      </div>
      <div className="flex flex-col items-center gap-1">
        <button
          onClick={dial}
          disabled={!isNumber || !dialed.valid || !!blocked}
          className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-emerald-600 text-white shadow hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          aria-label={isNumber && dialed.valid ? `Call ${dialed.display}` : "Call"}
        >
          <Phone className="h-5 w-5" />
        </button>
        {blocked ? (
          <p className="text-xs text-amber-700">{blocked}</p>
        ) : (
          isNumber && dialed.valid && <p className="text-xs tabular-nums text-slate-500">{dialed.display}</p>
        )}
      </div>
    </div>
  );
}

function TransferNote({ call }: { call: CallRecord }) {
  const { userName } = useLookups();
  if (!call.transferredFromUserId) return null;
  return (
    <div className="rounded-md border border-violet-200 bg-violet-50 px-3 py-2 text-[13px] text-violet-900">
      <p className="font-medium">Transferred by {userName(call.transferredFromUserId)}</p>
      {call.transferNote && <p className="mt-0.5 opacity-90">&ldquo;{call.transferNote}&rdquo;</p>}
    </div>
  );
}

const PRESENCE_DOT = { ready: "bg-emerald-500", on_call: "bg-red-500", offline: "bg-slate-300", no_extension: "bg-slate-200" } as const;

function TransferPicker({ onClose }: { onClose: () => void }) {
  const t = useTelephony();
  const [target, setTarget] = useState<string | null>(null);
  const [mode, setMode] = useState<TransferType>("warm");
  const [note, setNote] = useState("");
  const ok = !!target && note.trim().length >= 3;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-slate-900">Transfer call to</p>
        <span className="text-xs text-slate-500">Customer stays connected</span>
      </div>
      <ul className="max-h-44 divide-y divide-slate-100 overflow-y-auto rounded-md border border-slate-200" role="radiogroup" aria-label="Transfer to">
        {t.transferTargets.map((x) => (
          <li key={x.user.id}>
            <button
              role="radio"
              aria-checked={target === x.user.id}
              disabled={!x.available}
              onClick={() => setTarget(x.user.id)}
              className={cn(
                "flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-left text-sm disabled:cursor-not-allowed disabled:opacity-50",
                target === x.user.id ? "bg-emerald-50 ring-1 ring-inset ring-emerald-600" : "hover:bg-slate-50",
              )}
            >
              <span className={cn("h-2 w-2 shrink-0 rounded-full", PRESENCE_DOT[x.presence])} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-slate-800">{x.user.name}</span>
                <span className="block text-xs text-slate-500">
                  {ROLE_LABEL[x.user.role]}
                  {x.extension && ` · Ext ${x.extension}`}
                </span>
              </span>
              <span className="shrink-0 text-xs text-slate-500">{x.presence === "no_extension" ? "No extension" : PRESENCE_LABEL[x.presence]}</span>
            </button>
          </li>
        ))}
      </ul>

      <div className="grid grid-cols-2 gap-1 rounded-md border border-slate-200 p-0.5 text-sm" role="radiogroup" aria-label="Transfer type">
        {(
          [
            ["warm", "Talk first"],
            ["blind", "Transfer now"],
          ] as const
        ).map(([m, l]) => (
          <button
            key={m}
            role="radio"
            aria-checked={mode === m}
            onClick={() => setMode(m)}
            className={cn("cursor-pointer rounded px-2 py-1.5", mode === m ? "bg-slate-900 font-medium text-white" : "text-slate-600 hover:bg-slate-100")}
          >
            {l}
          </button>
        ))}
      </div>
      <p className="text-xs text-slate-500">
        {mode === "warm" ? "The customer waits on hold while you brief your colleague, then you hand over." : "The call goes straight to your colleague and you leave the call."}
      </p>

      <label className="block text-xs font-medium text-slate-700">
        Reason <span className="text-red-600">*</span>
        <textarea
          rows={2}
          className={cn(inputCls, "mt-1 text-sm")}
          placeholder="Shown to your colleague, e.g. needs a discount approval"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="call"
          disabled={!ok}
          onClick={() => {
            t.startTransfer(target!, mode, note.trim());
            onClose();
          }}
        >
          <ArrowRightLeft className="h-4 w-4" /> {mode === "warm" ? "Call colleague" : "Transfer"}
        </Button>
      </div>
    </div>
  );
}

/** Warm transfer in progress: customer on hold, agent talking to the colleague. */
function ConsultView({ customer }: { customer: string }) {
  const t = useTelephony();
  const { userName } = useLookups();
  const tr = t.transfer!;
  const now = useNow(true);
  const held = formatDuration(Math.max(0, (now - Date.parse(tr.startedAt)) / 1000));
  const name = userName(tr.targetId);
  return (
    <>
      <div className="flex items-center justify-between rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
        <span>
          <b>{customer}</b> is on hold
        </span>
        <span className="tabular-nums">{now ? held : "0:00"}</span>
      </div>
      <div className="rounded-md border border-slate-200 p-3">
        {tr.stage === "ringing" ? (
          <p className="flex items-center gap-2 text-sm text-blue-800">
            <Loader2 className="h-4 w-4 animate-spin" /> Calling {name}…
          </p>
        ) : (
          <p className="flex items-center gap-2 text-sm font-medium text-emerald-800">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" /> Talking to {name}
          </p>
        )}
        <p className="mt-1 text-xs text-slate-500">&ldquo;{tr.note}&rdquo;</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={t.cancelTransfer}>
          Back to customer
        </Button>
        <Button variant="call" disabled={tr.stage !== "talking"} onClick={t.completeTransfer}>
          <ArrowRightLeft className="h-4 w-4" /> Hand over
        </Button>
      </div>
    </>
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
