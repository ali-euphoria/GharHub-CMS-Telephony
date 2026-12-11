// Demo data. Everything is generated relative to "now" so Today / This week filters always have content.

import type {
  AuditEntry,
  CallRecord,
  ContactEntry,
  Customer,
  Extension,
  GatewayCheck,
  OutcomeCode,
  Order,
  Quote,
  Sim,
  User,
} from "./types";
import { OUTCOME_LABEL } from "./constants";

export const USERS: User[] = [
  { id: "u-ayesha", name: "Ayesha Khan", role: "sales_agent" },
  { id: "u-bilal", name: "Bilal Ahmed", role: "sales_agent" },
  { id: "u-sana", name: "Sana Malik", role: "manager" },
  { id: "u-ali", name: "Ali Raza", role: "super_admin" },
  { id: "u-hamza", name: "Hamza Tariq", role: "creator" },
  { id: "u-noor", name: "Noor Fatima", role: "sales_agent" }, // no extension → shows the "No extension" state
];

export interface SeedData {
  customers: Customer[];
  quotes: Quote[];
  orders: Order[];
  calls: CallRecord[];
  contacts: ContactEntry[];
  sims: Sim[];
  extensions: Extension[];
  audit: AuditEntry[];
  gatewayChecks: GatewayCheck[];
}

// Small deterministic PRNG so the demo looks the same on every reset.
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

