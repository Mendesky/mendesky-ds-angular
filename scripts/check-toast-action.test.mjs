import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tableProblems, EXPECTED, STATES, parseColor, hex, contrast } from './check-toast-action.mjs';

test('目前的 EXPECTED 每種 toast 都有全部狀態、每格都是合法色碼', () => {
  assert.deepEqual(tableProblems(), []);
});

test('少一個狀態會被抓到（不然那個狀態就沒人驗）', () => {
  const { focusActive, ...rest } = EXPECTED.loading;
  const problems = tableProblems({ ...EXPECTED, loading: rest });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /EXPECTED\.loading\.focusActive/);
});

test('狀態名稱拼錯、色碼寫錯格式會被抓到', () => {
  const problems = tableProblems({ ...EXPECTED, error: { ...EXPECTED.error, hovr: [null, '#ffffff', null], hover: ['a53b3b', '#ffffff', null] } });
  assert.equal(problems.length, 2);
  assert.ok(problems.some((p) => /多了不認得的狀態 hovr/.test(p)));
  assert.ok(problems.some((p) => /a53b3b 不是 #rrggbb/.test(p)));
});

test('狀態清單沒有重複', () => {
  assert.equal(new Set(STATES).size, STATES.length);
});

test('讀得懂瀏覽器回報的兩種顏色寫法', () => {
  assert.equal(hex(parseColor('rgb(83, 130, 39)')), '#538227');
  const mixed = parseColor('color(srgb 0.32549 0.32549 0.32549 / 0.25)');
  assert.equal(hex(mixed), '#535353');
  assert.equal(mixed.a, 0.25);
  assert.equal(parseColor('rgba(0, 0, 0, 0)').a, 0);
});

test('對比照 WCAG 2 公式算', () => {
  assert.equal(contrast(parseColor('rgb(255, 255, 255)'), parseColor('rgb(83, 130, 39)')).toFixed(2), '4.58');
  assert.equal(contrast(parseColor('rgb(58, 156, 205)'), parseColor('rgb(255, 255, 255)')).toFixed(2), '3.08');
});
