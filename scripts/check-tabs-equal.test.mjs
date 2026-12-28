import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHROMIUM_EXTRA, PER_BROWSER, STORY_PILL, STORY_UNDERLINE } from './check-tabs-equal.mjs';

const script = readFileSync(new URL('./check-tabs-equal.mjs', import.meta.url), 'utf8');
const stories = readFileSync(new URL('../src/app/shared/components/tabs/tabs.stories.ts', import.meta.url), 'utf8');
const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');

test('每個瀏覽器的格數等於腳本裡寫的格子（強制色彩那格只有 Chromium 量）', () => {
  const written = [...script.matchAll(/await cell\(`\$\{bname\}/g)].length;
  assert.equal(PER_BROWSER + CHROMIUM_EXTRA, written);
  assert.equal([...script.matchAll(/await cell\(`\$\{bname\}・強制色彩/g)].length, CHROMIUM_EXTRA);
});

test('腳本量的範例在，外框有 tabs-equal-frame，頁籤是平分、第一顆照內容寬並畫分隔線', () => {
  assert.equal(STORY_PILL, 'tabs--pill-equal');
  assert.equal(STORY_UNDERLINE, 'tabs--underline-equal');
  assert.match(stories, /export const PillEqual: Story/);
  assert.match(stories, /export const UnderlineEqual: Story/);
  for (const name of ['PillEqual', 'UnderlineEqual']) {
    const block = stories.slice(stories.indexOf(`export const ${name}`));
    const body = block.slice(0, block.indexOf('};') + 2);
    assert.match(body, /layout: 'equal'/, `${name} 設了 layout: 'equal'`);
    assert.match(body, /class="tabs-equal-frame"/, `${name} 的外框有 tabs-equal-frame`);
    assert.match(body, /items: EQUAL_ITEMS/);
  }
  const items = stories.slice(stories.indexOf('const EQUAL_ITEMS'), stories.indexOf('export const PillEqual'));
  assert.match(items.split('\n')[1], /contentWidth: true, dividerAfter: true/, '第一顆照內容寬、後面畫線');
});

test('CI 有跑這支檢查', () => {
  assert.match(ci, /node scripts\/check-tabs-equal\.mjs storybook-static/);
});
