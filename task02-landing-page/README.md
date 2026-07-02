# Task 02 — Landing Page (OrthoNow "Book a Consultation")

## Run it locally

This is a single self-contained HTML file — no build step, no dependencies, no server required.

**Option A — just open it:**
Double-click `index.html`, or drag it into a browser window. It will run directly off the filesystem (`file://`).

**Option B — serve it (recommended for testing the dataLayer + for PageSpeed):**
```bash
cd task02-landing-page
python3 -m http.server 8080
# then open http://localhost:8080 in your browser
```

## Verifying the dataLayer push (what the interviewer will ask to see live)
1. Open the page, open DevTools Console (`Cmd+Opt+J` / `Ctrl+Shift+J`).
2. Type `window.dataLayer` and hit enter — you'll see an empty array (or array with GTM's default events if a real GTM container is attached).
3. Fill in Name + a valid 10-digit phone number starting 6–9, click **Book My Free Consultation**.
4. Re-run `window.dataLayer` in console — you'll see the new entry:
```json
{
  "event": "consultation_form_submitted",
  "form_name": "book_a_consultation_landing",
  "lead_phone_provided": true,
  "campaign": "expert_opinion_knee_back_pain",
  "city": "Bengaluru"
}
```
5. The page swaps to the thank-you state with no reload (`e.preventDefault()` on submit, DOM class toggle — no navigation event fires).

## Design / conversion decisions
- **Two fields only (Name + Phone):** every additional field on a healthcare lead form measurably drops completion; clinic staff calls back to gather the rest.
- **Single CTA, repeated only once:** the hero and the form button are the only two visual weights on the page — nothing competes with the form fill.
- **Trust row above the fold:** clinic count, specialist count, and rating sit directly under the hero, before the form, addressing the "is this legitimate" hesitation healthcare visitors have before handing over a phone number.
- **16px input font-size:** prevents iOS Safari's auto-zoom-on-focus, which is a common mobile UX bug that makes forms feel broken on phones.
- **No external requests:** no Google Fonts, no image CDN, no icon library — system font stack and inline SVG only. This is the single biggest lever for hitting a 90+ PageSpeed Mobile score, since font/image requests are usually what blow the LCP and render-blocking-resources budget on a "simple" landing page.
- **Validated submit fires the dataLayer push, not a generic click handler:** an `onClick` on the button would fire even on invalid input; using the form's `submit` event with `preventDefault()` plus explicit validation ensures the conversion event reflects an actually-completed form, not a button tap.

## PageSpeed Insights Mobile score
Submit a screenshot of the [PageSpeed Insights](https://pagespeed.web.dev/) Mobile report run against the deployed/served URL (not the `file://` path — PSI requires a publicly reachable URL, so deploy this `index.html` to any static host — GitHub Pages, Netlify, Vercel — or run it through Lighthouse in Chrome DevTools locally for an equivalent score before deployment).

Local equivalent check without deploying anywhere:
```bash
# from the task02-landing-page directory, with the page served on :8080
npx lighthouse http://localhost:8080 --view --preset=mobile
```
