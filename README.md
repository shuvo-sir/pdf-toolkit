# PDF Toolkit

An offline-first Android PDF toolkit. Merge PDFs, split selected pages, and
export PDF pages as PNG or JPG images. Find generated files in My Files.
Documents are processed on-device and are never uploaded.

## Requirements

- Node.js and npm
- Android Studio with an Android SDK and an available emulator or device

## Install and run

From the repository root:

```powershell
npm install
cd ui
npm install @react-navigation/native @react-navigation/native-stack
npx expo install expo-dev-client react-native-screens react-native-safe-area-context
npx expo install expo-document-picker expo-file-system expo-sharing
npm install pdf-lib react-native-blob-util
npx expo-doctor
npx expo prebuild --platform android
npx expo run:android
```

`expo-file-system/legacy` is intentionally used for SAF and Base64 file I/O.
The Split tool uses bundled PDF.js for offline thumbnails and preview; no
additional native thumbnail package is required.
`com.pdftoolkit.app` is a provisional Android application ID; replace it with an
ID under your own domain before publishing to Google Play.

## View a PDF

The built-in viewer reads local PDF data in small byte ranges as pages are
needed. This avoids loading and Base64-encoding the entire file before display
and removes the viewer's former 30 MB size cutoff.

## Split a PDF

Open the **Split** mode on the Merge tab, choose one PDF (up to 50 MB), and
select pages from the thumbnail grid or enter comma-separated pages and
inclusive ranges such as `1, 3-5`. Preview the selected pages, then export them
as a new PDF saved privately in My Files. Password-protected and damaged PDFs
show an error instead of producing an incomplete output.

## Export PDF pages as images

Open **PDF → Image** on the Merge tab and choose a PDF up to 50 MB. Select all
pages from the thumbnail grid, or enter individual page numbers and ranges such
as `1, 3-5`. Preview the selected pages, choose PNG or JPG, and export. Pages are
rendered and saved one at a time; the images stay in app-private storage and can
be shared individually from My Files.

## Checks

```powershell
cd ..
npm run typecheck
```

See [PROJECT.md](./PROJECT.md) for product constraints, sprint scope, and device
acceptance requirements.

Release preparation drafts are in [docs/release/](./docs/release/):
[Android acceptance checklist](./docs/release/ANDROID_ACCEPTANCE.md), [privacy
policy draft](./docs/release/PRIVACY_POLICY_DRAFT.md), and [Play Store listing
draft](./docs/release/PLAY_STORE_LISTING_DRAFT.md). Replace all placeholders and
verify device behavior and Play's per-device download estimate before release.
