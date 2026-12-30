// 深色模式：在範例網站上把主題切成深色，用瀏覽器實際算出來的顏色量對比。
//
// 為什麼要量畫面：本體的 scripts/dark-theme.test.mjs 只驗 token 兩兩配對，不知道元件實際拿哪個 token 配哪個。
// 已經改用深淺兩套色值的元件列在 CASES；之後每改一批就加進來。
//
// 文字要 4.5:1（WCAG 1.4.3），圖示與狀態點要 3:1（1.4.11）。停用狀態不要求，不量。
// icon-btn 另外用真的滑鼠量滑過、按下。
// 例外只有 KNOWN 列的：印出來、不擋；其中有過門檻的要拿掉，所以過了反而會紅。
//
// 用法：node scripts/check-dark-theme.mjs [storybook-static 目錄]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { serve, parse, hex, over, effectiveBg, contrast, hoverOn, pressOn } from './check-button-colors.mjs';

/** [範例, 選擇器, 門檻, 至少要量到幾個] */
export const CASES = [
  ['label--all-colors', '.label__text', 4.5, 18],
  ['label--all-colors', '.label__icon', 3, 0],
  ['label--default', '.label__text', 4.5, 1],
  ['badge--count-rules', '.ds-badge--number', 4.5, 1],
  ['divider--with-label', '.divider__badge', 4.5, 1],
  ['status-dot--legend', '.ds-status-dot', 3, 6],
  ['status-dot--on-selected-row', '.ds-status-dot', 3, 1],
];
/** icon-btn--state-colors 的 data-case（停用的不量） */
export const ICON_CASES = ['normal', 'normal-selected', 'warning', 'card-btn', 'card-btn-pd-small', 'card-btn-pd-small-selected', 'modal', 'section-btn', 'drag', 'block', 'block-transparent'];
/** 還沒過的，附理由。鍵是「範例 選擇器 文字」 */
export const KNOWN = {};
const PAGE_BG = '#0f1318';

const readAll = (page, sel) => page.evaluate((sel) => [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length).map((e) => {
  const layers = [];
  for (let n = e; n; n = n.parentElement) layers.push(getComputedStyle(n).backgroundColor);
  return { text: e.textContent.trim(), color: getComputedStyle(e).color, layers, canvas: getComputedStyle(document.documentElement).backgroundColor };
}), sel);

export async function checkDarkTheme(dir) {
  const server = await serve(path.resolve(dir));
  const base = `http://127.0.0.1:${server.address().port}/iframe.html?viewMode=story&globals=theme:dark&id=`;
  const browser = await chromium.launch();
  const rows = [];
  const failures = [];
  const notes = [];
  const add = (label, r, min) => {
    const bg = effectiveBg(r.layers, r.canvas);
    const c = contrast(over(parse(r.color), bg), bg);
    rows.push({ label, fg: hex(parse(r.color)), bg: hex(bg), c, min });
    if (KNOWN[label]) {
      if (c >= min) failures.push(`${label}：已經到 ${c.toFixed(2)}，從 KNOWN 拿掉`);
      else notes.push(`${label}：${c.toFixed(2)}（${KNOWN[label]}）`);
    } else if (c < min) failures.push(`${label}：${hex(parse(r.color))} 配 ${hex(bg)} 只有 ${c.toFixed(2)}，要 ${min}`);
  };
  const open = async (id, ready) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1200 } });
    await page.goto(base + id);
    await page.waitForSelector(ready, { timeout: 15000 });
    await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' });
    const body = hex(parse(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)));
    if (body !== PAGE_BG) failures.push(`${id}：頁面底色是 ${body}，沒有切到深色（應該是 ${PAGE_BG}）`);
    return page;
  };
  try {
    await Promise.all([...new Set(CASES.map(([id]) => id))].map(async (id) => {
      const own = CASES.filter(([i]) => i === id);
      const page = await open(id, own[0][1]);
      for (const [, sel, min, atLeast] of own) {
        const found = await readAll(page, sel);
        if (found.length < atLeast) failures.push(`${id} ${sel}：只量到 ${found.length} 個，至少要 ${atLeast} 個`);
        for (const r of found) add(`${id} ${sel} ${r.text}`.trim(), r, min);
      }
      await page.close();
    }));
    const page = await open('icon-btn--state-colors', 'app-icon-btn[data-case="block-transparent-disabled"] button.icon-btn app-icon svg');
    const read = (sel) => page.evaluate((sel) => {
      const btn = document.querySelector(sel);
      const layers = [];
      for (let n = btn; n; n = n.parentElement) layers.push(getComputedStyle(n).backgroundColor);
      return { color: getComputedStyle(btn.querySelector('app-icon svg')).color, layers, canvas: getComputedStyle(document.documentElement).backgroundColor };
    }, sel);
    for (const name of ICON_CASES) {
      const sel = `app-icon-btn[data-case="${name}"] button.icon-btn`;
      const btn = page.locator(sel);
      add(`icon-btn ${name} 平常`, await read(sel), 3);
      if (!(await hoverOn(btn))) failures.push(`icon-btn ${name}：:hover 沒有套上`);
      add(`icon-btn ${name} 滑過`, await read(sel), 3);
      if (!(await pressOn(page, btn))) failures.push(`icon-btn ${name}：:active 沒有套上`);
      add(`icon-btn ${name} 按下`, await read(sel), 3);
      await page.mouse.up();
      await page.mouse.move(0, 0);
    }
  } finally {
    await browser.close();
    server.close();
  }
  for (const k of Object.keys(KNOWN)) if (!rows.some((r) => r.label === k)) failures.push(`KNOWN 的「${k}」沒有量到`);
  return { rows, failures, notes };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'storybook-static');
  const { rows, failures, notes } = await checkDarkTheme(dir);
  for (const r of rows) console.log(`${r.label}\t${r.fg}\t${r.bg}\t${r.c.toFixed(2)}\t${r.min}`);
  for (const n of notes) console.log(`已知還沒過：${n}`);
  if (failures.length) {
    console.error(`深色檢查失敗（${failures.length} 項）：`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exitCode = 1;
  } else console.log(`深色檢查通過：${rows.length} 組`);
}
