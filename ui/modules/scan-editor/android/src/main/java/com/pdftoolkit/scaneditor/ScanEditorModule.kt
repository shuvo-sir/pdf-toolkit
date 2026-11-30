package com.pdftoolkit.scaneditor

import android.content.Context
import android.content.Intent
import expo.modules.kotlin.Promise
import expo.modules.kotlin.activityresult.AppContextActivityResultContract
import expo.modules.kotlin.activityresult.AppContextActivityResultLauncher
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONArray
import org.json.JSONObject
import java.io.Serializable

internal const val EXTRA_INPUT = "scan_editor_input"
internal const val EXTRA_RESULT = "scan_editor_result"
internal const val EXTRA_ERROR = "scan_editor_error"
private const val MAX_DOCUMENT_PAGES = 100

private data class ScanEditorResult(
  val status: String,
  val payload: String? = null,
) : Serializable

private class ScanEditorContract : AppContextActivityResultContract<String, ScanEditorResult> {
  override fun createIntent(context: Context, input: String): Intent =
    Intent(context, ScanEditorActivity::class.java).putExtra(EXTRA_INPUT, input)

  override fun parseResult(input: String, resultCode: Int, intent: Intent?): ScanEditorResult {
    return when (resultCode) {
      android.app.Activity.RESULT_OK ->
        ScanEditorResult("success", intent?.getStringExtra(EXTRA_RESULT))
      android.app.Activity.RESULT_CANCELED -> ScanEditorResult("cancelled")
      android.app.Activity.RESULT_FIRST_USER ->
        ScanEditorResult("error", intent?.getStringExtra(EXTRA_ERROR) ?: "The editor failed.")
      else -> ScanEditorResult("error", "The editor returned an unexpected result.")
    }
  }
}

class ScanEditorModule : Module() {
  private lateinit var editorLauncher: AppContextActivityResultLauncher<String, ScanEditorResult>

  override fun definition() = ModuleDefinition {
    Name("ScanEditor")

    RegisterActivityContracts {
      editorLauncher = registerForActivityResult(ScanEditorContract())
    }

    AsyncFunction("openEditor") { pages: List<Map<String, String>>,
                                  selectFromGallery: Boolean,
                                  promise: Promise ->
      try {
        require(pages.size <= MAX_DOCUMENT_PAGES) {
          "A document can contain up to $MAX_DOCUMENT_PAGES pages."
        }
        require(pages.isNotEmpty() || selectFromGallery) {
          "Choose at least one page to edit."
        }
        val input = JSONArray()
        pages.forEachIndexed { index, page ->
          val uri = page["uri"]?.takeIf { it.isNotBlank() }
            ?: throw IllegalArgumentException("Page ${index + 1} has no URI.")
          val name = page["name"]?.takeIf { it.isNotBlank() } ?: "Page ${index + 1}"
          val mimeType = page["mimeType"]
            ?.takeIf { it == "image/jpeg" || it == "image/png" }
            ?: throw IllegalArgumentException("Page ${index + 1} has an unsupported image type.")
          input.put(
            JSONObject()
              .put("uri", uri)
              .put("name", name)
              .put("mimeType", mimeType),
          )
        }

        val encodedInput = JSONObject()
          .put("pages", input)
          .put("selectFromGallery", selectFromGallery)
          .toString()
        editorLauncher.launch(encodedInput) { result ->
          try {
            when (result.status) {
              "cancelled" -> promise.resolve(null)
              "error" -> promise.reject(
                "E_SCAN_EDITOR",
                result.payload ?: "The editor failed.",
                null,
              )
              "success" -> {
                val encoded = result.payload
                  ?: throw IllegalStateException("The editor returned no page data.")
                val output = JSONArray(encoded)
                val pagesResult = (0 until output.length()).map { index ->
                  val page = output.getJSONObject(index)
                  mapOf(
                    "uri" to page.getString("uri"),
                    "name" to page.getString("name"),
                    "mimeType" to page.getString("mimeType"),
                    "sourceIndex" to page.getInt("sourceIndex"),
                  )
                }
                promise.resolve(pagesResult)
              }
              else -> throw IllegalStateException("The editor returned an invalid status.")
            }
          } catch (error: Exception) {
            promise.reject("E_SCAN_EDITOR", error.message ?: "The editor failed.", error)
          }
        }
      } catch (error: Exception) {
        promise.reject("E_SCAN_EDITOR", error.message ?: "The editor failed.", error)
      }
    }
  }
}
