import assert from "node:assert/strict";
import test from "node:test";

async function render(path = "/") {
  const { default: worker } = await import("../dist/server/index.js");
  return worker.fetch(
    new Request(new URL(path, "http://localhost"), { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("server-renders the public CWE course and chapter accounting", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  const html = await response.text();
  assert.match(html, /<title>Chinesewithease/);
  assert.match(html, /class="chapter-reward-bar"/);
  assert.match(html, /class="know-pinyin-syllable">Nǐ<\/span>/);
  assert.match(html, /class="know-pinyin-syllable">hǎo<\/span>/);
  assert.match(html, /class="structure-punctuation"[^>]*>！<\/span>/);
  assert.match(html, /class="structure-hint-hand"/);
  assert.doesNotMatch(html, /<em>点击“好”看看拼音怎么组成<\/em>/);
  assert.doesNotMatch(html, /class="daily-quest-summary"|name="codex-preview"/);
});

test("the online UNO join route is available in the production build", async () => {
  const response = await render("/uno/join");
  assert.equal(response.status, 200);
  assert.match(await response.text(), /class="uno-student-page"/);
});
