# PROJECT.md — PDF Toolkit

> **Read this file before writing any code.** It is the source of truth for scope,
> constraints, and conventions. If a request conflicts with this file, stop and ask.

---

## 1. Project Summary

A **privacy-first PDF Toolkit for Android**, shipping to the Google Play Store.
All processing happens **on-device** — no backend, no accounts, no file uploads in v1.

**Differentiator:** competitors (Adobe, Smallpdf, iLovePDF) upload files and push
subscriptions. We are offline, honest, and sell a **one-time Pro unlock**.

---

## 2. Tech Stack (fixed)

| Layer | Choice |
|---|---|
| Framework | React Native via **Expo SDK 52+** |
| Language | **TypeScript** (strict mode) |
| Build | Expo prebuild + `expo-dev-client` |
| Structure | npm workspaces monorepo — `ui/` + `packages/shared/` |
| Navigation | React Navigation (native stack + bottom tabs) |
| State | local (`useState` / `useReducer` + hooks) — **no Redux** |

> ⚠️ Do not substitute libraries or introduce state managers without asking.

---

## 3. Approved Libraries

| Purpose | Package | Notes |
|---|---|---|
| PDF read/write | `pdf-lib` | Runs on JS thread; cap input ~50 MB |
| PDF viewer | `react-native-webview` + `pdfjs-dist` | Bundled PDF.js; works offline in Expo Go |
| PDF thumbnails | Bundled `pdfjs-dist` in WebView | Offline page grid and selected-page preview; no new native module |
| File pick | `expo-document-picker` | SAF-compliant |
| File I/O | `expo-file-system` + local `PdfMultiShare` module | Private files via modern `File` API; Android exports via scoped MediaStore in `Documents/PDFToolkit` |
| Sharing | `expo-sharing` | Share a saved PDF from My Files |
| Android PDF open | `expo-intent-launcher` | Opens saved PDFs in an installed viewer |
| Binary bridge | `react-native-blob-util` | Large file handling |

Anything else → **ask first**.

---

## 4. Scope — Sprint Plan (build in order, one at a time)

| # | Sprint | Status |
|---|---|---|
| 1 | Scaffold + **Merge PDFs** (pick → reorder → merge → save) | ✅ complete |
| 1.5 | Auto-save merged PDFs + in-app file browser with tap-to-open and long-press share/delete | ✅ complete |
| 1.6 | In-app PDF viewer (WebView + bundled PDF.js) | ✅ complete |
| 1.7 | GitHub Actions APK builds (3 workflows) | ✅ in progress |
| 2 | Split PDF (thumbnail grid, page/range selection, preview, export) | 🟡 implemented; Android device verification pending |
| 3 | PDF → Image (per-page PNG/JPG export) | 🟡 implemented; Android device verification pending |
| 4 | Image → PDF (multiple images, one per A4 page; fit whole image with white margins) | ⬜ |
| 5 | Home screen grid with Merge, Split, PDF → Image, and Image → PDF shortcuts; no recent-files section | ⬜ |
| 6 | Compress PDF (re-rasterize at target DPI → rebuild with pdf-lib) | ⬜ |
| 7 | Monetization — RevenueCat (Pro + Daily Pass), ad-free launch | ⬜ |
| 8 | Tier-2 Pro tools — OCR (ML Kit), signature, watermark, page numbers | 🟡 Watermark and page numbers implemented; OCR and signature pending |
| 9 | Password protect/unlock (needs native module) | ⬜ deferred |
| 10 | PDF → Word (.docx) — may need backend | ⬜ deferred |

**Analysis issues:** P0 and P1 issues are ✅ complete.

Sprint 1.7: GitHub Actions APK builds (workaround for EAS quota). 3 workflows: Gradle (no quota), EAS preview, EAS dev client.

**Post-launch:** PDF editing (add text annotations, fill form fields) — premium
tier, requires a dev build (pdf-lib editing in native context or a native editor
library). Deferred until after Sprint 3.

**Rules:**
- Do **not** build ahead of the current sprint.
- Finish the sprint → confirm it runs on device → ask before starting the next.

---

## 5. Non-Negotiable Constraints

