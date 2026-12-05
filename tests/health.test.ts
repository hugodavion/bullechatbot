import test from "node:test";
import assert from "node:assert/strict";
import { buildHealthPayload } from "../src/lib/health";

test("buildHealthPayload reports mistral and booleans without leaking secrets", () => {
  const payload = buildHealthPayload({
    NODE_ENV: "test",
    MISTRAL_API_KEY: "super-secret-mistral-key",
    UPSTASH_REDIS_REST_URL: "https://redis.example.com",
    UPSTASH_REDIS_REST_TOKEN: "super-secret-redis-token",
    BLOB_READ_WRITE_TOKEN: "super-secret-blob-token",
    BULLE_ADMIN_SECRET: "super-secret-admin",
    VERCEL_REGION: "cdg1",
  });

  assert.equal(payload.status, "ok");
  assert.equal(payload.region, "cdg1");
  assert.equal(payload.checks.llmProvider, "mistral");
  assert.equal(payload.checks.redisConfigured, true);
  assert.equal(payload.checks.blobConfigured, true);
  assert.equal(payload.checks.adminAuthConfigured, true);

  const serialized = JSON.stringify(payload);
  assert.equal(serialized.includes("super-secret"), false);
});

test("buildHealthPayload handles unconfigured local environment", () => {
  const payload = buildHealthPayload({ NODE_ENV: "test" });

  assert.equal(payload.region, "local");
  assert.equal(payload.checks.llmProvider, "unconfigured");
  assert.equal(payload.checks.redisConfigured, false);
  assert.equal(payload.checks.blobConfigured, false);
  assert.equal(payload.checks.adminAuthConfigured, false);
});
