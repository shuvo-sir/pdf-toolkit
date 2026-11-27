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
| Navigation | React Navigation (native-stack) |
| State | local (`useState` / `useReducer` + hooks) — **no Redux** |

> ⚠️ Do not substitute libraries or introduce state managers without asking.

---

## 3. Approved Libraries

| Purpose | Package | Notes |
|---|---|---|
| PDF read/write | `pdf-lib` | Runs on JS thread; cap input ~50 MB |
| PDF viewer | `react-native-pdf` | Wraps native PdfRenderer |
| PDF thumbnails | `react-native-pdf-thumbnail` | Per-page PNG |
| File pick | `expo-document-picker` | SAF-compliant |
| File I/O | `expo-file-system/legacy` | **LEGACY import path — see §6** |
| Sharing | `expo-sharing` | Fallback when SAF cancelled |
| Binary bridge | `react-native-blob-util` | Large file handling |

Anything else → **ask first**.

---

## 4. Scope — Sprint Plan (build in order, one at a time)

| # | Sprint | Status |
|---|---|---|
| 1 | Scaffold + **Merge PDFs** (pick → reorder → merge → SAF save) | 🔄 current |
| 2 | Split PDF (thumbnail grid, tap pages, export range) | ⬜ |
| 3 | PDF → Image (per-page PNG/JPG export) | ⬜ |
| 4 | Image → PDF | ⬜ |
| 5 | Home screen grid + recent-files history (local JSON or SQLite) | ⬜ |
| 6 | Compress PDF (re-rasterize at target DPI → rebuild with pdf-lib) | ⬜ |
| 7 | Monetization — RevenueCat (Pro + Daily Pass), AdMob banner | ⬜ |
| 8 | Tier-2 Pro tools — OCR (ML Kit), signature, watermark, page numbers | ⬜ |
| 9 | Password protect/unlock (needs native module) | ⬜ deferred |
| 10 | PDF → Word (.docx) — may need backend | ⬜ deferred |

**Rules:**
- Do **not** build ahead of the current sprint.
- Finish the sprint → confirm it runs on device → ask before starting the next.

---

## 5. Non-Negotiable Constraints

- [ ] **No `MANAGE_EXTERNAL_STORAGE`.** Use Storage Access Framework (`expo-file-system/legacy` SAF APIs) and MediaStore only. Violating this is a **Play Store rejection**.
- [ ] **All processing on-device.** If a task seems to need a server, **stop and ask** — never silently add a backend.
- [ ] **No analytics or crash SDKs in v1** unless explicitly approved (plan: Sentry later).
- [ ] **Free tier = 2–3 exports/day + one small banner ad.** No interstitials. No ads covering buttons.
- [ ] **Bundle size < 40 MB.** Do not add large native modules without asking.

---

## 6. Known Gotchas (bake these in from day one)

| Gotcha | Fix |
|---|---|
| `expo-file-system` SDK 52+ changed APIs | `import * as FS from 'expo-file-system/legacy'` for `readAsStringAsync`, `writeAsStringAsync`, `StorageAccessFramework`. The new API does not expose these. |
| `atob` / `btoa` crash on large files | Use chunked `Uint8Array ↔ base64` helpers (chunk size `0x8000`). |
| `pdf-lib` loads whole PDF into memory | Cap input ~50 MB; warn above that; process one doc at a time; test on 3–4 GB RAM device. |
| SAF save writes empty file | Call `createFileAsync()` **first**, then `writeAsStringAsync()` to the returned URI. |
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

---

## 9. Working Style (for the AI)

- Ask **1–3 clarifying questions** before starting a sprint if scope is ambiguous.
- **Never fabricate** file paths, package names, or APIs — if unsure, say so.
- If a request would **break a constraint** in §5, **refuse and explain why**.
- **Smallest working implementation first.** Add features only when asked.
- When the sprint is done, **stop and wait** for confirmation before continuing.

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
├── ui/
│   ├── App.tsx
│   ├── index.ts
│   ├── app.json
│   ├── metro.config.js
│   ├── package.json
│   ├── tsconfig.json
│   ├── assets/                 # Expo-generated app icons and splash image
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
│       │   └── MergePdfScreen.tsx
│       └── services/
│           ├── binaryEncoding.ts
│           ├── documentPicker.ts
│           ├── pdfMerge.ts
│           └── safSave.ts
└── packages/
    └── shared/
        ├── package.json
        ├── tsconfig.json
        └── src/
            └── types.ts
```
