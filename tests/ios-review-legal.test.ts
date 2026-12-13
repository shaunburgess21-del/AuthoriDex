import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

const BANNED = /\b(bet|wager|odds|jackpot|gambling|payout)\b/i;

test("privacy policy names Sign in with Apple next to Google", () => {
  const privacy = read("../legal/privacy-policy.md");
  const page = read("../client/src/pages/PrivacyPage.tsx");
  assert.match(privacy, /sign in via Google/);
  assert.match(privacy, /Sign in with Apple/);
  assert.match(privacy, /private relay email/);
  assert.match(privacy, /only to create and manage your account/);
  assert.match(privacy, /used only for your account/);
  assert.match(page, /December 13, 2026/);
  assert.doesNotMatch(privacy, BANNED);
});

test("refund policy matches the free Vox terms", () => {
  const refund = read("../legal/refund-policy.md");
  const page = read("../client/src/pages/RefundPolicyPage.tsx");
  assert.match(refund, /cannot be bought/);
  assert.match(refund, /no cash value/);
  assert.match(refund, /nothing to refund/);
  assert.match(refund, /no in-app purchases/);
  assert.doesNotMatch(refund, /Merchant of Record/);
  assert.doesNotMatch(refund, /charged/);
  assert.match(page, /December 13, 2026/);
  assert.match(page, /refund-policy\.md\?raw/);
  assert.doesNotMatch(refund, BANNED);
});
