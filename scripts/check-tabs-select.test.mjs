import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PER_BROWSER, STORY, STORY_DIVIDER } from './check-tabs-select.mjs';

const script = readFileSync(new URL('./check-tabs-select.mjs', import.meta.url), 'utf8');
const stories = readFileSync(new URL('../src/app/shared/components/tabs/tabs.stories.ts', import.meta.url), 'utf8');
const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');

test('每個瀏覽器的格數等於腳本裡寫的格子（多寫、少寫一格都要改這裡）', () => {
  const written = [...script.matchAll(/await cell\(`\$\{bname\}/g)].length;
  assert.equal(PER_BROWSER, written);
});

test('腳本量的範例在：膠囊＋前置標籤（灰底），第 4 顆停用（方向鍵那格照這個寫）', () => {
  assert.equal(STORY, 'tabs--pill-with-prefix');
  assert.match(stories, /export const PillWithPrefix: Story/);
  const block = stories.slice(stories.indexOf('export const PillWithPrefix'));
  const items = block.slice(0, block.indexOf('render:'));
  const values = [...items.matchAll(/\{ value: '(\w)'.*?\}\]?(?:, |\s)*\},?$/gm)].map((m) => m[0]);
  assert.equal(values.length, 4);
  assert.ok(values[3].includes('disabled: true'), '第 4 顆停用');
  assert.ok(!values.slice(0, 3).some((v) => v.includes('disabled')), '前 3 顆沒停用');
});

test('分隔線那一點量的範例在：膠囊撐滿平分，第 1 顆後面有分隔線、選中第 2 顆（空白點兩下那格照這個寫）', () => {
  assert.equal(STORY_DIVIDER, 'tabs--pill-equal');
  assert.match(stories, /export const PillEqual: Story/);
  assert.match(stories, /\{ value: 'all', label: '全部', contentWidth: true, dividerAfter: true \}/);
  const block = stories.slice(stories.indexOf('export const PillEqual'));
  assert.match(block.slice(0, block.indexOf('render:')), /value: 'n'/);
  assert.ok(stories.indexOf("{ value: 'n', label: '北區' }") > stories.indexOf("{ value: 'all', label: '全部'"), '北區是第 2 顆');
});

test('CI 有跑這支檢查，而且加量 Firefox（空隙、分隔線點兩下會選到字只有 Firefox 重現得到，托盤內距三家都會，2026-12-29）', () => {
  assert.match(ci, /node scripts\/check-tabs-select\.mjs storybook-static --firefox/);
  assert.match(ci, /playwright install[^\n]*firefox/);
});
