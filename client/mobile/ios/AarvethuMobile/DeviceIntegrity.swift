import Foundation
import CryptoKit
import DeviceCheck

/** Nonce-bound App Attest evidence for the gateway's high-value requests. */
@objc(DeviceIntegrity)
class DeviceIntegrity: NSObject {
  @objc static func requiresMainQueueSetup() -> Bool { false }

  @objc func attest(_ nonce: String, resolver resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    guard #available(iOS 14.0, *) else {
      reject("APP_ATTEST_UNAVAILABLE", "App Attest requires iOS 14 or later", nil); return
    }
    let service = DCAppAttestService.shared
    guard service.isSupported else {
      reject("APP_ATTEST_UNAVAILABLE", "App Attest is unavailable on this device", nil); return
    }
    guard let nonceData = nonce.data(using: .utf8) else {
      reject("APP_ATTEST", "Invalid nonce", nil); return
    }
    let hash = Data(SHA256.hash(data: nonceData))
    service.generateKey { keyID, keyError in
      guard let keyID = keyID, keyError == nil else {
        reject("APP_ATTEST_KEY", "Could not create an App Attest key", keyError); return
      }
      service.attestKey(keyID, clientDataHash: hash) { attestation, attestError in
        guard let attestation = attestation, attestError == nil else {
          reject("APP_ATTEST", "Could not attest this device", attestError); return
        }
        let evidence: [String: Any] = ["key_id": keyID, "attestation": attestation.base64EncodedString(), "nonce": nonce]
        if let json = try? JSONSerialization.data(withJSONObject: evidence), let text = String(data: json, encoding: .utf8) {
          resolve(text)
        } else {
          reject("APP_ATTEST", "Could not encode attestation", nil)
        }
      }
    }
  }
}
