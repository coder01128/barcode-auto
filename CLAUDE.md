# CLAUDE.md — BarcodeAuto

## Project Overview

BarcodeAuto is a client-side web app that converts spreadsheets into print-ready thermal barcode label PDFs. React/Vite stack, deployed on GitHub Pages (`coder01128/barcode-auto`). Part of the darKLoud digitAI (DLD) product portfolio.

Local path: `C:\ccode\git-repos\barcode-auto`

## Aesthetic

- Dark theme: background `#2D2D2D`, surface cards slightly lighter
- Gold accent: `#FFD700` — used for active states, highlights, buttons, progress indicators
- Font: Inter
- Privacy badge: green border, shield icon, "Your spreadsheet stays on your computer. We never see it or store it."
- All buttons must be visually obvious — gold border or gold background, with hover states. No unstyled text-only CTAs.

## Architecture

- React + Vite
- Single-page app with a step wizard (Upload → Columns → Dimensions → Layout → Generate)
- Spreadsheet parsing: SheetJS (xlsx)
- Barcode rendering: JsBarcode (Code 128, Code 39, EAN-13, EAN-8, ITF-14, UPC-A). Linear only — there is no QR support and no QR library
- PDF generation: jsPDF
- Two print modes, chosen on the Dimensions step: label roll (one label per page, blank calibration page first) and A4 sticker sheet (many labels per page, optional start position, no calibration page). Sheet maths and presets live in `src/utils/labelSheet.js`
- Client-side only: spreadsheets are read and labels are made in the browser. The one outside call is anonymous step tracking (PostHog, `src/utils/analytics.js`). Never add any other fetch/API calls to external services.

## Hard Rules

1. **No spreadsheet data leaves the browser; anonymous step tracking only.** All processing is browser-only. Never introduce backend dependencies or API calls. Tracking may send only the events and properties listed in `ALLOWED` in `src/utils/analytics.js`: never file names, column names, barcode values or cell contents, and no screen recording. The privacy promise ("Your spreadsheet stays on your computer") is a core trust feature.
2. **No git push to main.** Always work on feature branches. Branch naming: `feature/<name>` or `fix/<name>`.
3. **No package installs without asking.** Don't add new npm dependencies unless the task explicitly requires it and there's no way to achieve it with existing deps.
4. **No Vercel CLI.** This app deploys via GitHub Pages, not Vercel.
5. **Don't touch base64 strings.** If any base64-encoded assets exist in the codebase, leave them untouched.
6. **Preserve the existing wizard flow.** Steps 1–5 must continue to work exactly as before. New features are additive — prepend or append, don't restructure the core wizard unless explicitly told to.
7. **Gold buttons, always.** Every primary action button must have a gold (#FFD700) border or background with a hover state. No invisible/unstyled CTAs anywhere in the app.

## Free Tier

50 labels per browser in total, with no monthly reset. The number lives in one place: `FREE_LIMIT` in `src/utils/usageLimiter.js`. The count is kept in localStorage.

- Every label in a downloaded PDF counts, quantities included. The blank calibration page does not. A PDF that fails uses nothing.
- Labels made from the built-in sample files never count and are never blocked.
- The header shows "X of 50 free labels left".
- If a job is bigger than what is left, the app offers the first labels that fit, in spreadsheet order.
- At zero, only the PDF download is blocked (`UsageLimiter.jsx`). Every step before it still works.
- **Unlock link:** `?unlock=CODE` gives that browser unlimited labels and hides the counter. `src/utils/unlock.js` must stay the first import in `main.jsx`, so the code is out of the address before analytics starts. This repo is public: commit only the SHA-256 hash, never the code.

Don't modify this logic unless explicitly asked.

## Barcode Formats Supported

- Code 128
- Code 39
- EAN-13 (default)
- EAN-8 (print only)
- ITF-14 (print only)
- UPC-A

Print only: people must already have the number. The barcode generator never offers these, because the app must not invent them.

QR Code was listed here and in the UI but was never implemented — it silently
rendered a Code 128 linear barcode. Removed. Adding it would need a new
dependency and 2D rendering in both the PDF and preview paths.

## File Structure (key paths)

```
barcode-auto/
├── src/              # React components and app logic
├── public/           # Static assets
├── index.html        # Entry point
├── package.json      # Dependencies
├── vite.config.js    # Vite configuration
├── BarcodeAuto_PRD_v1.docx  # Original product requirements
└── CLAUDE.md         # This file
```

## Testing Checklist (run after any change)

- [ ] Splash popup appears on first visit, respects "don't show again"
- [ ] "I already have barcodes" path → existing 5-step flow works unchanged
- [ ] Barcode generator path → upload → column pick → format pick → preview → download
- [ ] Downloaded spreadsheet has correct GENERATED_BARCODE column
- [ ] Check digits are valid in every format (`npm run test:barcodes`)
- [ ] No duplicate barcodes in output
- [ ] All buttons across all steps are visually highlighted (gold border/bg + hover)
- [ ] Free tier: counter goes down by labels printed (quantities included), not by rows; failed PDFs and samples do not count
- [ ] Free tier: a job bigger than what is left offers the first labels that fit; at zero only the PDF download is blocked
- [ ] Unlock link: counter hidden and never blocked, still so after a refresh, code gone from the address bar; a wrong code does nothing
- [ ] `npm run test:layout` passes
- [ ] A4 sticker sheets: labels sit inside the stickers, the start position is respected, and roll PDFs are unchanged
- [ ] No spreadsheet data in any network request — only the allowed tracking events
- [ ] Dark/gold aesthetic is consistent, no style regressions
