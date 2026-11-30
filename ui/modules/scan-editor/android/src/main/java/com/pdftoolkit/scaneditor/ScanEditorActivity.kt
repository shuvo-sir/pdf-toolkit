package com.pdftoolkit.scaneditor

import android.app.Activity
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Matrix
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Typeface
import android.media.ExifInterface
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import kotlin.math.max
import kotlin.math.min

private const val PICK_IMAGES_REQUEST = 7401
private const val MAX_DOCUMENT_PAGES = 100
private const val STATE_INITIAL_PICKER = "scan_editor_initial_picker"
private const val STATE_PAGES = "scan_editor_pages"

private data class EditorPage(
  var uri: Uri,
  val sourceUri: Uri,
  var name: String,
  val sourceIndex: Int,
  val sourceMimeType: String,
  var edited: Boolean = false,
  var hasUnsavedChanges: Boolean = false,
)

class ScanEditorActivity : Activity() {
  private val pages = mutableListOf<EditorPage>()
  private lateinit var imageView: ImageView
  private lateinit var cropOverlay: CropSelectionView
  private lateinit var pageCounter: TextView
  private lateinit var pageName: TextView
  private lateinit var cropActions: LinearLayout
  private lateinit var toolActions: LinearLayout
  private var currentBitmap: Bitmap? = null
  private var currentIndex = 0
  private var initialPicker = false
  private var brightness = 0
  private var contrast = 1f

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    try {
      if (savedInstanceState == null) {
        val input = intent.getStringExtra(EXTRA_INPUT)
          ?: throw IllegalArgumentException("Editor input is missing.")
        val root = JSONObject(input)
        val encodedPages = root.getJSONArray("pages")
        initialPicker = root.optBoolean("selectFromGallery", false)
        for (index in 0 until encodedPages.length()) {
          val page = encodedPages.getJSONObject(index)
          pages.add(
            EditorPage(
              Uri.parse(page.getString("uri")),
              Uri.parse(page.optString("sourceUri", page.getString("uri"))),
              page.getString("name"),
              index,
              page.getString("mimeType"),
              page.optBoolean("edited", false),
              page.optBoolean("hasUnsavedChanges", false),
            ),
          )
        }
        require(pages.isNotEmpty() || initialPicker) {
          "Choose at least one page to edit."
        }
      } else {
        initialPicker = savedInstanceState.getBoolean(STATE_INITIAL_PICKER)
        currentIndex = savedInstanceState.getInt("scan_editor_current_index", 0)
        val encodedPages = JSONArray(savedInstanceState.getString(STATE_PAGES, "[]"))
        for (index in 0 until encodedPages.length()) {
          val page = encodedPages.getJSONObject(index)
          pages.add(
            EditorPage(
              Uri.parse(page.getString("uri")),
              Uri.parse(page.optString("sourceUri", page.getString("uri"))),
              page.getString("name"),
              page.getInt("sourceIndex"),
              page.optString("sourceMimeType", "image/jpeg"),
              page.optBoolean("edited", false),
              page.optBoolean("hasUnsavedChanges", false),
            ),
          )
        }
      }
      if (initialPicker && pages.isEmpty()) {
        launchPicker(true)
      } else {
        buildEditor()
      }
    } catch (error: Exception) {
      fail(error)
    }
  }

  override fun onSaveInstanceState(outState: Bundle) {
    super.onSaveInstanceState(outState)
    outState.putBoolean(STATE_INITIAL_PICKER, initialPicker)
    outState.putInt("scan_editor_current_index", currentIndex)
    outState.putString(STATE_PAGES, pagesToJson().toString())
  }

  override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
    super.onActivityResult(requestCode, resultCode, data)
    if (requestCode != PICK_IMAGES_REQUEST) return

    if (resultCode != RESULT_OK) {
      if (initialPicker) {
        setResult(RESULT_CANCELED)
        finish()
      }
      return
    }

    try {
      val selectedUris = readSelectedUris(data)
      if (selectedUris.isEmpty()) {
        throw IllegalStateException("Android reported success without selecting any images.")
      }
      require(pages.size + selectedUris.size <= MAX_DOCUMENT_PAGES) {
        "A document can contain up to $MAX_DOCUMENT_PAGES pages."
      }
      selectedUris.forEach { uri ->
        pages.add(EditorPage(uri, uri, displayName(uri), -1, "image/jpeg"))
      }
      initialPicker = false
      buildEditor()
    } catch (error: Exception) {
      fail(error)
    }
  }

  private fun launchPicker(isInitial: Boolean) {
    initialPicker = isInitial
    val picker = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
      addCategory(Intent.CATEGORY_OPENABLE)
      type = "image/*"
      putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
      addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    try {
      startActivityForResult(picker, PICK_IMAGES_REQUEST)
    } catch (error: Exception) {
      fail(IllegalStateException("Android could not open the image picker.", error))
    }
  }

  private fun readSelectedUris(data: Intent?): List<Uri> {
    data ?: return emptyList()
    val selected = mutableListOf<Uri>()
    val clip = data.clipData
    if (clip != null) {
      for (index in 0 until clip.itemCount) {
        clip.getItemAt(index).uri?.let { selected.add(it) }
      }
    } else {
      data.data?.let { selected.add(it) }
    }
    return selected.distinctBy { it.toString() }
  }

  private fun displayName(uri: Uri): String {
    if (uri.scheme == "file") return File(uri.path ?: "").name.ifBlank { "Image" }
    contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
      ?.use { cursor ->
        if (cursor.moveToFirst()) {
          val column = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
          if (column >= 0) cursor.getString(column)?.let { return it }
        }
      }
    return "Image"
  }

  private fun buildEditor() {
    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(12), dp(8), dp(12), dp(8))
      setBackgroundColor(Color.rgb(250, 250, 250))
    }
    root.addView(TextView(this).apply {
      text = "Scan Editor"
      textSize = 22f
      setTypeface(null, Typeface.BOLD)
      setTextColor(Color.BLACK)
      setPadding(dp(4), dp(4), dp(4), dp(8))
    })

    val header = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
    }
    header.addView(Button(this).apply {
      text = "‹"
      contentDescription = "Previous page"
      setOnClickListener { showPage(currentIndex - 1) }
    }, LinearLayout.LayoutParams(dp(54), dp(48)))
    val labels = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    pageCounter = TextView(this).apply {
      textSize = 16f
      gravity = Gravity.CENTER
      setTextColor(Color.BLACK)
    }
    pageName = TextView(this).apply {
      textSize = 12f
      gravity = Gravity.CENTER
      setTextColor(Color.DKGRAY)
      maxLines = 1
    }
    labels.addView(pageCounter)
    labels.addView(pageName)
    header.addView(labels, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
    header.addView(Button(this).apply {
      text = "›"
      contentDescription = "Next page"
      setOnClickListener { showPage(currentIndex + 1) }
    }, LinearLayout.LayoutParams(dp(54), dp(48)))
    root.addView(header)

    val imageFrame = FrameLayout(this)
    imageView = ImageView(this).apply {
      scaleType = ImageView.ScaleType.FIT_CENTER
      adjustViewBounds = false
      setBackgroundColor(Color.rgb(235, 235, 235))
    }
    cropOverlay = CropSelectionView(this)
    imageFrame.addView(imageView, FrameLayout.LayoutParams(-1, -1))
    imageFrame.addView(cropOverlay, FrameLayout.LayoutParams(-1, -1))
    root.addView(imageFrame, LinearLayout.LayoutParams(-1, 0, 1f).apply {
      topMargin = dp(8)
      bottomMargin = dp(8)
    })

    val toolsScroll = HorizontalScrollView(this).apply { isHorizontalScrollBarEnabled = false }
    toolActions = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER
    }
    addTool("Rotate") { rotate() }
    addTool("Crop") { beginCrop() }
    addTool("Grayscale") { applyGrayscale() }
    addTool("Brightness -") { changeBrightness(-20) }
    addTool("Brightness +") { changeBrightness(20) }
    addTool("Contrast -") { changeContrast(-0.15f) }
    addTool("Contrast +") { changeContrast(0.15f) }
    toolsScroll.addView(toolActions)
    root.addView(toolsScroll)

    cropActions = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER
      visibility = View.GONE
    }
    cropActions.addView(Button(this).apply {
      text = "Apply crop"
      setOnClickListener { applyCrop() }
    })
    cropActions.addView(Button(this).apply {
      text = "Cancel crop"
      setOnClickListener { endCrop() }
    })
    root.addView(cropActions)

    val footer = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER
    }
    footer.addView(Button(this).apply {
      text = "Add photos"
      setOnClickListener { launchPicker(false) }
    }, LinearLayout.LayoutParams(0, dp(52), 1f))
    footer.addView(Button(this).apply {
      text = "Cancel"
      setOnClickListener {
        setResult(RESULT_CANCELED)
        finish()
      }
    }, LinearLayout.LayoutParams(0, dp(52), 1f))
    footer.addView(Button(this).apply {
      text = "Next"
      setOnClickListener { finishEditing() }
    }, LinearLayout.LayoutParams(0, dp(52), 1f))
    root.addView(footer)

    setContentView(root)
    cropOverlay.visibility = View.GONE
    showPage(currentIndex)
  }

  private fun addTool(label: String, action: () -> Unit) {
    toolActions.addView(Button(this).apply {
      text = label
      setOnClickListener { action() }
    }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(48)))
  }

  private fun showPage(index: Int) {
    if (pages.isEmpty()) {
      fail(IllegalStateException("The editor has no pages."))
      return
    }
    if (index !in pages.indices) return
    try {
      if (currentBitmap != null) persistWorkingPage()
      currentIndex = index
      brightness = 0
      contrast = 1f
      val previousBitmap = currentBitmap
      currentBitmap = decodeBitmap(pages[currentIndex].uri)
      imageView.setImageBitmap(currentBitmap)
      if (previousBitmap !== currentBitmap && previousBitmap?.isRecycled == false) {
        previousBitmap.recycle()
      }
      imageView.clearColorFilter()
      pageCounter.text = "${currentIndex + 1} / ${pages.size}"
      pageName.text = pages[currentIndex].name
      cropOverlay.visibility = View.GONE
    } catch (error: Exception) {
      fail(error)
    }
  }

  private fun decodeBitmap(uri: Uri): Bitmap {
    val source = contentResolver.openInputStream(uri)
      ?: throw IllegalStateException("Could not open image: $uri")
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    source.use { BitmapFactory.decodeStream(it, null, bounds) }
    if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
      throw IllegalArgumentException("Unsupported or invalid image: $uri")
    }
    var sample = 1
    while (max(bounds.outWidth / sample, bounds.outHeight / sample) > 4096) sample *= 2
    val decodedStream = contentResolver.openInputStream(uri)
      ?: throw IllegalStateException("Could not reopen image: $uri")
    val bitmap = decodedStream.use {
      BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply {
        inSampleSize = sample
        inPreferredConfig = Bitmap.Config.ARGB_8888
      })
    } ?: throw IllegalArgumentException("Android could not decode image: $uri")
    return applyExifOrientation(uri, bitmap)
  }

  private fun applyExifOrientation(uri: Uri, bitmap: Bitmap): Bitmap {
    val orientation = contentResolver.openInputStream(uri)?.use { stream ->
      ExifInterface(stream).getAttributeInt(
        ExifInterface.TAG_ORIENTATION,
        ExifInterface.ORIENTATION_NORMAL,
      )
    } ?: throw IllegalStateException("Could not read image orientation: $uri")
    val matrix = Matrix()
    when (orientation) {
      ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
      ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
      ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
      ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.postScale(-1f, 1f)
      ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.postScale(1f, -1f)
      else -> return bitmap
    }
    return Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
      .also { if (it !== bitmap) bitmap.recycle() }
  }

  private fun rotate() {
    val bitmap = currentBitmap ?: return
    val source = applyEnhancement(bitmap)
    val matrix = Matrix().apply { postRotate(90f) }
    val rotated = Bitmap.createBitmap(source, 0, 0, source.width, source.height, matrix, true)
    if (source !== bitmap) source.recycle()
    replaceBitmap(rotated)
  }

  private fun applyGrayscale() {
    val bitmap = currentBitmap ?: return
    val source = applyEnhancement(bitmap)
    val result = Bitmap.createBitmap(source.width, source.height, Bitmap.Config.ARGB_8888)
    val paint = Paint().apply {
      colorFilter = ColorMatrixColorFilter(ColorMatrix().apply { setSaturation(0f) })
    }
    Canvas(result).drawBitmap(source, 0f, 0f, paint)
    if (source !== bitmap) source.recycle()
    replaceBitmap(result)
  }

  private fun beginCrop() {
    if (currentBitmap == null) return
    cropOverlay.clearSelection()
    cropOverlay.visibility = View.VISIBLE
    cropOverlay.post { cropOverlay.setImageBounds(imageBounds()) }
    cropActions.visibility = View.VISIBLE
    toolActions.visibility = View.GONE
  }

  private fun endCrop() {
    cropOverlay.visibility = View.GONE
    cropActions.visibility = View.GONE
    toolActions.visibility = View.VISIBLE
  }

  private fun imageBounds(): RectF {
    val bitmap = currentBitmap ?: return RectF()
    val scale = min(
      imageView.width.toFloat() / bitmap.width,
      imageView.height.toFloat() / bitmap.height,
    )
    val width = bitmap.width * scale
    val height = bitmap.height * scale
    val left = (imageView.width - width) / 2f
    val top = (imageView.height - height) / 2f
    return RectF(left, top, left + width, top + height)
  }

  private fun applyCrop() {
    val bitmap = currentBitmap ?: return
    val selection = cropOverlay.selection ?: run {
      fail(IllegalArgumentException("Select a crop area before applying the crop."))
      return
    }
    val bounds = imageBounds()
    val scaleX = bitmap.width / bounds.width()
    val scaleY = bitmap.height / bounds.height()
    val left = ((selection.left - bounds.left) * scaleX).toInt().coerceIn(0, bitmap.width - 1)
    val top = ((selection.top - bounds.top) * scaleY).toInt().coerceIn(0, bitmap.height - 1)
    val right = ((selection.right - bounds.left) * scaleX).toInt().coerceIn(left + 1, bitmap.width)
    val bottom = ((selection.bottom - bounds.top) * scaleY).toInt().coerceIn(top + 1, bitmap.height)
    val source = applyEnhancement(bitmap)
    val cropped = Bitmap.createBitmap(source, left, top, right - left, bottom - top)
    if (source !== bitmap && cropped !== source) source.recycle()
    replaceBitmap(cropped)
    endCrop()
  }

  private fun changeBrightness(amount: Int) {
    brightness = (brightness + amount).coerceIn(-100, 100)
    pages[currentIndex].edited = true
    pages[currentIndex].hasUnsavedChanges = true
    updateEnhancementPreview()
  }

  private fun changeContrast(amount: Float) {
    contrast = (contrast + amount).coerceIn(0.4f, 2f)
    pages[currentIndex].edited = true
    pages[currentIndex].hasUnsavedChanges = true
    updateEnhancementPreview()
  }

  private fun updateEnhancementPreview() {
    val matrix = ColorMatrix().apply {
      set(
        floatArrayOf(
          contrast, 0f, 0f, 0f, brightness.toFloat(),
          0f, contrast, 0f, 0f, brightness.toFloat(),
          0f, 0f, contrast, 0f, brightness.toFloat(),
          0f, 0f, 0f, 1f, 0f,
        ),
      )
    }
    imageView.setColorFilter(ColorMatrixColorFilter(matrix))
  }

  private fun replaceBitmap(bitmap: Bitmap) {
    val old = currentBitmap
    currentBitmap = bitmap
    pages[currentIndex].edited = true
    pages[currentIndex].hasUnsavedChanges = true
    if (old !== bitmap && !old?.isRecycled.orFalse()) old?.recycle()
    imageView.setImageBitmap(bitmap)
    imageView.clearColorFilter()
    brightness = 0
    contrast = 1f
  }

  private fun persistWorkingPage() {
    val page = pages[currentIndex]
    if (!page.hasUnsavedChanges) return
    val bitmap = currentBitmap ?: return
    val adjusted = applyEnhancement(bitmap)
    if (adjusted !== bitmap) {
      bitmap.recycle()
      currentBitmap = adjusted
    }
    val file = File(cacheDir, "scan-editor-${currentIndex}-${System.nanoTime()}.png")
    FileOutputStream(file).use { output ->
      if (!currentBitmap!!.compress(Bitmap.CompressFormat.PNG, 100, output)) {
        throw IllegalStateException("Could not save edited page ${currentIndex + 1}.")
      }
    }
    page.uri = Uri.fromFile(file)
    page.hasUnsavedChanges = false
    brightness = 0
    contrast = 1f
    imageView.clearColorFilter()
  }

  private fun applyEnhancement(bitmap: Bitmap): Bitmap {
    if (brightness == 0 && contrast == 1f) return bitmap
    val matrix = ColorMatrix(
      floatArrayOf(
        contrast, 0f, 0f, 0f, brightness.toFloat(),
        0f, contrast, 0f, 0f, brightness.toFloat(),
        0f, 0f, contrast, 0f, brightness.toFloat(),
        0f, 0f, 0f, 1f, 0f,
      ),
    )
    val output = Bitmap.createBitmap(bitmap.width, bitmap.height, Bitmap.Config.ARGB_8888)
    Canvas(output).drawBitmap(bitmap, 0f, 0f, Paint().apply {
      colorFilter = ColorMatrixColorFilter(matrix)
    })
    return output
  }

  private fun finishEditing() {
    try {
      persistWorkingPage()
      val output = JSONArray()
      pages.forEachIndexed { index, page ->
        if (page.sourceIndex >= 0 && !page.edited) {
          output.put(
            JSONObject()
              .put("uri", page.sourceUri.toString())
              .put("name", outputDisplayName(page.name, index, page.sourceMimeType))
              .put("mimeType", page.sourceMimeType)
              .put("sourceIndex", page.sourceIndex),
          )
          return@forEachIndexed
        }
        val bitmap = decodeBitmap(page.uri)
        val file = File(cacheDir, outputName(page.name, index))
        FileOutputStream(file).use { stream ->
          if (!bitmap.compress(Bitmap.CompressFormat.JPEG, 95, stream)) {
            throw IllegalStateException("Could not write edited image ${index + 1}.")
          }
        }
        bitmap.recycle()
        output.put(
          JSONObject()
            .put("uri", Uri.fromFile(file).toString())
            .put("name", outputDisplayName(page.name, index, "image/jpeg"))
            .put("mimeType", "image/jpeg")
            .put("sourceIndex", page.sourceIndex),
        )
      }
      setResult(RESULT_OK, Intent().putExtra(EXTRA_RESULT, output.toString()))
      finish()
    } catch (error: Exception) {
      fail(error)
    }
  }

  private fun outputName(name: String, index: Int): String {
    val base = name.substringBeforeLast('.', name)
      .replace(Regex("[^A-Za-z0-9._-]"), "_")
      .trim('.', '_')
      .ifBlank { "page" }
    return "scan-editor-${index + 1}-${System.nanoTime()}-$base.jpg"
  }

  private fun outputDisplayName(name: String, index: Int, mimeType: String): String {
    val base = name.substringBeforeLast('.', name).ifBlank { "Page ${index + 1}" }
    val extension = if (mimeType == "image/png") "png" else "jpg"
    return "$base.$extension"
  }

  private fun pagesToJson(): JSONArray = JSONArray().apply {
    pages.forEach { page ->
      put(
        JSONObject()
          .put("uri", page.uri.toString())
          .put("sourceUri", page.sourceUri.toString())
          .put("name", page.name)
          .put("sourceIndex", page.sourceIndex)
          .put("sourceMimeType", page.sourceMimeType)
          .put("edited", page.edited)
          .put("hasUnsavedChanges", page.hasUnsavedChanges),
      )
    }
  }

  private fun fail(error: Throwable) {
    if (isFinishing) return
    setResult(
      RESULT_FIRST_USER,
      Intent().putExtra(EXTRA_ERROR, error.message ?: "The editor failed."),
    )
    finish()
  }

  private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

  private fun Boolean?.orFalse(): Boolean = this ?: false

  private inner class CropSelectionView(activity: Activity) : View(activity) {
    private val shade = Paint().apply { color = Color.argb(120, 0, 0, 0) }
    private val border = Paint().apply {
      color = Color.WHITE
      style = Paint.Style.STROKE
      strokeWidth = dp(2).toFloat()
      pathEffect = android.graphics.DashPathEffect(floatArrayOf(dp(8).toFloat(), dp(5).toFloat()), 0f)
    }
    private var startX = 0f
    private var startY = 0f
    private var imageBounds = RectF()
    var selection: RectF? = null
      private set

    init {
      setLayerType(View.LAYER_TYPE_SOFTWARE, null)
      isClickable = true
    }

    fun clearSelection() {
      selection = null
      invalidate()
    }

    fun setImageBounds(bounds: RectF) {
      imageBounds = bounds
      invalidate()
    }

    override fun onDraw(canvas: Canvas) {
      super.onDraw(canvas)
      val rect = selection
      if (rect == null) {
        canvas.drawRect(imageBounds, shade)
      } else {
        canvas.drawRect(0f, 0f, width.toFloat(), rect.top, shade)
        canvas.drawRect(0f, rect.bottom, width.toFloat(), height.toFloat(), shade)
        canvas.drawRect(0f, rect.top, rect.left, rect.bottom, shade)
        canvas.drawRect(rect.right, rect.top, width.toFloat(), rect.bottom, shade)
        canvas.drawRect(rect, border)
      }
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
      when (event.action) {
        MotionEvent.ACTION_DOWN -> {
          startX = event.x.coerceIn(imageBounds.left, imageBounds.right)
          startY = event.y.coerceIn(imageBounds.top, imageBounds.bottom)
          selection = RectF(startX, startY, startX, startY)
          invalidate()
          return true
        }
        MotionEvent.ACTION_MOVE, MotionEvent.ACTION_UP -> {
          val x = event.x.coerceIn(imageBounds.left, imageBounds.right)
          val y = event.y.coerceIn(imageBounds.top, imageBounds.bottom)
          selection = RectF(min(startX, x), min(startY, y), max(startX, x), max(startY, y))
          invalidate()
          return true
        }
      }
      return true
    }
  }
}
