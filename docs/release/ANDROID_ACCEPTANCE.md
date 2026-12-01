# Android release acceptance checklist

Run on at least one current Android device with Google Play services, using a
standalone release-like build. Record device model, Android version, build
commit, and results. The source-level checks below do not replace device tests.

## Local audit results

- `npm run typecheck` passes.
- The Android Expo export succeeds. Importing only the Material Community icon
  family reduced the exported JS/assets from 8.95 MB (38 assets, including 17
  icon fonts) to 6.12 MB (20 assets, including one icon font), a 2.83 MB / 31.6%
  reduction. The Hermes bundle changed from 3.4 MB to 3.2 MB and the bundled
  module count from 1,198 to 1,143.
- These are JavaScript/assets export measurements, not an APK, AAB, install
  size, or Play per-device download estimate. The local environment has no
  Android SDK/build project, so production artifact sizing and device behavior
  remain unverified.

## PDF sharing and external viewers

- [ ] In My Files, share one PDF and confirm the system chooser offers installed
  targets and the recipient can read the complete PDF.
- [ ] Select multiple PDFs and share them together; confirm the receiving app
  gets exactly the selected files, with readable content and correct names.
- [ ] Select a PDF and an image together; confirm mixed file types and MIME
  types are preserved by compatible share targets.
- [ ] Cancel the system share chooser; confirm the app remains usable and no
  file is deleted or modified.
- [ ] Open a saved PDF in an installed external PDF viewer; confirm it opens
  from the Android `content://` URI and can read the file after the app
  returns to the foreground.
- [ ] Repeat with no compatible PDF viewer installed; confirm the share-sheet
  fallback is offered and errors are visible if sharing is unavailable.
- [ ] Repeat for a legacy app-private PDF if one exists, to verify its content
  URI grant and external open path.

## File picking, cancellation, and permissions

- [ ] In Merge, Split, PDF → Image, and Compress, cancel the system PDF picker;
  confirm the existing selection, page selection, and screen state are
  preserved.
- [ ] In Image → PDF, cancel gallery selection and document scanning; confirm
  existing pages remain unchanged and the user receives clear cancellation
  feedback.
- [ ] Deny camera access when starting a scan; confirm the scanner reports the
  restriction without crashing. Retry after granting access in Settings.
- [ ] Test a denied/restricted photo selection if the OS presents a permission
  prompt; confirm the app explains how to recover and does not lose selected
  pages.
- [ ] Confirm selecting a document uses the system picker and does not request
  broad storage access. Confirm no `MANAGE_EXTERNAL_STORAGE`,
  `READ_EXTERNAL_STORAGE`, or `WRITE_EXTERNAL_STORAGE` prompt appears.
- [ ] Save a generated PDF and image; confirm Android writes them to
  `Documents/PDFToolkit`, lists them in My Files, and reports a clear error if
  saving fails.

## Startup and PDF rendering measurements

Capture a baseline and repeat after any performance change on the same device:

- [ ] Measure cold process launch to Home screen ready, and warm relaunch.
- [ ] Measure file tap to first visible PDF page for small, typical, and large
  PDFs; include a file near the 30 MB inline-view warning and one near the
  50 MB input limit where safe for the device.
- [ ] Measure time to first thumbnail and full thumbnail completion on a
  multi-page document; scroll to later pages and confirm they render on demand.
- [ ] Exercise page selection, preview, export, and external open after viewing;
  confirm no blank pages, stale canvases, or progressively worsening latency.
- [ ] Observe memory and responsiveness during large-document operations on a
  lower-memory device. Record any crash, out-of-memory failure, or useful
  recovery message.

Record cold start, first-page, first-thumbnail, and full-thumbnail timings for
each build. Do not compare measurements from different devices or PDF inputs.

## Release size and policy checks

- [ ] Build the production Android App Bundle with release settings.
- [ ] Upload it to a Play Console test track and inspect the generated,
  per-device download-size estimate, including the largest supported delivery.
- [ ] Confirm that estimate is below 40 MB. Do not treat the JavaScript export
  size or a universal APK size as the Play per-device download size.
- [ ] Verify the final privacy-policy URL is publicly accessible and matches the
  policy text and actual SDK/build behavior.
- [ ] Replace every publisher/contact/URL placeholder in the listing and policy;
  complete Play Console Data safety and permission declarations from the final
  production dependency/build inventory.
