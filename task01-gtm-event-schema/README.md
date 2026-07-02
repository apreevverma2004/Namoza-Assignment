# Task 01 — GTM Event Schema (OrthoNow)

## 1. Full Event Schema

| Event Name | Trigger Type | Key Parameters | Feeds Into (GA4) |
|---|---|---|---|
| `clinic_page_view` | GTM Custom Event / History Change (fires on virtual pageview for each of the 9 clinic pages) | `clinic_name`, `clinic_city`, `page_path` | GA4 standard `page_view` report filtered by `clinic_name`; custom audience "Clinic Page Visitors" |
| `call_now_click` | Click Trigger — Just Links, filtered by CSS class `.call-now-btn` | `click_location` (homepage/clinic page/landing page), `clinic_name` (if applicable), `phone_number_masked` | GA4 Engagement report; Key Event for "Call Intent"; Google Ads conversion candidate |
| `whatsapp_widget_click` | Click Trigger — Just Links, filtered by `href` containing `wa.me` | `click_location`, `page_path`, `widget_state` (open/closed) | GA4 Engagement report; "High-Intent Engagers" audience |
| `patient_guide_form_submit` | Custom Event (dataLayer push from gated PDF form, since GTM cannot reliably detect a successful AJAX form submission without a developer-fired event) | `form_name` = "patient_guide", `lead_source_page`, `gated_asset_name` | GA4 Key Event "Guide Download"; feeds remarketing audience "Guide Downloaders" |
| `patient_guide_pdf_download` | Click Trigger — Just Links, filtered by `href` ending in `.pdf`, fired only after `patient_guide_form_submit` | `file_name`, `file_extension`, `link_url` | GA4 File Download report |
| `blog_scroll_depth` | Scroll Depth Trigger (25/50/75/90%) | `scroll_threshold`, `blog_title`, `time_on_page_at_trigger` | GA4 Engagement → "Engaged Blog Readers" audience; content performance report |
| `booking_step_complete` (step 1) | Custom Event — dataLayer push fired by front-end dev on successful step 1 validation | `step_number`=1, `step_name`, `clinic_location`, `specialty` | GA4 Funnel Exploration step 1; Key Event candidate |
| `booking_step_complete` (step 2) | Custom Event — dataLayer push on step 2 validation | `step_number`=2, `step_name`, `preferred_date`, `clinic_location` | GA4 Funnel Exploration step 2 |
| `booking_confirmed` | Custom Event — dataLayer push on final confirmation (server-acknowledged booking, not just button click) | `step_number`=3, `booking_id`, `clinic_location`, `specialty` | GA4 Key Event "Booking Confirmed"; **primary Google Ads conversion import** |
| `booking_abandoned` | Custom Event — fired on `beforeunload`/tab-close or 10-min inactivity timer if a `booking_step_complete` exists but no `booking_confirmed` in the session | `last_step_completed`, `clinic_location` | GA4 funnel drop-off analysis; "Booking Abandoners" remarketing audience |

Notes on trigger types: anything described as a "Custom Event" trigger means GTM is listening for a `dataLayer.push()` that the front-end has to fire explicitly — GTM does not infer multi-step form state on its own. Click and Scroll Depth triggers are native GTM triggers and need no developer involvement beyond stable CSS selectors/hrefs.

## 2. Booking Funnel — Step-by-Step Tracking

**Important constraint:** GTM's built-in Form Submission trigger only fires on a native HTML form `submit` event for a single `<form>` tag. OrthoNow's booking flow is a 3-step JS-driven form (likely steps shown/hidden via JS, not 3 separate page loads), so GTM has **no native visibility** into "user completed step 1 and moved to step 2." That state change only exists in the browser's JS runtime. The only reliable way to track it is for the front-end developer to fire a `dataLayer.push()` at each step transition, which GTM then listens for via a **Custom Event trigger**.

This is a build dependency, not a GTM configuration task — it has to be briefed to and implemented by the front-end dev, not something I can wire up purely inside the GTM container.

### Step 1 — Location + Specialty selected
GTM Trigger: Custom Event, Event name equals `booking_step_complete`, plus a trigger condition `step_number equals 1`.

```json
{
  "event": "booking_step_complete",
  "step_number": 1,
  "step_name": "location_specialty_selected",
  "clinic_location": "{{clinic name}}",
  "specialty": "{{specialty selected}}"
}
```

### Step 2 — Contact details entered
GTM Trigger: Custom Event, Event name equals `booking_step_complete`, condition `step_number equals 2`.

```json
{
  "event": "booking_step_complete",
  "step_number": 2,
  "step_name": "contact_details_entered",
  "clinic_location": "{{clinic name}}",
  "preferred_date": "{{preferred date}}",
  "patient_name_provided": true,
  "phone_provided": true
}
```
Note: we deliberately do not push the raw name/phone value into the dataLayer (PII risk in GA4/GTM) — only booleans confirming the fields were filled.

### Step 3 — Booking confirmed
This should fire only after the backend acknowledges the booking was actually created (not just on button click), to avoid counting failed submissions as conversions.

```json
{
  "event": "booking_confirmed",
  "step_number": 3,
  "step_name": "booking_confirmed",
  "booking_id": "{{booking id from API response}}",
  "clinic_location": "{{clinic name}}",
  "specialty": "{{specialty selected}}"
}
```

### Surfacing drop-off in GA4
1. Create three GA4 Key Events: `booking_step_complete` (step 1), `booking_step_complete` (step 2, using an event-scoped custom dimension on `step_number` to split it from step 1 in reporting), and `booking_confirmed`.
2. Register `step_number` and `step_name` as event-scoped custom dimensions in GA4 Admin → Custom Definitions, otherwise they won't be queryable.
3. Build a **Funnel Exploration**: Step 1 = `booking_step_complete` where `step_number = 1` → Step 2 = `booking_step_complete` where `step_number = 2` → Step 3 = `booking_confirmed`. Set "Open funnel" off (closed funnel) so we only count users who actually proceed in order.
4. Use the funnel's built-in step-to-step drop-off percentages, and break it down by `clinic_location` to see if a specific clinic's flow underperforms.

### Front-end brief for Step 2 (example of what I'd hand the dev)
"On successful client-side validation of the name/phone/preferred-date fields, before transitioning the UI to step 3, push the JSON above to `window.dataLayer`. Do not fire it on field blur or partial input — only once the user clicks 'Next' and validation passes. Do not include raw PII values, only the field names and booleans."

## 3. Google Ads Conversion Import

**Import `booking_confirmed`, not `call_now_click` or `patient_guide_form_submit`.**

Reasoning: `booking_confirmed` is the closest event to actual revenue (a booked appointment), it's backend-verified (fires only after the API confirms the booking was created, reducing false positives from broken forms), and it's the bottom of the funnel that Google Ads' bidding algorithms (Target CPA/ROAS) need to optimise toward. `call_now_click` is tempting because phone leads convert well in healthcare, but a click on a "Call Now" button doesn't confirm a call happened or that it resulted in a booking — it's a weaker signal that would teach Smart Bidding to chase low-intent clicks. `patient_guide_form_submit` is a top-of-funnel micro-conversion (good for remarketing audiences, bad for bid optimisation since most guide downloaders never book).
