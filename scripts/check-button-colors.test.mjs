import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tableProblems, EXPECTED, CHANGED, RECOLORED } from './check-button-colors.mjs';

test('目前的 CHANGED、RECOLORED 外觀都在 EXPECTED 裡、狀態都合法', () => {
  assert.deepEqual(tableProblems(), []);
});

test('RECOLORED 外觀名稱拼錯會被抓到（不然 enforced() 只會悄悄不擋）', () => {
  const problems = tableProblems(EXPECTED, { CHANGED, RECOLORED: { ...RECOLORED, 'filed-success': ['hover'] } });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /RECOLORED 的外觀「filed-success」不在 EXPECTED 裡/);
});

test('狀態名稱拼錯會被抓到', () => {
  const problems = tableProblems(EXPECTED, { CHANGED: { ...CHANGED, 'tonal-primary': ['hover', 'pressed'] }, RECOLORED });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /CHANGED 的「tonal-primary」狀態「pressed」/);
});
