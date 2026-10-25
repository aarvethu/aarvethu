import Foundation
import UIKit
import GoogleSignIn

/**
 * Native Google sign-in on iOS via the Google Sign-In SDK.
 * GIDSignIn.signIn() opens a secure system-controlled Safari view controller or
 * the Google app (embedded webviews are blocked by Google). Returns a JSON
 * string of {idToken, email} to JS; business logic stays on the server.
 */
@objc(GoogleAuth)
class GoogleAuth: NSObject {
  @objc static func requiresMainQueueSetup() -> Bool { true }

  @objc func signInWithGoogle(_ serverClientId: String, iosClientId: String?,
                              resolver resolve: @escaping RCTPromiseResolveBlock,
                              rejecter reject: @escaping RCTPromiseRejectBlock) {
    // React Native may invoke the method off the main thread; UIKit presentation
    // and GIDSignIn must run on the main queue.
    DispatchQueue.main.async {
      guard let presentingViewController = self.rootViewController() else {
        reject("GOOGLE_AUTH", "No presenting view controller available", nil)
        return
      }

      // The iOS client id drives the SDK's OAuth client; serverClientID is the
      // audience the AARVETHU backend verifies. Fall back to the bundle client
      // id (GIDClientID in Info.plist) when only the server id is configured.
      let config = (iosClientId?.isEmpty == false)
        ? GIDConfiguration(clientID: iosClientId!, serverClientID: serverClientId)
        : GIDConfiguration(serverClientID: serverClientId)
      GIDSignIn.sharedInstance.configuration = config

      GIDSignIn.sharedInstance.signIn(withPresenting: presentingViewController) { result, error in
        if let error = error {
          // The user cancelling the picker is a normal outcome, not a crash.
          reject("GOOGLE_AUTH", error.localizedDescription, error)
          return
        }
        guard let user = result?.user, let idToken = user.idToken?.tokenString else {
          reject("GOOGLE_AUTH", "No ID token returned by Google", nil)
          return
        }
        let email = user.profile?.email ?? ""
        let payload: [String: Any] = ["idToken": idToken, "email": email]
        do {
          let data = try JSONSerialization.data(withJSONObject: payload)
          resolve(String(data: data, encoding: .utf8) ?? "{}")
        } catch {
          reject("GOOGLE_AUTH", "Could not encode sign-in result", error)
        }
      }
    }
  }

  private func rootViewController() -> UIViewController? {
    if #available(iOS 13.0, *) {
      return UIApplication.shared.connectedScenes
        .compactMap { ($0 as? UIWindowScene)?.windows.first }
        .first { $0.isKeyWindow }?.rootViewController
    }
    return UIApplication.shared.keyWindow?.rootViewController
  }
}
