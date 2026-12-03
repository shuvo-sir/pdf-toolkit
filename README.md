# PDF Toolkit

An offline-first Android PDF toolkit. Merge PDFs, split selected pages, export
PDF pages as PNG or JPG images, and add watermarks or page numbers. Find
generated files in My Files. Documents are processed on-device and are never
uploaded.

## Requirements

- Node.js and npm
- Android Studio with an Android SDK and an available emulator or device

## Quick Start

From the repository root:

```powershell
npm ci
cd ui
npx expo prebuild --platform android
npx expo run:android
```

This app uses an **Expo Dev Client**, not Expo Go. After the native app is
installed, start Metro for subsequent development sessions with
`npx expo start --dev-client` from `ui/`.

`expo-file-system/legacy` is intentionally used for SAF and Base64 file I/O.
The Split tool uses bundled PDF.js for offline thumbnails and preview; no
additional native thumbnail package is required.
`com.pdftoolkit.app` is a provisional Android application ID; replace it with an
ID under your own domain before publishing to Google Play.

## Architecture

The viewer and page previews use bundled PDF.js (`pdfjs-dist`) for local,
offline rendering. PDF document operations use `pdf-lib` for reading,
combining, splitting, and creating PDF files. Processing stays on-device.

## GitHub Actions builds

The Gradle APK workflows are separate from CI and are started manually from the
Actions tab:

- [`build-dev-client-gradle.yml`](./.github/workflows/build-dev-client-gradle.yml)
  creates a debug development-client APK. It connects to Metro while the app
  is being developed.
- [`build-gradle-apk.yml`](./.github/workflows/build-gradle-apk.yml) creates a
  standalone release APK that does not require Metro.

The `CI` workflow checks TypeScript and runs Jest tests on pushes and pull
requests targeting `main`; it does not build APKs.

## Add a watermark or page numbers

Open **Watermark & Numbers** from Tools, choose a PDF, then select **Watermark**
or **Page Numbers**. Watermarks are centered diagonally; page labels use the
format `Page X of Y` at the bottom of each page. The modified PDF is saved to
My Files. Password-protected PDFs are not supported.

## View a PDF

The built-in viewer reads local PDF data in small byte ranges as pages are
needed. This avoids loading and Base64-encoding the entire file before display
and removes the viewer's former 30 MB size cutoff.

## Split a PDF

Open the **Split** mode on the Merge tab, choose one PDF (up to 50 MB), and
select pages from the thumbnail grid or enter comma-separated pages and
inclusive ranges such as `1, 3-5`. Preview the selected pages, then export them
as a new PDF saved in My Files. Password-protected and damaged PDFs show an
error instead of producing an incomplete output.

## Export PDF pages as images

Open **PDF → Image** on the Merge tab and choose a PDF up to 50 MB. Select all
pages from the thumbnail grid, or enter individual page numbers and ranges such
as `1, 3-5`. Preview the selected pages, choose PNG or JPG, and export. Pages are
rendered and saved one at a time; the images stay on-device and can be shared
individually from My Files.

## Checks

```powershell
npm run typecheck
cd ui
npm test
```

See [PROJECT.md](./PROJECT.md) for product constraints, sprint scope, and device
acceptance requirements.

Release preparation drafts are in [docs/release/](./docs/release/):
[Android acceptance checklist](./docs/release/ANDROID_ACCEPTANCE.md), [privacy
policy draft](./docs/release/PRIVACY_POLICY_DRAFT.md), and [Play Store listing
draft](./docs/release/PLAY_STORE_LISTING_DRAFT.md). Replace all placeholders and
verify device behavior and Play's per-device download estimate before release.
