import { test } from 'node:test';
import assert from 'node:assert/strict';
import { darkVarsIn } from './check-dark-theme.mjs';

test('找得到每一種寫法的深色變數：多行、一行、縮排、裡面還有一層', () => {
  assert.deepEqual(darkVarsIn('@include mx.dark {\n  .a {\n    --a: 1;\n    --b:2;\n  }\n}\n'), ['--a', '--b']);
  assert.deepEqual(darkVarsIn('@include mx.dark { .a { --a: 1; } }'), ['--a']);
  assert.deepEqual(darkVarsIn('.x {\n  @include mx.dark{\n    --a: 1;\n  }\n  --outside: 2;\n}\n@include mx.dark { --b: 3; }'), ['--a', '--b']);
});

test('不算：深色以外的變數、讀變數、註解裡的、選擇器裡的 --', () => {
  assert.deepEqual(darkVarsIn('.a { --a: 1; }'), []);
  assert.deepEqual(darkVarsIn('@include mx.dark { .btn--has-desc:not(:disabled) { color: red; } }'), []);
  assert.deepEqual(darkVarsIn('@include mx.dark { .a { color: var(--a, #fff); } /* --b: 1 */\n  // --c: 1\n }'), []);
});
