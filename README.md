# GharHub CMS — Telephony Phase 0 UI

The sales-team calling experience from [`docs/telephony-phase0-ui-brief.md`](docs/telephony-phase0-ui-brief.md):
softphone, one Call button everywhere, mandatory wrap-up, customer call history, call detail with recordings,
My Calls and Telephony admin.

**This is a UI-only build.** There is no FreePBX connection and no backend. A browser-side store
(`src/lib/telephony/store.tsx`) simulates the phone system and keeps demo data in `localStorage`.
[`TELEPHONY_BACKEND_TODO.md`](TELEPHONY_BACKEND_TODO.md) lists the API endpoints each action maps to.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000.

```bash
npm test          # permissions, wrap-up rules, status transitions, My Calls queries
npm run lint
npm run build
```

## Trying it out

- **Signed in as** (top right) switches between demo users: two sales agents, a manager, a super admin,
  a creator (no telephony UI) and an agent with no extension.
- **Simulator** (top right) stands in for phone-system events: an incoming call (known customer, unknown number,
  overflow or a transfer from a colleague), a colleague not answering a transfer, the result of the next outbound call (answer, no answer, busy, unreachable, gateway down),
  a blocked microphone, "phone system not configured", failed recordings, a network drop, and resetting the demo data.
- Pressing **Call** while offline connects the softphone first, then dials.
- Once connected, the softphone shows a **dial pad**: type a number or a customer's name. Dial-pad calls can skip their wrap-up.
- On a call, **Transfer** sends it to a colleague ("Talk first" or "Transfer now"). **Show customer** opens the customer in a slide-over panel without leaving the page.
- Reloading or closing the tab mid-call ends the call; the wrap-up opens again on the next load.

## Where things are

| Brief section | Code |
|---|---|
| §4 labels, outcomes, wrap-up flag | `src/lib/telephony/constants.ts` |
| §1 roles (one recording check: `canAccessRecordings`) | `src/lib/telephony/permissions.ts` |
| Wrap-up rules, call gating, status transitions | `src/lib/telephony/rules.ts` |
| My Calls filters, tiles, missed, callbacks, §9 metrics | `src/lib/telephony/queries.ts` |
| §3.1 CallButton | `src/components/telephony/CallButton.tsx` |
| §3.2 Softphone, §3.3 caller card | `src/components/telephony/Softphone.tsx`, `CallerCard.tsx` |
| §3.4 Wrap-up modal | `src/components/telephony/WrapUpModal.tsx` |
| §3.5 Call strip, history, contact history | `src/components/telephony/CustomerCallPanel.tsx`, `CallHistoryTable.tsx` |
| §3.6 Call detail drawer + recording player | `src/components/telephony/CallDetailDrawer.tsx` |
| §3.7 My Calls | `src/views/MyCallsView.tsx` (`/dashboard/calls`) |
| §3.8 Telephony admin | `src/views/TelephonyAdminView.tsx` (`/dashboard/telephony`) |

Stack: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, lucide-react icons, Vitest.
