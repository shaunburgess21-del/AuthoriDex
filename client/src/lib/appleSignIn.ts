import { Capacitor, registerPlugin } from "@capacitor/core";

/**
 * Native Sign in with Apple (`ios/App/App/AppleSignInPlugin.swift`).
 *
 * iOS only. Web and Android keep their current Google and email paths and
 * never call this plugin. The identity token audience is the app id
 * `com.voxdex.app`. No client secret lives in the app: JS sends the hashed
 * nonce to Apple and the raw nonce to `signInWithIdToken`.
 */
export interface AppleSignInResult {
  identityToken: string;
  authorizationCode?: string;
  user: string;
  email?: string;
  givenName?: string;
  familyName?: string;
}

export interface AppleSignInPlugin {
  /** `nonce` is the SHA-256 hex digest of the raw nonce, not the raw value. */
  signIn(options: { nonce: string }): Promise<AppleSignInResult>;
}

export const AppleSignIn = registerPlugin<AppleSignInPlugin>("AppleSignIn");

/** 32 bytes is 256 bits of entropy, encoded as 64 hex characters. */
export const APPLE_RAW_NONCE_BYTES = 32;

const APPLE_CANCEL_CODES = new Set(["cancelled", "canceled"]);

/** True only for the iOS shell. `Capacitor.getPlatform() === "ios"`. */
export function isAppleSignInPlatform(platform: string): boolean {
  return platform === "ios";
}

export function isAppleSignInAvailable(): boolean {
  return isAppleSignInPlatform(Capacitor.getPlatform());
}

/**
 * Crypto-random raw nonce. Supabase hashes this and compares it to the
 * `nonce` claim in Apple's identity token.
 */
export function createAppleRawNonce(byteLength = APPLE_RAW_NONCE_BYTES): string {
  const bytes = crypto.getRandomValues(new Uint8Array(byteLength));
  return bytesToHex(bytes);
}

/** Lowercase hex SHA-256. This is the nonce Apple puts in the identity token. */
export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return bytesToHex(new Uint8Array(digest));
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = "";
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, "0");
  }
  return hex;
}

function readErrorField(error: unknown, key: "code" | "message"): string {
  if (!error || typeof error !== "object") return "";
  const value = (error as Record<string, unknown>)[key];
  return typeof value === "string" ? value : "";
}

/**
 * User dismissed the Apple sheet. The plugin rejects `ASAuthorizationError.canceled`
 * with code `cancelled`. Other codes stay failures and go through `mapAuthError`.
 */
export function isAppleSignInCancel(error: unknown): boolean {
  const code = readErrorField(error, "code").trim().toLowerCase();
  if (APPLE_CANCEL_CODES.has(code)) return true;

  const message = readErrorField(error, "message").trim().toLowerCase();
  if (message === "the user cancelled sign-in." || message === "the user canceled sign-in.") {
    return true;
  }
  // ASAuthorizationError.canceled == 1001 when the native code was not mapped.
  return message.includes("authorizationerror error 1001");
}
