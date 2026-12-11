import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APPEARANCES, LOADING_LOOK, EXPECTED_CELLS, shownText } from './check-button-loading.mjs';
import { parse, contrast, hex } from './check-button-colors.mjs';

const stories = readFileSync(new URL('../src/app/shared/components/button/button.stories.ts', import.meta.url), 'utf8');
const scss = readFileSync(new URL('../src/app/shared/components/button/button.component.scss', import.meta.url), 'utf8');

test('腳本量的外觀跟範例「處理中：各外觀」放的一樣（少放、多放都會漏量）', () => {
  const block = stories.slice(stories.indexOf('const LOADING_APPEARANCES'), stories.indexOf('];', stories.indexOf('const LOADING_APPEARANCES')));
  const inStory = [...block.matchAll(/\['(\w+)', '(\w+)'\]/g)].map((m) => `${m[1]}-${m[2]}`);
  assert.deepEqual(inStory, APPEARANCES);
});

test('腳本量的外觀涵蓋樣式檔裡每一種 variant×color', () => {
  const inScss = new Set([...scss.matchAll(/^\.btn--(filled|tonal|outlined|ghost)-(\w+)\s*\{/gm)].map((m) => `${m[1]}-${m[2]}`));
  inScss.add('elevated-primary');
  assert.deepEqual([...inScss].sort(), [...APPEARANCES].sort());
});

test('處理中畫面上的字：#686868 疊 85% 在 #e7e7e7 上，跟記下的字色與對比一致', () => {
  const shown = shownText(LOADING_LOOK.color, LOADING_LOOK.textOpacity, LOADING_LOOK.bg);
  assert.equal(hex(shown), LOADING_LOOK.shownText);
  assert.ok(Math.abs(contrast(shown, parse(LOADING_LOOK.bg)) - LOADING_LOOK.ratio) <= 0.01);
});

test('沒乘透明度會算錯（防止又回到只拿字色算）', () => {
  assert.notEqual(contrast(parse(LOADING_LOOK.color), parse(LOADING_LOOK.bg)).toFixed(2), LOADING_LOOK.ratio.toFixed(2));
});

test('格數＝外觀 × 5 個狀態＋強制色彩 × 3 個狀態（平常、滑過、按下）＋處理中停用', () => {
  assert.equal(EXPECTED_CELLS, APPEARANCES.length * 5 + APPEARANCES.length * 3 + 1);
});
