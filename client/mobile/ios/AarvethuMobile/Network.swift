import Foundation
import Network
import UIKit

/** Reachability via NWPathMonitor; replaces a third-party netinfo dependency. */
// ObjC runtime name stays "Network"; the Swift class avoids shadowing the module.
@objc(Network)
class AarvethuNetwork: NSObject {
  private let monitor = NWPathMonitor()
  private let queue = DispatchQueue(label: "in.aarvethu.mobile.network")
  private var path: NWPath?

  @objc static func requiresMainQueueSetup() -> Bool { false }

  override init() {
    super.init()
    monitor.pathUpdateHandler = { [weak self] path in self?.path = path }
    monitor.start(queue: queue)
  }

  @objc func getStatus(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    let current = path
    let connected = current?.status == .satisfied
    var type = "unknown"
    if let current = current {
      if current.usesWiFi { type = "wifi" }
      else if current.usesCellular { type = "cellular" }
      else if current.usesWiredEthernet { type = "ethernet" }
      else { type = "other" }
    }
    resolve("{\"connected\":\(connected),\"type\":\"\(type)\"}")
  }
}
