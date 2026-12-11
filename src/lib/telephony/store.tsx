"use client";

// Client-side store for the Phase 0 UI. It stands in for the CRM API and the SIP softphone:
// every action here maps to an endpoint or SIP event listed in docs/telephony-phase0-ui-brief.md §5.
// State persists to localStorage so a pending wrap-up survives a refresh or closed tab (§6).

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ACTIVE_STATUSES, OUTCOME_LABEL, WRAPUP_REQUIRED } from "./constants";
import { canUseTelephony, scopeCalls } from "./permissions";
import { callBlockedReason, isTerminal, needsWrapUp, transition, type SoftphoneStatus } from "./rules";
import { buildSeed, USERS, type SeedData } from "./seed";
import { startRingtone } from "./demo-audio";
import { useNow } from "../use-now";
import type { AuditEntry, CallRecord, CallStatus, ContactEntry, Customer, Extension, OutcomeCode, Sim, User } from "./types";

const STORAGE_KEY = "gharhub-telephony-demo-v1";
const HEARTBEAT_KEY = "gharhub-telephony-heartbeat";
const TAB_KEY = "gharhub-telephony-tab";

export type OutboundResult = "random" | "answer" | "no_answer" | "busy" | "unreachable" | "gateway_down";

export interface Simulator {
  nextOutbound: OutboundResult;
  micBlocked: boolean;
  notConfigured: boolean;
  recordingFails: boolean;
}

export interface AudioDevice {
  id: string;
  label: string;
}

export interface Toast {
  id: number;
  tone: "info" | "success" | "error";
  text: string;
}

interface Persisted {
  data: SeedData;
  currentUserId: string;
  collapsed: boolean;
  simulator: Simulator;
  inputId: string;
  outputId: string;
}

interface Runtime {
  softphone: SoftphoneStatus;
  softphoneError: string | null;
  activeCallId: string | null;
  muted: boolean;
  wrapUpOpen: boolean;
  drawerCallId: string | null;
  connectingCustomerId: string | null; // CallButton spinner before the record exists
  inputs: AudioDevice[];
  outputs: AudioDevice[];
  toasts: Toast[];
  unsavedChanges: boolean;
  pendingNavigation: { customerId: string } | null;
}

export interface WrapUpPayload {
  outcomeCode: OutcomeCode;
  notes: string;
  nextCallAt: string | null;
  relatedQuoteId: string | null;
  relatedOrderId: string | null;
  customerId: string | null;
  newLead: { name: string; city: string } | null;
}

const DEFAULT_SIM: Simulator = { nextOutbound: "random", micBlocked: false, notConfigured: false, recordingFails: false };
const FALLBACK_INPUTS: AudioDevice[] = [
  { id: "default", label: "Default – Built-in microphone" },
  { id: "headset-mic", label: "USB headset microphone" },
];
const FALLBACK_OUTPUTS: AudioDevice[] = [
  { id: "default", label: "Default – Built-in speakers" },
  { id: "headset-out", label: "USB headset" },
];

function fresh(): Persisted {
  return {
    data: buildSeed(),
    currentUserId: "u-ayesha",
    collapsed: false,
    simulator: DEFAULT_SIM,
    inputId: "default",
    outputId: "default",
  };
}

/**
 * A call left active when the tab closed has ended; the agent owes a wrap-up on return (§6).
 * Only recent calls are settled — older ones are "stuck" PBX records for the admin to clear.
 */
function settleOrphans(data: SeedData): SeedData {
  const now = new Date();
  return {
    ...data,
    calls: data.calls.map((c) => {
      if (!ACTIVE_STATUSES.includes(c.status)) return c;
      if (now.getTime() - Date.parse(c.startedAt) > 2 * 3600_000) return c;
      if (c.status === "answered") return transition(c, "completed", now);
      return transition(c, c.direction === "inbound" ? "no_answer" : "cancelled", now, {
        failureReason: "Browser closed during call",
      });
    }),
  };
}

