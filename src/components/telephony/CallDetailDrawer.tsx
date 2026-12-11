"use client";

import { Download, Lock, Loader2, MicOff, AlertTriangle } from "lucide-react";
import { useMemo } from "react";
import { Badge, Drawer } from "@/components/ui";
import { DirectionIcon, OutcomeLabel, StatusBadge } from "./badges";
import { CallButton } from "./CallButton";
import { canAccessRecordings, canViewCall } from "@/lib/telephony/permissions";
import { useLookups, useTelephony } from "@/lib/telephony/store";
import { makeDemoRecordingUrl } from "@/lib/telephony/demo-audio";
import type { CallRecord } from "@/lib/telephony/types";
import { formatDateTime, formatDuration, formatPKR, formatTime } from "@/lib/format";

export function CallDetailDrawer() {
  const t = useTelephony();
  const call = t.data.calls.find((c) => c.id === t.drawerCallId) ?? null;
  // Server-side, GET /api/telephony/calls/:id applies the same check.
  const allowed = call && canViewCall(call, t.user);
  return (
    <Drawer open={!!call} onClose={t.closeDrawer} title={call && allowed ? <Header call={call} /> : "Call"}>
      {call && allowed ? <Body call={call} /> : <p className="text-sm text-slate-500">You don&apos;t have access to this call.</p>}
    </Drawer>
  );
}

function Header({ call }: { call: CallRecord }) {
  const { customerName } = useLookups();
  return (
    <div>
      <div className="flex items-center gap-2">
        <DirectionIcon direction={call.direction} overflow={call.isOverflow} />
        <h2 className="truncate text-base font-semibold text-slate-900">{customerName(call.customerId)}</h2>
      </div>
      <p className="mt-0.5 text-sm tabular-nums text-slate-600">
        {call.number} · <span className="text-slate-400">{call.id}</span>
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <StatusBadge status={call.status} />
        {call.outcomeCode ? <Badge tone="violet">{<OutcomeLabel code={call.outcomeCode} />}</Badge> : call.endedAt && (call.wrapupSkippedAt ? <Badge tone="grey">Wrap-up skipped</Badge> : <Badge tone="amber">No wrap-up</Badge>)}
        {(call.transferredToUserId || call.transferredFromUserId) && <Badge tone="violet">Transfer</Badge>}
        {call.isOverflow && <Badge tone="amber">Overflow</Badge>}
      </div>
    </div>
  );
}

