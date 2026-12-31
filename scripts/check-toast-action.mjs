// toast 按鈕（「復原」「重試」這類）的版面與各狀態顏色：在範例網站用真的瀏覽器量。
//
// 為什麼不放 Karma：滑過、按下、鍵盤焦點要真的滑鼠和鍵盤才會套上，視窗寬度也要能換（768 上下的規則不同）。
//
// 量的範例：「含按鈕的三種 toast」（process-toast--action-types），成功、失敗、進行中（白底）各一顆，第四顆是長訊息。
// 每一項都要成立才通過：
//   版面（桌面 1280、768 寬）：S 有按鈕寬 320；訊息最多三行（顯示的行數＝全文行數和 3 取小）；按鈕的上、下、右緣貼齊 toast；
//     按鈕左邊有一條 1px 的線，顏色是按鈕字色、透明度 25%。
//   版面（手機 767、390 寬）：寬度不是 320（照手機的規則），訊息最多兩行。
//   長訊息在 1280、390 寬時全文要超過上限，確認截斷真的有量到。
//   顏色（桌面 1280）：每種 toast 的平常、滑過、按下、鍵盤焦點、焦點加滑過、焦點加按下（空白鍵），按鈕底色和字色要等於 EXPECTED；
//     字對底的對比要 ≥ 4.5:1，焦點框對按鈕底要 ≥ 3:1（按鈕底透明時拿 toast 的底色算），焦點框畫在按鈕裡面、四角都是圓的。
//   放在真的 toast-container 裡（toast-container--mixed-widths）：桌面寬窄兩顆右緣對齊；手機每顆都填滿容器寬。
//   強制色彩（Windows 高對比，1280 寬）：toast 外框對頁面底色 ≥ 3:1（底色、陰影被換掉後要看得出邊緣），
//     訊息字、按鈕字 ≥ 4.5:1，分隔線、鍵盤焦點框 ≥ 3:1。
// 滑鼠、鍵盤狀態先確認 :hover、:active、:focus-visible 真的套上才讀顏色，套不上就直接報錯，不拿錯的狀態去比。
//
// 自己驗自己：加 --break '<css>' 或 --break-js '<程式>' 會在量之前把範例改壞（不改原始碼），用來確認改壞時會紅。
//   例：--break '.toast--error .toast__action:hover{background:transparent}'
//   例：--break-js 'document.querySelectorAll(".toast__action").forEach(b=>b.style.marginRight="0")'
//
// 用法：node scripts/check-toast-action.mjs [storybook-static 目錄] [--break '<css>'] [--break-js '<js>']
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
};

