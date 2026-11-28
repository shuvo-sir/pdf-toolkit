# PDF Toolkit

An offline-first Android PDF toolkit. Merge PDFs and split selected pages from a
local PDF, then find the resulting files in My Files. Documents are processed
on-device and are never uploaded.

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

## Split a PDF

Open the **Split** mode on the Merge tab, choose one PDF (up to 50 MB), and
select pages from the thumbnail grid or enter comma-separated pages and
inclusive ranges such as `1, 3-5`. Preview the selected pages, then export them
as a new PDF saved privately in My Files. Password-protected and damaged PDFs
show an error instead of producing an incomplete output.

## Checks

```powershell
cd ..
npm run typecheck
```

See [PROJECT.md](./PROJECT.md) for product constraints, sprint scope, and device
acceptance requirements.
