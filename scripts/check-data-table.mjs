// 資料表格：用真的鍵盤和滑鼠操作一遍，三種瀏覽器都跑。單元測試只在 Chrome 跑，量不到這些：
//   - 整張表只有一個 Tab 停留點（Firefox 會讓捲得動的外框自己多停一次）
//   - 焦點框有圓角、對比到 3:1；整列的框左右兩端都有
//   - 有錯誤提示的格子捲到看不見時，提示收起來；紅框不蓋到固定欄上
//   - 用鍵盤移到的格子不會被表頭、固定欄蓋住
//
// 用法：node scripts/check-data-table.mjs [storybook-static 目錄]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from '@playwright/test';
import { serve, parse, contrast } from './check-button-colors.mjs';

const dir = process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'storybook-static');
const server = await serve(path.resolve(dir));
const base = `http://127.0.0.1:${server.address().port}/iframe.html?viewMode=story&id=data-table--`;
const failures = [];

for (const [name, kind] of Object.entries({ chromium, firefox, webkit })) {
  const browser = await kind.launch();
  const expect = (what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) failures.push(`${name} ${what}：得到 ${JSON.stringify(got)}，應該是 ${JSON.stringify(want)}`); };
  const open = async (id, theme = 'light') => {
    const page = await browser.newPage({ viewport: { width: 1000, height: 520 } });
    page.on('pageerror', (e) => failures.push(`${name} ${id}：${e.message}`));
    await page.goto(`${base}${id}&globals=theme:${theme}`);
    await page.waitForSelector('app-data-table .dt-row', { timeout: 60000 });
    return page;
  };
  const press = async (page, ...keys) => { for (const k of keys) await page.keyboard.press(k); };
  /** 焦點在哪：列名／第幾格（列＝null）／是不是輸入框 */
  const at = (page) => page.evaluate(() => {
    const e = document.activeElement;
    return [e.closest('tr')?.getAttribute('aria-label') ?? null, e.closest('td, th')?.cellIndex ?? null, e.tagName === 'INPUT'];
  });

  // ── 鍵盤走一遍 ──
  let page = await open('cells');
  await press(page, 'Tab');
  expect('Tab 進表格', await at(page), ['春季網站改版', null, false]);
  await press(page, 'ArrowDown', 'Enter');
  expect('Enter 進到該做的格子', await at(page), ['會員信箱整理', 2, false]);
  await press(page, 'End', 'ArrowLeft', '4', '2');
  expect('直接打字打開輸入框', await at(page), ['會員信箱整理', 4, true]);
  await press(page, 'Enter');
  expect('Enter 存好，移到下一個能改的', await at(page), ['倉庫盤點', 3, false]);
  await page.locator('app-data-table tbody td', { hasText: '8,200' }).click();
  await press(page, 'ControlOrMeta+a', '-', '5', 'Enter');
  expect('當場失敗留在輸入框', await at(page), ['倉庫盤點', 4, true]);
  // 畫面上只有提示是這句（報讀用的字前面多了「儲存失敗：」）
  await page.getByText('預算要是 0 以上的數字', { exact: true }).waitFor({ timeout: 10000 }).catch(() => failures.push(`${name} 失敗的提示沒出現`));
  await page.close();

  // ── 焦點框 ──
  for (const theme of ['light', 'dark']) {
    page = await open('cells', theme);
    await press(page, 'Tab');
    const ring = (sel) => page.evaluate((s) => {
      const td = document.querySelector(s);
      const c = getComputedStyle(td, '::after');
      return { left: c.borderLeftWidth, right: c.borderRightWidth, top: c.borderTopWidth, r: [c.borderTopLeftRadius, c.borderBottomRightRadius], color: c.borderTopColor, bg: getComputedStyle(td).backgroundColor };
    }, sel);
    const first = await ring('tr:focus > :first-child');
    const last = await ring('tr:focus > :last-child');
    expect(`${theme} 整列焦點框`, [first.left, first.top, first.r[0], last.right, last.r[1]], ['2px', '2px', '4px', '2px', '4px']);
    await press(page, 'Enter');
    const cell = await ring('td:focus');
    expect(`${theme} 一格的焦點框`, [cell.left, cell.right, ...cell.r], ['2px', '2px', '4px', '4px']);
    const c = contrast(parse(cell.color), parse(cell.bg));
    if (!(c >= 3)) failures.push(`${name} ${theme} 焦點框對比只有 ${c.toFixed(2)}`);
    await page.close();
  }

  // ── 捲動 ──
  page = await open('many-cells');
  await press(page, 'Tab');
  expect('捲得動時外框不多停一次', await at(page), ['春季網站改版', null, false]);
  await press(page, 'ArrowDown', 'Enter', 'ArrowRight', 'ArrowRight', '9', '9', '9', 'Enter');
  const tip = page.getByText('連線中斷，請再試一次', { exact: true });
  await tip.waitFor({ timeout: 10000 });
  await page.evaluate(() => { document.querySelector('.dt-scroller').scrollLeft = 900; });
  await tip.waitFor({ state: 'hidden', timeout: 10000 }).catch(() => failures.push(`${name} 格子捲出去了，錯誤提示還在`));
  const covered = await page.evaluate(() => {
    const box = document.querySelector('.dt-error').closest('tr').querySelector('th.dt-pin');
    const r = box.getBoundingClientRect();
    return [2, 20, r.width - 4].every((x) => box.contains(document.elementFromPoint(r.left + x, r.top + 6)));
  });
  if (!covered) failures.push(`${name} 固定欄被蓋住`);
  await press(page, 'End');
  for (let i = 0; i < 14; i++) await press(page, 'ArrowDown');
  for (let i = 0; i < 12; i++) await press(page, 'ArrowUp');
  for (const key of ['Home', 'ArrowRight', 'End', 'ArrowLeft']) {
    await press(page, key);
    const hidden = await page.evaluate(() => {
      const td = document.activeElement;
      const r = td.getBoundingClientRect();
      return !td.contains(document.elementFromPoint(r.left + 4, r.top + 4)) || !td.contains(document.elementFromPoint(r.right - 4, r.bottom - 4));
    });
    if (hidden) failures.push(`${name} 按 ${key} 之後，焦點所在的格子被蓋住`);
  }
  await browser.close();
}
server.close();
if (failures.length) {
  console.error(`資料表格檢查失敗（${failures.length} 項）：`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exitCode = 1;
} else console.log('資料表格檢查通過：三種瀏覽器');
