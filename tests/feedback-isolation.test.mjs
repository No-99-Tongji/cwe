import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("feedback schema keeps feedback and attachments private to the BFF", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261105110000_cwe_beta_feedback.sql", import.meta.url), "utf8");
  assert.match(migration, /alter table cwe\.feedback enable row level security/i);
  assert.match(migration, /alter table cwe\.feedback_attachments enable row level security/i);
  assert.match(migration, /revoke all on cwe\.feedback, cwe\.feedback_attachments from public, anon, authenticated/i);
  assert.match(migration, /create_feedback_with_attachments/i);
});

test("feedback upload accepts only constrained image types and sizes", async () => {
  const source = await readFile(new URL("../app/lib/cwe-feedback-server.ts", import.meta.url), "utf8");
  assert.match(source, /image\/png/);
  assert.match(source, /image\/jpeg/);
  assert.match(source, /image\/webp/);
  assert.match(source, /5 \* 1024 \* 1024/);
  assert.match(source, /files\.length > 3/);
});

test("attachment authorization filters a teacher by the current user and keeps private cache headers", async () => {
  const source = await readFile(new URL("../app/lib/cwe-feedback-server.ts", import.meta.url), "utf8");
  assert.match(source, /user_id=eq\.\$\{encodeURIComponent\(user\.userId\)\}/);
  assert.match(source, /requireAdmin\(request, "MANAGER"\)/);
  assert.match(source, /Cache-Control": "private, no-store"/);
  assert.doesNotMatch(source, /createSignedUrl|publicUrl/i);
});

test("teacher feedback routes require an active tester and CSRF on writes", async () => {
  const route = await readFile(new URL("../app/api/feedback/route.ts", import.meta.url), "utf8");
  assert.match(route, /requireCsrf\(request\)/);
  const server = await readFile(new URL("../app/lib/cwe-feedback-server.ts", import.meta.url), "utf8");
  assert.match(server, /requireTester\(request\)/);
});
