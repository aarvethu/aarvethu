package com.aarvethu.student

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.location.Geocoder
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Looper
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.PermissionAwareActivity
import com.facebook.react.modules.core.PermissionListener
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.util.Locale

/**
 * Platform location + reverse geocoding using only OS APIs (no Play Services /
 * community library), keeping the binary lighter. Returns JSON strings.
 */
class LocationModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context), PermissionListener {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  private val manager get() = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
  private var pending: Promise? = null

  override fun getName() = NAME

  private fun granted(): Boolean =
    ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
      ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

  @ReactMethod
  fun getPermissionStatus(promise: Promise) = promise.resolve(if (granted()) "granted" else "undetermined")

  @ReactMethod
  fun requestPermission(promise: Promise) {
    if (granted()) {
      promise.resolve("granted")
      return
    }
    val activity = currentActivity as? PermissionAwareActivity
    if (activity == null) {
      promise.resolve("denied")
      return
    }
    pending = promise
    activity.requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), REQUEST_CODE, this)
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
  fun getCurrentPosition(promise: Promise) {
    if (!granted()) {
      promise.reject("LOCATION_PERMISSION", "Location permission is required")
      return
    }
    val last = lastKnown()
    if (last != null) {
      promise.resolve(json(last.latitude, last.longitude))
      return
    }
    requestSingle(promise)
  }

  private fun lastKnown(): Location? {
    val providers = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER)
    return providers.mapNotNull { runCatching { manager.getLastKnownLocation(it) }.getOrNull() }.maxByOrNull { it.time }
  }

  private fun requestSingle(promise: Promise) {
    val provider = when {
      manager.isProviderEnabled(LocationManager.NETWORK_PROVIDER) -> LocationManager.NETWORK_PROVIDER
      manager.isProviderEnabled(LocationManager.GPS_PROVIDER) -> LocationManager.GPS_PROVIDER
      else -> {
        promise.reject("LOCATION_UNAVAILABLE", "No location provider is enabled")
        return
      }
    }
    val listener = object : LocationListener {
      override fun onLocationChanged(location: Location) {
        runCatching { manager.removeUpdates(this) }
        promise.resolve(json(location.latitude, location.longitude))
      }
    }
    try {
      manager.requestLocationUpdates(provider, 0L, 0f, listener, Looper.getMainLooper())
    } catch (error: Exception) {
      promise.reject("LOCATION", error)
    }
  }

  @ReactMethod
  fun reverseGeocode(latitude: Double, longitude: Double, promise: Promise) {
    scope.launch {
      try {
        @Suppress("DEPRECATION")
        val address = Geocoder(context, Locale.getDefault()).getFromLocation(latitude, longitude, 1)?.firstOrNull()
        val payload = JSONObject()
        if (address != null) {
          payload
            .put("state", address.adminArea ?: "")
            .put("district", address.subAdminArea ?: address.locality ?: "")
            .put("city", address.locality ?: address.subAdminArea ?: "")
        }
        promise.resolve(payload.toString())
      } catch (error: Exception) {
        promise.reject("GEOCODE", error)
      }
    }
  }

  private fun json(latitude: Double, longitude: Double) = JSONObject().put("latitude", latitude).put("longitude", longitude).toString()

  companion object {
    const val NAME = "Location"
    private const val REQUEST_CODE = 4802
  }
}