function useStoreValue() {
  const [p, setP] = useState<Persisted | null>(null);
  const [rt, setRt] = useState<Runtime>({
    softphone: "disconnected",
    softphoneError: null,
    activeCallId: null,
    muted: false,
    wrapUpOpen: false,
    drawerCallId: null,
    connectingCustomerId: null,
    inputs: FALLBACK_INPUTS,
    outputs: FALLBACK_OUTPUTS,
    toasts: [],
    unsavedChanges: false,
    pendingNavigation: null,
  });

  // Refs give timers the latest state.
  const pRef = useRef(p);
  const rtRef = useRef(rt);
  useEffect(() => {
    pRef.current = p;
    rtRef.current = rt;
  });
  const timers = useRef<number[]>([]);
  const tabIdRef = useRef("");
  const stopRing = useRef<() => void>(() => {});
  const navigate = useRef<(customerId: string) => void>(() => {});

  // ---------- load / persist ----------
  useEffect(() => {
    let loaded: Persisted;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      loaded = raw ? { ...fresh(), ...JSON.parse(raw) } : fresh();
    } catch {
      loaded = fresh();
    }
    // Settle orphaned calls unless a *different* tab is holding a live call right now.
    // sessionStorage survives a reload of the same tab, so a reloaded tab settles its own call.
    let tabId = sessionStorage.getItem(TAB_KEY);
    if (!tabId) {
      tabId = Math.random().toString(36).slice(2);
      sessionStorage.setItem(TAB_KEY, tabId);
    }
    tabIdRef.current = tabId;
    const [beatTab, beatAt] = (localStorage.getItem(HEARTBEAT_KEY) ?? "").split(":");
    const otherTabLive = beatTab && beatTab !== tabId && Date.now() - Number(beatAt) < 5000;
    if (!otherTabLive) loaded = { ...loaded, data: settleOrphans(loaded.data) };
    pRef.current = loaded;
    // Hydrating from localStorage has to happen after mount (no storage during SSR).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setP(loaded);
    // Re-open a wrap-up left pending by a refresh or a closed tab (§3.4).
    const me = USERS.find((u) => u.id === loaded.currentUserId);
    const pending = loaded.data.calls.some((c) => needsWrapUp(c) && (c.answeredByUserId ?? c.agentId) === loaded.currentUserId);
    if (pending && me && canUseTelephony(me.role)) setRt((r) => ({ ...r, wrapUpOpen: true }));
  }, []);

  useEffect(() => {
    if (p) localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  }, [p]);

  // Keep other tabs (e.g. a customer opened in a new tab) in sync.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        const next = JSON.parse(e.newValue) as Persisted;
        setP((cur) => (cur ? { ...cur, data: next.data } : next));
      } catch {}
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Heartbeat while a call is live, so a second tab doesn't settle it.
  useEffect(() => {
    if (!rt.activeCallId) return;
    const beat = () => localStorage.setItem(HEARTBEAT_KEY, `${tabIdRef.current}:${Date.now()}`);
    beat();
    const id = window.setInterval(beat, 2000);
    return () => window.clearInterval(id);
  }, [rt.activeCallId]);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const later = (ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  const patchRt = useCallback((patch: Partial<Runtime>) => setRt((r) => ({ ...r, ...patch })), []);
  const patchData = useCallback((fn: (d: SeedData) => SeedData) => setP((cur) => (cur ? { ...cur, data: fn(cur.data) } : cur)), []);
  const updateCall = useCallback(
    (id: string, fn: (c: CallRecord) => CallRecord) => patchData((d) => ({ ...d, calls: d.calls.map((c) => (c.id === id ? fn(c) : c)) })),
    [patchData],
  );

  const toast = useCallback((text: string, tone: Toast["tone"] = "info") => {
    const id = Date.now() + Math.random();
    setRt((r) => ({ ...r, toasts: [...r.toasts, { id, text, tone }] }));
    window.setTimeout(() => setRt((r) => ({ ...r, toasts: r.toasts.filter((t) => t.id !== id) })), 4500);
  }, []);

  // ---------- derived ----------
  const user: User = useMemo(() => USERS.find((u) => u.id === p?.currentUserId) ?? USERS[0], [p?.currentUserId]);
  const data = p?.data;
  const extension: Extension | null = useMemo(
    () => data?.extensions.find((e) => e.userId === user.id && e.enabled) ?? null,
    [data?.extensions, user.id],
  );
  const activeCall = useMemo(() => data?.calls.find((c) => c.id === rt.activeCallId) ?? null, [data?.calls, rt.activeCallId]);
  const ownerOf = (c: CallRecord) => c.answeredByUserId ?? c.agentId;
  const pendingWrapUp = useMemo(
    () => data?.calls.find((c) => needsWrapUp(c) && ownerOf(c) === user.id) ?? null,
    [data?.calls, user.id],
  );
  const scopedCalls = useMemo(() => (data ? scopeCalls(data.calls, user) : []), [data, user]);

  const simsAvailable = useCallback(
    (d: SeedData) => {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      return d.sims.filter((s) => {
        if (!s.enabled) return false;
        const today = d.calls.filter((c) => c.simId === s.id && Date.parse(c.startedAt) >= start.getTime());
        const minutes = today.reduce((m, c) => m + c.durationSec, 0) / 60;
        const live = today.filter((c) => ACTIVE_STATUSES.includes(c.status)).length;
        return today.length < s.dailyCallLimit && minutes < s.dailyMinutesLimit && live < s.concurrencyLimit;
      });
    },
    [],
  );

  // Softphone status shown in UI: configuration and extension problems override the live status.
  const softphone: SoftphoneStatus = !p
    ? "disconnected"
    : p.simulator.notConfigured
      ? "not_configured"
      : !extension
        ? "no_extension"
        : rt.softphone;

  const callBlocked = (): string | null => {
    if (!data || !p) return "Loading…";
    return callBlockedReason({
      softphone: softphone === "disconnected" || softphone === "error" ? "ready" : softphone,
      hasActiveCall: !!rt.activeCallId,
      hasPendingWrapUp: !!pendingWrapUp,
      wrapUpRequired: WRAPUP_REQUIRED,
      anySimAvailable: simsAvailable(data).length > 0,
    });
  };

  // ---------- softphone ----------
  const loadDevices = async () => {
    try {
      const list = await navigator.mediaDevices?.enumerateDevices?.();
      const ins = list?.filter((d) => d.kind === "audioinput" && d.label).map((d) => ({ id: d.deviceId, label: d.label })) ?? [];
      const outs = list?.filter((d) => d.kind === "audiooutput" && d.label).map((d) => ({ id: d.deviceId, label: d.label })) ?? [];
      patchRt({ inputs: ins.length ? ins : FALLBACK_INPUTS, outputs: outs.length ? outs : FALLBACK_OUTPUTS });
    } catch {}
  };

  const connect = (): Promise<boolean> =>
    new Promise((resolve) => {
      const cur = pRef.current;
      if (!cur) return resolve(false);
      if (cur.simulator.notConfigured || !cur.data.extensions.some((e) => e.userId === cur.currentUserId && e.enabled)) return resolve(false);
      patchRt({ softphone: "connecting", softphoneError: null });
      // Ask for notification permission once, on this user gesture.
      if (typeof Notification !== "undefined" && Notification.permission === "default" && !localStorage.getItem("gh-notif-asked")) {
        localStorage.setItem("gh-notif-asked", "1");
        Notification.requestPermission().catch(() => {});
      }
      later(900, () => {
        if (pRef.current?.simulator.micBlocked) {
          patchRt({ softphone: "mic_blocked" });
          return resolve(false);
        }
        patchRt({ softphone: "ready" });
        loadDevices();
        resolve(true);
      });
    });

  const disconnect = () => {
    if (rtRef.current.activeCallId) return toast("Hang up before disconnecting", "error");
    patchRt({ softphone: "disconnected", softphoneError: null });
  };

  const endCall = (callId: string, status: CallStatus, opts: { failureReason?: string; openWrapUp?: boolean } = {}) => {
    stopRing.current();
    stopRing.current = () => {};
    const now = new Date();
    let ended: CallRecord | null = null;
    updateCall(callId, (c) => {
      ended = transition(c, status, now, opts.failureReason ? { failureReason: opts.failureReason } : {});
      return ended;
    });
    setRt((r) => ({
      ...r,
      activeCallId: r.activeCallId === callId ? null : r.activeCallId,
      muted: false,
      connectingCustomerId: null,
      wrapUpOpen: opts.openWrapUp === false ? r.wrapUpOpen : true,
    }));
    if (status === "completed") {
      later(6000, () =>
        updateCall(callId, (c) =>
          c.recordingStatus !== "pending"
            ? c
            : pRef.current?.simulator.recordingFails
              ? { ...c, recordingStatus: "failed", recordingFailureReason: "PBX did not produce a recording file" }
              : { ...c, recordingStatus: "ready" },
        ),
      );
    }
    void ended;
  };

  const placeCall = async (customerId: string, number: string, source = "customer_page") => {
    const reason = callBlocked();
    if (reason) return toast(reason, "error");
    patchRt({ connectingCustomerId: customerId });
    if (rtRef.current.softphone !== "ready") {
      const ok = await connect();
      if (!ok) {
        patchRt({ connectingCustomerId: null });
        return toast(pRef.current?.simulator.micBlocked ? "Microphone blocked — allow it and retry" : "Softphone could not connect", "error");
      }
    }
    const cur = pRef.current!;
    const sims = simsAvailable(cur.data);
    if (!sims.length) {
      patchRt({ connectingCustomerId: null, softphone: "error", softphoneError: "Daily call limit reached on all SIMs" });
      return;
    }
    const sim = sims.find((s) => s.assignedAgentId === cur.currentUserId) ?? sims[0];
    const ext = cur.data.extensions.find((e) => e.userId === cur.currentUserId && e.enabled)!;
    const now = new Date();
    const id = `CALL-${Math.floor(now.getTime() / 1000) % 1_000_000}`;
    const call: CallRecord = {
      id,
      direction: "outbound",
      status: "initiating",
      customerId,
      number,
      simId: sim.id,
      extension: ext.number,
      agentId: cur.currentUserId,
      answeredByUserId: null,
      isOverflow: false,
      source,
      startedAt: now.toISOString(),
      ringingAt: null,
      answeredAt: null,
      endedAt: null,
      durationSec: 0,
      failureReason: null,
      recordingStatus: "none",
      recordingFailureReason: null,
      wrapupRequired: true,
      outcomeCode: null,
      wrapupNotes: null,
      nextCallAt: null,
      relatedQuoteId: null,
      relatedOrderId: null,
      wrapupCompletedAt: null,
      wrapupByUserId: null,
      contactHistoryId: null,
      missedHandledAt: null,
      missedHandledByUserId: null,
    };
    patchData((d) => ({ ...d, calls: [call, ...d.calls] }));
    patchRt({ activeCallId: id, connectingCustomerId: null, muted: false, softphoneError: null });

    let result = cur.simulator.nextOutbound;
    if (result === "random") {
      const r = Math.random();
      result = r < 0.65 ? "answer" : r < 0.82 ? "no_answer" : r < 0.94 ? "busy" : "unreachable";
    }
    const still = () => rtRef.current.activeCallId === id;

    later(800, () => {
      if (!still()) return;
      if (result === "gateway_down") {
        endCall(id, "failed", { failureReason: "Gateway unreachable" });
        patchRt({ softphone: "error", softphoneError: "Call failed: gateway unreachable" });
        return;
      }
      updateCall(id, (c) => transition(c, "ringing", new Date()));
      if (result === "answer") later(3500, () => still() && updateCall(id, (c) => transition(c, "answered", new Date(), { answeredByUserId: cur.currentUserId })));
      if (result === "busy")
        later(1800, () => {
          if (!still()) return;
          endCall(id, "busy");
          patchRt({ softphone: "error", softphoneError: "Call failed: number busy" });
        });
      if (result === "unreachable")
        later(2500, () => {
          if (!still()) return;
          endCall(id, "failed", { failureReason: "Number unreachable / switched off" });
          patchRt({ softphone: "error", softphoneError: "Call failed: number unreachable" });
        });
      if (result === "no_answer") later(15000, () => still() && endCall(id, "no_answer", { failureReason: "No answer after 15s" }));
    });
  };

  const hangUp = () => {
    const call = activeCall;
    if (!call) return;
    if (call.status === "answered") endCall(call.id, "completed");
    else if (call.direction === "inbound") endCall(call.id, "no_answer", { failureReason: "Declined by agent" });
    else endCall(call.id, "cancelled");
  };

  const toggleMute = () => patchRt({ muted: !rtRef.current.muted });

  // ---------- inbound ----------
  const simulateInbound = (kind: "known" | "unknown" | "overflow") => {
    const cur = pRef.current;
    if (!cur) return;
    const me = cur.currentUserId;
    const d = cur.data;
    let customer: Customer | undefined;
    let agentId = me;
    let isOverflow = false;
    if (kind === "known") customer = d.customers.find((c) => c.assignedAgentId === me) ?? d.customers[0];
    if (kind === "overflow") {
      customer = d.customers.find((c) => c.assignedAgentId !== me);
      agentId = customer?.assignedAgentId ?? "u-bilal";
      isOverflow = true;
    }
    const sim = d.sims.find((s) => s.assignedAgentId === agentId && s.enabled) ?? d.sims.find((s) => s.enabled) ?? d.sims[0];
    const number = customer?.phones[0] ?? `+92 3${Math.floor(10 + Math.random() * 40)} ${Math.floor(1000000 + Math.random() * 8999999)}`;
    const now = new Date();
    const id = `CALL-${Math.floor(now.getTime() / 1000) % 1_000_000}`;
    const busy =
      rtRef.current.softphone !== "ready" ||
      !!rtRef.current.activeCallId ||
      (WRAPUP_REQUIRED && d.calls.some((c) => needsWrapUp(c) && (c.answeredByUserId ?? c.agentId) === me));
    const call: CallRecord = {
      id,
      direction: "inbound",
      status: "ringing",
      customerId: customer?.id ?? null,
      number,
      simId: sim.id,
      extension: null,
      agentId,
      answeredByUserId: null,
      isOverflow,
      source: null,
      startedAt: now.toISOString(),
      ringingAt: now.toISOString(),
      answeredAt: null,
      endedAt: null,
      durationSec: 0,
      failureReason: null,
      recordingStatus: "none",
      recordingFailureReason: null,
      wrapupRequired: true,
      outcomeCode: null,
      wrapupNotes: null,
      nextCallAt: null,
      relatedQuoteId: null,
      relatedOrderId: null,
      wrapupCompletedAt: null,
      wrapupByUserId: null,
      contactHistoryId: null,
      missedHandledAt: null,
      missedHandledByUserId: null,
    };
    patchData((dd) => ({ ...dd, calls: [call, ...dd.calls] }));

    if (busy) {
      // §6: never present a second call. It rings elsewhere and, if nobody takes it, lands in Missed calls.
      toast("Inbound call not shown to you (you're busy or offline). It will appear in Missed calls if nobody answers.");
      later(6000, () => updateCall(id, (c) => transition(c, "no_answer", new Date(), { failureReason: "Rang out" })));
      return;
    }

    patchRt({ activeCallId: id, muted: false });
    stopRing.current = startRingtone();
    if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) {
      try {
        new Notification("📞 Incoming call", { body: customer ? `${customer.name} · ${number}` : `Unknown caller · ${number}` });
      } catch {}
    }
    later(25000, () => {
      if (rtRef.current.activeCallId !== id) return;
      const c = pRef.current?.data.calls.find((x) => x.id === id);
      if (c?.status === "ringing") endCall(id, "no_answer", { failureReason: "Rang out", openWrapUp: false });
    });
  };

  const answer = () => {
    const call = activeCall;
    const cur = pRef.current;
    if (!call || !cur || call.direction !== "inbound" || call.status !== "ringing") return;
    stopRing.current();
    stopRing.current = () => {};
    // §5.2: the softphone posts an "answered" event with call ID + user ID → status In progress.
    updateCall(call.id, (c) => transition(c, "answered", new Date(), { answeredByUserId: cur.currentUserId }));
    const ext = cur.data.extensions.find((e) => e.userId === cur.currentUserId);
    updateCall(call.id, (c) => ({ ...c, extension: ext?.number ?? c.extension }));
    const alreadyThere = typeof window !== "undefined" && window.location.pathname === `/dashboard/customers/${call.customerId}`;
    if (call.customerId && !alreadyThere) {
      if (rtRef.current.unsavedChanges) patchRt({ pendingNavigation: { customerId: call.customerId } });
      else navigate.current(call.customerId);
    }
  };

  const decline = () => {
    const call = activeCall;
    if (!call || call.status !== "ringing") return;
    endCall(call.id, "no_answer", { failureReason: "Declined by agent" });
  };

  const simulateNetworkDrop = () => {
    const call = activeCall;
    if (!call) {
      patchRt({ softphone: "error", softphoneError: "Connection to phone system lost" });
      return;
    }
    endCall(call.id, "failed", { failureReason: "Network connection lost" });
    patchRt({ softphone: "error", softphoneError: "Connection lost — the call was dropped" });
  };

  // ---------- wrap-up ----------
  const saveWrapUp = (callId: string, w: WrapUpPayload) => {
    const cur = pRef.current;
    if (!cur) return;
    const now = new Date().toISOString();
    let customerId = w.customerId;
    let newCustomer: Customer | null = null;
    const call = cur.data.calls.find((c) => c.id === callId);
    if (!call) return;
    if (!customerId && w.newLead) {
      newCustomer = {
        id: `C-${1000 + cur.data.customers.length + 1}`,
        name: w.newLead.name,
        phones: [call.number],
        city: w.newLead.city,
        tags: ["New lead", "Inbound"],
        assignedAgentId: cur.currentUserId,
        isLead: true,
        createdAt: now,
      };
      customerId = newCustomer.id;
    }
    const contactId = `CH-${Date.now() % 1_000_000}`;
    const contact: ContactEntry | null = customerId
      ? {
          id: contactId,
          customerId,
          userId: cur.currentUserId,
          at: now,
          outcomeCode: w.outcomeCode,
          outcomeLabel: OUTCOME_LABEL[w.outcomeCode],
          notes: w.notes,
          durationSec: call.durationSec,
          nextCallAt: w.nextCallAt,
          pbxCallId: callId,
        }
      : null;
    patchData((d) => ({
      ...d,
      customers: newCustomer ? [...d.customers, newCustomer] : d.customers,
      contacts: contact ? [contact, ...d.contacts] : d.contacts,
      calls: d.calls.map((c) =>
        c.id !== callId
          ? c
          : {
              ...c,
              customerId: customerId ?? c.customerId,
              outcomeCode: w.outcomeCode,
              wrapupNotes: w.notes || null,
              nextCallAt: w.nextCallAt,
              relatedQuoteId: w.relatedQuoteId,
              relatedOrderId: w.relatedOrderId,
              wrapupCompletedAt: now,
              wrapupByUserId: cur.currentUserId,
              contactHistoryId: contact?.id ?? null,
              // A missed call the agent wraps up is handled.
              missedHandledAt: c.status === "no_answer" && c.direction === "inbound" ? now : c.missedHandledAt,
            },
      ),
    }));
    patchRt({ wrapUpOpen: false });
    toast(newCustomer ? `Wrap-up saved · new lead ${newCustomer.name} created` : "Wrap-up saved to call record and contact history", "success");
  };

  // ---------- misc actions ----------
  const markMissedHandled = (callId: string) => {
    const me = pRef.current?.currentUserId ?? null;
    updateCall(callId, (c) => ({ ...c, missedHandledAt: new Date().toISOString(), missedHandledByUserId: me }));
    toast("Marked as handled", "success");
  };

  const addAudit = (action: string, detail: string) => {
    const entry: AuditEntry = { id: `A-${Date.now()}`, at: new Date().toISOString(), userId: pRef.current!.currentUserId, action, detail };
    patchData((d) => ({ ...d, audit: [entry, ...d.audit] }));
  };

  const updateSim = (sim: Sim) => {
    patchData((d) => ({ ...d, sims: d.sims.some((s) => s.id === sim.id) ? d.sims.map((s) => (s.id === sim.id ? sim : s)) : [...d.sims, sim] }));
    addAudit("Updated SIM", `${sim.label} (${sim.msisdn})`);
    toast("SIM saved", "success");
  };

  const updateExtension = (ext: Extension) => {
    patchData((d) => ({
      ...d,
      extensions: d.extensions.some((e) => e.id === ext.id) ? d.extensions.map((e) => (e.id === ext.id ? ext : e)) : [...d.extensions, ext],
    }));
    addAudit("Updated extension", `Extension ${ext.number}`);
    toast("Extension saved", "success");
  };

  const clock = useNow(true, 30_000);
  const stuckCalls = useMemo(
    () => (data?.calls ?? []).filter((c) => ACTIVE_STATUSES.includes(c.status) && c.id !== rt.activeCallId && clock - Date.parse(c.startedAt) > 10 * 60_000),
    [data?.calls, rt.activeCallId, clock],
  );

  const clearStuckCalls = (reason: string) => {
    const ids = new Set(stuckCalls.map((c) => c.id));
    const now = new Date();
    patchData((d) => ({
      ...d,
      calls: d.calls.map((c) => (ids.has(c.id) ? { ...transition(c, "failed", now, { failureReason: "Cleared by admin (stuck)" }), wrapupRequired: false } : c)),
    }));
    addAudit("Cleared stuck calls", `${ids.size} call${ids.size === 1 ? "" : "s"} marked Failed — reason: ${reason}`);
    toast(`${ids.size} stuck call${ids.size === 1 ? "" : "s"} marked Failed`, "success");
  };

  const runGatewayCheck = () => {
    const ok = !pRef.current?.simulator.notConfigured && Math.random() > 0.15;
    const enabled = pRef.current?.data.sims.filter((s) => s.enabled).length ?? 0;
    const total = pRef.current?.data.sims.length ?? 0;
    patchData((d) => ({
      ...d,
      gatewayChecks: [
        { at: new Date().toISOString(), ok, message: ok ? `Gateway reachable · ${enabled} of ${total} SIMs registered` : "Gateway did not respond within 5s" },
        ...d.gatewayChecks,
      ].slice(0, 20),
    }));
  };

  // Stable identity: the softphone calls this from an effect.
  const setCollapsed = useCallback((v: boolean) => setP((cur) => (cur && cur.collapsed !== v ? { ...cur, collapsed: v } : cur)), []);

  const setSimulator = (patch: Partial<Simulator>) => setP((cur) => (cur ? { ...cur, simulator: { ...cur.simulator, ...patch } } : cur));

  const switchUser = (id: string) => {
    if (rtRef.current.activeCallId) return toast("Finish the current call before switching user", "error");
    setP((cur) => (cur ? { ...cur, currentUserId: id } : cur));
    patchRt({ softphone: "disconnected", softphoneError: null, wrapUpOpen: false, drawerCallId: null });
  };

  const resetDemo = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    stopRing.current();
    setP((cur) => ({ ...fresh(), currentUserId: cur?.currentUserId ?? "u-ayesha" }));
    patchRt({ softphone: "disconnected", softphoneError: null, activeCallId: null, wrapUpOpen: false, drawerCallId: null });
    toast("Demo data reset", "success");
  };

  return {
    ready: !!p,
    user,
    users: USERS,
    data: data ?? buildSeedEmpty(),
    scopedCalls,
    extension,
    softphone,
    softphoneError: rt.softphoneError,
    activeCall,
    muted: rt.muted,
    pendingWrapUp,
    wrapUpOpen: rt.wrapUpOpen,
    drawerCallId: rt.drawerCallId,
    connectingCustomerId: rt.connectingCustomerId,
    collapsed: p?.collapsed ?? false,
    simulator: p?.simulator ?? DEFAULT_SIM,
    inputs: rt.inputs,
    outputs: rt.outputs,
    inputId: p?.inputId ?? "default",
    outputId: p?.outputId ?? "default",
    toasts: rt.toasts,
    pendingNavigation: rt.pendingNavigation,
    stuckCalls,
    callBlocked,
    // actions
    connect,
    disconnect,
    placeCall,
    hangUp,
    answer,
    decline,
    toggleMute,
    simulateInbound,
    simulateNetworkDrop,
    saveWrapUp,
    openWrapUp: () => patchRt({ wrapUpOpen: true }),
    closeWrapUp: () => patchRt({ wrapUpOpen: false }),
    openDrawer: (id: string) => patchRt({ drawerCallId: id }),
    closeDrawer: () => patchRt({ drawerCallId: null }),
    dismissError: () => patchRt({ softphone: rtRef.current.softphone === "error" ? "ready" : rtRef.current.softphone, softphoneError: null }),
    setCollapsed,
    setDevice: (kind: "input" | "output", id: string) => setP((cur) => (cur ? { ...cur, [kind === "input" ? "inputId" : "outputId"]: id } : cur)),
    setUnsavedChanges: (v: boolean) => patchRt({ unsavedChanges: v }),
    resolveNavigation: (choice: "new_tab" | "here" | "stay") => {
      const nav = rtRef.current.pendingNavigation;
      patchRt({ pendingNavigation: null });
      if (!nav) return;
      if (choice === "new_tab") window.open(`/dashboard/customers/${nav.customerId}`, "_blank");
      if (choice === "here") {
        patchRt({ unsavedChanges: false });
        navigate.current(nav.customerId);
      }
    },
    setNavigator: (fn: (customerId: string) => void) => {
      navigate.current = fn;
    },
    markMissedHandled,
    updateSim,
    updateExtension,
    clearStuckCalls,
    runGatewayCheck,
    setSimulator,
    switchUser,
    resetDemo,
    toast,
    isTerminal,
  };
}

function buildSeedEmpty(): SeedData {
  return { customers: [], quotes: [], orders: [], calls: [], contacts: [], sims: [], extensions: [], audit: [], gatewayChecks: [] };
}

export type TelephonyStore = ReturnType<typeof useStoreValue>;

const Ctx = createContext<TelephonyStore | null>(null);

export function TelephonyProvider({ children }: { children: ReactNode }) {
  const value = useStoreValue();
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTelephony(): TelephonyStore {
  const v = useContext(Ctx);
  if (!v) throw new Error("useTelephony must be used inside <TelephonyProvider>");
  return v;
}

/** Lookups used across screens. */
export function useLookups() {
  const { data, users } = useTelephony();
  return useMemo(() => {
    const customers = new Map(data.customers.map((c) => [c.id, c]));
    const sims = new Map(data.sims.map((s) => [s.id, s]));
    const userName = (id: string | null) => (id ? (users.find((u) => u.id === id)?.name ?? id) : "—");
    const customerName = (id: string | null) => (id ? (customers.get(id)?.name ?? id) : "Unknown caller");
    return { customers, sims, userName, customerName };
  }, [data.customers, data.sims, users]);
}
