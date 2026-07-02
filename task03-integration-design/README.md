# Task 03 — Integration Design: Landing Page → HubSpot → WhatsApp → Google Ads

## End-to-end architecture

I'd route the form submission through a single backend endpoint rather than chaining client-side calls to HubSpot, Karix, and Google Ads directly from the browser. A direct client-side integration (native HubSpot embed, or three separate client-side API calls) is fragile: it exposes API keys in the browser, can't guarantee order of operations, and fails silently if any one of the three downstream calls is blocked by an ad-blocker or a flaky mobile connection.

**Flow:**
1. **Landing page form submit** → JS sends a `fetch()` POST to a lightweight serverless function (e.g. a Cloudflare Worker or AWS Lambda behind API Gateway) — not directly to HubSpot. This is the single ingestion point and keeps all third-party credentials server-side.
2. **Serverless function** writes the lead to a small persistent queue/table first (even a single DynamoDB/Postgres row marked `status: received`) before calling out anywhere. This is the durability layer — if every downstream call fails, we still have the lead.
3. From there, the function calls the **HubSpot Contacts API** (`POST /crm/v3/objects/contacts`, using `idProperty=phone` upsert semantics) directly rather than via Zapier/Make. I'd pick a **direct API call over Zapier/Make** because this is a fixed, well-defined 3-action sequence with no need for non-developer editability — a direct call is faster (no middleware hop, lower latency on the WhatsApp SLA), cheaper at volume, and avoids a third dependency that can itself go down. Zapier/Make would be the right call if the marketing team needed to frequently reconfigure logic themselves; here, that flexibility isn't worth the added latency and cost.
4. On a successful HubSpot upsert, the function calls **Karix's WhatsApp Business API** to send the confirmation template message.
5. In parallel (not dependent on Karix succeeding), the function returns a success response to the browser, and the front-end fires the **Google Ads conversion** via gtag/GTM using the existing `consultation_form_submitted` dataLayer event — this should not be blocked on HubSpot or Karix completing, since conversion tracking accuracy matters more than sequencing it after CRM writes.
6. The queue row is updated to `status: hubspot_synced`, `whatsapp_sent`, etc., as each step completes, giving us an audit trail per lead.

## Biggest failure point and fallback

The single biggest failure point is the **Karix WhatsApp send**, because it depends on an external API with its own rate limits, template-approval requirements, and uptime — and it's the step with a hard SLA (2 minutes). If HubSpot is briefly down, a lead just syncs late; if WhatsApp send fails, the patient gets nothing and may assume the booking didn't go through.

**Fallback:** retry the WhatsApp send up to 3 times with exponential backoff within the 2-minute window. If it still fails, immediately trigger an SMS fallback (Karix also supports SMS) so the patient gets some confirmation regardless of channel, and flag the lead `status: whatsapp_failed` in the queue so a human (clinic front-desk) gets an internal Slack/email alert to call the patient directly within the hour.

## Monitoring the 2-minute SLA

What could break it: Karix API latency or downtime, WhatsApp template message getting rejected (e.g. outside the 24-hour session window or a non-approved template), rate limiting if multiple leads land simultaneously during a campaign spike, or the serverless function itself cold-starting/timing out.

I'd monitor this with: (1) a timestamp logged at lead-receipt and at WhatsApp-send-confirmed in the queue table, with a scheduled check (every minute) that flags any row where `received_at` is >90 seconds old and `whatsapp_sent` is still false — alerting the team before the SLA is actually breached; (2) a dashboard (even a simple one built on the queue table) showing rolling SLA compliance %; (3) Karix delivery webhooks logged back into the same row so failures are visible immediately rather than discovered only when a patient complains.
