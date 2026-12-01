# PDF Toolkit privacy policy (draft)

> **Draft only — not ready to publish.** Replace every bracketed value, confirm
> the statements against the final production build and all included SDKs, and
> obtain appropriate legal review before publishing.

**Effective date:** [DATE]  
**Developer:** [LEGAL DEVELOPER NAME]  
**Contact:** [PRIVACY CONTACT EMAIL]  
**Public policy URL:** [PUBLIC PRIVACY POLICY URL]

## Summary

PDF Toolkit is designed to process documents on your device. The app does not
require an account or provide a document-upload service. PDF Toolkit does not
include an analytics or advertising SDK in the reviewed source configuration.
Some operating-system features and the optional document-scanning service may
be provided by third parties and are governed by their own terms and privacy
practices.

## Information and files used by the app

When you choose a PDF or image, PDF Toolkit accesses the item you selected so
you can merge, split, compress, convert, view, or create a PDF. The app does not
request broad access to all device storage. Android document selection is
performed through the system document picker.

When you use the document scanner, the app uses the device camera through the
scanner interface. Camera access is used for that feature. The scanner
integration uses Google Play services / ML Kit; its scanning model may need to
be downloaded on first use. Check [GOOGLE PRIVACY NOTICE URL] for information
about Google services.

## How files are processed, shared, and stored

PDF and image processing is performed locally by the app. Generated Android
files are saved in the app-owned `Documents/PDFToolkit` folder. Scanner project
pages and settings are stored in the app's private storage so a project can be
reopened. You can delete generated files from My Files. App-private data is
normally removed when the app is uninstalled; files saved in the shared
Documents folder may remain until you delete them using a file manager.

If you explicitly choose **Share** or **Open in another app**, the selected
file is made available to the app you choose using Android's sharing/opening
mechanism. The recipient app may copy or process the file under its own
privacy policy. PDF Toolkit does not control that recipient's handling.

## Data sent to the developer

The reviewed app source contains no account service, document-upload
endpoint, analytics SDK, or advertising SDK. PDF Toolkit does not send the
document contents to the developer as part of its PDF operations. This
statement does not cover information handled by Android, Google Play services,
the app store, or an external app you choose; review those providers' notices
for their practices.

Before publication, verify this section against the exact release dependency
tree, manifest, and network behavior, including the scanner integration.

## Permissions

The app uses the system document picker for files selected by you. The
optional scanner feature may use camera permission through the scanner
provider. The app does not need Android's broad all-files storage permission.
Permission prompts and settings can vary by Android version and device.

## Retention and deletion

Generated files remain on the device until you delete them. Scanner projects
remain in app-private storage until deleted by the app or removed with the app.
Shared-folder exports may need to be deleted separately after uninstalling.
There is no developer account or cloud document store from which to request
remote deletion in the reviewed version.

## Children

[STATE THE INTENDED AGE GROUP AND WHETHER THE APP IS DIRECTED TO CHILDREN.
CONFIRM THIS AGAINST THE FINAL PLAY CONSOLE AUDIENCE SETTINGS.]

## Changes to this policy

The developer may update this policy when app behavior or applicable
requirements change. The current version will be available at
[PUBLIC PRIVACY POLICY URL], with its effective date shown above.

## Contact

For privacy questions, contact [LEGAL DEVELOPER NAME] at
[PRIVACY CONTACT EMAIL].
