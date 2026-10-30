package com.aarvethu.student

import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/** Keystore-backed token vault. All IO leaves the RN UI thread. */
class SecureStoreModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  private val preferences by lazy {
    val masterKey = MasterKey.Builder(context).setKeyScheme(MasterKey.KeyScheme.AES256_GCM).build()
    EncryptedSharedPreferences.create(
      context,
      "aarvethu_secure_store",
      masterKey,
      EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
      EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
    )
  }

  override fun getName() = NAME

  @ReactMethod
  fun get(key: String, promise: Promise) {
    scope.launch {
      try { promise.resolve(preferences.getString(key, null)) } catch (error: Exception) { promise.reject("SECURE_STORE_READ", error) }
    }
  }

  @ReactMethod
  fun set(key: String, value: String, promise: Promise) {
    scope.launch {
      try { preferences.edit().putString(key, value).commit(); promise.resolve(null) } catch (error: Exception) { promise.reject("SECURE_STORE_WRITE", error) }
    }
  }

  @ReactMethod
  fun remove(key: String, promise: Promise) {
    scope.launch {
      try { preferences.edit().remove(key).commit(); promise.resolve(null) } catch (error: Exception) { promise.reject("SECURE_STORE_REMOVE", error) }
    }
  }

  companion object { const val NAME = "SecureStore" }
}
