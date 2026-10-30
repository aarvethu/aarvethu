package com.aarvethu.student

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import org.json.JSONObject
import java.io.File

/**
 * OS document picker (ACTION_OPEN_DOCUMENT) using only platform APIs, so no
 * picker dependency is added and the binary stays light. The picked file is
 * copied into the app cache and returned as a JSON string of
 * {uri, name, type, size}, or an empty string when cancelled. Native owns OS
 * access only — validation stays on the server (AGENTS.md §3.12).
 */
class DocumentPickerModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context), ActivityEventListener {
  private var pending: Promise? = null

  init {
    context.addActivityEventListener(this)
  }

  override fun getName() = NAME

  @ReactMethod
  fun pickDocument(promise: Promise) {
    val activity = currentActivity
    if (activity == null) {
      promise.resolve("")
      return
    }
    pending = promise
    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
      addCategory(Intent.CATEGORY_OPENABLE)
      type = "*/*"
      putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/pdf", "image/jpeg", "image/png", "image/webp"))
      putExtra(Intent.EXTRA_ALLOW_MULTIPLE, false)
    }
    try {
      activity.startActivityForResult(intent, REQUEST_CODE)
    } catch (error: Exception) {
      pending = null
      promise.reject("DOCUMENT_PICKER", error)
    }
  }

  override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
    if (requestCode != REQUEST_CODE) {
      return
    }
    val promise = pending ?: return
    pending = null
    val uri = data?.data
    if (resultCode != Activity.RESULT_OK || uri == null) {
      promise.resolve("")
      return
    }
    try {
      promise.resolve(copy(uri))
    } catch (error: Exception) {
      promise.reject("DOCUMENT_PICKER", error)
    }
  }

  override fun onNewIntent(intent: Intent) {}

  private fun copy(uri: Uri): String {
    var name = "document"
    var queriedSize = 0L
    context.contentResolver
      .query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)
      ?.use { cursor ->
        if (cursor.moveToFirst()) {
          val nameIndex = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
          if (nameIndex >= 0) {
            name = cursor.getString(nameIndex) ?: name
          }
          val sizeIndex = cursor.getColumnIndex(OpenableColumns.SIZE)
          if (sizeIndex >= 0 && !cursor.isNull(sizeIndex)) {
            queriedSize = cursor.getLong(sizeIndex)
          }
        }
      }
    val extension = name.substringAfterLast('.', "")
    val suffix = if (extension.isNotEmpty()) ".$extension" else ""
    val dest = File(context.cacheDir, "kyc-pick-${System.currentTimeMillis()}$suffix")
    context.contentResolver.openInputStream(uri)?.use { input ->
      dest.outputStream().use { output -> input.copyTo(output) }
    } ?: throw IllegalStateException("Could not read the selected document")
    val payload = JSONObject()
      .put("uri", Uri.fromFile(dest).toString())
      .put("name", name)
      .put("type", context.contentResolver.getType(uri) ?: "")
      .put("size", if (dest.length() > 0) dest.length() else queriedSize)
    return payload.toString()
  }

  companion object {
    const val NAME = "DocumentPicker"
    private const val REQUEST_CODE = 4803
  }
}
