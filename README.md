# PDF Toolkit

An offline-first Android PDF toolkit. Sprint 1 implements selecting, reordering,
and merging local PDF files, then exporting through Android's Storage Access
Framework (SAF). Documents are processed on-device and are never uploaded.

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
The viewer and thumbnail packages are deferred until Sprint 2.
`com.pdftoolkit.app` is a provisional Android application ID; replace it with an
ID under your own domain before publishing to Google Play.

## Checks

```powershell
cd ..
npm run typecheck
```

See [PROJECT.md](./PROJECT.md) for product constraints, sprint scope, and device
acceptance requirements.
