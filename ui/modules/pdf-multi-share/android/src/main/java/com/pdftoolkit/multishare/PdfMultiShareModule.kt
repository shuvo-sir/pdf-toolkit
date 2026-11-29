package com.pdftoolkit.multishare

import android.content.ContentUris
import android.content.ContentValues
import android.content.ClipData
import android.content.Intent
import android.database.Cursor
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class PdfMultiShareModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PdfMultiShare")

    AsyncFunction("saveFile") { name: String, mimeType: String, base64: String ->
      require(Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        "Shared Documents storage requires Android 10 or later."
      }
      val context = appContext.reactContext
        ?: throw IllegalStateException("React context is unavailable.")
      val resolver = context.contentResolver
      val values = ContentValues().apply {
        put(MediaStore.MediaColumns.DISPLAY_NAME, name)
        put(MediaStore.MediaColumns.MIME_TYPE, mimeType)
        put(MediaStore.MediaColumns.RELATIVE_PATH, outputRelativePath)
        put(MediaStore.MediaColumns.IS_PENDING, 1)
      }
      val uri = resolver.insert(filesCollection, values)
        ?: throw IllegalStateException("Could not create a file in Documents/PDFToolkit.")

      try {
        val bytes = Base64.decode(base64, Base64.DEFAULT)
        resolver.openOutputStream(uri, "w")?.use { output ->
          output.write(bytes)
        } ?: throw IllegalStateException("Could not open the new output file.")
        values.clear()
        values.put(MediaStore.MediaColumns.IS_PENDING, 0)
        resolver.update(uri, values, null, null)
        resolver.query(uri, fileColumns, null, null, null)?.use { cursor ->
          fileDetails(cursor, uri)
        } ?: throw IllegalStateException("The saved file could not be verified.")
      } catch (error: Throwable) {
        resolver.delete(uri, null, null)
        throw error
      }
    }

    AsyncFunction("listFiles") {
      require(Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        "Shared Documents storage requires Android 10 or later."
      }
      val context = appContext.reactContext
        ?: throw IllegalStateException("React context is unavailable.")
      val files = mutableListOf<Map<String, Any>>()
      context.contentResolver.query(
        filesCollection,
        fileColumns,
        "${MediaStore.MediaColumns.RELATIVE_PATH} = ?",
        arrayOf(outputRelativePath),
        "${MediaStore.MediaColumns.DATE_MODIFIED} DESC",
      )?.use { cursor ->
        while (cursor.moveToNext()) {
          files.add(fileDetails(cursor, positionCursor = false))
        }
      }
      files
    }

    AsyncFunction("deleteFile") { uriString: String ->
      require(Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        "Shared Documents storage requires Android 10 or later."
      }
      val context = appContext.reactContext
        ?: throw IllegalStateException("React context is unavailable.")
      val uri = Uri.parse(uriString)
      val isAppOutput = context.contentResolver.query(
        uri,
        arrayOf(MediaStore.MediaColumns.RELATIVE_PATH),
        null,
        null,
        null,
      )?.use { cursor ->
        cursor.moveToFirst() &&
          cursor.getString(0) == outputRelativePath
      } ?: false
      if (!isAppOutput) return@AsyncFunction false
      context.contentResolver.delete(uri, null, null) > 0
    }

    AsyncFunction("shareFileAsync") { contentUri: String, mimeType: String ->
      val context = appContext.reactContext
        ?: throw IllegalStateException("React context is unavailable.")
      val uri = Uri.parse(contentUri)
      val sendIntent = Intent(Intent.ACTION_SEND).apply {
        type = mimeType
        putExtra(Intent.EXTRA_STREAM, uri)
        clipData = ClipData.newUri(context.contentResolver, "Shared file", uri)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      appContext.throwingActivity.startActivity(
        Intent.createChooser(sendIntent, "Share file"),
      )
    }

    AsyncFunction("shareAsync") { contentUris: List<String>, mimeTypes: List<String> ->
      require(contentUris.isNotEmpty()) { "Select at least one file to share." }
      require(contentUris.size == mimeTypes.size) {
        "Each shared file must have a MIME type."
      }

      val context = appContext.reactContext
        ?: throw IllegalStateException("React context is unavailable.")
      val uris = contentUris.map { Uri.parse(it) }
      val uniqueMimeTypes = mimeTypes.distinct()
      val mimeType = when {
        uniqueMimeTypes.size == 1 -> uniqueMimeTypes.first()
        uniqueMimeTypes.map { it.substringBefore('/') }.distinct().size == 1 ->
          "${uniqueMimeTypes.first().substringBefore('/')}/*"
        else -> "*/*"
      }
      val shareClipData = ClipData.newUri(
        context.contentResolver,
        "Shared files",
        uris.first(),
      )
      uris.drop(1).forEach { uri ->
        shareClipData.addItem(ClipData.Item(uri))
      }

      val sendIntent = Intent(Intent.ACTION_SEND_MULTIPLE).apply {
        type = mimeType
        putParcelableArrayListExtra(Intent.EXTRA_STREAM, ArrayList(uris))
        if (mimeType == "*/*") {
          putStringArrayListExtra(Intent.EXTRA_MIME_TYPES, ArrayList(uniqueMimeTypes))
        }
        clipData = shareClipData
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      appContext.throwingActivity.startActivity(
        Intent.createChooser(sendIntent, "Share files"),
      )
    }
  }

  private val filesCollection: Uri
    get() = MediaStore.Files.getContentUri("external")

  private val fileColumns = arrayOf(
    MediaStore.MediaColumns._ID,
    MediaStore.MediaColumns.DISPLAY_NAME,
    MediaStore.MediaColumns.SIZE,
    MediaStore.MediaColumns.DATE_MODIFIED,
    MediaStore.MediaColumns.MIME_TYPE,
  )

  private val outputRelativePath =
    "${Environment.DIRECTORY_DOCUMENTS}/PDFToolkit/"

  private fun fileDetails(
    cursor: Cursor?,
    knownUri: Uri? = null,
    positionCursor: Boolean = true,
  ): Map<String, Any> {
    val row = cursor ?: throw IllegalStateException("The saved file could not be verified.")
    if (positionCursor && !row.moveToFirst()) {
      throw IllegalStateException("The saved file could not be verified.")
    }
    return mapOf(
      "uri" to (knownUri ?: ContentUris.withAppendedId(
        filesCollection,
        row.getLong(row.getColumnIndexOrThrow(MediaStore.MediaColumns._ID)),
      )).toString(),
      "name" to row.getString(
        row.getColumnIndexOrThrow(MediaStore.MediaColumns.DISPLAY_NAME),
      ),
      "sizeBytes" to row.getLong(
        row.getColumnIndexOrThrow(MediaStore.MediaColumns.SIZE),
      ),
      "modifiedMs" to row.getLong(
        row.getColumnIndexOrThrow(MediaStore.MediaColumns.DATE_MODIFIED),
      ) * 1000,
      "mimeType" to (
        row.getString(row.getColumnIndexOrThrow(MediaStore.MediaColumns.MIME_TYPE))
          ?: "application/octet-stream"
        ),
    )
  }
}
