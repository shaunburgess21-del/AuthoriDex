import AuthenticationServices
import Capacitor
import UIKit

/// Native Sign in with Apple for the iOS shell. Web and Android never call it.
/// JS passes a SHA-256 hex nonce. Supabase later checks that hash against the
/// identity token, using the raw nonce and audience `com.voxdex.app`.
@objc(AppleSignInPlugin)
public class AppleSignInPlugin: CAPPlugin, CAPBridgedPlugin, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    public let identifier = "AppleSignInPlugin"
    public let jsName = "AppleSignIn"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise)
    ]

    private var currentCall: CAPPluginCall?
    private var controller: ASAuthorizationController?

    @objc func signIn(_ call: CAPPluginCall) {
        guard let nonce = call.getString("nonce"), !nonce.isEmpty else {
            call.reject("A hashed nonce is required.", "invalid_nonce")
            return
        }

        DispatchQueue.main.async { [weak self] in
            guard let self else {
                call.reject("Sign in with Apple is unavailable.", "unavailable")
                return
            }
            if self.currentCall != nil {
                call.reject("Sign in with Apple is already in progress.", "in_progress")
                return
            }
            self.start(nonce: nonce, call: call)
        }
    }

    private func start(nonce: String, call: CAPPluginCall) {
        let request = ASAuthorizationAppleIDProvider().createRequest()
        request.requestedScopes = [.fullName, .email]
        request.nonce = nonce

        let authorizationController = ASAuthorizationController(authorizationRequests: [request])
        authorizationController.delegate = self
        authorizationController.presentationContextProvider = self
        currentCall = call
        controller = authorizationController
        authorizationController.performRequests()
    }

    public func authorizationController(
        controller _: ASAuthorizationController,
        didCompleteWithAuthorization authorization: ASAuthorization
    ) {
        let call = takeCall()
        guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential else {
            call?.reject("Apple did not return an identity token.", "no_credential")
            return
        }
        guard let identityToken = utf8String(credential.identityToken) else {
            call?.reject("Apple did not return an identity token.", "no_token")
            return
        }

        var payload: [String: Any] = [
            "identityToken": identityToken,
            "user": credential.user,
        ]
        if let authorizationCode = utf8String(credential.authorizationCode) {
            payload["authorizationCode"] = authorizationCode
        }
        if let email = credential.email {
            payload["email"] = email
        }
        if let givenName = credential.fullName?.givenName {
            payload["givenName"] = givenName
        }
        if let familyName = credential.fullName?.familyName {
            payload["familyName"] = familyName
        }
        call?.resolve(payload)
    }

    public func authorizationController(controller _: ASAuthorizationController, didCompleteWithError error: Error) {
        let call = takeCall()
        if isCancellation(error) {
            call?.reject("The user cancelled sign-in.", "cancelled")
            return
        }
        call?.reject(error.localizedDescription, "auth_error", error)
    }

    /// The Apple sheet is presented from the Capacitor bridge window.
    public func presentationAnchor(for _: ASAuthorizationController) -> ASPresentationAnchor {
        if let window = bridge?.viewController?.view.window ?? bridge?.webView?.window {
            return window
        }
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        for scene in scenes {
            if let window = scene.windows.first(where: { $0.isKeyWindow }) {
                return window
            }
        }
        if let window = scenes.first?.windows.first {
            return window
        }
        return ASPresentationAnchor()
    }

    private func takeCall() -> CAPPluginCall? {
        let call = currentCall
        currentCall = nil
        controller = nil
        return call
    }

    private func isCancellation(_ error: Error) -> Bool {
        let nsError = error as NSError
        return nsError.domain == ASAuthorizationError.errorDomain
            && nsError.code == ASAuthorizationError.canceled.rawValue
    }

    private func utf8String(_ data: Data?) -> String? {
        guard let data, let value = String(data: data, encoding: .utf8), !value.isEmpty else {
            return nil
        }
        return value
    }
}
