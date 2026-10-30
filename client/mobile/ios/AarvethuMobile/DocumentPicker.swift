import Foundation
import UIKit
import UniformTypeIdentifiers

/** UIDocumentPickerViewController. Replaces the web-only <input type="file">. */
@objc(DocumentPicker)
class DocumentPicker: NSObject, UIDocumentPickerDelegate {
  private var resolver: RCTPromiseResolveBlock?
  private var rejecter: RCTPromiseRejectBlock?

  @objc static func requiresMainQueueSetup() -> Bool { true }

  @objc func pickDocument(_ resolve: @escaping RCTPromiseResolveBlock, rejecter reject: @escaping RCTPromiseRejectBlock) {
    DispatchQueue.main.async {
      guard let root = UIApplication.shared.keyWindow?.rootViewController else {
        reject("DOCUMENT_PICKER", "No root view controller available", nil); return
      }
      var types: [UTType] = [.pdf, .jpeg, .png]
      if let webp = UTType("org.webmproject.webp") { types.append(webp) }
      let picker = UIDocumentPickerViewController(forOpeningContentTypes: types, asCopy: true)
      picker.delegate = self
      picker.allowsMultipleSelection = false
      self.resolver = resolve
      self.rejecter = reject
      root.present(picker, animated: true)
    }
  }

  func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
    guard let url = urls.first else { finish(""); return }
    let scoped = url.startAccessingSecurityScopedResource()
    defer { if scoped { url.stopAccessingSecurityScopedResource() } }
    do {
      let dest = try copyToTemporary(url)
      let payload: [String: Any] = [
        "uri": "file://" + dest.path,
        "name": url.lastPathComponent,
        "type": DocumentPicker.mime(for: url.pathExtension),
        "size": fileSize(dest),
      ]
      let data = try JSONSerialization.data(withJSONObject: payload)
      finish(String(data: data, encoding: .utf8) ?? "")
    } catch {
      rejecter?("DOCUMENT_PICKER", "Could not read the selected document", error)
      clear()
    }
  }

  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
    finish("")
  }

  private func copyToTemporary(_ url: URL) throws -> URL {
    let dest = FileManager.default.temporaryDirectory
      .appendingPathComponent("kyc-pick-\(Int(Date().timeIntervalSince1970 * 1000))-\(url.lastPathComponent)")
    if FileManager.default.fileExists(atPath: dest.path) { try FileManager.default.removeItem(at: dest) }
    try FileManager.default.copyItem(at: url, to: dest)
    return dest
  }

  private func fileSize(_ url: URL) -> Int {
    let values = try? url.resourceValues(forKeys: [.fileSizeKey])
    return values?.fileSize ?? 0
  }

  private func finish(_ value: String) {
    resolver?(value)
    clear()
  }

  private func clear() {
    resolver = nil
    rejecter = nil
  }

  private static func mime(for pathExtension: String) -> String {
    switch pathExtension.lowercased() {
    case "pdf": return "application/pdf"
    case "jpg", "jpeg": return "image/jpeg"
    case "png": return "image/png"
    case "webp": return "image/webp"
    default: return "application/octet-stream"
    }
  }
}