function Body({ call }: { call: CallRecord }) {
  const t = useTelephony();
  const { userName, sims } = useLookups();
  const sim = sims.get(call.simId);
  const quote = t.data.quotes.find((q) => q.id === call.relatedQuoteId);
  const order = t.data.orders.find((o) => o.id === call.relatedOrderId);

  const steps: { label: string; at: string | null; detail?: string; tone: string }[] = [
    {
      label: "Started",
      at: call.startedAt,
      detail: call.transferredFromUserId
        ? `transferred by ${userName(call.transferredFromUserId)}${call.transferNote ? ` — “${call.transferNote}”` : ""}`
        : call.direction === "outbound"
          ? `by ${userName(call.agentId)}${call.source === "dialer" ? " from the dial pad" : ""}`
          : `on ${sim?.label}`,
      tone: "bg-slate-400",
    },
    { label: "Ringing", at: call.ringingAt, tone: "bg-blue-500" },
    { label: "Answered", at: call.answeredAt, detail: call.answeredByUserId ? `by ${userName(call.answeredByUserId)}` : undefined, tone: "bg-emerald-500" },
    ...(call.transferredToUserId
      ? [
          {
            label: `Transferred to ${userName(call.transferredToUserId)}`,
            at: call.endedAt,
            detail: `${call.transferType === "warm" ? "Talked first (warm)" : "Sent straight through (blind)"}${call.transferNote ? ` — “${call.transferNote}”` : ""}`,
            tone: "bg-violet-500",
          },
        ]
      : []),
    { label: "Ended", at: call.endedAt, detail: call.failureReason ?? undefined, tone: call.status === "failed" ? "bg-red-500" : "bg-slate-600" },
  ];

  return (
    <div className="space-y-6 text-sm">
      <section>
        <H>Timeline</H>
        <ol className="relative ml-1.5 space-y-3 border-l border-slate-200 pl-4">
          {steps.map((s) => (
            <li key={s.label} className={s.at ? "" : "opacity-40"}>
              <span className={`absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full ${s.at ? s.tone : "bg-slate-200"}`} />
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-medium text-slate-800">{s.label}</span>
                <span className="tabular-nums text-slate-500">{s.at ? formatTime(s.at) : "—"}</span>
              </div>
              {s.detail && s.at && <p className="text-xs text-slate-500">{s.detail}</p>}
            </li>
          ))}
        </ol>
      </section>

      <section>
        <H>Details</H>
        <dl className="grid grid-cols-[8rem_1fr] gap-y-1.5">
          <Dt>Date</Dt>
          <dd>{formatDateTime(call.startedAt)}</dd>
          <Dt>Agent</Dt>
          <dd>{userName(call.agentId)}</dd>
          <Dt>Answered by</Dt>
          <dd>
            {userName(call.answeredByUserId)}
            {call.answeredByUserId && call.answeredByUserId !== call.agentId && <span className="ml-1 text-xs text-amber-700">(SIM assigned to {userName(call.agentId)})</span>}
          </dd>
          <Dt>SIM</Dt>
          <dd>{sim ? `${sim.label} · ${sim.msisdn}` : "—"}</dd>
          <Dt>Extension</Dt>
          <dd>{call.extension ?? "—"}</dd>
          <Dt>Talk time</Dt>
          <dd className="tabular-nums">{formatDuration(call.durationSec)}</dd>
          {call.failureReason && (
            <>
              <Dt>Reason</Dt>
              <dd>{call.failureReason}</dd>
            </>
          )}
        </dl>
      </section>

      <section>
        <H>Wrap-up</H>
        {call.wrapupCompletedAt ? (
          <dl className="grid grid-cols-[8rem_1fr] gap-y-1.5">
            <Dt>Outcome</Dt>
            <dd>
              <OutcomeLabel code={call.outcomeCode} />
            </dd>
            <Dt>Notes</Dt>
            <dd className="whitespace-pre-wrap">{call.wrapupNotes || <span className="text-slate-400">—</span>}</dd>
            <Dt>Next call</Dt>
            <dd>{formatDateTime(call.nextCallAt)}</dd>
            <Dt>Linked</Dt>
            <dd>{quote ? `${quote.id} · ${quote.title} · ${formatPKR(quote.amount)}` : order ? `${order.id} · ${formatPKR(order.amount)} · ${order.status}` : "—"}</dd>
            <Dt>Saved</Dt>
            <dd>
              {formatDateTime(call.wrapupCompletedAt)} by {userName(call.wrapupByUserId)}
              {call.contactHistoryId && <span className="ml-1 text-xs text-slate-400">({call.contactHistoryId})</span>}
            </dd>
          </dl>
        ) : (
          <p className="text-slate-500">
            {call.wrapupSkippedAt
              ? `Skipped by ${userName(call.wrapupByUserId)} (dial-pad call) on ${formatDateTime(call.wrapupSkippedAt)}.`
              : call.endedAt
                ? "No wrap-up recorded for this call."
                : "Call still in progress."}
          </p>
        )}
      </section>

      <section>
        <H>Recording</H>
        <RecordingPanel call={call} />
      </section>

      <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4">
        {call.customerId && (
          <>
            <CallButton customerId={call.customerId} phone={call.number} source="call_detail" />
            <button
              onClick={() => {
                t.closeDrawer();
                t.openCustomerPanel(call.customerId!);
              }}
              className="inline-flex h-8 cursor-pointer items-center rounded-md border border-slate-300 px-3 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              Show customer
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export function RecordingPanel({ call }: { call: CallRecord }) {
  const { user } = useTelephony();
  if (!call.answeredAt) return <Muted icon={<MicOff className="h-4 w-4" />}>Not recorded — the call was not answered.</Muted>;
  if (!canAccessRecordings(user.role))
    return <Muted icon={<Lock className="h-4 w-4" />}>Recording available to managers.</Muted>;
  switch (call.recordingStatus) {
    case "none":
      return <Muted icon={<MicOff className="h-4 w-4" />}>Not recorded.</Muted>;
    case "pending":
      return <Muted icon={<Loader2 className="h-4 w-4 animate-spin" />}>Processing — usually ready within a few minutes.</Muted>;
    case "failed":
      return (
        <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-red-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">Recording failed</p>
            <p className="text-xs">{call.recordingFailureReason ?? "Unknown reason"}</p>
          </div>
        </div>
      );
    case "ready":
      return <Player call={call} />;
  }
}

function Player({ call }: { call: CallRecord }) {
  // Demo: a generated clip. Production: <audio src="/api/telephony/calls/:id/recording"> — a permission-checked
  // stream; the PBX file path never reaches the browser.
  const url = useMemo(() => makeDemoRecordingUrl(call.durationSec), [call.durationSec]);
  return (
    <div className="space-y-2 rounded-md border border-slate-200 p-3">
      <audio controls preload="metadata" src={url} className="w-full" aria-label={`Recording of call ${call.id}`} />
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>Demo clip (max 30s)</span>
        <a href={url} download={`${call.id}.wav`} className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline">
          <Download className="h-3.5 w-3.5" /> Download
        </a>
      </div>
    </div>
  );
}

function Muted({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-2 rounded-md bg-slate-50 p-3 text-slate-600">
      <span className="text-slate-400">{icon}</span>
      {children}
    </p>
  );
}

const H = ({ children }: { children: React.ReactNode }) => <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{children}</h3>;
const Dt = ({ children }: { children: React.ReactNode }) => <dt className="text-slate-500">{children}</dt>;
