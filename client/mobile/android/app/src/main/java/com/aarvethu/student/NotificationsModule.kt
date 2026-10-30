package com.aarvethu.student

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.PermissionAwareActivity
import com.facebook.react.modules.core.PermissionListener

/** OS notification permission and local posting. Best-effort, no business logic. */
class NotificationsModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context), PermissionListener {
  private var pending: Promise? = null

  override fun getName() = NAME

  private fun granted(): Boolean =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
    } else {
      NotificationManagerCompat.from(context).areNotificationsEnabled()
    }

  @ReactMethod
  fun getPermissionStatus(promise: Promise) = promise.resolve(if (granted()) "granted" else "undetermined")

  @ReactMethod
  fun requestPermission(promise: Promise) {
    if (granted()) {
      promise.resolve("granted")
      return
    }
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
      promise.resolve("denied")
      return
    }
    val activity = currentActivity as? PermissionAwareActivity
    if (activity == null) {
      promise.resolve("denied")
      return
    }
    pending = promise
    activity.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQUEST_CODE, this)
  }

  override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<String>, grantResults: IntArray): Boolean {
    if (requestCode != REQUEST_CODE) {
      return false
    }
    pending?.resolve(if (granted()) "granted" else "denied")
    pending = null
    return true
  }

  @ReactMethod
  fun postLocalNotification(title: String, body: String, promise: Promise) {
    try {
      if (!granted()) {
        promise.resolve(null)
        return
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val manager = context.getSystemService(NotificationManager::class.java)
        if (manager.getNotificationChannel(CHANNEL_ID) == null) {
          manager.createNotificationChannel(NotificationChannel(CHANNEL_ID, "AARVETHU updates", NotificationManager.IMPORTANCE_DEFAULT))
        }
      }
      val icon = context.applicationInfo.icon
      val notification = NotificationCompat.Builder(context, CHANNEL_ID)
        .setSmallIcon(if (icon != 0) icon else android.R.drawable.ic_dialog_info)
        .setContentTitle(title)
        .setContentText(body)
        .setAutoCancel(true)
        .setPriority(NotificationCompat.PRIORITY_DEFAULT)
        .build()
      NotificationManagerCompat.from(context).notify((System.currentTimeMillis() % Int.MAX_VALUE).toInt(), notification)
      promise.resolve(null)
    } catch (error: Exception) {
      promise.reject("NOTIFICATIONS", error)
    }
  }

  companion object {
    const val NAME = "Notifications"
    private const val CHANNEL_ID = "aarvethu_default"
    private const val REQUEST_CODE = 4801
  }
}
