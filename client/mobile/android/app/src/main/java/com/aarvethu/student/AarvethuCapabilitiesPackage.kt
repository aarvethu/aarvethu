package com.aarvethu.student

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

/**
 * OS-capability modules (notifications, location, permissions, network, device).
 * Kept separate from [AarvethuSecurityPackage] so the security intent surface
 * stays small and auditable. Native owns OS state only — never business logic.
 */
class AarvethuCapabilitiesPackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
    listOf(
      NotificationsModule(context),
      LocationModule(context),
      PermissionsModule(context),
      NetworkModule(context),
      DeviceModule(context),
      GoogleAuthModule(context),
      DocumentPickerModule(context),
    )

  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
