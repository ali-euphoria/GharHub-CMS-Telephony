"use client";

import { Activity, Eye, EyeOff, Pencil, Plus, RefreshCw, ShieldAlert, Wand2 } from "lucide-react";
import { useState } from "react";
import { Badge, Button, Card, Empty, Field, inputCls, Modal } from "@/components/ui";
import { PageHeader } from "@/components/shell/PageHeader";
import { MIN_AGENT_EXTENSION } from "@/lib/telephony/constants";
import { canAdminTelephony, canUseTelephony } from "@/lib/telephony/permissions";
import { useLookups, useTelephony } from "@/lib/telephony/store";
import type { Extension, Sim } from "@/lib/telephony/types";
import { cn, formatDateTime } from "@/lib/format";

export function TelephonyAdminView() {
  const t = useTelephony();
  const { userName } = useLookups();
  const [editSim, setEditSim] = useState<Sim | null>(null);
  const [editExt, setEditExt] = useState<Extension | null>(null);
  const [clearing, setClearing] = useState(false);

  if (!canAdminTelephony(t.user.role)) return <Empty icon={<ShieldAlert className="h-8 w-8" />} title="Only managers and admins can open telephony settings." />;

  const lastCheck = t.data.gatewayChecks[0];
  const usersWithoutExt = t.users.filter((u) => canUseTelephony(u.role) && !t.data.extensions.some((e) => e.userId === u.id));

  return (
    <>
      <PageHeader title="Telephony" subtitle="SIMs, extensions and phone-system health" />

      <div className="mb-5 grid gap-5 lg:grid-cols-2">
        <Card
          title={
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Activity className="h-4 w-4 text-slate-500" /> Gateway health
            </h2>
          }
          action={
            <Button variant="outline" size="sm" onClick={t.runGatewayCheck}>
              <RefreshCw className="h-3.5 w-3.5" /> Check now
            </Button>
          }
        >
          <div className="p-4">
            {lastCheck ? (
              <div className={cn("rounded-md border p-3", lastCheck.ok ? "border-emerald-200 bg-emerald-50" : "border-red-200 bg-red-50")}>
                <p className={cn("font-medium", lastCheck.ok ? "text-emerald-900" : "text-red-800")}>{lastCheck.ok ? "Healthy" : "Problem"}</p>
                <p className="text-sm text-slate-700">{lastCheck.message}</p>
                <p className="mt-1 text-xs text-slate-500">Last checked {formatDateTime(lastCheck.at)}</p>
              </div>
            ) : (
              <p className="text-sm text-slate-500">Never checked.</p>
            )}
            <ul className="mt-3 space-y-1 text-xs text-slate-500">
              {t.data.gatewayChecks.slice(1, 6).map((g) => (
                <li key={g.at} className="flex items-center gap-2">
                  <span className={cn("h-1.5 w-1.5 rounded-full", g.ok ? "bg-emerald-500" : "bg-red-500")} />
                  {formatDateTime(g.at)} — {g.message}
                </li>
              ))}
            </ul>
          </div>
        </Card>

        <Card title="Stuck calls" action={<Badge tone={t.stuckCalls.length ? "amber" : "green"}>{t.stuckCalls.length} stuck</Badge>}>
          <div className="space-y-3 p-4 text-sm">
            <p className="text-slate-600">Calls still showing Connecting, Ringing or In progress after 10 minutes. Clearing marks them Failed.</p>
            <Button variant="outline" size="sm" disabled={!t.stuckCalls.length} onClick={() => setClearing(true)}>
              Clear stuck calls…
            </Button>
            <div className="border-t border-slate-100 pt-3">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Recent admin actions</p>
              <ul className="space-y-1 text-xs text-slate-600">
                {t.data.audit.slice(0, 5).map((a) => (
                  <li key={a.id}>
                    <span className="text-slate-400">{formatDateTime(a.at)}</span> · {userName(a.userId)} · {a.action}: {a.detail}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Card>
      </div>

      <Card
        className="mb-5"
        title="SIMs"
        action={
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              setEditSim({ id: `sim-${Date.now()}`, label: "", msisdn: "", gatewayChannel: "", assignedAgentId: null, concurrencyLimit: 1, dailyCallLimit: 150, dailyMinutesLimit: 300, maxCallDurationMin: 30, enabled: true })
            }
          >
            <Plus className="h-3.5 w-3.5" /> Add SIM
          </Button>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                <th className="px-4 py-2.5">Label</th>
                <th className="px-3 py-2.5">MSISDN</th>
                <th className="px-3 py-2.5">Channel</th>
                <th className="px-3 py-2.5">Agent</th>
                <th className="px-3 py-2.5">Limits</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {t.data.sims.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{s.label}</td>
                  <td className="px-3 py-3 tabular-nums text-slate-600">{s.msisdn}</td>
                  <td className="px-3 py-3 text-slate-600">{s.gatewayChannel}</td>
                  <td className="px-3 py-3 text-slate-600">{userName(s.assignedAgentId)}</td>
                  <td className="px-3 py-3 text-xs text-slate-500">
                    {s.concurrencyLimit} concurrent · {s.dailyCallLimit} calls/day · {s.dailyMinutesLimit} min/day · max {s.maxCallDurationMin} min
                  </td>
                  <td className="px-3 py-3">{s.enabled ? <Badge tone="green">Enabled</Badge> : <Badge>Disabled</Badge>}</td>
                  <td className="px-4 py-3 text-right">
                    <Button size="sm" variant="ghost" onClick={() => setEditSim(s)}>
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card
        title="Extensions"
        action={
          <Button
            size="sm"
            variant="outline"
            disabled={!usersWithoutExt.length}
            onClick={() => setEditExt({ id: `ext-${Date.now()}`, userId: usersWithoutExt[0]?.id ?? "", number: "", sipPassword: genPassword(), enabled: true })}
          >
            <Plus className="h-3.5 w-3.5" /> Add extension
          </Button>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
                <th className="px-4 py-2.5">User</th>
                <th className="px-3 py-2.5">Extension</th>
                <th className="px-3 py-2.5">SIP password</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {t.data.extensions.map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{userName(e.userId)}</td>
                  <td className="px-3 py-3 tabular-nums">{e.number}</td>
                  <td className="px-3 py-3 font-mono text-slate-400">••••••••</td>
                  <td className="px-3 py-3">{e.enabled ? <Badge tone="green">Enabled</Badge> : <Badge>Disabled</Badge>}</td>
                  <td className="px-4 py-3 text-right">
                    <Button size="sm" variant="ghost" onClick={() => setEditExt(e)}>
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {usersWithoutExt.length > 0 && (
          <p className="border-t border-slate-100 px-4 py-2.5 text-xs text-amber-700">Without an extension: {usersWithoutExt.map((u) => u.name).join(", ")} — they can&apos;t make calls.</p>
        )}
      </Card>

      {editSim && <SimForm key={editSim.id} sim={editSim} onClose={() => setEditSim(null)} />}
      {editExt && <ExtensionForm key={editExt.id} ext={editExt} onClose={() => setEditExt(null)} />}
      {clearing && <ClearStuckModal onClose={() => setClearing(false)} />}
    </>
  );
}

function genPassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = new Uint32Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

const MSISDN_RE = /^\+92\s?\d{2,3}\s?\d{7}$/;

function SimForm({ sim, onClose }: { sim: Sim; onClose: () => void }) {
  const t = useTelephony();
  const [s, setS] = useState(sim);
  const set = <K extends keyof Sim>(k: K, v: Sim[K]) => setS((x) => ({ ...x, [k]: v }));
  const errors: Partial<Record<keyof Sim, string>> = {};
  if (!s.label.trim()) errors.label = "Required";
  if (!MSISDN_RE.test(s.msisdn.trim())) errors.msisdn = "Use +92 format, e.g. +92 300 1234567";
  if (!s.gatewayChannel.trim()) errors.gatewayChannel = "Required";
  (["concurrencyLimit", "dailyCallLimit", "dailyMinutesLimit", "maxCallDurationMin"] as const).forEach((k) => {
    if (!Number.isInteger(s[k]) || s[k] < 1) errors[k] = "Must be a whole number ≥ 1";
  });
  const valid = Object.keys(errors).length === 0;
  const num = (k: "concurrencyLimit" | "dailyCallLimit" | "dailyMinutesLimit" | "maxCallDurationMin", label: string) => (
    <Field label={label} required error={errors[k]} htmlFor={`sim-${k}`}>
      <input id={`sim-${k}`} type="number" min={1} className={inputCls} value={Number.isNaN(s[k]) ? "" : s[k]} onChange={(e) => set(k, e.target.valueAsNumber)} />
    </Field>
  );
  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={sim.label ? `Edit ${sim.label}` : "Add SIM"}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!valid}
            onClick={() => {
              t.updateSim({ ...s, label: s.label.trim(), msisdn: s.msisdn.trim() });
              onClose();
            }}
          >
            Save SIM
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Label" required error={errors.label} htmlFor="sim-label">
          <input id="sim-label" className={inputCls} value={s.label} onChange={(e) => set("label", e.target.value)} placeholder="Sales Line 1 (Jazz)" />
        </Field>
        <Field label="MSISDN" required error={errors.msisdn} htmlFor="sim-msisdn">
          <input id="sim-msisdn" className={inputCls} value={s.msisdn} onChange={(e) => set("msisdn", e.target.value)} placeholder="+92 300 1234567" />
        </Field>
        <Field label="Gateway channel / identifier" required error={errors.gatewayChannel} htmlFor="sim-ch">
          <input id="sim-ch" className={inputCls} value={s.gatewayChannel} onChange={(e) => set("gatewayChannel", e.target.value)} placeholder="GSM-1" />
        </Field>
        <Field label="Assigned agent" htmlFor="sim-agent" hint="Inbound calls to this SIM ring this agent first.">
          <select id="sim-agent" className={inputCls} value={s.assignedAgentId ?? ""} onChange={(e) => set("assignedAgentId", e.target.value || null)}>
            <option value="">Unassigned (overflow to anyone)</option>
            {t.users
              .filter((u) => canUseTelephony(u.role))
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
          </select>
        </Field>
        {num("concurrencyLimit", "Concurrency limit")}
        {num("dailyCallLimit", "Daily call limit")}
        {num("dailyMinutesLimit", "Daily minutes limit")}
        {num("maxCallDurationMin", "Max call duration (min)")}
        <label className="flex cursor-pointer items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" className="h-4 w-4 accent-emerald-600" checked={s.enabled} onChange={(e) => set("enabled", e.target.checked)} />
          Enabled — disabled SIMs are never used for calls
        </label>
      </div>
    </Modal>
  );
}

function ExtensionForm({ ext, onClose }: { ext: Extension; onClose: () => void }) {
  const t = useTelephony();
  const [e, setE] = useState(ext);
  const [show, setShow] = useState(false);
  const isNew = !t.data.extensions.some((x) => x.id === ext.id);
  const n = Number(e.number);
  const taken = t.data.extensions.some((x) => x.id !== e.id && x.number === e.number);
  const userTaken = t.data.extensions.some((x) => x.id !== e.id && x.userId === e.userId);
  const errors: { number?: string; user?: string; pw?: string } = {};
  if (!/^\d{4}$/.test(e.number)) errors.number = "Enter a 4-digit extension";
  else if (n < MIN_AGENT_EXTENSION) errors.number = `Must be ${MIN_AGENT_EXTENSION} or higher — 1001 is reserved for the gateway`;
  else if (taken) errors.number = "Already in use";
  if (!e.userId) errors.user = "Choose a user";
  else if (userTaken) errors.user = "This user already has an extension";
  if (e.sipPassword.length < 12) errors.pw = "At least 12 characters";
  const valid = Object.keys(errors).length === 0;

  return (
    <Modal
      open
      onClose={onClose}
      title={isNew ? "Add extension" : `Edit extension ${ext.number}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!valid}
            onClick={() => {
              t.updateExtension(e);
              onClose();
            }}
          >
            Save extension
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="User" required error={errors.user} htmlFor="ext-user">
          <select id="ext-user" className={inputCls} value={e.userId} onChange={(ev) => setE({ ...e, userId: ev.target.value })}>
            <option value="">Choose…</option>
            {t.users
              .filter((u) => canUseTelephony(u.role))
              .map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Extension number" required error={errors.number} hint={`${MIN_AGENT_EXTENSION} or higher. 1001 is reserved for the GSM gateway.`} htmlFor="ext-num">
          <input id="ext-num" inputMode="numeric" className={inputCls} value={e.number} onChange={(ev) => setE({ ...e, number: ev.target.value.replace(/\D/g, "").slice(0, 4) })} placeholder="1006" />
        </Field>
        <Field label="SIP password" required error={errors.pw} hint="Stored on the PBX. Regenerating logs the agent's softphone out." htmlFor="ext-pw">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <input id="ext-pw" type={show ? "text" : "password"} className={cn(inputCls, "pr-9 font-mono")} value={e.sipPassword} onChange={(ev) => setE({ ...e, sipPassword: ev.target.value })} autoComplete="new-password" />
              <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-2 top-2 cursor-pointer text-slate-400 hover:text-slate-700" aria-label={show ? "Hide password" : "Show password"}>
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <Button variant="outline" onClick={() => setE({ ...e, sipPassword: genPassword() })}>
              <Wand2 className="h-4 w-4" /> Regenerate
            </Button>
          </div>
        </Field>
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-emerald-600" checked={e.enabled} onChange={(ev) => setE({ ...e, enabled: ev.target.checked })} />
          Enabled
        </label>
      </div>
    </Modal>
  );
}

function ClearStuckModal({ onClose }: { onClose: () => void }) {
  const t = useTelephony();
  const [reason, setReason] = useState("");
  const count = t.stuckCalls.length;
  return (
    <Modal
      open
      onClose={onClose}
      title={`Mark ${count} stuck call${count === 1 ? "" : "s"} as Failed?`}
      description="This can't be undone. Your name, the time and the reason are logged."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="danger"
            disabled={reason.trim().length < 5}
            onClick={() => {
              t.clearStuckCalls(reason.trim());
              onClose();
            }}
          >
            Mark {count} as Failed
          </Button>
        </>
      }
    >
      <ul className="mb-4 max-h-40 space-y-1 overflow-y-auto text-sm text-slate-600">
        {t.stuckCalls.map((c) => (
          <li key={c.id}>
            {c.id} · {c.number} · started {formatDateTime(c.startedAt)}
          </li>
        ))}
      </ul>
      <Field label="Reason" required hint="At least 5 characters" htmlFor="stuck-reason">
        <textarea id="stuck-reason" rows={2} className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Gateway rebooted, calls never closed" />
      </Field>
    </Modal>
  );
}
