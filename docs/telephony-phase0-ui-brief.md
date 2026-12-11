# GharHub CMS — Telephony Phase 0 UI Build Brief (for Claude Code)

> **Status (11 Dec 2026):** built as a UI-only app from scratch. See [§10 Build notes](#10-build-notes-ui-only-build) for what changed from this brief and why.

## 0. Read this first

You are working in the GharHub CMS/CRM codebase. A telephony proof-of-concept already exists and **works**: browser softphone (WebRTC → FreePBX/Asterisk → GSM gateway), click-to-call on the Customers detail page, inbound routing, call records, SIM + extension admin.

**Your job:** turn that POC into a production-quality calling experience for the sales team. This is mostly UI/UX work plus the small backend changes the UI needs.

**Why it matters:** Phase 0 is about humans making every sales call through the CMS so we collect clean, labelled call data. Later, that data trains and benchmarks AI sales agents. So **data completeness is a first-class requirement**, not a nice-to-have. Every call must end with a structured outcome.

### Repository & Git workflow
- You (Claude Code) are connected to the GitHub repo **https://github.com/ali-euphoria/GharHub-CMS-Telephony**. All work for this brief goes there.
- Keep this brief in the repo at `docs/telephony-phase0-ui-brief.md` and treat it as the source of truth. If a decision changes, update this file in the same PR.
- Never commit directly to `main`. Create one branch per build step in §7 (e.g. `telephony/01-call-button`, `telephony/02-wrapup-backend`), push it, and open a pull request with: what changed, screenshots of new UI states, migrations added, and how it was tested.
- Do not merge your own PRs. Ali reviews and merges.
- Never commit secrets: SIP passwords, FreePBX/AMI credentials, `.env` files or recording files. Use environment variables and keep `.env.example` up to date.

### Before writing any code
1. Explore the repo and find: the softphone widget, the Customers detail page (Call button, "Last PBX call", PBX Call History table), the dashboard-home customer view (uses a `tel:` link today), the Telephony admin page (`/dashboard/telephony`), the call record model/API, the manual "Contact / Have you called?" model, and the role/permission system.
2. Read `docs/telephony-setup.md`, `docs/telephony-webrtc-agent-bridge.md`, `docs/telephony-inbound.md` if present.
3. Reply with a short plan: files you'll touch, any schema migrations, and anything in this brief that conflicts with the code. **Wait for my approval before building.**
4. Follow existing stack, component library, styling, naming and folder conventions. Do not introduce a new UI framework.
5. Do **not** change the FreePBX dialplan or gateway config. If something needs a dialplan change, list it in a `TELEPHONY_BACKEND_TODO.md` instead.

---

## 1. Roles & permissions (as-built — keep)

| Role | Place/answer calls | Call history visible | Recordings | Telephony admin |
|---|---|---|---|---|
| Sales agent | Yes | Own calls only | No (Phase 0) | No |
| Manager | Yes | All | Listen + download | Yes |
| Admin / Super Admin | Yes | All | Listen + download | Yes |
| Creator | No — hide all telephony UI | No | No | No |

Make recording access a single permission check so we can widen it later.

---

## 2. Decisions already made (build to these)

1. **One Call button everywhere.** Replace the `tel:` link on dashboard-home with the same PBX Call component used on the Customers page. No `tel:` links for customer numbers anywhere in the CMS.
2. **Wrap-up is mandatory** after every answered or attempted call (inbound and outbound). Agent cannot place a new call until the previous wrap-up is saved. Put this behind a config flag `TELEPHONY_WRAPUP_REQUIRED=true` so we can relax it.
3. **PBX call record is the source of truth.** Saving a wrap-up also creates a linked entry in the existing Contact / "Have you called?" history (copy outcome, notes, duration, next call date, and store the PBX call ID on it). This keeps existing dashboards and KPIs working without agents double-logging. Agents should no longer need to open the manual form for calls made through the softphone.
4. **One active call per agent.** No call waiting, no second call.
5. **Not in Phase 0:** conference, DTMF keypad during a call, live team monitor, AI anything. *(Dial pad and transfer were added on 11 Dec 2026, see §10.1. Hold exists only while a "talk first" transfer is in progress.)*

---

## 3. Screens & components to build

### 3.1 `<CallButton>` (shared component)
Used on Customers detail, dashboard-home customer detail, My Calls (callback), and anywhere a customer number is shown.

- Props: customer ID, phone number (stored number only), optional context (e.g. `source="missed_call_callback"`).
- States:
  - **Ready** — green phone icon + "Call".
  - **Disabled with reason** (tooltip): "Softphone not connected", "No extension assigned — ask a manager", "You're already on a call", "Finish wrap-up first", "Daily call limit reached on all SIMs", "Microphone blocked".
  - **Calling** — spinner while call record is Initiating.
- Clicking when softphone is disconnected should try to connect/register first, then dial.

### 3.2 Softphone widget (rebuild the existing bottom-right widget)
Fixed bottom-right, **collapsible** to a small pill showing status + timer. Remembers collapsed state.

States to design and implement:

| State | Shows | Actions |
|---|---|---|
| Disconnected | Grey dot, "Offline" | Connect |
| Connecting | Spinner | — |
| Mic blocked | Red warning + how to allow mic in Chrome/Edge | Retry |
| Ready | Green dot, "Ready", own extension | Disconnect, audio device selector |
| Outbound ringing | Customer name, number, SIM label, "Ringing…" timer | Hang up |
| Inbound ringing | **Caller card** (see 3.3), ringtone, primary/overflow badge | Answer, Decline |
| On call | Customer name, number, live **call timer**, recording dot (if recording) | **Mute/unmute**, Hang up, "Open customer" |
| Wrap-up pending | "Complete wrap-up" banner | Open wrap-up |
| Error | Plain-language error ("Call failed: number busy", "Gateway unreachable") | Dismiss, Retry |

Also:
- Audio input/output device picker (headset vs laptop).
- Browser tab title flashes "📞 Incoming call" on inbound ring; request browser notification permission once.
- Keyboard shortcuts optional; don't block on them.

### 3.3 Inbound caller card
Shown inside the softphone on inbound ring (today it shows only "Incoming call").

- **Known customer:** name, number, customer ID, tags, last order (date + amount + status), last call outcome + date, company SIM label the customer dialled.
- **Unknown number:** "Unknown caller", number, SIM label. After the call, wrap-up offers **Link to existing customer** (search) or **Create new lead** (prefilled with the number).
- On **Answer**, automatically open the customer detail page in the current tab (or a new tab if the agent is mid-edit — warn about unsaved changes).

Backend needed: an endpoint the widget calls with the inbound call ID to fetch caller context.

### 3.4 Wrap-up modal (new — most important screen)
Opens automatically when any call ends (answered, no answer, busy, failed, cancelled).

Fields:
- **Outcome** (required, single select — see §4.2). Pre-select a sensible default for system outcomes (e.g. Busy → "Busy", No Answer → "No answer"), agent confirms.
- **Notes** (optional, required if outcome = Interested, Quote sent, Callback, or Not interested).
- **Next call date/time** (required if outcome = Callback or Interested).
- **Related quote/order** (optional search/link to existing quote/order).
- **Customer link** (only for unknown inbound — link or create lead).
- Read-only: direction, number, duration, SIM, recording status.

Behaviour:
- Saves to the call record (new fields — §5) **and** creates the linked Contact History entry.
- If the browser is closed/refreshed with a pending wrap-up, show it again on next load.
- "Save" button disabled until required fields are filled.

### 3.5 Customer detail — call strip + PBX call history (both Customers page and dashboard-home)
- **Call strip** at top: CallButton per stored number, last call (time, outcome, agent), next scheduled call.
- **Call history table** replaces the current basic one:
  - Columns: Date/time, Direction (icon), Agent, Number, Outcome, Status (friendly label — §4.1), Duration, Recording (icon/state).
  - Sales agents see only their own calls; managers/admins see all.
  - **Auto-refresh**: poll every 5s while any row is in an active status (Initiating/Ringing/Answered); stop polling when none are active. Also a manual refresh button.
  - Pagination or "Load more" (beyond the current last-20 limit).
  - Clicking a row opens the **Call detail drawer**.
- Clearly label this section "Call history (from phone system)" so it's not confused with older manual contact notes. Manual-only contact entries (no PBX call ID) can still show in the existing Contact History section, tagged "Manual".

### 3.6 Call detail drawer
Right-side drawer:
- Header: customer, number, direction, outcome, friendly status.
- Timeline: started → ringing → answered (by whom) → ended, with timestamps.
- Agent who answered (vs SIM-assigned agent if different).
- SIM label, extension, duration, failure reason (friendly text).
- Wrap-up notes, next call date, linked quote/order.
- **Recording player** (managers/admins only): play, scrub, download. States: None ("Not recorded"), Pending ("Processing — usually ready within a few minutes"), Ready (player), Failed ("Recording failed" + reason).
- Agents see a "Recording available to managers" note instead of a player.

Backend needed: an authenticated endpoint that streams the recording file from the PBX (or storage) with a permission check. Never expose raw PBX file paths to the browser.

### 3.7 My Calls page (new) — `/dashboard/calls`
Nav item visible to everyone with telephony access.

- **Tabs:** All calls · Missed calls · Callbacks due.
- **Filters:** date range (Today default, This week, This month, Custom), direction, outcome, status; managers also get an **Agent** filter.
- **Summary tiles** at top (for selected range): Calls made, Connected, Talk time, Missed inbound, Callbacks due today, % calls with wrap-up.
- **Missed calls tab:** inbound calls with status No Answer, newest first, with CallButton to call back and a "Mark handled" action. Show customer name if matched.
- **Callbacks due tab:** wrap-ups with a next call date ≤ today + overdue, with CallButton.
- Row click → Call detail drawer.
- Export to CSV (managers/admins).

### 3.8 Telephony admin polish — `/dashboard/telephony` (lower priority, do last)
- Replace all browser `prompt()` dialogs (SIP password, MSISDN, etc.) with proper modals/forms with validation.
- SIM form: make **all** fields editable — label, MSISDN, gateway channel/identifier, assigned agent, concurrency limit, daily call limit, daily minutes limit, max call duration, enabled.
- Extension form: user, extension number (validate **≥1002**; 1001 is reserved for the gateway — show this as helper text), SIP password (masked, "regenerate" button), enabled.
- "Clear stuck calls": confirmation modal stating how many calls will be marked Failed; require a reason text; log who did it and when.
- Gateway health: show last check time and result, not just a one-off alert.
- Deleting is out of scope; use Enable/Disable.

---

## 4. Data dictionary for the UI

### 4.1 Call status → friendly label

| System status | Label shown | Colour |
|---|---|---|
| Initiating | Connecting… | grey |
| Ringing | Ringing | blue |
| Answered | In progress | green (pulsing) |
| Completed | Completed | green |
| No Answer | No answer | amber |
| Busy | Busy | amber |
| Failed | Failed | red |
| Cancelled | Cancelled | grey |

### 4.2 Wrap-up outcomes (store as stable codes; labels can change)

| Code | Label |
|---|---|
| `connected_info` | Connected – general enquiry |
| `interested` | Interested |
| `quote_sent` | Quote sent |
| `order_placed` | Order placed |
| `callback` | Callback requested |
| `not_interested` | Not interested |
| `no_answer` | No answer |
| `busy` | Busy |
| `wrong_number` | Wrong number |
| `switched_off` | Phone off / unreachable |
| `existing_order_support` | Existing order / delivery query |
| `complaint` | Complaint |

Keep the list in one config/constant file so it can be edited without hunting through components.

### 4.3 Recording status labels
None → "Not recorded" · Pending → "Processing" · Ready → "Available" · Failed → "Failed".

---

## 5. Backend changes the UI needs (keep minimal)

1. **Call record — new fields:** `outcome_code`, `wrapup_notes`, `next_call_at`, `related_quote_id` / `related_order_id` (nullable), `wrapup_completed_at`, `wrapup_by_user_id`, `answered_by_user_id`, `contact_history_id` (link to the created manual contact entry).
2. **Fix "inbound stays Ringing":** when the agent clicks Answer, the softphone (it knows the SIP session was accepted) posts an `answered` event to the CRM with the call ID and the user ID. Set status Answered, `answered_at`, and `answered_by_user_id`. This also fixes the overflow attribution problem. Same for outbound when the customer leg connects, if not already handled.
3. **Endpoints:** inbound caller context; wrap-up save; pending wrap-up for current user; paginated call list with filters (role-scoped); call detail; recording stream (permission-checked); missed calls + mark handled; callbacks due; summary tile counts.
4. **Server-side role scoping** on every call endpoint — agents must not get other agents' calls by changing a query param.
5. Write migrations and tests for the new fields and permission rules.

### Put in `TELEPHONY_BACKEND_TODO.md` (do not implement)
- Recording consent announcement in the dialplan ("This call may be recorded for quality and training").
- Stereo/dual-channel recording (agent and customer on separate channels) — needed later for transcription/AI training.
- Off-PBX backup of recordings to cloud storage with retention policy.
- Replacing the single-SIM Oppo gateway with a multi-line SIP trunk before more than one concurrent call is needed.

---

## 6. Edge cases to handle

- Mic permission denied or no audio device.
- Softphone disconnects mid-call (network drop) → show error, call ends, wrap-up opens.
- Agent clicks Call while on a call or with pending wrap-up → blocked with reason.
- Inbound arrives while agent is on a call → do not present to that agent.
- Agent closes the tab during a call or with pending wrap-up → on reopen, show pending wrap-up.
- No enabled extension for the user → Call buttons disabled with reason; softphone shows "No extension assigned".
- All SIMs at concurrency/daily limit → clear message, no call record left stuck.
- Customer has multiple numbers → each gets its own CallButton.
- Unknown inbound number → link or create lead in wrap-up.
- Overflow answer → `answered_by_user_id` is the person who answered.
- Stub mode (FreePBX not configured) → banner "Phone system not configured" on softphone, buttons disabled.

---

## 7. Build order

1. Shared `<CallButton>` + replace `tel:` on dashboard-home.
2. Backend: new fields, answered event, wrap-up endpoint.
3. Wrap-up modal (+ Contact History link).
4. Softphone widget rebuild (states, mute, timer, collapse, device picker).
5. Inbound caller card + auto-open customer.
6. Customer call strip + history table + auto-refresh + call detail drawer + recording player.
7. My Calls page (all / missed / callbacks + tiles).
8. Telephony admin polish.

Ship each step as a separate, reviewable commit/PR.

---

## 8. Acceptance criteria (Phase 0 is done when)

- [ ] No customer phone number in the CMS uses a `tel:` link; every call goes through the softphone.
- [ ] Every ended call opens a wrap-up; an agent cannot start another call until it's saved (with flag on).
- [ ] Saving a wrap-up writes outcome fields on the call record **and** creates a linked Contact History entry.
- [ ] Inbound ring shows customer context; Answer opens the customer.
- [ ] Inbound calls move to "In progress" when answered, and record who answered.
- [ ] Call history updates on its own while a call is active.
- [ ] Managers can play and download recordings in the CMS; agents cannot; raw file paths are never sent to the browser.
- [ ] My Calls shows today's calls, missed calls with call-back, and callbacks due.
- [ ] Agents only ever see their own calls via UI **and** API.
- [ ] Mute, timer, collapse and device picker work in Chrome and Edge.
- [ ] Admin forms have no browser `prompt()` dialogs.
- [ ] Tests cover permissions, wrap-up rules and status transitions.

---

## 9. Data quality metrics (for the summary tiles and for me)

Make these easy to compute from the data, because they decide whether Phase 0 worked:
- % of calls with a completed wrap-up (target > 95%)
- % of sales contact activity that came via softphone vs manual entries (target > 90%)
- % of answered calls with a recording available (target 100%)
- Calls → quotes → orders per agent

---

## 10. Build notes (UI-only build)

Decided with Ali on 11 Dec 2026. These change the brief above:

- **No existing codebase.** The repo was empty and the POC code wasn't available, so this is a new Next.js 16 + React 19 + TypeScript + Tailwind 4 app. §0 "explore the repo" and "follow existing conventions" didn't apply.
- **UI only.** There is no FreePBX, SIP or database connection. `src/lib/telephony/store.tsx` simulates the phone system and stores demo data in the browser. The **Simulator** menu triggers inbound calls, call results, mic block, stub mode, recording failures and network drops. Every store action maps to an endpoint in `TELEPHONY_BACKEND_TODO.md`.
- **§2.2 flag** is `NEXT_PUBLIC_TELEPHONY_WRAPUP_REQUIRED` (it has to be readable in the browser). It defaults to on.
- **§5 backend** is not built. The permission, wrap-up and transition rules are pure functions (`permissions.ts`, `rules.ts`, `queries.ts`) with unit tests, so the API can reuse them server-side. Migrations are listed in `TELEPHONY_BACKEND_TODO.md`.
- **Recordings** play a generated demo clip. The production player should point at the permission-checked stream endpoint.
- **Added field `wrapup_required`** (default true; backfill false for old calls) so calls made before the rule never block an agent.
- **Missed inbound calls** that rang out without the agent touching them don't need a wrap-up. They go to Missed calls. A call the agent **declined** does need one.
- **Inbound while the agent has a pending wrap-up** (with the flag on) is not presented, like "on a call" in §6.
- **Git:** the whole UI was built in one pass, so it ships as one branch, `telephony/phase0-ui`, with one commit per build area instead of one branch per §7 step. `main` holds only the base scaffold and docs.

### Acceptance criteria status (UI build)

| Criterion | Status |
|---|---|
| No `tel:` links | Done. Every number uses `CallButton`; Creators see plain text. |
| Wrap-up opens on every ended call and blocks the next call | Done (flag on) |
| Wrap-up writes call fields + linked Contact History entry | Done in the store; needs the API |
| Inbound caller context; Answer opens customer | Done, with an unsaved-changes prompt |
| Inbound → In progress, records who answered | Done in the store; needs the API (§5.2) |
| History updates on its own while a call is active | Done (5s polling while active) |
| Recordings for managers only, no raw paths | Done in the UI; needs the stream endpoint |
| My Calls: today, missed + call back, callbacks due | Done |
| Agents only see own calls (UI **and** API) | UI done; the API must apply `scopeCalls` server-side |
| Mute, timer, collapse, device picker | Done (checked in Chromium) |
| No `prompt()` in admin | Done |
| Tests: permissions, wrap-up rules, status transitions | Done (`npm test`) |

### 10.1 Added after the first review (11 Dec 2026)

Requested by Ali after seeing the first build:

- **Customer slide-over instead of page navigation.** "Show customer" on a call, Answer on an inbound call, and "Show customer" in the call drawer all open the customer in a panel that slides over the current page. Nothing the agent was doing is lost, so the "unsaved changes" prompt is gone. "Open full page" in the panel still goes to the customer page.
- **Dial pad** in the softphone when it's Ready. It takes a name or a number. Typing a name suggests matching customers; typing a number suggests customers with a matching number, and Pakistani numbers are normalised (`0300…`, `92300…` and `+92 300…` are the same). A dialled number that belongs to a customer is linked to them automatically.
- **Wrap-up for dial-pad calls is optional.** The agent can add details or press **Skip**. A skipped call is stored with `wrapup_skipped_at` and shows "Skipped (dial pad)". Skipped calls count as *without* a wrap-up in the §9 metric. Calls from Call buttons still need a wrap-up.
- **Transfer to a colleague** while on a call. The agent can pick anyone with telephony access who is Available; people on a call, offline or without an extension are shown but can't be picked. The agent chooses:
  - **Talk first (warm):** the customer is on hold while the agent rings and briefs the colleague, then hands over or goes back to the customer.
  - **Transfer now (blind):** the call goes straight to the colleague.
  A reason is required and is shown to the colleague while their phone rings.
- **Both people wrap up their part.** The agent who transferred gets outcome "Transferred to colleague" (new code `transferred`, notes required, pre-filled with the reason). The colleague's leg is a separate call record with `transferred_from_user_id` and needs its own wrap-up with the real outcome. A transfer the colleague never answers goes to their missed calls and needs no wrap-up.
- New Simulator controls: "Transfer from colleague" (incoming) and "Transfer colleague doesn't answer".
