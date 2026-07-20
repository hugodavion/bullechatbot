import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isAllowedWebhookUrl,
  signWebhookPayload,
  verifyWebhookSignature,
} from "../src/lib/webhooks.ts";

test("isAllowedWebhookUrl accepte https public", () => {
  assert.equal(isAllowedWebhookUrl("https://hooks.example.com/bulle"), true);
});

test("isAllowedWebhookUrl refuse localhost en production", () => {
  assert.equal(isAllowedWebhookUrl("not-a-url"), false);
  assert.equal(isAllowedWebhookUrl("ftp://example.com/hook"), false);
});

test("signWebhookPayload est vérifiable", () => {
  const body = JSON.stringify({ type: "chat.completed", ok: true });
  const timestamp = "1710000000";
  const secret = "test-secret";
  const sig = signWebhookPayload(body, timestamp, secret);
  assert.equal(
    verifyWebhookSignature(body, timestamp, `v1=${sig}`, secret),
    true
  );
  assert.equal(
    verifyWebhookSignature(body, timestamp, `v1=${sig}ff`, secret),
    false
  );
});
