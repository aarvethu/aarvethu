package com.aarvethu.student

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.google.android.play.core.integrity.IntegrityManagerFactory
import com.google.android.play.core.integrity.IntegrityTokenRequest

/** Requests nonce-bound Play Integrity evidence; the gateway validates the token. */
class IntegrityModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName() = NAME

  @ReactMethod
  fun attest(nonce: String, promise: Promise) {
    try {
      IntegrityManagerFactory.create(context)
        .requestIntegrityToken(IntegrityTokenRequest.builder().setNonce(nonce).build())
        .addOnSuccessListener { response -> promise.resolve(response.token()) }
        .addOnFailureListener { error -> promise.reject("DEVICE_INTEGRITY", error) }
    } catch (error: Exception) { promise.reject("DEVICE_INTEGRITY", error) }
  }

  companion object { const val NAME = "DeviceIntegrity" }
}
