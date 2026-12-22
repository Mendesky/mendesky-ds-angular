import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PER_BROWSER, EXPECTED_CELLS, NARROW_WIDTH } from './check-chip-group-keys.mjs';

const script = readFileSync(new URL('./check-chip-group-keys.mjs', import.meta.url), 'utf8');
const stories = readFileSync(new URL('../src/app/shared/components/check-chip-group/check-chip-group.stories.ts', import.meta.url), 'utf8');
const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');

test('每個瀏覽器的格數等於腳本裡寫的格子（多寫、少寫一格都要改這裡）', () => {
  const written = [...script.matchAll(/await cell\(`\$\{bname\}/g)].length;
  assert.equal(PER_BROWSER, written);
  assert.equal(EXPECTED_CELLS, PER_BROWSER * 2);
});

test('腳本量的範例都在', () => {
  for (const name of ['Default', 'WithInlineAdd', 'PartlyDisabled', 'Disabled', 'WithAriaLabel']) {
    assert.match(stories, new RegExp(`export const ${name}: Story`), name);
  }
  for (const id of ['default', 'with-inline-add', 'partly-disabled', 'disabled', 'with-aria-label']) {
    assert.ok(script.includes(`'check-chip-group--${id}'`), id);
  }
  assert.equal(NARROW_WIDTH, 390);
});

test('CI 有跑這支檢查', () => {
  assert.match(ci, /node scripts\/check-chip-group-keys\.mjs storybook-static/);
});
