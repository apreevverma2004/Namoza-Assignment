/**
 * mock-backend/server.js
 *
 * Minimal mock of the Task 03 integration: receives the lead from the
 * landing page form, "upserts" it into a fake HubSpot contact store,
 * "sends" a WhatsApp confirmation via a fake Karix call, and logs a
 * Google Ads conversion event — all written to local JSON files so you
 * can open them and SEE the result, instead of just trusting console logs.
 *
 * No external dependencies (no npm install needed) — uses only Node's
 * built-in 'http' and 'fs' modules, so this runs with nothing but Node itself.
 *
 * This is a DEMO/MOCK only. In production, hubspot/karix calls below
 * would be real fetch() calls to the actual HubSpot and Karix APIs,
 * authenticated with server-side API keys (never exposed to the browser).
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 4000;
const DATA_DIR = path.join(__dirname, 'data');
const HUBSPOT_FILE = path.join(DATA_DIR, 'hubspot_contacts.json');
const LEADS_LOG_FILE = path.join(DATA_DIR, 'leads_log.json');

// --- setup: ensure data dir + files exist ---
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);
if (!fs.existsSync(HUBSPOT_FILE)) fs.writeFileSync(HUBSPOT_FILE, '[]');
if (!fs.existsSync(LEADS_LOG_FILE)) fs.writeFileSync(LEADS_LOG_FILE, '[]');

function readJSON(file) {
  return JSON.parse(fs.readFileSync(file, 'utf-8'));
}
function writeJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

function isValidPhone(value) {
  return /^[6-9]\d{9}$/.test(String(value).trim());
}

// --- Step 1: fake HubSpot upsert (by phone number) ---
function upsertHubspotContact({ name, phone, clinicPreference }) {
  const contacts = readJSON(HUBSPOT_FILE);
  const existingIndex = contacts.findIndex(c => c.phone === phone);

  const record = {
    name,
    phone,
    clinic_preference: clinicPreference || 'Not specified',
    source: 'Google Ads - Consultation Landing Page',
    lead_status: 'New Enquiry',
    updated_at: new Date().toISOString()
  };

  if (existingIndex >= 0) {
    contacts[existingIndex] = { ...contacts[existingIndex], ...record };
  } else {
    record.created_at = record.updated_at;
    contacts.push(record);
  }

  writeJSON(HUBSPOT_FILE, contacts);
  return record;
}

// --- Step 2: fake Karix WhatsApp send ---
function sendWhatsAppConfirmation({ name, phone }) {
  // In production this is a real call to Karix's WhatsApp Business API
  // with an approved message template. Here we just simulate success.
  return {
    status: 'sent',
    channel: 'whatsapp',
    to: phone,
    template_used: 'consultation_confirmation_v1',
    message_preview: `Hi ${name}, thanks for booking with OrthoNow! Our care team will call you shortly to confirm your slot.`,
    sent_at: new Date().toISOString()
  };
}

// --- Step 3: fake Google Ads conversion fire (server-side log only; client also fires gtag) ---
function logGoogleAdsConversion({ phone }) {
  return {
    conversion_action: 'consultation_form_submitted',
    lead_phone_hash: 'sha256:' + Buffer.from(phone).toString('base64').slice(0, 12), // mock hash, not real PII storage
    fired_at: new Date().toISOString()
  };
}

const server = http.createServer((req, res) => {
  // basic CORS so the landing page (served on :8080) can call this (on :4000)
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  if (req.method === 'POST' && req.url === '/api/consultation-leads') {
    let body = '';
    req.on('data', chunk => (body += chunk));
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        const { patientName, patientPhone, clinicPreference } = payload;

        if (!patientName || !isValidPhone(patientPhone)) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: 'Invalid name or phone number' }));
        }

        // Run the 3-step integration in sequence (see Task 03 design)
        const hubspotRecord = upsertHubspotContact({
          name: patientName,
          phone: patientPhone,
          clinicPreference
        });
        const whatsappResult = sendWhatsAppConfirmation({
          name: patientName,
          phone: patientPhone
        });
        const adsConversion = logGoogleAdsConversion({ phone: patientPhone });

        // Append to the leads audit log (mirrors the "queue" described in Task 03)
        const leadsLog = readJSON(LEADS_LOG_FILE);
        leadsLog.push({
          received_at: new Date().toISOString(),
          patientName,
          patientPhone,
          hubspot: hubspotRecord,
          whatsapp: whatsappResult,
          google_ads: adsConversion
        });
        writeJSON(LEADS_LOG_FILE, leadsLog);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          ok: true,
          hubspotRecord,
          whatsappResult,
          adsConversion
        }, null, 2));

        console.log(`[lead received] ${patientName} (${patientPhone}) -> HubSpot synced, WhatsApp sent, Ads conversion logged.`);
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Server error', details: err.message }));
      }
    });
    return;
  }

  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not found' }));
});

server.listen(PORT, () => {
  console.log(`Mock backend running at http://localhost:${PORT}`);
  console.log(`POST leads to http://localhost:${PORT}/api/consultation-leads`);
  console.log(`View synced contacts at mock-backend/data/hubspot_contacts.json`);
});
