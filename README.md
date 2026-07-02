# OrthoNow — Namoza Account Take-Home

This repo contains all three deliverables for the OrthoNow engagement.

```
orthonow-project/
├── task01-gtm-event-schema/
│   └── README.md            # full GTM event schema, booking funnel dataLayer spec, GA4 funnel + Ads conversion choice
├── task02-landing-page/
│   ├── index.html            # single-file, vanilla HTML/CSS/JS landing page
│   └── README.md             # how to run it, how to verify the dataLayer push, design rationale
└── task03-integration-design/
    └── README.md             # written integration architecture: Landing Page -> HubSpot -> WhatsApp (Karix) -> Google Ads
```

## Quickest way to look at everything

```bash
# 1. Unzip (if you received this as orthonow-project.zip)
unzip orthonow-project.zip
cd orthonow-project

# 2. Read the schema and the integration design
cat task01-gtm-event-schema/README.md
cat task03-integration-design/README.md

# 3. Run the landing page
cd task02-landing-page
python3 -m http.server 8080
# open http://localhost:8080 in a browser

# 4. (optional) run a local Lighthouse mobile audit on the served page
npx lighthouse http://localhost:8080 --view --preset=mobile
```

No other dependencies, build tools, or package installs are required — Task 02 is intentionally framework-free per the brief.
