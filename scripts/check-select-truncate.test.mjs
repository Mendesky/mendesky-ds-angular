import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EXPECTED_CELLS, PER_BROWSER, NAMES, LATIN, LONG_IDX, SHORT_IDX, STORY, STORY_MANY } from './check-select-truncate.mjs';

const script = readFileSync(new URL('./check-select-truncate.mjs', import.meta.url), 'utf8');
const stories = readFileSync(new URL('../src/app/shared/components/select/select.stories.ts', import.meta.url), 'utf8');
const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');

test('每個瀏覽器的格數等於腳本裡寫的格子（多寫、少寫一格都要改這裡）', () => {
  const written = [...script.matchAll(/await cell\(`\$\{bname\}/g)].length;
  assert.equal(PER_BROWSER, written);
  assert.equal(EXPECTED_CELLS, PER_BROWSER * 2);
});

test('腳本量的名稱跟範例的選項一樣', () => {
  for (const n of [...NAMES, LATIN]) assert.ok(stories.includes(`label: '${n}'`), n);
  assert.deepEqual([...LONG_IDX, ...SHORT_IDX].sort(), [0, 1, 2, 3, 4, 5]);
});

test('範例有腳本找的頁面與標記', () => {
  assert.equal(STORY, 'select--long-names');
  assert.equal(STORY_MANY, 'select--long-names-many');
  assert.match(stories, /export const LongNames: Story/);
  assert.match(stories, /export const LongNamesMany: Story/);
  for (const k of ['end', 'middle', 'latin', 'many']) assert.ok(stories.includes(`data-st="${k}"`), k);
  for (const k of ['data-st-before', 'data-st-after', 'data-st-box="middle"']) assert.ok(stories.includes(k), k);
});

test('CI 有跑這支檢查', () => {
  assert.match(ci, /node scripts\/check-select-truncate\.mjs storybook-static/);
});
