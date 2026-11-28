import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const config = await import("../app/lib/membership-config.ts");

test("membership durations have one disabled configuration source", () => {
  assert.deepEqual(config.MEMBERSHIP_DURATIONS, { trial: 7, monthly: 30, quarterly: 90, annual: 365 });
  assert.equal(config.MEMBERSHIP_FEATURES_ENABLED, false);
});

test("deferred activation schema retains one-use state but cannot be called publicly", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261105120000_cwe_future_identity_membership.sql", import.meta.url), "utf8");
  assert.match(migration, /duration_days.*7, 30, 90, 365/is);
  assert.match(migration, /status.*disabled/is);
  assert.match(migration, /redeemed_by/i);
  assert.match(migration, /revoke all on cwe\.identity_migrations, cwe\.activation_codes, cwe\.membership_entitlements/i);
});

test("no OTP or public activation endpoint is registered", async () => {
  const routes = await readFile(new URL("../.vinext/routes-manifest.json", import.meta.url), "utf8").catch(() => "");
  assert.doesNotMatch(routes, /otp|activation/i);
});
