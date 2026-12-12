/**
 * Native Sign in with Apple is iOS-only.
 * The nonce pair is what Supabase checks, and a dismissed Apple sheet
 * must not toast. Web and Android keep the existing Google path.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  APPLE_RAW_NONCE_BYTES,
  createAppleRawNonce,
  isAppleSignInCancel,
  isAppleSignInPlatform,
  sha256Hex,
} from "../client/src/lib/appleSignIn";

const SHA256_ABC = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";

test("raw nonce is crypto-random hex and not a reused value", () => {
  const first = createAppleRawNonce();
  const second = createAppleRawNonce();
  assert.equal(first.length, APPLE_RAW_NONCE_BYTES * 2);
  assert.equal(second.length, APPLE_RAW_NONCE_BYTES * 2);
  assert.match(first, /^[0-9a-f]+$/);
  assert.match(second, /^[0-9a-f]+$/);
  assert.notEqual(first, second);
});

test("sha256Hex is the lowercase hex digest Apple and Supabase compare", async () => {
  assert.equal(await sha256Hex("abc"), SHA256_ABC);
  const raw = createAppleRawNonce();
  const hashed = await sha256Hex(raw);
  assert.equal(hashed, await sha256Hex(raw));
  assert.equal(hashed.length, 64);
  assert.match(hashed, /^[0-9a-f]{64}$/);
  assert.notEqual(hashed, raw);
});

test("only the exact ios platform offers Sign in with Apple", () => {
  assert.equal(isAppleSignInPlatform("ios"), true);
  for (const platform of ["iOS", "IOS", "android", "web", ""]) {
    assert.equal(isAppleSignInPlatform(platform), false);
  }
});

test("a dismissed Apple sheet is a cancel and other errors are not", () => {
  assert.equal(
    isAppleSignInCancel({ code: "cancelled", message: "The user cancelled sign-in." }),
    true,
  );
  assert.equal(isAppleSignInCancel({ code: "canceled" }), true);
  assert.equal(isAppleSignInCancel({ message: "The user cancelled sign-in." }), true);
  assert.equal(
    isAppleSignInCancel({
      message:
        "The operation couldn’t be completed. (com.apple.AuthenticationServices.AuthorizationError error 1001.)",
    }),
    true,
  );

  assert.equal(isAppleSignInCancel({ code: "auth_error", message: "Sign in failed." }), false);
  assert.equal(isAppleSignInCancel({ code: "invalid_nonce", message: "A hashed nonce is required." }), false);
  assert.equal(isAppleSignInCancel({ code: "in_progress", message: "Sign in with Apple is already in progress." }), false);
  assert.equal(isAppleSignInCancel({ message: "Failed to fetch" }), false);
  assert.equal(isAppleSignInCancel("cancelled"), false);
  assert.equal(isAppleSignInCancel(null), false);
});

test("iOS project enables Sign in with Apple and the login card uses the native token", () => {
  const entitlements = readFileSync(new URL("../ios/App/App/App.entitlements", import.meta.url), "utf8");
  const project = readFileSync(new URL("../ios/App/App.xcodeproj/project.pbxproj", import.meta.url), "utf8");
  const plugin = readFileSync(new URL("../ios/App/App/AppleSignInPlugin.swift", import.meta.url), "utf8");
  const bridge = readFileSync(new URL("../ios/App/App/VoxDexBridgeViewController.swift", import.meta.url), "utf8");
  const login = readFileSync(new URL("../client/src/pages/LoginPage.tsx", import.meta.url), "utf8");

  assert.match(entitlements, /<key>com\.apple\.developer\.applesignin<\/key>[\s\S]*<string>Default<\/string>/);
  assert.equal(project.match(/CODE_SIGN_ENTITLEMENTS = App\/App\.entitlements;/g)?.length, 2);
  assert.match(project, /AppleSignInPlugin\.swift in Sources/);
  assert.match(project, /App\.entitlements/);

  assert.match(plugin, /ASAuthorizationAppleIDProvider/);
  assert.match(plugin, /requestedScopes = \[\.fullName, \.email\]/);
  assert.match(plugin, /request\.nonce = nonce/);
  assert.match(plugin, /ASAuthorizationError\.canceled/);
  assert.match(plugin, /"cancelled"/);
  assert.match(plugin, /bridge\?\.viewController\?\.view\.window/);
  assert.match(bridge, /registerPluginInstance\(AppleSignInPlugin\(\)\)/);
  assert.match(bridge, /registerPluginInstance\(AsWebAuthPlugin\(\)\)/);

  const appleButton = login.indexOf('data-testid="button-apple-signin"');
  const googleButton = login.indexOf('data-testid="button-google-signin"');
  assert.ok(appleButton > 0 && googleButton > appleButton);
  assert.match(login, /isAppleSignInAvailable\(\)/);
  assert.match(login, /provider:\s*"apple"/);
  assert.match(login, /signInWithIdToken/);
  assert.match(login, /nonce:\s*rawNonce/);
  assert.match(login, /isAppleSignInCancel\(error\)/);
  assert.match(login, /provider:\s*"google"/);
  assert.match(login, /signInWithOAuth/);
});
