package com.aarvethu.student

import android.os.Build
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import org.json.JSONObject
import java.io.File

/** App/build metadata and a root signal that feeds the attestation decision. */
class DeviceModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName() = NAME

  @ReactMethod
  fun getInfo(promise: Promise) {
    try {
      @Suppress("DEPRECATION")
      val info = context.packageManager.getPackageInfo(context.packageName, 0)
      val buildNumber = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) info.longVersionCode else info.versionCode.toLong()
      val payload = JSONObject()
        .put("appVersion", info.versionName ?: "")
        .put("buildNumber", buildNumber.toString())
        .put("isRooted", isRooted())
      promise.resolve(payload.toString())
    } catch (error: Exception) {
      promise.reject("DEVICE", error)
    }
  }

  private fun isRooted(): Boolean {
    if (Build.TAGS?.contains("test-keys") == true) {
      return true
    }
    return listOf("/system/app/Superuser.apk", "/system/xbin/su", "/system/bin/su", "/sbin/su").any { File(it).exists() }
  }

  companion object {
    const val NAME = "Device"
  }
}
