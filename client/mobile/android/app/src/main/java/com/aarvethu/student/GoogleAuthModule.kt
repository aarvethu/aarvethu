package com.aarvethu.student

import android.util.Base64
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.json.JSONObject

/**
 * Native Google sign-in on Android via the Credential Manager API.
 *
 * The OS pops up the Google account picker; on success the app receives a
 * Google ID-token JWT which it hands to the AARVETHU session-mint bridge.
 * Business logic stays on the server — this module only returns primitives
 * (a JSON string of {idToken, email}) to JS (AGENTS.md §3.12).
 */
class GoogleAuthModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

  override fun getName() = NAME

  override fun invalidate() {
    scope.cancel()
    super.invalidate()
  }

  @ReactMethod
  fun signInWithGoogle(serverClientId: String, iosClientId: String?, promise: Promise) {
    if (serverClientId.isBlank()) {
      promise.reject("GOOGLE_AUTH", "Google sign-in is not configured", null)
      return
    }
    val activity = context.currentActivity
      ?: run {
        promise.reject("GOOGLE_AUTH", "No foreground activity available", null)
        return
      }
    scope.launch {
      try {
        val option = GetGoogleIdOption.Builder()
          .setServerClientId(serverClientId)
          .setFilterByAuthorizedAccounts(false)
          .setAutoSelectEnabled(false)
          .build()
        val request = GetCredentialRequest.Builder()
          .addCredentialOption(option)
          .build()
        val response = CredentialManager.create(activity).getCredential(activity, request)
        val credential = response.credential
        val googleCredential = when {
          credential is GoogleIdTokenCredential -> credential
          credential is CustomCredential &&
            credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL ->
            GoogleIdTokenCredential.createFrom(credential.data)
          else -> null
        }
        if (googleCredential == null) {
          promise.reject("GOOGLE_AUTH", "Unexpected credential type", null)
          return@launch
        }
        val payload = JSONObject()
          .put("idToken", googleCredential.idToken)
          .put("email", emailFromIdToken(googleCredential.idToken))
        promise.resolve(payload.toString())
      } catch (e: Exception) {
        promise.reject("GOOGLE_AUTH", e.message ?: "Google sign-in failed", e)
      }
    }
  }

  /** The SDK does not expose the email directly; read it from the JWT payload. */
  private fun emailFromIdToken(idToken: String): String {
    return try {
      val parts = idToken.split(".")
      if (parts.size < 2) {
        ""
      } else {
        val json = String(
          Base64.decode(parts[1], Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING),
        )
        JSONObject(json).optString("email", "")
      }
    } catch (_: Exception) {
      ""
    }
  }

  companion object {
    const val NAME = "GoogleAuth"
  }
}
