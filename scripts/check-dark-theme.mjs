// 深色模式：在範例網站上把主題切成深色，用瀏覽器實際算出來的顏色量對比。
//
// 為什麼要量畫面：本體的 scripts/dark-theme.test.mjs 只驗 token 兩兩配對，不知道元件實際拿哪個 token 配哪個。
// 已經改用深淺兩套色值的元件列在 CASES；之後每改一批就加進來。
//
// 文字要 4.5:1（WCAG 1.4.3），圖示與狀態點要 3:1（1.4.11）。停用狀態不要求，不量。
// icon-btn、button 另外用真的滑鼠量滑過、按下；button 的單行、雙行都量，平常的框線也量（3:1）。
// 例外只有 KNOWN 列的：印出來、不擋；其中有過門檻的要拿掉，所以過了反而會紅。
//
// 用法：node scripts/check-dark-theme.mjs [storybook-static 目錄]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { EXPECTED, serve, parse, hex, over, effectiveBg, contrast, hoverOn, pressOn } from './check-button-colors.mjs';

/** [範例, 選擇器, 門檻, 至少要量到幾個]。至少 1：寫 0 的話，範例改名或選擇器打錯也不會發現 */
export const CASES = [
  ['label--all-colors', '.label__text', 4.5, 20],
  ['label--icons-and-numbers', '.label__icon', 3, 7],
  ['label--icons-and-numbers', '.label__number-badge', 4.5, 3],
  ['label--default', '.label__text', 4.5, 1],
  ['badge--count-rules', '.ds-badge--number', 4.5, 1],
  ['divider--with-label', '.divider__badge', 4.5, 1],
  ['status-dot--legend', '.ds-status-dot', 3, 6],
  ['status-dot--on-selected-row', '.ds-status-dot', 3, 1],
];
/** icon-btn 的 [範例, data-case]（停用的不量） */
export const ICON_CASES = [['icon-btn--primary-filled', 'primary-filled'], ...['normal', 'normal-selected', 'warning', 'card-btn', 'card-btn-pd-small', 'card-btn-pd-small-selected', 'modal', 'section-btn', 'drag', 'block', 'block-transparent'].map((c) => ['icon-btn--state-colors', c])];
/** button 的外觀，跟 check-button-colors.mjs 同一份名單。單行和雙行（標題加說明）都量平常、滑過、按下；停用的不量 */
export const BUTTON_CASES = Object.keys(EXPECTED);
/** 平常有框線的 button：框線配按鈕底色要 3:1 */
export const BUTTON_BORDERED = BUTTON_CASES.filter((n) => n.startsWith('outlined-'));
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
    const read = (page, sel) => page.evaluate((sel) => {
      const btn = document.querySelector(sel);
      const layers = [];
      for (let n = btn; n; n = n.parentElement) layers.push(getComputedStyle(n).backgroundColor);
      return { color: getComputedStyle(btn.querySelector('app-icon svg')).color, layers, canvas: getComputedStyle(document.documentElement).backgroundColor };
    }, sel);
    let page;
    let current = '';
    for (const [id, name] of ICON_CASES) {
      const sel = `app-icon-btn[data-case="${name}"] button.icon-btn`;
      if (id !== current) {
        await page?.close();
        page = await open(id, `${sel} app-icon svg`);
        current = id;
      }
      const btn = page.locator(sel);
      add(`icon-btn ${name} 平常`, await read(page, sel), 3);
      if (!(await hoverOn(btn))) failures.push(`icon-btn ${name}：:hover 沒有套上`);
      add(`icon-btn ${name} 滑過`, await read(page, sel), 3);
      if (!(await pressOn(page, btn))) failures.push(`icon-btn ${name}：:active 沒有套上`);
      add(`icon-btn ${name} 按下`, await read(page, sel), 3);
      await page.mouse.up();
      await page.mouse.move(0, 0);
    }
    const readButton = (page, sel) => page.evaluate((sel) => {
      const btn = document.querySelector(sel);
      const layers = [];
      for (let n = btn; n; n = n.parentElement) layers.push(getComputedStyle(n).backgroundColor);
      const color = (cls) => { const el = btn.querySelector(cls); return el ? getComputedStyle(el).color : null; };
      return { text: color('.btn__text'), key: color('.btn__key'), desc: color('.btn__desc'), border: getComputedStyle(btn).borderTopColor, layers, canvas: getComputedStyle(document.documentElement).backgroundColor };
    }, sel);
    for (const [id, prefix, parts] of [['button--shortcut-appearances', '', ['text', 'key']], ['button--shortcut-with-description', 'desc-', ['text', 'desc']]]) {
      const page = await open(id, `app-button[data-case="${prefix}${BUTTON_CASES[0]}"] button.btn`);
      for (const name of BUTTON_CASES) {
        const sel = `app-button[data-case="${prefix}${name}"] button.btn`;
        const btn = page.locator(sel);
        const measure = async (state) => {
          const r = await readButton(page, sel);
          for (const part of parts) {
            const label = `button ${prefix}${name} ${{ text: '文字', key: '快速鍵', desc: '說明' }[part]} ${state}`;
            if (r[part]) add(label, { ...r, color: r[part] }, 4.5);
            else failures.push(`${label}：沒有量到`);
          }
          if (!prefix && state === '平常' && BUTTON_BORDERED.includes(name)) add(`button ${name} 框線 ${state}`, { ...r, color: r.border }, 3);
        };
        await measure('平常');
        if (!(await hoverOn(btn))) failures.push(`button ${prefix}${name}：:hover 沒有套上`);
        await measure('滑過');
        if (!(await pressOn(page, btn))) failures.push(`button ${prefix}${name}：:active 沒有套上`);
        await measure('按下');
        await page.mouse.up();
        await page.mouse.move(0, 0);
      }
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  for (const [id, sel, , atLeast] of CASES) if (!(atLeast >= 1)) failures.push(`${id} ${sel}：「至少要量到幾個」要 1 以上`);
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
