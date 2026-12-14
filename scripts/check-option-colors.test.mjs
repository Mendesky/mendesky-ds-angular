import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CASES, caseProblems, composite, contrast, hex, parse } from './check-option-colors.mjs';

test('目前的 CASES 格式都對', () => {
  assert.deepEqual(caseProblems(), []);
});

test('狀態、expect 欄位、色碼打錯會被抓到（不然 runner 只會量錯東西）', () => {
  const bad = [
    { ...CASES[0], state: 'pressed' },
    { ...CASES[0], expect: { bgc: '#287ea9' } },
    { ...CASES[0], expect: { bg: '#287EA9' } },
    { ...CASES[0], forced: true, expect: { bg: '#287ea9' } },
    { ...CASES[0], target: 'menu-item' },
    { ...CASES[0], browser: 'safari' },
  ];
  const problems = caseProblems(bad);
  assert.equal(problems.length, 6);
  assert.match(problems[0], /狀態「pressed」/);
  assert.match(problems[1], /expect 的「bgc」不認得/);
  assert.match(problems[2], /不是小寫 6 碼色碼/);
  assert.match(problems[3], /forced: 'outline' 或 'fill'/);
  assert.match(problems[4], /target「menu-item」格式不對/);
  assert.match(problems[5], /瀏覽器「safari」不是 chromium／webkit/);
});

test('對比照 WCAG 2 算：#fff 對 #287ea9 是 4.52、對 #686868 是 5.57', () => {
  const white = parse('rgb(255, 255, 255)');
  assert.equal(contrast(white, parse('rgb(40, 126, 169)')).toFixed(2), '4.52');
  assert.equal(contrast(white, parse('rgb(104, 104, 104)')).toFixed(2), '5.57');
});

test('看到的底色：半透明白疊在灰上，再疊上透明的選項', () => {
  const seen = composite(['rgb(200, 200, 200)', 'rgba(255, 255, 255, 0.5)', 'rgba(0, 0, 0, 0)']);
  assert.equal(hex(seen), '#e4e4e4');
});

test('完全透明印成 transparent', () => {
  assert.equal(hex(parse('rgba(0, 0, 0, 0)')), 'transparent');
  assert.equal(hex(parse('rgb(7, 48, 69)')), '#073045');
});

test('每一種要量的東西都至少有一格（漏掉一整類時會紅）', () => {
  const kinds = new Set(CASES.map((c) => c.target.split(':')[0]));
  assert.deepEqual([...kinds].sort(), ['ac', 'btn', 'mi', 'rl', 'select']);
  assert.ok(CASES.some((c) => c.forced && c.expect.forced === 'fill'));
  assert.ok(CASES.some((c) => c.forced && c.expect.forced === 'outline'));
  assert.ok(CASES.some((c) => c.target === 'btn:ghost-neutral' && c.expect.bg === '#686868'));
});

test('焦點跟著滑鼠（選項 A）：滑鼠點開那格 Chromium、WebKit 各量一次', () => {
  const cells = CASES.filter((c) => c.state === 'mouseOpen');
  assert.deepEqual(cells.map((c) => c.browser ?? 'chromium').sort(), ['chromium', 'webkit']);
  assert.ok(cells.every((c) => c.expect.nofill));
  for (const state of ['keyThenMouse', 'mouseThenKey']) assert.ok(CASES.some((c) => c.state === state && c.expect.only), state);
});
