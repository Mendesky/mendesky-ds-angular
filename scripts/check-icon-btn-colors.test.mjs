import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tableProblems, EXPECTED, EXPECTED_CELLS, KNOWN } from './check-icon-btn-colors.mjs';
import { parse, contrast, over } from './check-button-colors.mjs';

test('目前的 EXPECTED 每種情況都有平常、滑過、按下，顏色讀得懂', () => {
  assert.deepEqual(tableProblems(), []);
});

test('少一個狀態、狀態拼錯、顏色寫錯都會被抓到', () => {
  const broken = { ...EXPECTED, normal: { normal: EXPECTED.normal.normal, hover: EXPECTED.normal.hover, pressed: ['#1a6489', '#fff'] }, drag: { ...EXPECTED.drag, hover: ['#12345', '#686868'] } };
  const problems = tableProblems(broken);
  assert.ok(problems.some((p) => /「normal」少了 active/.test(p)), problems.join('\n'));
  assert.ok(problems.some((p) => /「normal」的狀態「pressed」/.test(p)), problems.join('\n'));
  assert.ok(problems.some((p) => /「drag」hover 的顏色「#12345」讀不懂/.test(p)), problems.join('\n'));
});

test('記錄的顏色本身就過 3:1：不透明底在白頁上、Modal 在範例的深色底 #1c1c2e 上', () => {
  for (const [name, states] of Object.entries(EXPECTED)) {
    const page = name === 'modal' ? parse('#1c1c2e') : [255, 255, 255, 1];
    for (const [st, [bg, icon]] of Object.entries(states)) {
      const seen = over(parse(bg), page);
      const c = contrast(over(parse(icon), seen), seen);
      assert.ok(c >= 3, `${name} ${st}：${bg} 上的 ${icon} 只有 ${c.toFixed(3)}`);
    }
  }
});

test('格數跟情況數對得上：每種情況 平常、焦點、滑過、按下、停用、強制色彩', () => {
  assert.equal(EXPECTED_CELLS, Object.keys(EXPECTED).length * 6);
});

test('KNOWN 只能放 EXPECTED 裡有的情況、平常或焦點（滑過、按下、選取中這次都要過）', () => {
  for (const [name, states] of Object.entries(KNOWN)) {
    assert.ok(name in EXPECTED, `KNOWN 的「${name}」不在 EXPECTED 裡`);
    for (const st of states) assert.ok(['normal', 'focus'].includes(st), `KNOWN 的「${name}」放了 ${st}`);
  }
});
