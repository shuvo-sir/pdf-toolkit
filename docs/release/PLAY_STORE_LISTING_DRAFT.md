# Google Play listing draft

> **Draft only.** Replace bracketed publisher details and policy URL, verify
> every feature against the production build, and confirm the text against
> current Play Console requirements before submission.

## App identity

- **App name:** PDF Toolkit
- **Suggested category:** Productivity
- **Developer:** [PUBLIC DEVELOPER NAME]
- **Support email:** [PUBLIC SUPPORT EMAIL]
- **Privacy policy:** [PUBLIC PRIVACY POLICY URL]
- **Application ID:** `com.pdftoolkit.app` — provisional; replace with an ID
  owned by the publisher before production release.

## Store copy

**Short description**  
Merge, split, compress and convert PDFs on your device.

**Full description**  
PDF Toolkit helps you work with PDFs and scanned documents on your Android
device.

• Merge PDFs into one file.  
• Split a PDF by choosing pages or page ranges.  
• Export PDF pages as PNG or JPG images.  
• Compress PDFs by rebuilding pages as images. Results depend on the source
  document and selected quality.  
• Create a PDF from selected images or scan document pages.  
• View PDFs in the app, open them in another installed app, and share saved
  files from My Files.

PDF and image operations are designed to run on your device; no account is
required. Choose files through Android's system picker. Generated files are
available in My Files and are saved to `Documents/PDFToolkit` on Android.

The optional document scanner uses Google Play services and may need to
download its scanning model the first time it is used. Sharing or opening a
file sends that selected file to the app you choose; the other app's privacy
practices apply.

Selected PDFs and images are limited to 50 MB per operation. Large documents
may take longer and use more device memory.

## Assets and disclosures to prepare

- [ ] Capture current screenshots from the production-like Android build:
  Home, Merge, Split page selection, PDF → Image, Compress, Scanner review, and
  My Files/share actions. Use real UI, not mockups presented as app screens.
- [ ] Supply the final app icon, feature graphic, and any localized listing
  assets required by Play Console.
- [ ] Set the target audience, content rating, app access, and ads declarations
  based on the actual release.
- [ ] Complete the Data safety form from a final review of the production
  manifest, dependency/SDK inventory, scanner behavior, and network traffic.
  Do not assume that system services or external share targets follow the
  app's own practices.
- [ ] Replace all bracketed details and confirm the privacy policy is hosted at
  a stable public URL.
- [ ] Verify the 40 MB requirement using Play Console's per-device download
  estimate for the production AAB, not this copy or the JS export size.
