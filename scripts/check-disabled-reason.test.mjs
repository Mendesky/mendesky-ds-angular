import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EXPECTED_CELLS, PER_BROWSER, SIZES, DISABLED_LOOK, NARROW_WIDTHS, NARROW_ITEMS, IPAD_CELLS } from './check-disabled-reason.mjs';
import { APPEARANCES } from './check-button-loading.mjs';

const script = readFileSync(new URL('./check-disabled-reason.mjs', import.meta.url), 'utf8');
const buttonStories = readFileSync(new URL('../src/app/shared/components/button/button.stories.ts', import.meta.url), 'utf8');
const menuStories = readFileSync(new URL('../src/app/shared/components/menu-item/menu-item.stories.ts', import.meta.url), 'utf8');
const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');

test('每個瀏覽器的格數等於腳本裡寫的格子（多寫、少寫一格都要改這裡）', () => {
  // 兩個瀏覽器都跑的格子：寫在程式裡的 cell(`${bname}… 扣掉 5 個迴圈（外觀、尺寸、內容、窄畫面、選項外觀）與 2 格只有 Chromium 的強制色彩，
  // 再加上迴圈各跑幾次
  const written = [...script.matchAll(/await cell\(`\$\{bname\}/g)].length;
  const forced = [...script.matchAll(/await cell\(`\$\{bname\}・強制色彩/g)].length;
  assert.equal(forced, 2);
  assert.equal(PER_BROWSER, written - 5 - forced + APPEARANCES.length + SIZES.length + 6 + NARROW_WIDTHS.length * NARROW_ITEMS.length + 6);
  const ipad = [...script.matchAll(/await cell\('iPad・/g)].length;
  assert.equal(IPAD_CELLS, ipad);
  assert.equal(EXPECTED_CELLS, PER_BROWSER * 2 + 2 + IPAD_CELLS);
});

test('範例的停用外觀用的外觀清單跟處理中一樣（13 種）', () => {
  assert.match(buttonStories, /DisabledReasonAppearances[\s\S]*appearances: LOADING_APPEARANCES/);
  assert.equal(APPEARANCES.length, 13);
});

test('範例裡有腳本量的每個尺寸與內容', () => {
  for (const c of ['icon', 'label', 'desc', 'shortcut', 'long', 'full']) assert.ok(buttonStories.includes(`data-dr-content="${c}"`), c);
  for (const k of ['plain', 'icon', 'danger', 'radio-on', 'radio-off', 'label']) assert.ok(menuStories.includes(`data-dr-kind="${k}"`), k);
  for (const k of NARROW_ITEMS) assert.ok(menuStories.includes(`data-dr-item="${k}"`), k);
  assert.deepEqual(NARROW_WIDTHS, [390, 320]);
  assert.deepEqual(SIZES, ['XXS', 'XS', 'S', 'M', 'L']);
});

test('停用外觀記的是原生停用的值', () => {
  assert.deepEqual(DISABLED_LOOK, { bg: '#e7e7e7', color: '#d3d3d3', cursor: 'not-allowed', shadow: 'none', border: 'rgba(0, 0, 0, 0)' });
});

test('CI 有跑這支檢查', () => {
  assert.match(ci, /node scripts\/check-disabled-reason\.mjs storybook-static/);
});
