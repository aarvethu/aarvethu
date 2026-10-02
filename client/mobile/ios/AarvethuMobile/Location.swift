import Foundation
import CoreLocation

/** CLLocationManager + CLGeocoder. Replaces the web-only browser geolocation. */
@objc(Location)
class Location: NSObject, CLLocationManagerDelegate {
  private let manager = CLLocationManager()
  private var locationResolve: RCTPromiseResolveBlock?
  private var locationReject: RCTPromiseRejectBlock?
  private var permissionResolve: RCTPromiseResolveBlock?

  @objc static func requiresMainQueueSetup() -> Bool { true }

  override init() {
    super.init()
    manager.delegate = self
    manager.desiredAccuracy = kCLLocationAccuracyHundredMeters
  }

  private func statusString() -> String {
    switch manager.authorizationStatus {
    case .authorizedWhenInUse, .authorizedAlways: return "granted"
    case .denied, .restricted: return "denied"
    default: return "undetermined"
    }
  }

  @objc func getPermissionStatus(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    resolve(statusString())
  }

  @objc func requestPermission(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    if manager.authorizationStatus == .notDetermined {
      permissionResolve = resolve
      manager.requestWhenInUseAuthorization()
    } else {
      resolve(statusString())
    }
  }

  @objc func getCurrentPosition(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    let status = manager.authorizationStatus
    guard status == .authorizedWhenInUse || status == .authorizedAlways else {
      reject("LOCATION_PERMISSION", "Location permission is required", nil); return
    }
    locationResolve = resolve
    locationReject = reject
    manager.requestLocation()
  }

  @objc func reverseGeocode(_ latitude: Double, longitude: Double, resolver resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    CLGeocoder().reverseGeocodeLocation(CLLocation(latitude: latitude, longitude: longitude)) { placemarks, error in
      if let error = error {
        reject("GEOCODE", "Could not reverse geocode", error); return
      }
      let place = placemarks?.first
      let payload: [String: Any] = [
        "state": place?.administrativeArea ?? "",
        "district": place?.subAdministrativeArea ?? place?.locality ?? "",
        "city": place?.locality ?? place?.subAdministrativeArea ?? "",
      ]
      if let json = try? JSONSerialization.data(withJSONObject: payload), let text = String(data: json, encoding: .utf8) {
        resolve(text)
      } else {
        resolve("{}")
      }
    }
  }

  func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard let location = locations.last else { return }
    locationResolve?(String(format: "{\"latitude\":%f,\"longitude\":%f}", location.coordinate.latitude, location.coordinate.longitude))
    locationResolve = nil
    locationReject = nil
  }

  func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
    locationReject?("LOCATION", "Could not determine location", error)
    locationResolve = nil
    locationReject = nil
  }

  func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    permissionResolve?(statusString())
    permissionResolve = nil
  }
}
