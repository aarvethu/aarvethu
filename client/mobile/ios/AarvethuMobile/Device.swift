import Foundation
import UIKit

/** App/build metadata and a jailbreak signal that feeds attestation. */
@objc(Device)
class Device: NSObject {
  @objc static func requiresMainQueueSetup() -> Bool { false }

  @objc func getInfo(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    let info = Bundle.main.infoDictionary
    let version = info?["CFBundleShortVersionString"] as? String ?? ""
    let build = info?["CFBundleVersion"] as? String ?? ""
    let payload: [String: Any] = ["appVersion": version, "buildNumber": build, "isRooted": isJailbroken()]
    if let json = try? JSONSerialization.data(withJSONObject: payload), let text = String(data: json, encoding: .utf8) {
      resolve(text)
    } else {
      resolve("{}")
    }
  }

  private func isJailbroken() -> Bool {
    #if targetEnvironment(simulator)
    return false
    #else
    let paths = ["/Applications/Cydia.app", "/Library/MobileSubstrate/MobileSubstrate.dylib", "/bin/bash", "/usr/sbin/sshd", "/etc/apt", "/private/var/lib/apt/"]
    if paths.contains(where: { FileManager.default.fileExists(atPath: $0) }) { return true }
    if let cydia = URL(string: "cydia://package/com.example.package") { return UIApplication.shared.canOpenURL(cydia) }
    return false
    #endif
  }
}
