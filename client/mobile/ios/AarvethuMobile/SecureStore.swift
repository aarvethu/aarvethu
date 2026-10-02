import Foundation
import Security

/** Keychain token vault. ThisDeviceOnly items never enter device backups. */
@objc(SecureStore)
class SecureStore: NSObject {
  private let service = "in.aarvethu.mobile.auth"

  @objc static func requiresMainQueueSetup() -> Bool { false }

  private func query(_ key: String) -> [String: Any] {
    [kSecClass as String: kSecClassGenericPassword,
     kSecAttrService as String: service,
     kSecAttrAccount as String: key]
  }

  @objc func get(_ key: String, resolver resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.global(qos: .utility).async {
      var query = self.query(key)
      query[kSecReturnData as String] = true
      query[kSecMatchLimit as String] = kSecMatchLimitOne
      var result: CFTypeRef?
      let status = SecItemCopyMatching(query as CFDictionary, &result)
      if status == errSecItemNotFound { resolve(nil); return }
      guard status == errSecSuccess, let data = result as? Data else {
        reject("SECURE_STORE_READ", "Keychain read failed", nil); return
      }
      resolve(String(data: data, encoding: .utf8))
    }
  }

  @objc func set(_ key: String, value: String, resolver resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.global(qos: .utility).async {
      let query = self.query(key)
      SecItemDelete(query as CFDictionary)
      var item = query
      item[kSecValueData as String] = value.data(using: .utf8)
      item[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
      let status = SecItemAdd(item as CFDictionary, nil)
      if status == errSecSuccess { resolve(nil) } else { reject("SECURE_STORE_WRITE", "Keychain write failed", nil) }
    }
  }

  @objc func remove(_ key: String, resolver resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.global(qos: .utility).async {
      let status = SecItemDelete(self.query(key) as CFDictionary)
      if status == errSecSuccess || status == errSecItemNotFound { resolve(nil) } else { reject("SECURE_STORE_REMOVE", "Keychain delete failed", nil) }
    }
  }
}
