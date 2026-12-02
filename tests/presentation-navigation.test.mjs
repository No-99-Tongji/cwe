import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const pageUrl = new URL("../app/page.tsx", import.meta.url);
const stylesUrl = new URL("../app/globals.css", import.meta.url);

test("presentation navigation uses explicit parent targets and bounded page movement", async () => {
  const page = await readFile(pageUrl, "utf8");

  assert.match(page, /const presentationNavigationRegistry/);
  assert.match(page, /function returnPresentationToParent\(\)/);
  assert.match(page, /function returnPresentationHome\(\)/);
  assert.match(page, /function switchPresentationSection\(/);
  assert.match(page, /const nextIndex = currentIndex \+ direction;/);
  assert.doesNotMatch(page, /currentIndex \+ direction \+ presentationLessonOrder\.length/);
  assert.doesNotMatch(page, /currentIndex \+ direction \+ presentationPracticeOrder\.length/);
});

test("presentation portal reserves an in-flow navigation drawer so choices never cover the lesson", async () => {
  const [page, styles] = await Promise.all([readFile(pageUrl, "utf8"), readFile(stylesUrl, "utf8")]);

  assert.match(page, /className="classroom-presentation-bottom-navigation"/);
  assert.match(page, /className="classroom-presentation-navigation-drawer"/);
  assert.match(page, /className="classroom-presentation-section-trigger"/);
  assert.match(page, /className="classroom-presentation-home-button"/);
  assert.doesNotMatch(page, /className="classroom-presentation-page-switch"/);
  assert.match(styles, /grid-template-rows: auto minmax\(0, 1fr\) auto auto;/);
  assert.match(styles, /\.classroom-presentation-bottom-navigation/);
  assert.match(styles, /\.classroom-presentation-navigation-drawer/);
});
