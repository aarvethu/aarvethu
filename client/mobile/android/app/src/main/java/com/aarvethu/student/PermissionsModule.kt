package com.aarvethu.student

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.PermissionAwareActivity
import com.facebook.react.modules.core.PermissionListener

/** Logical permission names shield JS from platform-specific permission strings. */
class PermissionsModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context), PermissionListener {
  private var pending: Promise? = null
  private var requested: String? = null

  override fun getName() = NAME

  private fun androidPermission(permission: String): String? = when (permission) {
    "notifications" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) Manifest.permission.POST_NOTIFICATIONS else null
    "location" -> Manifest.permission.ACCESS_FINE_LOCATION
    "coarseLocation" -> Manifest.permission.ACCESS_COARSE_LOCATION
    "camera" -> Manifest.permission.CAMERA
    "microphone" -> Manifest.permission.RECORD_AUDIO
    else -> null
  }

  @ReactMethod
  fun getPermissionStatus(permission: String, promise: Promise) {
    val android = androidPermission(permission)
    if (android == null) {
      promise.resolve("unavailable")
      return
    }
    promise.resolve(if (ContextCompat.checkSelfPermission(context, android) == PackageManager.PERMISSION_GRANTED) "granted" else "undetermined")
  }

  @ReactMethod
  fun requestPermission(permission: String, promise: Promise) {
    val android = androidPermission(permission)
    if (android == null) {
      promise.resolve("unavailable")
      return
    }
    if (ContextCompat.checkSelfPermission(context, android) == PackageManager.PERMISSION_GRANTED) {
      promise.resolve("granted")
      return
    }
    val activity = currentActivity as? PermissionAwareActivity
    if (activity == null) {
      promise.resolve("denied")
      return
    }
    requested = android
    pending = promise
    activity.requestPermissions(arrayOf(android), REQUEST_CODE, this)
  }

  override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<String>, grantResults: IntArray): Boolean {
    if (requestCode != REQUEST_CODE) {
      return false
    }
    val android = requested
    pending?.resolve(if (android != null && ContextCompat.checkSelfPermission(context, android) == PackageManager.PERMISSION_GRANTED) "granted" else "denied")
    pending = null
    requested = null
    return true
  }

  @ReactMethod
  fun openAppSettings(promise: Promise) {
    try {
      val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
      promise.resolve(null)
    } catch (error: Exception) {
      promise.reject("SETTINGS", error)
    }
  }

  companion object {
    const val NAME = "Permissions"
    private const val REQUEST_CODE = 4803
  }
}