function serve(dir) {
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    let file = path.join(dir, decodeURIComponent(url.pathname));
    if (file !== dir && !file.startsWith(dir + path.sep)) return res.writeHead(403).end();
    if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const STORY = 'process-toast--action-types';
const W = '#ffffff';
/** 範例裡的第幾顆 toast（0 成功、1 失敗、2 進行中）→ 類型 */
export const TOASTS = [
  { index: 0, type: 'success', toastBg: '#538227' },
  { index: 1, type: 'error', toastBg: '#c94848' },
  { index: 2, type: 'loading', toastBg: '#ffffff' },
];
/** focusActive＝鍵盤焦點在按鈕上、按住空白鍵；排最後，放開後按鈕會觸發、toast 會收起 */
export const STATES = ['normal', 'hover', 'active', 'focus', 'focusHover', 'focusActive'];
/**
 * 每種 toast、每個狀態的按鈕 [底色, 字色, 焦點框色]。底色 null＝透明（看到的是 toast 的底色）；焦點框 null＝沒有框。
 * 決定見 2026-12-04 使用者拍板（PR 說明）：綠紅滑過、焦點疊 18% 黑，按下疊 36% 黑；白底滑過 #d1d1d1，
 * 焦點維持白底、藍框，焦點和滑過、焦點和按下同時發生都以焦點為準；按下 #bdbdbd 配 #333333（2026-12-08 使用者選乙）。
 */
export const EXPECTED = {
  success: {
    normal: [null, W, null],
    hover: ['#446b20', W, null],
    active: ['#355319', W, null],
    focus: ['#446b20', W, W],
    focusHover: ['#446b20', W, W],
    focusActive: ['#355319', W, W],
  },
  error: {
    normal: [null, W, null],
    hover: ['#a53b3b', W, null],
    active: ['#812e2e', W, null],
    focus: ['#a53b3b', W, W],
    focusHover: ['#a53b3b', W, W],
    focusActive: ['#812e2e', W, W],
  },
  loading: {
    normal: [null, '#535353', null],
    hover: ['#d1d1d1', '#535353', null],
    active: ['#bdbdbd', '#333333', null],
    focus: [null, '#535353', '#3a9ccd'],
    focusHover: [null, '#535353', '#3a9ccd'],
    focusActive: [null, '#535353', '#3a9ccd'],
  },
};
export const TEXT_MIN = 4.5;
export const RING_MIN = 3;

/** 表格自己有沒有寫錯：每種 toast 都要有全部狀態、每格三個值、色碼格式對 */
export function tableProblems(expected = EXPECTED) {
  const out = [];
  for (const t of TOASTS) {
    const row = expected[t.type];
    if (!row) { out.push(`EXPECTED 少了 ${t.type}`); continue; }
    for (const s of STATES) {
      const cell = row[s];
      if (!Array.isArray(cell) || cell.length !== 3) { out.push(`EXPECTED.${t.type}.${s} 要是 [底色, 字色, 焦點框色]`); continue; }
      for (const v of cell) if (v !== null && !/^#[0-9a-f]{6}$/.test(v)) out.push(`EXPECTED.${t.type}.${s} 的 ${v} 不是 #rrggbb`);
    }
    for (const s of Object.keys(row)) if (!STATES.includes(s)) out.push(`EXPECTED.${t.type} 多了不認得的狀態 ${s}`);
  }
  for (const k of Object.keys(expected)) if (!TOASTS.some((t) => t.type === k)) out.push(`EXPECTED 多了不認得的類型 ${k}`);
  return out;
}

export function parseColor(c) {
  // color-mix() 算出來的顏色，瀏覽器回報成 color(srgb r g b / a)，數值是 0～1
  const s = String(c).match(/color\(srgb\s+([^)]+)\)/);
  if (s) {
    const [r, g, b, a = 1] = s[1].split(/[\s/]+/).filter(Boolean).map(Number);
    return { r: r * 255, g: g * 255, b: b * 255, a };
  }
  const m = String(c).match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const [r, g, b, a = 1] = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
  return { r, g, b, a };
}
export const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
function lum({ r, g, b }) {
  const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
export function contrast(a, b) {
  const la = lum(a), lb = lum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
const fromHex = (h) => ({ r: parseInt(h.slice(1, 3), 16), g: parseInt(h.slice(3, 5), 16), b: parseInt(h.slice(5, 7), 16), a: 1 });

// force：直接把滑鼠移到按鈕中心，不等 Playwright 判斷「可以操作」。按鈕被改成點不到時，
// 不會卡在等待逾時，而是走到下面的 :hover／:active 判斷，報「狀態沒有套上」。
async function hoverOn(btn) {
  for (let i = 0; i < 3; i++) { await btn.hover({ force: true }); if (await btn.evaluate((el) => el.matches(':hover'))) return true; }
  return false;
}
async function pressOn(page, btn) {
  for (let i = 0; i < 3; i++) {
    await btn.hover({ force: true }); await page.mouse.down();
    if (await btn.evaluate((el) => el.matches(':active'))) return true;
    await page.mouse.move(1, 1); await page.mouse.up(); // 先移開再放開，不然會觸發按鈕、toast 收起
  }
  return false;
}
/** 用 Tab 把鍵盤焦點移到這顆按鈕（滑鼠點不會有 :focus-visible） */
async function tabTo(page, btn) {
  await page.evaluate(() => { document.activeElement?.blur?.(); });
  await page.mouse.move(1, 1);
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    if (await btn.evaluate((el) => document.activeElement === el)) return btn.evaluate((el) => el.matches(':focus-visible'));
  }
  return false;
}
const settle = (page) => page.waitForTimeout(250); // 按鈕底色有 150ms 轉場

async function open(browser, base, viewport, breakCss, breakJs) {
  const page = await browser.newPage({ viewport });
  await page.goto(`${base}${STORY}`);
  await page.waitForSelector('app-process-toast .toast__action', { timeout: 15000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(
    () => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity),
    null, { timeout: 5000 },
  );
  if (breakCss) await page.addStyleTag({ content: breakCss });
  if (breakJs) await page.evaluate(breakJs);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return page;
}

/** 版面：寬、行數、按鈕貼齊、分隔線、焦點框內縮 */
async function checkLayout(page, width, failures) {
  const desktop = width >= 768;
  const info = await page.evaluate(() => [...document.querySelectorAll('app-process-toast .toast')].map((t) => {
    const b = t.querySelector('.toast__action');
    const m = t.querySelector('.toast__msg');
    const tr = t.getBoundingClientRect(); const br = b.getBoundingClientRect();
    const bs = getComputedStyle(b); const ms = getComputedStyle(m);
    const lh = parseFloat(ms.lineHeight);
    // 實際排了幾行，以及不截斷的話會有幾行（暫時拿掉 line-clamp 量全文高度，量完還原）
    const clampedH = m.getBoundingClientRect().height;
    const saved = m.getAttribute('style');
    m.style.setProperty('-webkit-line-clamp', 'unset');
    m.style.setProperty('display', 'block');
    const naturalH = m.getBoundingClientRect().height;
    if (saved === null) m.removeAttribute('style'); else m.setAttribute('style', saved);
    return {
      cls: t.className, w: tr.width,
      edge: { top: br.top - tr.top, bottom: tr.bottom - br.bottom, right: tr.right - br.right },
      borderW: bs.borderLeftWidth, borderStyle: bs.borderLeftStyle, borderColor: bs.borderLeftColor, color: bs.color,
      clamp: ms.webkitLineClamp, lines: Math.round(clampedH / lh), natural: Math.round(naturalH / lh),
    };
  }));
  if (info.length !== 4) { failures.push(`${width} 寬：範例應該有 4 顆 toast，畫出 ${info.length} 顆`); return; }
  info.forEach((t, i) => {
    const tag = `${width} 寬第 ${i + 1} 顆`;
    if (!/toast--has-action/.test(t.cls)) failures.push(`${tag}：有按鈕卻沒有 toast--has-action`);
    if (desktop && Math.abs(t.w - 320) > 0.5) failures.push(`${tag}：桌面有按鈕的 S 應該寬 320，量到 ${t.w}`);
    if (!desktop && Math.abs(t.w - 320) <= 0.5) failures.push(`${tag}：手機不該套桌面的 320 寬`);
    const wantClamp = desktop ? '3' : '2';
    if (t.clamp !== wantClamp) failures.push(`${tag}：訊息最多 ${wantClamp} 行，line-clamp 是 ${t.clamp}`);
    for (const [k, v] of Object.entries(t.edge)) if (Math.abs(v) > 0.5) failures.push(`${tag}：按鈕${{ top: '上', bottom: '下', right: '右' }[k]}緣離 toast 邊緣 ${v.toFixed(2)}px，應該貼齊`);
    if (t.borderW !== '1px' || t.borderStyle !== 'solid') failures.push(`${tag}：按鈕左邊應該是 1px 實線，量到 ${t.borderW} ${t.borderStyle}`);
    const bc = parseColor(t.borderColor); const fc = parseColor(t.color);
    if (!bc || !fc || hex(bc) !== hex(fc) || Math.abs(bc.a - 0.25) > 0.01) failures.push(`${tag}：分隔線應該是字色 ${fc ? hex(fc) : '?'} 的 25%，量到 ${t.borderColor}`);
    const max = Number(wantClamp);
    if (t.lines !== Math.min(t.natural, max)) failures.push(`${tag}：訊息全文 ${t.natural} 行，應該顯示 ${Math.min(t.natural, max)} 行，量到 ${t.lines} 行`);
  });
  // 長訊息要真的超過上限，截斷才有量到（1280、390 寬時全文比上限多）
  const long = info[3];
  if ((width === 1280 || width === 390) && !(long.natural > Number(desktop ? 3 : 2))) failures.push(`${width} 寬：長訊息全文只有 ${long.natural} 行，沒超過上限，量不到截斷`);
}

async function readState(btn) {
  return btn.evaluate((el) => {
    const s = getComputedStyle(el); const t = getComputedStyle(el.closest('.toast'));
    // 焦點框由 ::after 畫（四角都要圓，按鈕自己左邊是直角）；content 是 none 就是沒畫。inset＝框的外緣離按鈕邊緣多遠
    const a = getComputedStyle(el, '::after'); const on = a.content !== 'none' && a.outlineStyle !== 'none';
    const w = parseFloat(a.outlineWidth) + parseFloat(a.outlineOffset);
    return {
      bg: s.backgroundColor, fg: s.color, toastBg: t.backgroundColor, own: s.outlineStyle !== 'none', outline: on ? a.outlineColor : null, outlineW: parseFloat(a.outlineWidth),
      inset: on ? Math.min(...['top', 'right', 'bottom', 'left'].map((k) => parseFloat(a[k]))) - w : null,
      radii: on ? [a.borderTopLeftRadius, a.borderTopRightRadius, a.borderBottomRightRadius, a.borderBottomLeftRadius].map(parseFloat) : [],
    };
  });
}

async function checkColors(page, failures, rows, expected) {
  for (const t of TOASTS) {
    const btn = page.locator('app-process-toast .toast').nth(t.index).locator('.toast__action');
    for (const state of STATES) {
      const tag = `${t.type}・${state}`;
      await page.mouse.move(1, 1); await page.mouse.up();
      // 前一個狀態不能把這顆 toast 關掉（焦點＋按下排最後，放開空白鍵才會觸發）
      if (await btn.evaluate((el) => el.closest('.toast').classList.contains('toast--hiding'))) { failures.push(`${tag}：toast 已經在收起，前一個狀態觸發了按鈕`); break; }
      await page.evaluate(() => document.activeElement?.blur?.());
      let ok = true;
      if (state === 'hover') ok = await hoverOn(btn);
      if (state === 'active') ok = await pressOn(page, btn);
      if (state === 'focus') ok = await tabTo(page, btn);
      if (state === 'focusHover') ok = (await tabTo(page, btn)) && (await hoverOn(btn));
      if (state === 'focusActive') {
        ok = await tabTo(page, btn);
        if (ok) { await page.keyboard.down(' '); ok = await btn.evaluate((el) => el.matches(':active') && el.matches(':focus-visible')); }
      }
      if (!ok) { failures.push(`${tag}：狀態沒有套上（${state}），不讀顏色`); continue; }
      await settle(page);
      const st = await readState(btn);
      // 先把滑鼠移開再放開：在按鈕上放開會觸發按鈕，toast 收起，後面的焦點狀態就量到收起中的 toast
      await page.mouse.move(1, 1); await page.mouse.up();
      if (state === 'focusActive') await page.keyboard.up(' ');
      const [wantBg, wantFg, wantRing] = expected[t.type][state];
      const bgc = parseColor(st.bg); const tbg = parseColor(st.toastBg); const fgc = parseColor(st.fg);
      const transparent = !bgc || bgc.a === 0;
      const gotBg = transparent ? null : hex(bgc);
      if (gotBg !== wantBg) failures.push(`${tag}：按鈕底色應該是 ${wantBg ?? '透明'}，量到 ${gotBg ?? '透明'}`);
      if (!transparent && bgc.a !== 1) failures.push(`${tag}：按鈕底色不該半透明（${st.bg}）`);
      if (hex(fgc) !== wantFg) failures.push(`${tag}：按鈕字色應該是 ${wantFg}，量到 ${hex(fgc)}`);
      if (hex(tbg) !== t.toastBg) failures.push(`${tag}：toast 底色應該是 ${t.toastBg}，量到 ${hex(tbg)}`);
      const under = transparent ? tbg : bgc;
      const ratio = contrast(fgc, under);
      if (ratio < TEXT_MIN) failures.push(`${tag}：字 ${hex(fgc)} 對底 ${hex(under)} 只有 ${ratio.toFixed(2)}:1，不到 ${TEXT_MIN}`);
      let ring = null;
      if (state.startsWith('focus')) {
        const oc = st.outline ? parseColor(st.outline) : null;
        ring = oc ? hex(oc) : null;
        if (ring !== wantRing) failures.push(`${tag}：焦點框應該是 ${wantRing}，量到 ${ring ?? '沒有框'}`);
        if (oc && st.outlineW < 2) failures.push(`${tag}：焦點框只有 ${st.outlineW}px，至少 2px`);
        // 按鈕貼齊 toast 邊緣，框畫在外面會落到頁面底色上，所以要畫在按鈕裡面
        if (oc && !(st.inset > 0)) failures.push(`${tag}：焦點框要畫在按鈕裡面，外緣量到離按鈕邊緣 ${st.inset}px`);
        if (oc && st.radii.some((x) => !(x >= 4))) failures.push(`${tag}：焦點框四角都要是圓的（至少 4px），量到 ${st.radii.join('、')}`);
        if (st.own) failures.push(`${tag}：按鈕自己也畫了外框，會變成兩圈`);
        if (oc) { const rr = contrast(oc, under); if (rr < RING_MIN) failures.push(`${tag}：焦點框 ${ring} 對底 ${hex(under)} 只有 ${rr.toFixed(2)}:1，不到 ${RING_MIN}`); }
      } else if ((st.outline || st.own) && wantRing === null && (await btn.evaluate((el) => el.matches(':focus-visible')))) {
        failures.push(`${tag}：不是鍵盤焦點卻有焦點框`);
      }
      rows.push({ type: t.type, state, bg: gotBg ?? `透明（toast ${hex(tbg)}）`, fg: hex(fgc), ratio: +ratio.toFixed(2), ring });
    }
  }
}

/**
 * 放在真的 toast-container 裡（toast-container--mixed-widths：「已儲存」沒按鈕、「已匯入範本資料」有按鈕）：
 *   桌面：兩顆寬 260、320，右緣對齊。手機：兩顆都填滿容器寬，不會縮成文字寬。
 */
async function checkContainer(browser, base, breakCss, breakJs, failures) {
  for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport: vp });
    try {
      await page.goto(`${base}toast-container--mixed-widths`);
      await page.waitForSelector('app-toast-container .toast__action', { timeout: 15000 });
      await page.waitForFunction(
        () => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity),
        null, { timeout: 5000 },
      );
      if (breakCss) await page.addStyleTag({ content: breakCss });
      if (breakJs) await page.evaluate(breakJs);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const m = await page.evaluate(() => {
        const c = document.querySelector('app-toast-container .toast-container').getBoundingClientRect();
        return { c: { left: c.left, right: c.right, w: c.width }, t: [...document.querySelectorAll('app-toast-container .toast')].map((t) => { const r = t.getBoundingClientRect(); return { left: r.left, right: r.right, w: r.width }; }) };
      });
      const tag = `容器・${vp.width} 寬`;
      if (m.t.length !== 2) { failures.push(`${tag}：應該有 2 顆 toast，畫出 ${m.t.length} 顆`); continue; }
      if (vp.width >= 768) {
        const [a, b] = m.t;
        if (Math.abs(a.w - 260) > 0.5 || Math.abs(b.w - 320) > 0.5) failures.push(`${tag}：沒按鈕 260、有按鈕 320，量到 ${a.w}、${b.w}`);
        if (Math.abs(a.right - b.right) > 0.5) failures.push(`${tag}：寬窄不同的兩顆右緣差 ${Math.abs(a.right - b.right).toFixed(1)}px，應該對齊`);
      } else {
        m.t.forEach((t, i) => {
          if (Math.abs(t.w - m.c.w) > 0.5 || Math.abs(t.left - m.c.left) > 0.5) failures.push(`${tag}：第 ${i + 1} 顆寬 ${t.w.toFixed(1)}、左緣 ${t.left.toFixed(1)}，應該填滿容器（寬 ${m.c.w.toFixed(1)}、左緣 ${m.c.left.toFixed(1)}）`);
        });
      }
    } catch (e) {
      failures.push(`容器・${vp.width} 寬：量的時候出錯（${String(e.message ?? e).split('\n')[0]}）`);
    } finally {
      await page.close();
    }
  }
}