export function buildSeed(now = new Date()): SeedData {
  const rand = rng(42);
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)];
  const ago = (min: number) => new Date(now.getTime() - min * 60_000).toISOString();
  const ahead = (min: number) => new Date(now.getTime() + min * 60_000).toISOString();

  const customers: Customer[] = [
    { id: "C-1001", name: "Imran Qureshi", phones: ["+92 300 1234567", "+92 42 35761234"], city: "Lahore", tags: ["Contractor", "Repeat buyer"], assignedAgentId: "u-ayesha", isLead: false, createdAt: ago(60 * 24 * 90) },
    { id: "C-1002", name: "Farah Siddiqui", phones: ["+92 321 7654321"], city: "Karachi", tags: ["Homeowner"], assignedAgentId: "u-ayesha", isLead: false, createdAt: ago(60 * 24 * 40) },
    { id: "C-1003", name: "Usman Butt", phones: ["+92 333 4455667"], city: "Islamabad", tags: ["Builder", "High value"], assignedAgentId: "u-bilal", isLead: false, createdAt: ago(60 * 24 * 120) },
    { id: "C-1004", name: "Zainab Hussain", phones: ["+92 345 9988776"], city: "Lahore", tags: ["Architect"], assignedAgentId: "u-bilal", isLead: false, createdAt: ago(60 * 24 * 15) },
    { id: "C-1005", name: "Kashif Mehmood", phones: ["+92 301 2233445", "+92 51 2345678"], city: "Rawalpindi", tags: ["Contractor"], assignedAgentId: "u-ayesha", isLead: false, createdAt: ago(60 * 24 * 200) },
    { id: "C-1006", name: "Mehwish Anwar", phones: ["+92 322 5566778"], city: "Faisalabad", tags: ["Homeowner", "Renovation"], assignedAgentId: "u-ayesha", isLead: true, createdAt: ago(60 * 24 * 3) },
    { id: "C-1007", name: "Tariq Jameel Traders", phones: ["+92 300 8877665"], city: "Multan", tags: ["Dealer", "Bulk"], assignedAgentId: "u-bilal", isLead: false, createdAt: ago(60 * 24 * 300) },
    { id: "C-1008", name: "Rabia Nadeem", phones: ["+92 311 1122334"], city: "Lahore", tags: ["Homeowner"], assignedAgentId: "u-ayesha", isLead: true, createdAt: ago(60 * 24 * 1) },
  ];

  const quotes: Quote[] = [
    { id: "Q-2201", customerId: "C-1001", title: "Grey structure – 10 marla", amount: 4_850_000, createdAt: ago(60 * 24 * 6), status: "sent" },
    { id: "Q-2202", customerId: "C-1003", title: "Cement + steel bulk", amount: 1_920_000, createdAt: ago(60 * 24 * 2), status: "sent" },
    { id: "Q-2203", customerId: "C-1002", title: "Kitchen renovation", amount: 650_000, createdAt: ago(60 * 24 * 12), status: "accepted" },
    { id: "Q-2204", customerId: "C-1006", title: "Bathroom tiles", amount: 210_000, createdAt: ago(60 * 24 * 1), status: "draft" },
    { id: "Q-2205", customerId: "C-1007", title: "Bricks – 50,000 units", amount: 975_000, createdAt: ago(60 * 24 * 20), status: "expired" },
  ];

  const orders: Order[] = [
    { id: "O-5101", customerId: "C-1001", amount: 1_240_000, createdAt: ago(60 * 24 * 18), status: "delivered" },
    { id: "O-5102", customerId: "C-1002", amount: 650_000, createdAt: ago(60 * 24 * 10), status: "dispatched" },
    { id: "O-5103", customerId: "C-1003", amount: 2_310_000, createdAt: ago(60 * 24 * 45), status: "delivered" },
    { id: "O-5104", customerId: "C-1007", amount: 880_000, createdAt: ago(60 * 24 * 7), status: "pending" },
    { id: "O-5105", customerId: "C-1005", amount: 415_000, createdAt: ago(60 * 24 * 60), status: "delivered" },
  ];

  const sims: Sim[] = [
    { id: "sim-1", label: "Sales Line 1 (Jazz)", msisdn: "+92 300 0001111", gatewayChannel: "GSM-1", assignedAgentId: "u-ayesha", concurrencyLimit: 1, dailyCallLimit: 150, dailyMinutesLimit: 300, maxCallDurationMin: 30, enabled: true },
    { id: "sim-2", label: "Sales Line 2 (Zong)", msisdn: "+92 310 0002222", gatewayChannel: "GSM-2", assignedAgentId: "u-bilal", concurrencyLimit: 1, dailyCallLimit: 150, dailyMinutesLimit: 300, maxCallDurationMin: 30, enabled: true },
    { id: "sim-3", label: "Support Line (Ufone)", msisdn: "+92 333 0003333", gatewayChannel: "GSM-3", assignedAgentId: null, concurrencyLimit: 1, dailyCallLimit: 80, dailyMinutesLimit: 200, maxCallDurationMin: 20, enabled: false },
  ];

  const extensions: Extension[] = [
    { id: "ext-1", userId: "u-ayesha", number: "1002", sipPassword: "demo-not-a-real-secret-1", enabled: true },
    { id: "ext-2", userId: "u-bilal", number: "1003", sipPassword: "demo-not-a-real-secret-2", enabled: true },
    { id: "ext-3", userId: "u-sana", number: "1004", sipPassword: "demo-not-a-real-secret-3", enabled: true },
    { id: "ext-4", userId: "u-ali", number: "1005", sipPassword: "demo-not-a-real-secret-4", enabled: true },
  ];

  const agents = ["u-ayesha", "u-bilal", "u-sana"];
  const calls: CallRecord[] = [];
  const contacts: ContactEntry[] = [];
  const connectedOutcomes: OutcomeCode[] = ["connected_info", "interested", "quote_sent", "order_placed", "callback", "not_interested", "existing_order_support", "complaint"];

  const blank = (): Omit<CallRecord, "id" | "direction" | "status" | "customerId" | "number" | "simId" | "agentId" | "startedAt"> => ({
    extension: null,
    wrapupRequired: true,
    answeredByUserId: null,
    isOverflow: false,
    source: null,
    ringingAt: null,
    answeredAt: null,
    endedAt: null,
    durationSec: 0,
    failureReason: null,
    recordingStatus: "none",
    recordingFailureReason: null,
    outcomeCode: null,
    wrapupNotes: null,
    nextCallAt: null,
    relatedQuoteId: null,
    relatedOrderId: null,
    wrapupCompletedAt: null,
    wrapupByUserId: null,
    contactHistoryId: null,
    transferredToUserId: null,
    transferredFromUserId: null,
    transferType: null,
    transferNote: null,
    wrapupSkippedAt: null,
    missedHandledAt: null,
    missedHandledByUserId: null,
  });

  const noteFor: Partial<Record<OutcomeCode, string[]>> = {
    interested: ["Wants pricing for 10 marla grey structure, will visit site Saturday.", "Asked for tile samples; budget around 2 lakh."],
    quote_sent: ["Sent revised quote on WhatsApp after call.", "Quote shared, waiting for partner approval."],
    callback: ["Busy at site, asked to call after Asr.", "Call back once the architect confirms drawings."],
    not_interested: ["Already bought from a local dealer.", "Project postponed to next year."],
    order_placed: ["Confirmed order for 200 bags cement."],
    connected_info: ["Asked about delivery areas."],
    existing_order_support: ["Delivery delayed — escalated to dispatch."],
    complaint: ["Broken tiles in last delivery; logged for replacement."],
  };

  // ~60 historical calls across the last 30 days.
  for (let i = 0; i < 60; i++) {
    const minutesAgo = i < 14 ? 20 + i * 25 : 60 * 24 * (1 + Math.floor(rand() * 29)) + Math.floor(rand() * 600);
    const cust = pick(customers);
    const inbound = rand() < 0.3;
    const agentId = inbound ? (cust.assignedAgentId === "u-bilal" ? "u-bilal" : "u-ayesha") : pick(agents);
    const r = rand();
    const status: CallRecord["status"] = r < 0.62 ? "completed" : r < 0.8 ? "no_answer" : r < 0.9 ? "busy" : r < 0.96 ? "failed" : "cancelled";
    const started = new Date(now.getTime() - minutesAgo * 60_000);
    const ringAt = new Date(started.getTime() + 2000);
    const answered = status === "completed";
    const answeredAt = answered ? new Date(ringAt.getTime() + 8000) : null;
    const talk = answered ? 30 + Math.floor(rand() * 420) : 0;
    const endedAt = new Date((answeredAt ?? ringAt).getTime() + (answered ? talk * 1000 : 20000));
    const overflow = inbound && answered && rand() < 0.2;
    const answeredBy = answered ? (overflow ? (agentId === "u-ayesha" ? "u-bilal" : "u-ayesha") : agentId) : null;
    const missedInbound = inbound && status === "no_answer";
    const call: CallRecord = {
      ...blank(),
      id: `CALL-${String(9000 - i)}`,
      direction: inbound ? "inbound" : "outbound",
      status,
      customerId: cust.id,
      number: cust.phones[0],
      simId: agentId === "u-bilal" ? "sim-2" : "sim-1",
      extension: extensions.find((e) => e.userId === (answeredBy ?? agentId))?.number ?? null,
      agentId,
      answeredByUserId: answeredBy,
      isOverflow: overflow,
      startedAt: started.toISOString(),
      ringingAt: ringAt.toISOString(),
      answeredAt: answeredAt?.toISOString() ?? null,
      endedAt: endedAt.toISOString(),
      durationSec: talk,
      failureReason: status === "failed" ? pick(["Gateway unreachable", "Number unreachable", "Network connection lost"]) : missedInbound ? "Rang out" : null,
      recordingStatus: answered ? (rand() < 0.93 ? "ready" : "failed") : "none",
      recordingFailureReason: null,
    };
    if (call.recordingStatus === "failed") call.recordingFailureReason = "Recording file missing on PBX";

    // Most calls have a wrap-up; leave a few without (older data before wrap-up was mandatory).
    if (!missedInbound && rand() < 0.9) {
      const code: OutcomeCode = answered ? pick(connectedOutcomes) : status === "busy" ? "busy" : status === "no_answer" ? "no_answer" : status === "failed" ? "switched_off" : "no_answer";
      call.outcomeCode = code;
      call.wrapupNotes = noteFor[code] ? pick(noteFor[code]!) : "";
      call.wrapupCompletedAt = new Date(endedAt.getTime() + 45_000).toISOString();
      call.wrapupByUserId = answeredBy ?? agentId;
      if (code === "callback" || code === "interested") {
        // Some callbacks are overdue, some due today, some later.
        const due = i % 3 === 0 ? ago(60 * 5) : i % 3 === 1 ? ahead(90) : ahead(60 * 24 * 3);
        call.nextCallAt = due;
      }
      if (code === "quote_sent") call.relatedQuoteId = quotes.find((q) => q.customerId === cust.id)?.id ?? null;
      if (code === "order_placed") call.relatedOrderId = orders.find((o) => o.customerId === cust.id)?.id ?? null;
      const contactId = `CH-${7000 - i}`;
      call.contactHistoryId = contactId;
      contacts.push({
        id: contactId,
        customerId: cust.id,
        userId: call.wrapupByUserId,
        at: call.wrapupCompletedAt,
        outcomeCode: code,
        outcomeLabel: OUTCOME_LABEL[code],
        notes: call.wrapupNotes ?? "",
        durationSec: talk,
        nextCallAt: call.nextCallAt,
        pbxCallId: call.id,
      });
    }
    // Older calls without a wrap-up predate the rule.
    if (!call.wrapupCompletedAt && !missedInbound) call.wrapupRequired = false;
    calls.push(call);
  }

  // A few manual "Have you called?" entries from before the softphone.
  const manual: [string, string, number, string][] = [
    ["C-1001", "u-ayesha", 60 * 24 * 35, "Called from mobile, discussed steel rates."],
    ["C-1003", "u-bilal", 60 * 24 * 50, "Met at site, follow-up call done from personal phone."],
    ["C-1002", "u-ayesha", 60 * 24 * 22, "WhatsApp call, confirmed delivery address."],
    ["C-1005", "u-ayesha", 60 * 24 * 70, "Called, no response."],
  ];
  manual.forEach(([customerId, userId, min, notes], i) =>
    contacts.push({
      id: `CH-M${i + 1}`,
      customerId,
      userId,
      at: ago(min),
      outcomeCode: null,
      outcomeLabel: i === 3 ? "Not reachable" : "Spoke to customer",
      notes,
      durationSec: null,
      nextCallAt: null,
      pbxCallId: null,
    }),
  );

  // An unhandled missed inbound call from an unknown number, today.
  calls.push({
    ...blank(),
    id: "CALL-9100",
    direction: "inbound",
    status: "no_answer",
    customerId: null,
    number: "+92 304 5550199",
    simId: "sim-1",
    agentId: "u-ayesha",
    startedAt: ago(42),
    ringingAt: ago(42),
    endedAt: ago(41),
    failureReason: "Rang out",
  });

  // Guaranteed callbacks for the demo agent: one overdue, one later today.
  const cb: [string, string, string, number, string][] = [
    ["CALL-9201", "C-1006", "+92 322 5566778", 60 * 3, "Wants a site visit for the bathroom tiles; call back to fix a time."],
    ["CALL-9202", "C-1008", "+92 311 1122334", -90, "Comparing two quotes, asked to call after Asr."],
  ];
  cb.forEach(([id, customerId, number, dueMinAgo, notes], k) => {
    const started = 60 * 26 + k * 30;
    const contactId = `CH-CB${k + 1}`;
    calls.push({
      ...blank(),
      id,
      direction: "outbound",
      status: "completed",
      customerId,
      number,
      simId: "sim-1",
      extension: "1002",
      agentId: "u-ayesha",
      answeredByUserId: "u-ayesha",
      startedAt: ago(started),
      ringingAt: ago(started),
      answeredAt: ago(started - 0.2),
      endedAt: ago(started - 3),
      durationSec: 168 + k * 41,
      recordingStatus: "ready",
      outcomeCode: "callback",
      wrapupNotes: notes,
      nextCallAt: ago(dueMinAgo),
      wrapupCompletedAt: ago(started - 4),
      wrapupByUserId: "u-ayesha",
      contactHistoryId: contactId,
    });
    contacts.push({ id: contactId, customerId, userId: "u-ayesha", at: ago(started - 4), outcomeCode: "callback", outcomeLabel: OUTCOME_LABEL.callback, notes, durationSec: 168 + k * 41, nextCallAt: ago(dueMinAgo), pbxCallId: id });
  });
  // Drop random history for these two customers so the seeded callbacks stay their latest wrap-up.
  for (let i = calls.length - 1; i >= 0; i--) if (["C-1006", "C-1008"].includes(calls[i].customerId ?? "") && !calls[i].id.startsWith("CALL-92")) calls.splice(i, 1);
  for (let i = contacts.length - 1; i >= 0; i--) if (["C-1006", "C-1008"].includes(contacts[i].customerId) && !contacts[i].id.startsWith("CH-CB")) contacts.splice(i, 1);

  // Two calls the PBX never closed (e.g. gateway reboot) — for the admin "Clear stuck calls" action.
  calls.push(
    { ...blank(), id: "CALL-8801", direction: "outbound", status: "ringing", customerId: "C-1007", number: "+92 300 8877665", simId: "sim-2", extension: "1003", agentId: "u-bilal", startedAt: ago(60 * 26), ringingAt: ago(60 * 26) },
    { ...blank(), id: "CALL-8802", direction: "inbound", status: "answered", customerId: "C-1004", number: "+92 345 9988776", simId: "sim-2", extension: "1003", agentId: "u-bilal", answeredByUserId: "u-bilal", startedAt: ago(60 * 20), ringingAt: ago(60 * 20), answeredAt: ago(60 * 20 - 1) },
  );

  calls.sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  contacts.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  const audit: AuditEntry[] = [
    { id: "A-1", at: ago(60 * 24 * 2), userId: "u-ali", action: "Cleared stuck calls", detail: "2 calls marked Failed — reason: Gateway rebooted overnight" },
  ];
  const gatewayChecks: GatewayCheck[] = [
    { at: ago(4), ok: true, message: "Gateway reachable · 2 of 3 SIMs registered" },
    { at: ago(34), ok: true, message: "Gateway reachable · 2 of 3 SIMs registered" },
    { at: ago(64), ok: false, message: "Gateway did not respond within 5s" },
  ];

  return { customers, quotes, orders, calls, contacts, sims, extensions, audit, gatewayChecks };
}
