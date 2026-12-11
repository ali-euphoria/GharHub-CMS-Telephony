"use client";

import { Link2, PhoneIncoming, PhoneOutgoing, Search, UserPlus } from "lucide-react";
import { useMemo, useState } from "react";
import { Button, Field, inputCls, Modal } from "@/components/ui";
import { StatusBadge } from "./badges";
import { OUTCOMES, RECORDING_STATUS, WRAPUP_REQUIRED } from "@/lib/telephony/constants";
import { canSkipWrapUp, defaultOutcomeFor, nextCallRequired, notesRequired, validateWrapUp } from "@/lib/telephony/rules";
import { useLookups, useTelephony } from "@/lib/telephony/store";
import type { CallRecord, OutcomeCode } from "@/lib/telephony/types";
import { cn, formatDuration, formatPKR, fromLocalInput, toLocalInput } from "@/lib/format";

export function WrapUpModal() {
  const t = useTelephony();
  const call = t.pendingWrapUp;
  if (!t.ready || !call || !t.wrapUpOpen || t.activeCall) return null;
  // Remount per call so the form resets.
  return <WrapUpForm key={call.id} call={call} />;
}

function WrapUpForm({ call }: { call: CallRecord }) {
  const t = useTelephony();
  const { customerName, sims, customers, userName } = useLookups();
  const unknown = !call.customerId;
  // Unknown inbound callers must be identified; a dialled number that isn't a customer may stay unlinked.
  const linkRequired = unknown && call.direction === "inbound";
  const skippable = canSkipWrapUp(call);

  const [outcome, setOutcome] = useState<OutcomeCode | null>(defaultOutcomeFor(call));
  const [notes, setNotes] = useState(call.transferredToUserId ? (call.transferNote ?? "") : "");
  const [nextCallAt, setNextCallAt] = useState<string | null>(null);
  const [related, setRelated] = useState<string>("");
  const [linkMode, setLinkMode] = useState<"link" | "create">("link");
  const [linkedId, setLinkedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [leadName, setLeadName] = useState("");
  const [leadCity, setLeadCity] = useState("");
  const [touched, setTouched] = useState(false);

  const customerId = unknown ? (linkMode === "link" ? linkedId : leadName.trim() ? "__new__" : null) : call.customerId;
  const errors = validateWrapUp({ outcomeCode: outcome, notes, nextCallAt, needsCustomerLink: linkRequired, customerId });
  const valid = Object.keys(errors).length === 0;

  const effectiveCustomer = unknown ? (linkMode === "link" ? linkedId : null) : call.customerId;
  const quotes = t.data.quotes.filter((q) => q.customerId === effectiveCustomer);
  const orders = t.data.orders.filter((o) => o.customerId === effectiveCustomer);

  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return t.data.customers.filter((c) => c.name.toLowerCase().includes(q) || c.id.toLowerCase().includes(q) || c.phones.some((p) => p.replace(/\s/g, "").includes(q.replace(/\s/g, "")))).slice(0, 6);
  }, [search, t.data.customers]);

  const sim = sims.get(call.simId);
  const answered = !!call.answeredAt;

  // Suggest tomorrow 11:00 when a next call date becomes required.
  const pickOutcome = (code: OutcomeCode) => {
    setOutcome(code);
    if (nextCallRequired(code) && !nextCallAt) {
      const d = new Date();
      d.setDate(d.getDate() + 1);
      d.setHours(11, 0, 0, 0);
      setNextCallAt(d.toISOString());
    }
  };

  const save = () => {
    setTouched(true);
    if (!valid || !outcome) return;
    t.saveWrapUp(call.id, {
      outcomeCode: outcome,
      notes: notes.trim(),
      nextCallAt: nextCallRequired(outcome) || nextCallAt ? nextCallAt : null,
      relatedQuoteId: related.startsWith("Q-") ? related : null,
      relatedOrderId: related.startsWith("O-") ? related : null,
      customerId: unknown ? (linkMode === "link" ? linkedId : null) : call.customerId,
      newLead: unknown && linkMode === "create" && leadName.trim() ? { name: leadName.trim(), city: leadCity.trim() } : null,
    });
  };

  // Connected outcomes first when the call was answered; system outcomes first otherwise.
  const systemCodes: OutcomeCode[] = ["no_answer", "busy", "switched_off", "wrong_number"];
  // "Transferred" only applies to the leg the agent handed over, and then it comes first.
  const options = call.transferredToUserId ? [OUTCOMES.find((o) => o.code === "transferred")!, ...OUTCOMES.filter((o) => o.code !== "transferred")] : OUTCOMES.filter((o) => o.code !== "transferred");
  const ordered = answered ? options : [...options.filter((o) => systemCodes.includes(o.code)), ...options.filter((o) => !systemCodes.includes(o.code))];

  return (
    <Modal
      open
      wide
      onClose={t.closeWrapUp}
      title="Call wrap-up"
      description={
        skippable
          ? "Dial-pad call: add the details now, or skip if there's nothing to log."
          : call.transferredToUserId
            ? `Log your part of the call. ${userName(call.transferredToUserId)} logs the outcome of the rest.`
            : WRAPUP_REQUIRED
              ? "Required before your next call. Saved to the call record and the customer's contact history."
              : "Saved to the call record and the customer's contact history."
      }
      footer={
        <>
          {!valid && touched && <p className="mr-auto text-xs text-red-600">Fill in the highlighted fields</p>}
          <Button variant="ghost" onClick={t.closeWrapUp}>
            Later
          </Button>
          {skippable && (
            <Button variant="outline" onClick={() => t.skipWrapUp(call.id)}>
              Skip
            </Button>
          )}
          <Button onClick={save} disabled={!valid}>
            Save wrap-up
          </Button>
        </>
      }
    >
      {/* Read-only call facts */}
      <div className="mb-5 grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-slate-50 p-3 text-sm sm:grid-cols-3">
        <Fact label="Customer">{customerName(call.customerId)}</Fact>
        <Fact label="Direction">
          <span className="inline-flex items-center gap-1">
            {call.direction === "inbound" ? <PhoneIncoming className="h-3.5 w-3.5 text-blue-600" /> : <PhoneOutgoing className="h-3.5 w-3.5 text-emerald-600" />}
            {call.direction === "inbound" ? "Inbound" : "Outbound"}
          </span>
        </Fact>
        <Fact label="Number">
          <span className="tabular-nums">{call.number}</span>
        </Fact>
        <Fact label="Status">
          <StatusBadge status={call.status} />
        </Fact>
        <Fact label="Duration">
          <span className="tabular-nums">{formatDuration(call.durationSec)}</span>
        </Fact>
        <Fact label="SIM">{sim?.label ?? "—"}</Fact>
        <Fact label="Recording">{RECORDING_STATUS[call.recordingStatus]}</Fact>
        {call.failureReason && <Fact label="Reason">{call.failureReason}</Fact>}
        {call.transferredToUserId && (
          <Fact label="Transferred to">
            {userName(call.transferredToUserId)} ({call.transferType === "warm" ? "talked first" : "straight through"})
          </Fact>
        )}
        {call.transferredFromUserId && <Fact label="Transferred by">{userName(call.transferredFromUserId)}</Fact>}
      </div>

      <div className="space-y-5">
        {unknown && (
          <Field label={linkRequired ? "Who was this?" : "Who was this? (optional)"} required={linkRequired} error={touched ? errors.customer : undefined}>
            <div className="mb-2 inline-flex rounded-md border border-slate-200 p-0.5 text-sm">
              {(["link", "create"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setLinkMode(m)}
                  className={cn("flex cursor-pointer items-center gap-1.5 rounded px-3 py-1", linkMode === m ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100")}
                >
                  {m === "link" ? <Link2 className="h-3.5 w-3.5" /> : <UserPlus className="h-3.5 w-3.5" />}
                  {m === "link" ? "Link to existing customer" : "Create new lead"}
                </button>
              ))}
            </div>
            {linkMode === "link" ? (
              linkedId ? (
                <div className="flex items-center justify-between rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm">
                  <span>
                    <b>{customers.get(linkedId)?.name}</b> <span className="text-slate-500">· {linkedId}</span>
                  </span>
                  <button className="cursor-pointer text-xs font-medium text-emerald-700 hover:underline" onClick={() => setLinkedId(null)}>
                    Change
                  </button>
                </div>
              ) : (
                <div>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                    <input className={cn(inputCls, "pl-8")} placeholder="Search by name, customer ID or phone" value={search} onChange={(e) => setSearch(e.target.value)} />
                  </div>
                  {matches.length > 0 && (
                    <ul className="mt-1 divide-y divide-slate-100 rounded-md border border-slate-200">
                      {matches.map((c) => (
                        <li key={c.id}>
                          <button className="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => setLinkedId(c.id)}>
                            <span>{c.name}</span>
                            <span className="text-xs text-slate-500">
                              {c.id} · {c.phones[0]}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {search && matches.length === 0 && <p className="mt-1 text-xs text-slate-500">No match. Switch to &quot;Create new lead&quot;.</p>}
                </div>
              )
            ) : (
              <div className="grid gap-2 sm:grid-cols-3">
                <input className={inputCls} value={call.number} disabled aria-label="Phone" />
                <input className={inputCls} placeholder="Name *" value={leadName} onChange={(e) => setLeadName(e.target.value)} aria-label="Lead name" />
                <input className={inputCls} placeholder="City" value={leadCity} onChange={(e) => setLeadCity(e.target.value)} aria-label="City" />
              </div>
            )}
          </Field>
        )}

        <Field label="Outcome" required error={touched ? errors.outcome : undefined}>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3" role="radiogroup" aria-label="Outcome">
            {ordered.map((o) => (
              <button
                key={o.code}
                role="radio"
                aria-checked={outcome === o.code}
                onClick={() => pickOutcome(o.code)}
                className={cn(
                  "cursor-pointer rounded-md border px-2.5 py-2 text-left text-sm transition-colors",
                  outcome === o.code ? "border-emerald-600 bg-emerald-50 font-medium text-emerald-900 ring-1 ring-emerald-600" : "border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50",
                )}
              >
                {o.label}
              </button>
            ))}
          </div>
          {outcome && outcome === defaultOutcomeFor(call) && <p className="text-xs text-slate-500">Pre-selected from the call result — confirm or change it.</p>}
        </Field>

        <Field label="Notes" required={notesRequired(outcome)} error={touched || notes ? errors.notes : undefined} htmlFor="wrap-notes">
          <textarea
            id="wrap-notes"
            rows={3}
            className={inputCls}
            placeholder={notesRequired(outcome) ? "What did the customer say? What happens next?" : "Optional"}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Next call" required={nextCallRequired(outcome)} error={touched ? errors.nextCallAt : undefined} htmlFor="wrap-next">
            <input
              id="wrap-next"
              type="datetime-local"
              className={inputCls}
              value={toLocalInput(nextCallAt)}
              min={toLocalInput(new Date().toISOString())}
              onChange={(e) => setNextCallAt(fromLocalInput(e.target.value))}
            />
          </Field>
          <Field label="Related quote / order" htmlFor="wrap-related" hint={!effectiveCustomer ? "Available once the call is linked to a customer" : undefined}>
            <select id="wrap-related" className={inputCls} value={related} onChange={(e) => setRelated(e.target.value)} disabled={!effectiveCustomer || (!quotes.length && !orders.length)}>
              <option value="">{quotes.length || orders.length ? "None" : "No quotes or orders"}</option>
              {quotes.length > 0 && (
                <optgroup label="Quotes">
                  {quotes.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.id} · {q.title} · {formatPKR(q.amount)}
                    </option>
                  ))}
                </optgroup>
              )}
              {orders.length > 0 && (
                <optgroup label="Orders">
                  {orders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.id} · {formatPKR(o.amount)} · {o.status}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </Field>
        </div>
      </div>
    </Modal>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-slate-500">{label}</p>
      <div className="truncate font-medium text-slate-800">{children}</div>
    </div>
  );
}