- [ ] **No `MANAGE_EXTERNAL_STORAGE`.** Android generated PDFs and images use the app-owned `Documents/PDFToolkit` MediaStore folder, created automatically with scoped storage. Never request broad storage access. iOS may continue using app-private storage. No silent private fallback on Android.
- [ ] **All processing on-device.** If a task seems to need a server, **stop and ask** — never silently add a backend.
- [ ] **No analytics or crash SDKs in v1** unless explicitly approved (plan: Sentry later).
- [ ] **Free tier = 2–3 exports/day + one small banner ad.** No interstitials. No ads covering buttons.
- [ ] **Bundle size < 40 MB.** Do not add large native modules without asking.

---

## 6. Known Gotchas (bake these in from day one)

| Gotcha | Fix |
|---|---|
| `expo-file-system` SDK 52+ changed APIs | Use modern `File`/`Directory` for private files. Android shared exports use the local MediaStore module and `content://` URIs; use `getContentUriAsync` only for private files opened by another app. |
| Reading saved PDFs in the viewer | Use `new File(uri).arrayBuffer()` for private files and MediaStore content URIs. On device, `fetch(uri)` returned the 14-byte text `File not found` for an externally openable saved PDF. |
| PDF rendering in Expo Go | Use WebView + bundled `pdfjs-dist` with worker disabled; the viewer renders later pages on demand, while Split renders the first thumbnail immediately and lazily loads more as the grid scrolls. Native `react-native-pdf` requires a dev build. |
| `atob` / `btoa` crash on large files | Use chunked `Uint8Array ↔ base64` helpers (chunk size `0x8000`). |
| Dev vs Standalone APK confusion | Gradle workflow 1: `assembleDebug` → dev client (needs Metro running). Gradle workflow 2: `assembleRelease` → standalone (fully self-contained). Choose based on whether you're iterating or sharing. |
| `pdf-lib` loads whole PDF into memory | Cap input ~50 MB; warn above that; process one doc at a time; test on 3–4 GB RAM device. |
| `PDFDocument.load()` throws on encrypted PDFs | Pass `{ ignoreEncryption: true }`. Won't decrypt — just skips the check. |
| Metro breaks in monorepo | In `ui/metro.config.js`: set `watchFolders` to workspace root, `nodeModulesPaths` to both `ui/node_modules` and root `node_modules`, and `disableHierarchicalLookup = true`. |
| ML Kit won't run in Expo Go | Always test with `npx expo run:android` (dev client), never `expo start`. |

---

## 7. Code Standards

- **TypeScript strict**; no `any` unless justified with a comment.
- **One responsibility per file**; keep files under ~200 lines.
- **All native/file I/O in `ui/src/services/*`.** Screens are pure UI + hooks.
- **Shared types** (e.g. `ToolId`, `ExportResult`, `SubscriptionTier`) live in `packages/shared/src/types.ts`.
- **JSDoc** on every non-trivial function — explain inputs, outputs, failure modes.
- **Handle every edge case:** user cancel, low storage, encrypted PDF, corrupted file, OOM on big files.
- **Surface errors to the user** via short toast/Alert. Never swallow silently.
- **Loading states on every async action.** Disable buttons while working.

---

## 8. Deliverables per Sprint

1. Folder/file list with purpose for each new file.
2. **Full code** for every new/changed file — no `// ...` stubs.
3. Exact install commands (`npx expo install` vs `npm install` — be precise).
4. A 5–10 item **acceptance checklist** I can run on a real device.
5. A short **"known risks for this sprint"** list.

### Sprint 2 implementation notes

- Split is available as a mode on the existing Merge tab. It supports individual
  page toggles and comma-separated page/range input (for example `1, 3-5`).
- The selected pages can be previewed in original page order before export.
- Exported PDFs are saved on-device in the existing My Files collection.
- No dependencies or Android permissions were added; no install command is
  required for this feature.

#### Sprint 2 Android acceptance checklist

1. Select a multi-page PDF and confirm the page count, thumbnail grid, and
   thumbnail progress appear.
2. Tap non-adjacent pages, then preview and confirm the same pages appear in
   original order.
3. Add a range such as `2-4` and another page such as `6`; confirm duplicates
   do not increase the selection count.
4. Try `0`, a reversed range, malformed syntax, and a page beyond the document;
   confirm each is rejected and export is disabled until fixed.
5. Export selected pages; open the saved `split-...pdf` from My Files and verify
   its page count and order.
6. Cancel the picker, then try password-protected and damaged PDFs; confirm
   cancellation preserves the current selection and failures show useful errors.
7. Test a larger PDF near the 50 MB limit and confirm the UI stays responsive,
   displays processing progress, and either completes or reports a clear error.
