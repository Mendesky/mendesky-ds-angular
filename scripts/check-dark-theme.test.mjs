import { test } from 'node:test';
import assert from 'node:assert/strict';
import { darkInBodyIn, darkVarsIn, varsLostOnLeave } from './check-dark-theme.mjs';

test('找得到每一種寫法的深色變數：多行、一行、縮排、裡面還有一層', () => {
  assert.deepEqual(darkVarsIn('@include mx.dark {\n  .a {\n    --a: 1;\n    --b:2;\n  }\n}\n'), ['--a', '--b']);
  assert.deepEqual(darkVarsIn('@include mx.dark { .a { --a: 1; } }'), ['--a']);
  assert.deepEqual(darkVarsIn('.x {\n  @include mx.dark{\n    --a: 1;\n  }\n  --outside: 2;\n}\n@include mx.dark { --b: 3; }'), ['--a', '--b']);
});

test('註解照順序認：// 裡有 /*、行尾的 // 裡有大括號、字串裡有 //', () => {
  assert.deepEqual(darkVarsIn('// 同一組 --option/* token\n@include mx.dark { .a { --a: 1; } }\n/* 後面的說明 */'), ['--a']);
  assert.deepEqual(darkVarsIn('@include mx.dark {\n  .a {\n    --a: 1; // 結尾 }}\n    --b: 2;\n  }\n}'), ['--a', '--b']);
  assert.deepEqual(darkVarsIn('@include mx.dark { .a { background: url("https://x/y.svg"); --a: 1; } }'), ['--a']);
});

test('有括號的寫法、名稱有斜線的變數也找得到', () => {
  assert.deepEqual(darkVarsIn('@include mx.dark() { .a { --a: 1; --text\\/body: #fff; } }'), ['--a', '--text\\/body']);
});

test('不算：深色以外的變數、讀變數、註解裡的、選擇器裡的 --', () => {
  assert.deepEqual(darkVarsIn('.a { --a: 1; }'), []);
  assert.deepEqual(darkVarsIn('@include mx.dark { .btn--has-desc:not(:disabled) { color: red; } }'), []);
  assert.deepEqual(darkVarsIn('@include mx.dark { .a { color: var(--a, #fff); } /* --b: 1 */\n  // --c: 1\n }'), []);
});

test('搬到 body 的另外找，連選擇器一起給；兩種寫法不會混在一起', () => {
  const scss = '@include mx.dark-in-body {\n  .a { --a: 1; --b: 2; }\n  .b { --a: 3; }\n}\n@include mx.dark { .c { --c: 1; } }';
  assert.deepEqual(darkInBodyIn(scss), [['.a', '--a'], ['.a', '--b'], ['.b', '--a']]);
  assert.deepEqual(darkVarsIn(scss), ['--c']);
  assert.deepEqual(darkInBodyIn('// @include mx.dark-in-body { .a { --a: 1; } }'), []);
});

test('關閉時單獨留下來的那一層：寫在 :host、mx.dark 的變數會讀不到，要抓出來', () => {
  const leave = '.box.ds-overlay-leaving { animation: out 1s; }';
  assert.deepEqual(varsLostOnLeave(`:host { --a: 1; }\n@include mx.dark { --a: 2; }\n${leave}`), ['--a']);
  assert.deepEqual(varsLostOnLeave(`:host(.big) .box { --a: 1; }\n${leave}`), ['--a']);
  assert.deepEqual(varsLostOnLeave(`.box { --a: 1; }\n@include mx.dark { .box { --a: 2; } }\n${leave}`), ['--a']);
});

test('不算：變數寫在那一層、留下來的是元件本身、註解裡的', () => {
  assert.deepEqual(varsLostOnLeave(':host { display: block; }\n.box { --a: 1; }\n@include mx.dark-in-body { .box { --a: 2; } }\n.box.ds-overlay-leaving { color: red; }'), []);
  assert.deepEqual(varsLostOnLeave(':host { --a: 1; }\n@include mx.dark { --a: 2; }\n:host(.ds-overlay-leaving) { color: red; }'), []);
  assert.deepEqual(varsLostOnLeave(':host { --a: 1; }\n// .box.ds-overlay-leaving\n'), []);
});
