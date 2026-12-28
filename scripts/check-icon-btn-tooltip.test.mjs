import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COPY_TIPS, PER_BROWSER, STORY, SWATCH_TIP, TIPS } from './check-icon-btn-tooltip.mjs';

const script = readFileSync(new URL('./check-icon-btn-tooltip.mjs', import.meta.url), 'utf8');
const stories = readFileSync(new URL('../src/app/shared/components/icon-btn/icon-btn.stories.ts', import.meta.url), 'utf8');
const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');

test('每個瀏覽器的格數等於腳本裡寫的格子（多寫、少寫一格都要改這裡）', () => {
  const written = [...script.matchAll(/await cell\(`\$\{bname\}/g)].length;
  assert.equal(PER_BROWSER, written);
});

test('範例有腳本找的頁面與標記，提示文字對得上', () => {
  assert.equal(STORY, 'icon-btn--keyboard-tooltip');
  assert.match(stories, /export const KeyboardTooltip: Story/);
  for (const k of Object.keys(TIPS)) assert.ok(stories.includes(`data-ib="${k}"`), k);
  for (const k of ['data-ib-before', 'data-ib-after', 'data-ib-item', 'data-ib-swatch']) assert.ok(stories.includes(k), k);
  assert.ok(stories.includes('tooltip="新增" shortcutHint="N"'));
  for (const t of [TIPS.disabled, TIPS.loading, TIPS.menu, TIPS.color, SWATCH_TIP]) assert.ok(stories.includes(`tooltip="${t}"`), t);
  assert.ok(stories.includes(`data-ib="copy"`));
  assert.ok(stories.includes(`[tooltip]="copied ? '${COPY_TIPS[1]}' : '${COPY_TIPS[0]}'"`));
});

test('CI 有跑這支檢查', () => {
  assert.match(ci, /node scripts\/check-icon-btn-tooltip\.mjs storybook-static/);
});
