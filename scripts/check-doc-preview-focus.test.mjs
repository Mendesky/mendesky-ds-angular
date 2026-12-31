import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PER_BROWSER } from './check-doc-preview-focus.mjs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('每個瀏覽器的格數等於腳本裡寫的格子（多寫、少寫一格都要改這裡）', () => {
  const written = [...read('./check-doc-preview-focus.mjs').matchAll(/await cell\('/g)].length;
  assert.equal(PER_BROWSER, written);
});

test('腳本量的範例在', () => {
  assert.match(read('../src/app/shared/components/doc-preview/doc-preview.stories.ts'), /export const OverModal: Story/);
});

test('CI 有跑這支檢查', () => {
  assert.match(read('../.github/workflows/ci.yml'), /node scripts\/check-doc-preview-focus\.mjs storybook-static/);
});