8. Use the feature offline and confirm the existing light-blue theme and Merge
   workflow remain intact.

#### Sprint 2 known risks

- PDF.js thumbnail rendering and pdf-lib extraction both use device memory;
  larger documents may be slow or hit memory limits on low-memory devices.
- Android WebView rendering and document-picker URI behavior still require
  verification on a real device.

### Sprint 3 implementation notes

- PDF → Image is available as a mode on the existing Merge tab, after Split.
- Shows the PDF's page thumbnail grid; tap individual pages, select all, or
  enter page numbers and inclusive ranges such as `1, 3-5`.
- Preview selected pages in original page order before exporting.
- Export PNG or JPG at a fixed 0.9 JPEG quality. PDF.js renders and saves one
  page at a time; Android images are stored in `Documents/PDFToolkit` and listed
  in My Files.
- The thumbnail grid, preview, and image export share one PDF.js WebView.
- Images can be shared individually from My Files. Multi-file sharing remains
  limited to PDFs.
- No dependencies or Android permissions were added.

#### Sprint 3 Android acceptance checklist

1. Pick a multi-page PDF and confirm its page count is shown.
2. Confirm every page appears in the thumbnail grid; tap non-adjacent pages and
   confirm selection highlights and count update.
3. Enter a range (for example `1, 3-5`), select all, and clear the selection;
   confirm counts and highlights match each action.
4. Preview selected pages and confirm they appear in original page order; return
   to the grid and change the selection.
5. Try page `0`, a reversed range, malformed syntax, and a page beyond the
   document; confirm each is rejected.
6. Export as PNG; confirm the saved image count and page order match selection.
7. Repeat as JPG and confirm the exported images open and share from My Files.
8. Cancel the picker and try password-protected or damaged PDFs; confirm errors
   are clear and cancellation does not discard the current selection.
9. Test a larger PDF near the 50 MB limit; confirm page-by-page progress and a
   useful error if the device runs out of memory or storage.
10. Verify image output remains available after leaving and reopening the tool.

#### Sprint 3 known risks

- PDF.js still holds the input PDF in WebView memory. Export is sequential, but
  rendering a very large or unusually sized page can exceed available memory.
- Large Base64 image messages cross the WebView bridge and may be slow on
  low-memory Android devices.
- Android WebView rendering, shared image storage, and image-sharing behavior
  require verification on a real device.

---

## 9. Working Style (for the AI)

- Ask **1–3 clarifying questions** before starting a sprint if scope is ambiguous.
- **Never fabricate** file paths, package names, or APIs — if unsure, say so.
- If a request would **break a constraint** in §5, **refuse and explain why**.
- **Smallest working implementation first.** Add features only when asked.
- When the sprint is done, **stop and wait** for confirmation before continuing.

**Native module prohibition (HARD RULE):**
Do NOT create, add, or modify any file under `ui/modules/*`, add
`expo.plugins` entries for custom native modules, or write Kotlin/
Java code without EXPLICIT user approval in the current message.
Kotlin code cannot be compiled in this environment, so any custom
native module is by definition untested and will likely break the
build.

If a feature seems to need native code, propose it as a message
describing:
- What the feature does
- Why Expo/JS libraries cannot do it
- Estimated Kotlin LOC
- That it will require blind deployment (likely multiple failed builds)

Then STOP and wait for approval. Approval must include the words
"I approve adding a native module" — not implied consent from a
multiple-choice question.

Daily iteration loop:
1. Use the installed Dev Client: `cd ui && npx expo start --dev-client`
   (the current app is not run in Expo Go).
2. Native features (new packages): trigger `build-dev-client-gradle.yml`
   workflow, download + install app-dev-client APK, then use
   `npx expo start --dev-client`
3. Sharing with testers: trigger `build-gradle-apk.yml` (standalone),
   send APK link
Never use `eas build` for daily iteration — reserve for Play Store
release after Dec 1 quota reset.

---

## 10. Folder Structure (target)

