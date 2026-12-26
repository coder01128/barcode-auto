# CLAUDE.md — BarcodeAuto

## Project Overview

BarcodeAuto is a client-side web app that converts spreadsheets into print-ready thermal barcode label PDFs. React/Vite stack, deployed on Vercel from pushes to `main` (`coder01128/barcode-auto`). Part of the darKLoud digitAI (DLD) product portfolio.

Local path: `C:\ccode\git-repos\barcode-auto`

## Aesthetic

- Dark theme by default (near-black background, slightly lighter surface cards), with a light mode behind the header toggle. All colours are tokens in `src/index.css` (`bg`, `surface`, `surface-2`, `line`, `ink`, `ink-2`, `ink-3`, `accent`, ...): use the token classes, never hard-coded hex values in components.
- ONE accent colour: yellow `#FFD700`. No orange, no second accent. Used for primary buttons, active states, the stepper and highlights.
- Fonts: Inter for UI text, JetBrains Mono for SKUs and barcode digits.
- Privacy pill in the header: green shield, "Files never leave your device".
- All buttons must be visually obvious — filled yellow (primary) or a thin yellow border (secondary), with hover states. No unstyled text-only CTAs.

## Design Rules

- Text contrast at least 4.5:1, minimum font size 13px (that includes stepper labels and helper text). No grey-on-grey on dark backgrounds.
- Every clickable thing gets `cursor: pointer` and a visible hover state. Primary = filled yellow. Secondary = thin yellow border. The selected option in a segmented control also gets a thin yellow ring.
- The barcode type is a visible choice before labels are designed: the type picker sits on the Barcodes step (made barcodes) and at the top of the Fields step (barcodes from the file), with "Remember this type for next time". Never hide it behind a button.
- Dropdowns sorted alphabetically.
- No bottom sheets. Use centred modals (`Modal` in `src/components/ui.jsx`), mobile included.
- Responsive down to 390px with no horizontal scroll. Mobile stepper = "Step 3 of 6" plus a progress bar.
- Back / Continue live in the bar pinned to the bottom of every step (`ActionBar`). Defaults are always set, so Continue is never disabled when you land on a step.
- Label previews render through the same layout engine as the PDF (`layoutLabel` → `LabelSvg` / `pdfGenerator`). Never build a separate preview renderer.
- Prices show as ZAR ("R149.99", `formatPrice` in `src/utils/fieldRoles.js`).

## Architecture

- React + Vite
- Single-page app with a 6-step flow: Upload → Barcodes → Fields → Size → Layout → Download. One stepper in the header (`AppHeader`), one screen per step in `src/screens/`, state and wiring in `src/App.jsx`. A file that already has a barcode column skips the Barcodes step
- Label layouts (`src/utils/layoutEngine.js`): Price tag (default), Stacked and Compact. Each field has a text emphasis (Normal / Bold / Large); text shrinks to fit and never overlaps the barcode
- Spreadsheet parsing: SheetJS (xlsx)
- 1D barcodes: JsBarcode (Code 128, Code 39, EAN-13, EAN-8, ITF-14, UPC-A), drawn as an image (`src/utils/barcodeRender.js`)
- 2D barcodes: bwip-js, only its three GS1 encoders imported (`src/utils/matrixRender.js`). The code comes back as a grid of squares, drawn as filled rectangles in both the PDF and the preview. GS1 data (GTIN, batch, dates, serial, Digital Link address) is built in `src/utils/gs1.js`. Squares are whole 203 dpi dots (0.125 mm steps), 0.25 to 0.75 mm
- 2D labels: the code takes the barcode's place at the bottom. 2D only = code on the left, its data as text beside it. Dual marking = the matching EAN-13 / UPC-A / EAN-8 / ITF-14 on the left, the 2D code on the right. A GS1 Digital Link QR too big for the label falls back to a Data Matrix holding the same link. When the codes cannot fit, the layout says why and how wide the label must be
- PDF generation: jsPDF
- Two print modes, chosen on the Size step: label roll (one label per page, blank calibration page first) and A4 sticker sheet (many labels per page, optional start position, no calibration page). Sheet maths and presets live in `src/utils/labelSheet.js`
- Client-side only: spreadsheets are read and labels are made in the browser. The one outside call is anonymous step tracking (PostHog, `src/utils/analytics.js`). Never add any other fetch/API calls to external services.

## Hard Rules

1. **No spreadsheet data leaves the browser; anonymous step tracking only.** All processing is browser-only. Never introduce backend dependencies or API calls. Tracking may send only the events and properties listed in `ALLOWED` in `src/utils/analytics.js`: never file names, column names, barcode values or cell contents, and no screen recording. The privacy promise ("Your spreadsheet stays on your computer") is a core trust feature.
2. **No git push to main.** Always work on feature branches. Branch naming: `feature/<name>` or `fix/<name>`.
3. **No package installs without asking.** Don't add new npm dependencies unless the task explicitly requires it and there's no way to achieve it with existing deps.
4. **No Vercel CLI.** Deploys happen through Vercel's link to GitHub when `main` is pushed.
5. **Don't touch base64 strings.** If any base64-encoded assets exist in the codebase, leave them untouched.
6. **Preserve the 6-step flow.** Upload → Barcodes → Fields → Size → Layout → Download must keep working. New features are additive — don't restructure the flow unless explicitly told to.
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
- GS1 DataMatrix (print only, 2D)
- GS1 Digital Link QR (print only, 2D)
- UPC-A

Print only: people must already have the number. The barcode generator never offers these, because the app must not invent them.

2D types read a GTIN (8, 12, 13 or 14 digits) from the barcode column. Batch/lot, expiry date, best before date and serial number are optional columns, picked on the Fields step (`Gs1Panel`) and found automatically from the headers. The same GTIN on several rows is allowed for 2D types (one row per batch). "Also print the EAN-13" (dual marking) is on by default, as GS1 asks during the move to 2D; it and the QR's web address (default `https://id.gs1.org`) are remembered in localStorage. Nothing is sent to GS1: the web address is only printed in the code.

There is no plain (non-GS1) QR code. The old one was listed but never worked, and was removed.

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
- [ ] File with barcodes → validation check → skips the Barcodes step → Fields → Size → Layout → Download
- [ ] File without barcodes → Barcodes step (generated column first, NEW badge) → Fields → Size → Layout → Download
- [ ] Preview matches the PDF for every layout (Price tag, Stacked, Compact) at small and large sizes
- [ ] Every screen at 390px: no horizontal scroll; light mode readable
- [ ] Downloaded spreadsheet has correct GENERATED_BARCODE column
- [ ] Check digits are valid in every format (`npm run test:barcodes`)
- [ ] No duplicate barcodes in output
- [ ] All buttons across all steps are visually highlighted (yellow fill or visible border + hover)
- [ ] Free tier: counter goes down by labels printed (quantities included), not by rows; failed PDFs and samples do not count
- [ ] Free tier: a job bigger than what is left offers the first labels that fit; at zero only the PDF download is blocked
- [ ] Unlock link: counter hidden and never blocked, still so after a refresh, code gone from the address bar; a wrong code does nothing
- [ ] `npm run test:layout` passes
- [ ] `npm run test:gs1` passes (GS1 data, codes square by square against bwip-js, every size with and without dual marking)
- [ ] 2D: preview code matches the PDF; GS1 panel readable at 390px and in light mode
- [ ] A4 sticker sheets: labels sit inside the stickers, the start position is respected, and roll PDFs are unchanged
- [ ] No spreadsheet data in any network request — only the allowed tracking events
- [ ] Dark/yellow aesthetic is consistent, no style regressions