/** 強制色彩（Windows 高對比）：底色、陰影會被換掉，量 toast 的外框、字、分隔線、鍵盤焦點框看不看得到 */
async function checkForced(browser, base, breakCss, breakJs, failures, forcedRows) {
  const page = await open(browser, base, { width: 1280, height: 720 }, breakCss, breakJs);
  try {
    await page.emulateMedia({ forcedColors: 'active' });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    for (const t of TOASTS) {
      const tag = `${t.type}・強制色彩`;
      const toast = page.locator('app-process-toast .toast').nth(t.index);
      const btn = toast.locator('.toast__action');
      const r = await toast.evaluate((el) => {
        const ts = getComputedStyle(el); const bs = getComputedStyle(el.querySelector('.toast__action')); const ms = getComputedStyle(el.querySelector('.toast__msg'));
        return {
          page: getComputedStyle(document.body).backgroundColor, bg: ts.backgroundColor,
          edge: ts.outlineStyle !== 'none' && parseFloat(ts.outlineWidth) > 0 ? ts.outlineColor : (ts.borderStyle !== 'none' && parseFloat(ts.borderTopWidth) > 0 ? ts.borderTopColor : null),
          msg: ms.color, btn: bs.color, divider: bs.borderLeftStyle === 'solid' ? bs.borderLeftColor : null,
        };
      });
      const pageBg = parseColor(r.page); const bg = parseColor(r.bg);
      const flat = (c, under) => { const x = parseColor(c); return { r: x.r * x.a + under.r * (1 - x.a), g: x.g * x.a + under.g * (1 - x.a), b: x.b * x.a + under.b * (1 - x.a), a: 1 }; };
      const edge = r.edge ? contrast(flat(r.edge, pageBg), pageBg) : 0;
      const msg = contrast(flat(r.msg, bg), bg);
      const btnText = contrast(flat(r.btn, bg), bg);
      const divider = r.divider ? contrast(flat(r.divider, bg), bg) : 0;
      if (edge < RING_MIN) failures.push(`${tag}：toast 的邊緣看不出來（外框對頁面底色 ${edge.toFixed(2)}:1，不到 ${RING_MIN}）`);
      if (msg < TEXT_MIN) failures.push(`${tag}：訊息字只有 ${msg.toFixed(2)}:1`);
      if (btnText < TEXT_MIN) failures.push(`${tag}：按鈕字只有 ${btnText.toFixed(2)}:1`);
      if (divider < RING_MIN) failures.push(`${tag}：分隔線看不出來（${divider.toFixed(2)}:1）`);
      let ring = 0;
      if (!(await tabTo(page, btn))) failures.push(`${tag}：鍵盤焦點沒有套上，不讀焦點框`);
      else {
        const f = await btn.evaluate((el) => { const b = getComputedStyle(el); const s = getComputedStyle(el, '::after'); return { style: s.content === 'none' ? 'none' : s.outlineStyle, w: parseFloat(s.outlineWidth), c: s.outlineColor, bg: b.backgroundColor }; });
        const under = (() => { const x = parseColor(f.bg); return !x || x.a === 0 ? bg : x; })();
        ring = f.style === 'none' ? 0 : contrast(flat(f.c, under), under);
        if (f.style === 'none' || f.w < 2) failures.push(`${tag}：鍵盤焦點框不見了或不到 2px（${f.style} ${f.w}px）`);
        else if (ring < RING_MIN) failures.push(`${tag}：鍵盤焦點框只有 ${ring.toFixed(2)}:1`);
      }
      forcedRows.push({ type: t.type, edge: +edge.toFixed(2), msg: +msg.toFixed(2), btn: +btnText.toFixed(2), divider: +divider.toFixed(2), ring: +ring.toFixed(2) });
    }
  } finally {
    await page.close();
  }
}

