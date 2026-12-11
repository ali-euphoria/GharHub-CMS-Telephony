# Telephony backend TODO

Items the Phase 0 UI depends on or that the brief (§5) asked to log rather than implement.
Nothing here changes the FreePBX dialplan or gateway config from this repo.

## Needs a dialplan / PBX change (do not implement here)

- **Recording consent announcement** in the dialplan: "This call may be recorded for quality and training."
- **Stereo / dual-channel recording** (agent and customer on separate channels). Needed later for transcription and AI training.
- **Off-PBX backup of recordings** to cloud storage, with a retention policy.
- **Replace the single-SIM Oppo gateway** with a multi-line SIP trunk before more than one concurrent call is needed.

- **Transfers (§10.1):** enable attended and blind transfer for agent extensions (SIP REFER from the WebRTC client, or AMI `Atxfer`/`Redirect`). Make sure the call recording continues, or starts a new file, on the colleague's leg.
- **Colleague availability:** expose extension state (AMI `ExtensionState` / device state) so the transfer list can show Available / On a call / Offline.

## CRM API the UI is written against

This UI build keeps its data in the browser (`src/lib/telephony/store.tsx`). Each store action maps to one of these endpoints.
Every endpoint must apply `scopeCalls()` / `canViewCall()` / `canAccessRecordings()` from `src/lib/telephony/permissions.ts` **server-side**.

| Store action / query | Endpoint |
|---|---|
| `placeCall` | `POST /api/telephony/calls` (creates the Initiating record, picks a SIM, returns 409 with a reason if all SIMs are at limit) |
| `answer` | `POST /api/telephony/calls/:id/answered` `{ userId }` → status Answered, `answered_at`, `answered_by_user_id` (§5.2) |
| `hangUp` / `decline` / network drop | `POST /api/telephony/calls/:id/ended` `{ status, failureReason }` |
| `saveWrapUp` | `POST /api/telephony/calls/:id/wrapup` → writes outcome fields **and** creates the linked Contact History entry in one transaction; optional `newLead` creates the customer |
| `pendingWrapUp` | `GET /api/telephony/wrapup/pending` (current user) |
| `CallerCard` | `GET /api/telephony/calls/:id/caller-context` |
| call lists / My Calls | `GET /api/telephony/calls?range=&direction=&outcome=&status=&agentId=&cursor=` (paginated; `agentId` ignored for agents) |
| `CallDetailDrawer` | `GET /api/telephony/calls/:id` |
| recording player | `GET /api/telephony/calls/:id/recording` (streams the file; 403 unless `canAccessRecordings`; never return the PBX path) |
| missed calls / mark handled | `GET /api/telephony/calls/missed`, `POST /api/telephony/calls/:id/handled` |
| callbacks due | `GET /api/telephony/callbacks/due` |
| summary tiles | `GET /api/telephony/summary?range=…` |
| dial pad (`placeCall` with no customer) | `POST /api/telephony/calls` `{ number, source: "dialer" }` (server normalises the number and links a matching customer) |
| `skipWrapUp` | `POST /api/telephony/calls/:id/wrapup/skip` (only allowed when `source = "dialer"`) |
| `startTransfer` / `completeTransfer` / `cancelTransfer` | `POST /api/telephony/calls/:id/transfer` `{ targetUserId, type: "blind" \| "warm", note }`, then `…/transfer/complete` or `…/transfer/cancel` |
| transfer list | `GET /api/telephony/presence` (telephony users + extension state) |
| admin: SIMs, extensions, stuck calls, gateway checks | `PUT /api/telephony/sims/:id`, `PUT /api/telephony/extensions/:id`, `POST /api/telephony/calls/clear-stuck` `{ reason }` (audit-logged), `GET /api/telephony/gateway/checks` |

## Schema (call record, §5.1)

New nullable columns: `outcome_code`, `wrapup_notes`, `next_call_at`, `related_quote_id`, `related_order_id`,
`wrapup_completed_at`, `wrapup_by_user_id`, `answered_by_user_id`, `contact_history_id`.

Also used by the UI:

- `wrapup_required boolean default true`. Backfill `false` for calls created before the migration, so old calls never block an agent.
- `is_overflow boolean`, `missed_handled_at`, `missed_handled_by_user_id`.
- `recording_status` (`none | pending | ready | failed`) and `recording_failure_reason`.
- Transfers: `transferred_to_user_id`, `transferred_from_user_id`, `transfer_type` (`blind | warm`), `transfer_note`. Add `transferred` to the outcome codes.
- `wrapup_skipped_at` (dial-pad calls only).
- Contact History: add `pbx_call_id` (nullable). A null value is a manual entry, which the UI tags "Manual".
