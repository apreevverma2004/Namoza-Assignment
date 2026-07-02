# Mock Backend — Task 03 Integration, Made Tangible

This is a small, dependency-free Node server that simulates the Task 03 architecture so you can
actually see a lead flow through HubSpot upsert → WhatsApp send → Google Ads conversion log,
instead of just reading about it.

**This is a mock/demo only** — it does not call the real HubSpot, Karix, or Google Ads APIs.
It writes to local JSON files so you can inspect exactly what would have been sent.

## Run it

```bash
cd mock-backend
node server.js
```

You should see:
```
Mock backend running at http://localhost:4000
POST leads to http://localhost:4000/api/consultation-leads
View synced contacts at mock-backend/data/hubspot_contacts.json
```

Leave this running in its own terminal tab.

## Test it end-to-end with the landing page

1. With the mock backend running on port 4000, also start the landing page in a **separate terminal tab**:
   ```bash
   cd task02-landing-page
   python3 -m http.server 8080
   ```
2. Open `http://localhost:8080` in your browser.
3. Fill in a **test name and a fake-but-valid phone number** (10 digits, starting 6–9) —
   e.g. `Test Patient`, `9876543210`. Do not use your real phone number; this is a local demo file.
4. Submit the form.
5. Open the browser console — you'll see `Lead synced to mock backend: {...}` logged, confirming the
   `fetch()` call succeeded.
6. Open `mock-backend/data/hubspot_contacts.json` — you'll see the "contact" that was upserted:
   ```json
   {
     "name": "Test Patient",
     "phone": "9876543210",
     "clinic_preference": "Not specified",
     "source": "Google Ads - Consultation Landing Page",
     "lead_status": "New Enquiry",
     "updated_at": "...",
     "created_at": "..."
   }
   ```
7. Open `mock-backend/data/leads_log.json` — this is the full audit trail per lead, showing the
   HubSpot record, the simulated WhatsApp send (with message preview), and the logged Google Ads
   conversion, all timestamped — exactly mirroring the "queue" concept described in
   `task03-integration-design/README.md`.

## Test without the browser (curl)

```bash
curl -X POST http://localhost:4000/api/consultation-leads \
  -H "Content-Type: application/json" \
  -d '{"patientName":"Test Patient","patientPhone":"9876543210"}'
```

## Submitting the same phone number twice

Submit again with the same phone number but a different name — open `hubspot_contacts.json` again
and you'll see the **same contact record gets updated, not duplicated** (matches the brief's
"create or update if the phone number already exists" requirement, using phone as the upsert key).

## What's mocked vs. what would be real in production
| Step | Here (mock) | Production |
|---|---|---|
| HubSpot upsert | Local JSON file write | `POST /crm/v3/objects/contacts` with `idProperty=phone`, authenticated server-side |
| WhatsApp send | Logged object with a message preview | Real Karix WhatsApp Business API call using an approved template |
| Google Ads conversion | Logged object with a mock hash | Real `gtag('event', 'conversion', {...})` / Enhanced Conversions call, plus the client-side dataLayer event already firing from `index.html` |
| Queue/durability | `leads_log.json` array | A real database row with a `status` column, updated as each step completes |