export async function checkToastAction(dir, { breakCss, breakJs, expected = EXPECTED } = {}) {
  const failures = [...tableProblems(expected)];
  const rows = [];
  const forcedRows = [];
  const server = await serve(path.resolve(dir));
  const base = `http://127.0.0.1:${server.address().port}/iframe.html?viewMode=story&id=`;
  const browser = await chromium.launch();
  try {
    for (const vp of [{ width: 1280, height: 720 }, { width: 768, height: 720 }, { width: 767, height: 720 }, { width: 390, height: 844 }]) {
      const page = await open(browser, base, vp, breakCss, breakJs);
      try {
        await checkLayout(page, vp.width, failures);
        if (vp.width === 1280) await checkColors(page, failures, rows, expected);
      } catch (e) {
        failures.push(`${vp.width} 寬：量的時候出錯（${String(e.message ?? e).split('\n')[0]}）`);
      } finally {
        await page.close();
      }
    }
    await checkContainer(browser, base, breakCss, breakJs, failures);
    try {
      await checkForced(browser, base, breakCss, breakJs, failures, forcedRows);
    } catch (e) {
      failures.push(`強制色彩：量的時候出錯（${String(e.message ?? e).split('\n')[0]}）`);
    }
  } finally {
    await browser.close();
    server.close();
  }
  const want = TOASTS.length * STATES.length;
  if (rows.length !== want && !failures.length) failures.push(`顏色量了 ${rows.length} 格，應該是 ${want} 格`);
  if (forcedRows.length !== TOASTS.length && !failures.length) failures.push(`強制色彩量了 ${forcedRows.length} 種 toast，應該是 ${TOASTS.length} 種`);
  return { rows, forcedRows, failures };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
  const breakCss = opt('--break');
  const breakJs = opt('--break-js');
  const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const dir = args[0] ?? path.join(repo, 'storybook-static');
  const { rows, forcedRows, failures } = await checkToastAction(dir, { breakCss, breakJs });
  console.log('類型\t狀態\t按鈕底\t字\t對比\t焦點框');
  for (const r of rows) console.log(`${r.type}\t${r.state}\t${r.bg}\t${r.fg}\t${r.ratio}\t${r.ring ?? ''}`);
  console.log('強制色彩\t外框\t訊息字\t按鈕字\t分隔線\t焦點框');
  for (const r of forcedRows) console.log(`${r.type}\t${r.edge}\t${r.msg}\t${r.btn}\t${r.divider}\t${r.ring}`);
  if (failures.length) {
    console.error(`toast 按鈕檢查失敗（${failures.length} 項）：`);
    for (const f of failures) console.error(`  - ${f}`);
    // 用 exitCode 而不是 process.exit：輸出接到管線時，process.exit 會截斷還沒寫完的訊息（跟 check-docs 一樣）
    process.exitCode = 1;
  } else {
    console.log(`toast 按鈕檢查通過：4 種寬度的版面、容器裡桌面右緣對齊與手機填滿、${rows.length} 格顏色都對，字對底 ≥ ${TEXT_MIN}:1、焦點框 ≥ ${RING_MIN}:1；強制色彩下 ${forcedRows.length} 種 toast 的外框、字、分隔線、焦點框都看得到`);
  }
}
