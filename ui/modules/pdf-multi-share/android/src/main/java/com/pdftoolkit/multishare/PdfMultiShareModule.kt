package com.pdftoolkit.multishare

import android.content.ClipData
import android.content.Intent
import android.net.Uri
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class PdfMultiShareModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PdfMultiShare")

    AsyncFunction("shareAsync") { contentUris: List<String> ->
      require(contentUris.isNotEmpty()) { "Select at least one PDF to share." }

      val context = appContext.reactContext
        ?: throw IllegalStateException("React context is unavailable.")
      val uris = contentUris.map { Uri.parse(it) }
      val shareClipData = ClipData.newUri(
        context.contentResolver,
        "PDF files",
        uris.first(),
      )
      uris.drop(1).forEach { uri ->
        shareClipData.addItem(ClipData.Item(uri))
      }

      val sendIntent = Intent(Intent.ACTION_SEND_MULTIPLE).apply {
        type = "application/pdf"
        putParcelableArrayListExtra(Intent.EXTRA_STREAM, ArrayList(uris))
        putExtra(Intent.EXTRA_SUBJECT, "PDF files")
        clipData = shareClipData
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      appContext.throwingActivity.startActivity(
        Intent.createChooser(sendIntent, "Share PDFs"),
      )
    }
  }
}
