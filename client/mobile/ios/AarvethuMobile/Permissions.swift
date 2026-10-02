import Foundation
import AVFoundation
import CoreLocation
import UserNotifications
import UIKit

/** Generic permission surface + OS settings deep link. */
@objc(Permissions)
class Permissions: NSObject, CLLocationManagerDelegate {
  private let locationManager = CLLocationManager()
  private var locationResolve: RCTPromiseResolveBlock?

  @objc static func requiresMainQueueSetup() -> Bool { true }

  override init() {
    super.init()
    locationManager.delegate = self
  }

  private func notificationStatus(_ completion: @escaping (String) -> Void) {
    UNUserNotificationCenter.current().getNotificationSettings { settings in
      switch settings.authorizationStatus {
      case .authorized, .provisional, .ephemeral: completion("granted")
      case .denied: completion("denied")
      default: completion("undetermined")
      }
    }
  }

  private func authString(_ status: AVAuthorizationStatus) -> String {
    switch status {
    case .authorized: return "granted"
    case .denied, .restricted: return "denied"
    default: return "undetermined"
    }
  }

  private func cameraStatus() -> String { authString(AVCaptureDevice.authorizationStatus(for: .video)) }
  private func microphoneStatus() -> String { authString(AVCaptureDevice.authorizationStatus(for: .audio)) }

  private func locationStatus() -> String {
    switch locationManager.authorizationStatus {
    case .authorizedWhenInUse, .authorizedAlways: return "granted"
    case .denied, .restricted: return "denied"
    default: return "undetermined"
    }
  }

  @objc func getPermissionStatus(_ permission: String, resolver resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    switch permission {
    case "notifications": notificationStatus { resolve($0) }
    case "camera": resolve(cameraStatus())
    case "microphone": resolve(microphoneStatus())
    case "location", "coarseLocation": resolve(locationStatus())
    default: resolve("unavailable")
    }
  }

  @objc func requestPermission(_ permission: String, resolver resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    switch permission {
    case "notifications":
      UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .badge, .sound]) { _, _ in self.notificationStatus { resolve($0) } }
    case "camera":
      AVCaptureDevice.requestAccess(for: .video) { _ in resolve(self.cameraStatus()) }
    case "microphone":
      AVCaptureDevice.requestAccess(for: .audio) { _ in resolve(self.microphoneStatus()) }
    case "location", "coarseLocation":
      if locationManager.authorizationStatus == .notDetermined {
        locationResolve = resolve
        locationManager.requestWhenInUseAuthorization()
      } else {
        resolve(locationStatus())
      }
    default:
      resolve("unavailable")
    }
  }

  func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    locationResolve?(locationStatus())
    locationResolve = nil
  }

  @objc func openAppSettings(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      guard let url = URL(string: UIApplication.openSettingsURLString), UIApplication.shared.canOpenURL(url) else {
        reject("SETTINGS", "Settings are unavailable", nil); return
      }
      UIApplication.shared.open(url, options: [:]) { _ in resolve(nil) }
    }
  }
}