```text
pdf-toolkit/
├── package.json
├── package-lock.json
├── tsconfig.json
├── .gitignore
├── .editorconfig
├── README.md
├── PROJECT.md
├── .github/
│   └── workflows/
│       └── ci.yml
├── ui/
│   ├── App.tsx
│   ├── index.ts
│   ├── app.json
│   ├── metro.config.js
│   ├── jest.config.js
│   ├── package.json
│   ├── tsconfig.json
│   ├── assets/
│   │   ├── pdfjs/
│   │   │   ├── LICENSE.txt
│   │   │   ├── pdf.min.txt
│   │   │   └── pdf.worker.min.txt
│   │   └── ...                 # Expo-generated app icons and splash image
│   ├── android/                # Generated by Expo prebuild; do not edit by hand
│   └── src/
│       ├── components/
│       │   ├── ActionButton.tsx
│       │   └── PdfFileRow.tsx
│       ├── hooks/
│       │   └── useMergePdf.ts
│       ├── navigation/
│       │   └── RootNavigator.tsx
│       ├── screens/
│       │   ├── FilesScreen.tsx
│       │   ├── MergePdfScreen.tsx
│       │   └── PdfViewerScreen.tsx
│       ├── services/
│       │   ├── binaryEncoding.ts
│       │   ├── documentPicker.ts
│       │   ├── localFiles.ts
│       │   ├── pdfMerge.ts
│       │   ├── pdfStamp.ts
│       │   ├── pdfViewer.ts
│       │   └── storageCleanup.ts
│       └── __tests__/
│           ├── binaryEncoding.test.ts
│           ├── pdfMerge.test.ts
│           └── pdfStamp.test.ts
└── packages/
    └── shared/
        ├── package.json
        ├── tsconfig.json
        └── src/
            └── types.ts
```

## 11. Architecture Decision Records

### ADR-003: In-app viewer via WebView + PDF.js, worker disabled

- **Context:** The app needs in-app PDF viewing in Expo Go without a development
  build, native-only modules, or runtime network access.
- **Decision:** Render saved PDFs in `react-native-webview` using PDF.js from
  bundled `pdfjs-dist` assets. Hide the Web Worker constructor so PDF.js uses
  its main-thread fake-worker fallback; disable its separate renderer worker.
  Render the first page before signaling ready, then render later pages when
  they approach the viewport. Read private PDFs through
  `new File(uri).arrayBuffer()` rather than `fetch(uri)`, which can return a
  `File not found` body on device.
- **Consequence:** The app bundle grows by approximately 2 MB for PDF.js and
  its worker source. Revisit this decision when moving to a development build,
  where `react-native-pdf` may be viable and better suited to native rendering.

### ADR-004 addendum: Android multi-file sharing native module

- **Status:** The local `pdf-multi-share` module is used by
  `ui/src/services/localFiles.ts` through the `PdfMultiShare` native-module
  lookup. It provides Android `ACTION_SEND_MULTIPLE` sharing with Parcelable
  content URIs and read permissions; Expo's JavaScript share API handles one
  file at a time.
- **Update:** Fixed a Kotlin name-shadowing compile error by renaming the local
  `ClipData` value to `shareClipData`. The module remains required for bulk
  sharing from My Files.

### ADR-006: Gradle-based GitHub Actions for all dev APKs
**Status:** Accepted
**Context:** EAS free tier caps at 30 builds/month; quota exhausted
mid-development. Need unlimited APK builds for iteration.
**Decision:** Use two Gradle workflows on GitHub Actions
(assembleDebug for dev client, assembleRelease for standalone).
EAS reserved for Play Store production release only.
**Consequence:** Debug-keystore signing for both. For local testing
and internal sharing, fine. For Play Store, EAS production profile
with proper keystore.

### ADR-009: No custom native modules
**Status:** Accepted (following two failed attempts)
**Context:** Two custom Kotlin modules (pdf-multi-share, scan-editor)
were added without compile verification because the dev environment
has no Gradle/Android SDK. Both broke the build. `expo-document-scanner`
(ML Kit) already provides a complete editor. expo-image-manipulator
covers JS-side image processing needs.
**Decision:** No custom native modules unless absolutely blocking.
Prefer: (a) existing Expo modules, (b) pure JS libraries, (c) hosting
a real Android build environment locally before touching Kotlin.
**Consequence:** Slower to add bleeding-edge native features, but
every sprint ends with a working build.

### ADR-010: Testing and CI
**Status:** Accepted
**Context:** Establish a fast regression baseline for critical pure logic and
automatically validate changes before they land on `main`.
**Decision:** Use Jest with `jest-expo` for unit tests of pure TypeScript
services, and GitHub Actions to run the Jest suite and TypeScript typecheck on
pushes and pull requests targeting `main`. APK builds remain in their separate
Gradle workflows.
**Consequence:** Core encoding and PDF merge behavior can be checked locally
and in CI without running UI or device tests.
