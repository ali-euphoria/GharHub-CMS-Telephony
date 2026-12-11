import { PhoneIncoming, PhoneOutgoing, Mic, MicOff, Loader2, AlertTriangle } from "lucide-react";
import { Badge, Tooltip } from "@/components/ui";
import { CALL_STATUS, OUTCOME_LABEL, RECORDING_STATUS } from "@/lib/telephony/constants";
import type { CallDirection, CallStatus, OutcomeCode, RecordingStatus } from "@/lib/telephony/types";

export function StatusBadge({ status }: { status: CallStatus }) {
  const s = CALL_STATUS[status];
  return (
    <Badge tone={s.tone} dot pulse={s.pulse}>
      {s.label}
    </Badge>
  );
}

export function OutcomeLabel({ code, skipped }: { code: OutcomeCode | null; skipped?: boolean }) {
  if (!code && skipped) return <span className="text-xs italic text-slate-500">Skipped (dial pad)</span>;
  if (!code) return <span className="text-xs italic text-amber-700">No wrap-up</span>;
  return <span className="text-sm text-slate-800">{OUTCOME_LABEL[code]}</span>;
}

export function DirectionIcon({ direction, overflow }: { direction: CallDirection; overflow?: boolean }) {
  const label = direction === "inbound" ? (overflow ? "Inbound (overflow)" : "Inbound") : "Outbound";
  return (
    <Tooltip text={label}>
      <span aria-label={label} className={direction === "inbound" ? "text-blue-600" : "text-emerald-600"}>
        {direction === "inbound" ? <PhoneIncoming className="h-4 w-4" /> : <PhoneOutgoing className="h-4 w-4" />}
      </span>
    </Tooltip>
  );
}

export function RecordingIcon({ status }: { status: RecordingStatus }) {
  const label = RECORDING_STATUS[status];
  const icon =
    status === "ready" ? (
      <Mic className="h-4 w-4 text-emerald-600" />
    ) : status === "pending" ? (
      <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
    ) : status === "failed" ? (
      <AlertTriangle className="h-4 w-4 text-red-500" />
    ) : (
      <MicOff className="h-4 w-4 text-slate-300" />
    );
  return (
    <Tooltip text={`Recording: ${label}`}>
      <span aria-label={`Recording: ${label}`}>{icon}</span>
    </Tooltip>
  );
}
