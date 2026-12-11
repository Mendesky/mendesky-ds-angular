// 頭像：在範例網站（有載入 Noto Sans TC）用真的滑鼠、鍵盤量 Karma 進不去的狀態。
//
// 為什麼不放 Karma：Karma 進不去滑過、按下、鍵盤焦點（:focus-visible）、強制色彩、減少動態，也沒載入 Noto Sans TC。
//
// 量的範例：
//   avatar--clickable-kinds：可點擊的六種頭像（文字・第一個字、文字・最後兩個字、照片、沒有照片、照片載入失敗、圖示），
//     每種量平常、滑過、按下、鍵盤焦點、強制色彩；再量減少動態、報讀名稱。
//   avatar--thumb-fallback：不可點擊的照片頭像三種，量畫面上顯示什麼、報讀名稱。
//   avatar--last-two-sizes：兩個字在每個尺寸都放得進圓裡（用 Noto Sans TC 量；沒載到就失敗）。
//   avatar--palette：預設底色、8 色色盤、沒有對應色的灰（都可點擊）× 平常、滑過、按下、鍵盤焦點。
//     字和底讀截圖的像素：字要是白、底要等於 PALETTE（滑過、按下是疊 30% 黑後的色），對比 ≥ 4.5:1。
//   avatar--clickable-kinds 的圖示頭像：平常、滑過、按下、鍵盤焦點的圖示要是白、底色對，對比 ≥ 3:1（非文字）。
//   avatar--overlap：文字頭像、圖示頭像上疊一個沒設 z-index 的方塊，方塊範圍裡不能有白色像素（字、圖示不能跑到外面的元素上）。
// 格數寫死在 EXPECTED_CELLS：組合被刪少時檢查會失敗，不會照樣通過。
//
// 用法：node scripts/check-avatar.mjs [storybook-static 目錄] [--break CSS] [--break-js JS]
//   --break／--break-js 是故障注入用：開頁後加一段樣式或跑一段程式把頭像改壞，確認這支會失敗。
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const TYPES = {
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
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/** 可點擊的六種：畫面上該顯示什麼、滑過時哪裡變 */
export const CASES = {
  'text-first': { shows: 'text', text: '陳', hover: 'overlay' },
  'text-lasttwo': { shows: 'text', text: '安安', hover: 'overlay' },
  'thumb-photo': { shows: 'photo', hover: 'zoom' },
  'thumb-nosrc': { shows: 'text', text: '安安', hover: 'overlay' },
  'thumb-failed': { shows: 'text', text: '安安', hover: 'overlay' },
  icon: { shows: 'icon', hover: 'icon' },
};
const NAMES = { 'text-first': '陳安安', 'text-lasttwo': '陳安安', 'thumb-photo': '陳安安', 'thumb-nosrc': '陳安安', 'thumb-failed': '陳安安', icon: '個人面板' };
const SIZES = [28, 36, 44, 56, 64, 96, 128, 240];
const OVERLAY = 'rgba(0, 0, 0, 0.3)';
const ICON_HOVER_BG = 'rgb(104, 104, 104)';
/** 圖示頭像平常的底色（滑過時畫面上的底色是 ICON_HOVER_PX） */
const ICON_BG = '#939393';
const PRESS_BORDER = '1px solid rgb(231, 231, 231)';
const FOCUS = { style: 'solid', width: '2px', color: 'rgb(58, 156, 205)' };
const ZOOM = 'matrix(1.2, 0, 0, 1.2, 0, 0)';
// 平常 5 種狀態 × 6 種、減少動態 4 處、報讀名稱 6 + 3、照片退回文字 3、兩個字放得下 8 尺寸 × 2 個名字、圖示頭像的像素 4 種狀態、底色 10 色 × 平常／滑過／按下／鍵盤焦點、疊在頭像上的元素 2 種
export const EXPECTED_CELLS = 30 + 4 + 9 + 3 + 16 + 4 + 10 * 4 + 2;
/** 底色（avatar--palette）：每一格的底色，配白字都要 ≥ 4.5:1。2026-12-04 使用者拍板的新色盤 */
export const PALETTE = {
  'palette-default': '#2e7f8b',
  'palette-1': '#007daf', 'palette-2': '#6a17d9', 'palette-3': '#984600', 'palette-4': '#cd339c',
  'palette-5': '#007c54', 'palette-6': '#615eff', 'palette-7': '#9e6b00', 'palette-8': '#0c5f6e',
  'palette-fallback': '#757575',
};

// ── 顏色 ──
function parse(css) {
  const srgb = css.match(/^color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.]+))?\)$/);
  if (srgb) return [srgb[1], srgb[2], srgb[3]].map((v) => Math.round(+v * 255)).concat(srgb[4] === undefined ? 1 : +srgb[4]);
  const m = css.match(/^rgba?\(([\d.]+),? ([\d.]+),? ([\d.]+)(?:,? \/? ?([\d.]+))?\)$/);
  if (!m) throw new Error(`讀不懂的顏色：${css}`);
  return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
}
function lum([r, g, b]) {
  const f = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function contrast(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
const over = ([r, g, b, a], [R, G2, B]) => [r * a + R * (1 - a), g * a + G2 * (1 - a), b * a + B * (1 - a), 1];
const r3 = (v) => v.toFixed(3);

/** 讀一個頭像：顯示什麼、大小、滑過的變暗層、照片的縮放、外框、焦點框、文字色與底色 */
async function read(page, sel) {
  return page.evaluate((sel) => {
    const host = document.querySelector(sel);
    const root = host.querySelector('.avatar-root');
    const label = host.querySelector('.avatar-label');
    const img = host.querySelector('img.avatar-img');
    const textInner = host.querySelector('.avatar-text-inner');
    const iconInner = host.querySelector('.avatar-icon-inner');
    const inner = textInner ?? iconInner;
    const rs = getComputedStyle(root);
    const rect = root.getBoundingClientRect();
    const layers = [];
    for (let e = label ?? inner ?? root; e; e = e.parentElement) layers.push(getComputedStyle(e).backgroundColor);
    // 文字要真的畫在畫面上才算（藏起來的不算）
    const visible = (e) => {
      if (!e || !e.getClientRects().length) return false;
      for (let x = e; x && x !== host; x = x.parentElement) {
        const s = getComputedStyle(x);
        if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) return false;
      }
      return true;
    };
    return {
      label: visible(label) ? label.textContent.trim() : null,
      img: img ? { opacity: getComputedStyle(img).opacity, transform: getComputedStyle(img).transform, transition: getComputedStyle(img).transitionDuration } : null,
      icon: !!host.querySelector('app-icon'),
      size: [rect.width, rect.height],
      overlay: inner ? getComputedStyle(inner, '::after').backgroundColor : null,
      overlayTransition: inner ? getComputedStyle(inner, '::after').transitionDuration : null,
      iconBg: iconInner ? getComputedStyle(iconInner).backgroundColor : null,
      iconTransition: iconInner ? getComputedStyle(iconInner).transitionDuration : null,
      border: `${rs.borderTopWidth} ${rs.borderTopStyle} ${rs.borderTopColor}`,
      outline: { style: rs.outlineStyle, width: rs.outlineWidth, color: rs.outlineColor },
      color: label ? getComputedStyle(label).color : null,
      layers,
      canvas: getComputedStyle(document.documentElement).backgroundColor,
      focused: root.contains(document.activeElement) || root === document.activeElement,
    };
  }, sel);
}
function effectiveBg(layers, canvas) {
  const base = parse(canvas);
  let c = base[3] === 1 ? base : [255, 255, 255, 1];
  for (const l of [...layers].reverse()) c = over(parse(l), c);
  return c;
}

/** 畫面上顯示的跟這種頭像該顯示的一樣 */
function showsRight(r, want) {
  if (want.shows === 'text') return r.label === want.text && !r.img;
  if (want.shows === 'photo') return r.label === null && r.img && r.img.opacity === '1';
  return r.icon;
}

/** 色盤每一格量的狀態 */
export const PALETTE_STATES = ['平常', '滑過', '按下', '鍵盤焦點'];
/** 滑過、按下時底色疊 30% 黑（OVERLAY）後的顏色 */
const darken = (h) => hex(over(parse(OVERLAY), parse(rgbOf(h))));
/** 圖示頭像滑過、按下時畫面上的底色：#686868 疊 30% 黑 */
const ICON_HOVER_PX = '#494949';
const rgbOf = (h) => `rgb(${parseInt(h.slice(1, 3), 16)}, ${parseInt(h.slice(3, 5), 16)}, ${parseInt(h.slice(5, 7), 16)})`;
const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) <= 2);

/** 截一格頭像的字（或圖示）的範圍，回傳最亮（字、圖示）和最暗（底）的像素 */
async function pixels(page, sel, inner = '.avatar-label') {
  const label = page.locator(`${sel} ${inner}`);
  const box = await label.boundingBox();
  const png = await page.screenshot({ clip: box, animations: 'disabled', caret: 'hide' });
  return page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const cv = document.createElement('canvas');
    cv.width = img.width;
    cv.height = img.height;
    const ctx = cv.getContext('2d', { colorSpace: 'srgb' });
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
    const l = (i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    let hi = 0, lo = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (l(i) > l(hi)) hi = i;
      if (l(i) < l(lo)) lo = i;
    }
    return { text: [d[hi], d[hi + 1], d[hi + 2]], bg: [d[lo], d[lo + 1], d[lo + 2]] };
  }, png.toString('base64'));
}

export async function checkAvatar(dir, { breakCss = '', breakJs = '' } = {}) {
  const server = await serve(path.resolve(dir));
  const base = `http://127.0.0.1:${server.address().port}/iframe.html?viewMode=story&id=`;
  const browser = await chromium.launch();
  const failures = [];
  const rows = [];
  let cells = 0;
  /** 畫面上的字（或圖示）要是白、底要等於期望值，對比 ≥ min（字 4.5、圖示 3） */
  const checkPixels = (c, state, px, wantBg, { what = '字', min = 4.5 } = {}) => {
    const tc = contrast(px.text, px.bg);
    if (!near(px.text, [255, 255, 255])) failures.push(`${c}・${state}：${what}是 ${hex(px.text)}，應該是白色 #ffffff（被什麼蓋住了）`);
    if (!near(px.bg, parse(rgbOf(wantBg)))) failures.push(`${c}・${state}：底是 ${hex(px.bg)}，應該是 ${wantBg}`);
    if (tc < min) failures.push(`${c}・${state}：白${what}對比 ${r3(tc)}，不到 ${min}`);
    rows.push({ label: `${c}・${state}`, value: `底 ${hex(px.bg)}、${what} ${hex(px.text)}，對比 ${r3(tc)}` });
  };
  const open = async (story, opts = {}, { stillTransitions = false } = {}) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, ...opts });
    await page.goto(`${base}${story}`);
    await page.waitForSelector('app-avatar .avatar-root', { timeout: 15000 });
    // 照片載完或載入失敗才量
    await page.waitForFunction(() => [...document.querySelectorAll('img.avatar-img')].every((i) => i.complete), null, { timeout: 15000 });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    if (!stillTransitions) await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' });
    if (breakCss) await page.addStyleTag({ content: breakCss });
    if (breakJs) await page.evaluate(breakJs);
    return page;
  };
  const sel = (c) => `app-avatar[data-case="${c}"]`;

  try {
    // ── 可點擊的六種 × 平常、滑過、按下、鍵盤焦點 ──
    const page = await open('avatar--clickable-kinds');
    try {
      for (const [c, want] of Object.entries(CASES)) {
        const host = page.locator(`${sel(c)} button.avatar-root`);
        cells++;
        const normal = await read(page, sel(c));
        if (!showsRight(normal, want)) failures.push(`${c}・平常：顯示的不對（文字「${normal.label}」、照片 ${JSON.stringify(normal.img)}、圖示 ${normal.icon}）`);
        if (normal.size[0] !== 44 || normal.size[1] !== 44) failures.push(`${c}・平常：大小 ${normal.size.join('×')}，應該是 44×44`);
        if (want.hover === 'overlay' && normal.overlay !== 'rgba(0, 0, 0, 0)') failures.push(`${c}・平常：變暗層 ${normal.overlay}，應該是透明`);
        rows.push({ label: `${c}・平常`, value: normal.label ?? (normal.img ? '照片' : '圖示') });

        cells++;
        const box = await host.boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        const hover = await read(page, sel(c));
        if (want.hover === 'overlay' && hover.overlay !== OVERLAY) failures.push(`${c}・滑過：變暗層 ${hover.overlay}，應該是 ${OVERLAY}`);
        if (want.hover === 'zoom' && hover.img?.transform !== ZOOM) failures.push(`${c}・滑過：照片 ${hover.img?.transform}，應該放大成 ${ZOOM}`);
        if (want.hover === 'icon' && (hover.iconBg !== ICON_HOVER_BG || hover.overlay !== OVERLAY)) failures.push(`${c}・滑過：底色 ${hover.iconBg}、變暗層 ${hover.overlay}，應該是 ${ICON_HOVER_BG}、${OVERLAY}`);
        if (!showsRight(hover, want)) failures.push(`${c}・滑過：顯示的不對`);
        rows.push({ label: `${c}・滑過`, value: hover.overlay ?? hover.img?.transform });

        cells++;
        await page.mouse.down();
        const press = await read(page, sel(c));
        await page.mouse.move(0, 0);
        await page.mouse.up();
        if (press.border !== PRESS_BORDER) failures.push(`${c}・按下：外框 ${press.border}，應該是 ${PRESS_BORDER}`);
        if (press.size[0] !== 44 || press.size[1] !== 44) failures.push(`${c}・按下：大小 ${press.size.join('×')}，應該是 44×44`);
        rows.push({ label: `${c}・按下`, value: press.border });
      }

      // 鍵盤：從頁面最前面按 Tab，依序停在六個頭像上
      await page.evaluate(() => { document.activeElement?.blur(); window.getSelection()?.removeAllRanges(); });
      await page.mouse.click(2, 2);
      for (const c of Object.keys(CASES)) {
        cells++;
        await page.keyboard.press('Tab');
        const f = await read(page, sel(c));
        if (!f.focused) { failures.push(`${c}・鍵盤焦點：按 Tab 沒停在這個頭像上`); continue; }
        const o = f.outline;
        if (o.style !== FOCUS.style || o.width !== FOCUS.width || o.color !== FOCUS.color) failures.push(`${c}・鍵盤焦點：焦點框 ${o.style} ${o.width} ${o.color}，應該是 ${FOCUS.style} ${FOCUS.width} ${FOCUS.color}`);
        if (!showsRight(f, CASES[c])) failures.push(`${c}・鍵盤焦點：顯示的不對`);
        rows.push({ label: `${c}・鍵盤焦點`, value: `${o.style} ${o.width} ${o.color}` });
      }

      // 報讀名稱：可點擊時是按鈕，名稱是完整名字（圖示用 ariaLabel）
      for (const [c, name] of Object.entries(NAMES)) {
        cells++;
        const snap = await page.locator(sel(c)).ariaSnapshot();
        if (!snap.includes(`button "${name}"`)) failures.push(`${c}・報讀：應該念「按鈕 ${name}」，無障礙樹是 ${snap.replace(/\n/g, ' ')}`);
        rows.push({ label: `${c}・報讀`, value: snap.replace(/\n/g, ' ') });
      }
    } finally {
      await page.close();
    }

    // ── 強制色彩：焦點框看得到，文字看得到 ──
    const fc = await open('avatar--clickable-kinds');
    try {
      await fc.emulateMedia({ forcedColors: 'active' });
      await fc.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      await fc.mouse.click(2, 2);
      for (const c of Object.keys(CASES)) {
        cells++;
        await fc.keyboard.press('Tab');
        const f = await read(fc, sel(c));
        const canvas = parse(f.canvas)[3] === 1 ? parse(f.canvas) : [255, 255, 255, 1];
        if (!f.focused || f.outline.style === 'none') { failures.push(`${c}・強制色彩：焦點框不見了（${f.outline.style}）`); continue; }
        const oc = contrast(over(parse(f.outline.color), canvas), canvas);
        if (oc < 3) failures.push(`${c}・強制色彩：焦點框對比 ${r3(oc)}，不到 3`);
        let tc = null;
        if (f.color) {
          const bg = effectiveBg(f.layers, f.canvas);
          tc = contrast(over(parse(f.color), bg), bg);
          if (tc < 4.5) failures.push(`${c}・強制色彩：文字對比 ${r3(tc)}，不到 4.5`);
        }
        rows.push({ label: `${c}・強制色彩`, value: `焦點框 ${oc.toFixed(2)}${tc === null ? '' : `、文字 ${tc.toFixed(2)}`}` });
      }
    } finally {
      await fc.close();
    }

    // ── 減少動態：照片放大、變暗、換底色都不播動畫 ──
    const rm = await open('avatar--clickable-kinds', { reducedMotion: 'reduce' }, { stillTransitions: true });
    try {
      const photo = await read(rm, sel('thumb-photo'));
      const text = await read(rm, sel('text-first'));
      const icon = await read(rm, sel('icon'));
      const zero = (v) => v.split(',').every((d) => parseFloat(d) === 0);
      const checks = [
        ['照片放大', photo.img?.transition],
        ['文字頭像變暗', text.overlayTransition],
        ['圖示頭像換底色', icon.iconTransition],
        ['圖示頭像變暗', icon.overlayTransition],
      ];
      for (const [what, v] of checks) {
        cells++;
        if (!v || !zero(v)) failures.push(`減少動態・${what}：動畫時間 ${v}，應該是 0`);
        rows.push({ label: `減少動態・${what}`, value: v });
      }
    } finally {
      await rm.close();
    }

    // ── 不可點擊的照片頭像：顯示什麼、報讀念完整名字 ──
    const tf = await open('avatar--thumb-fallback');
    try {
      for (const c of ['thumb-photo', 'thumb-nosrc', 'thumb-failed']) {
        cells++;
        const r = await read(tf, sel(c));
        if (!showsRight(r, CASES[c])) failures.push(`不可點擊 ${c}：顯示的不對（文字「${r.label}」、照片 ${JSON.stringify(r.img)}）`);
        rows.push({ label: `不可點擊 ${c}`, value: r.label ?? '照片' });
        cells++;
        const snap = await tf.locator(sel(c)).ariaSnapshot();
        if (!snap.includes('img "陳安安"')) failures.push(`不可點擊 ${c}・報讀：應該念「圖片 陳安安」，無障礙樹是 ${snap.replace(/\n/g, ' ')}`);
        if (snap.includes('安安"') && !snap.includes('陳安安')) failures.push(`不可點擊 ${c}・報讀：念的是畫面上的字`);
        rows.push({ label: `不可點擊 ${c}・報讀`, value: snap.replace(/\n/g, ' ') });
      }
    } finally {
      await tf.close();
    }

    // ── 圖示頭像的圖示和底：平常、滑過、按下、鍵盤焦點（讀像素；圖示是非文字，門檻 3:1） ──
    // 滑過、按下時底色變深成 #686868 再疊 30% 黑，圖示要畫在黑色層上面、維持白色。
    const ic = await open('avatar--clickable-kinds', { deviceScaleFactor: 2 });
    try {
      const icSel = sel('icon');
      const btn = ic.locator(`${icSel} button.avatar-root`);
      const opt = { what: '圖示', min: 3 };
      cells++;
      await ic.mouse.move(0, 0);
      checkPixels('icon', '平常', await pixels(ic, icSel, '.avatar-icon-inner > app-icon'), ICON_BG, opt);
      cells++;
      const box = await btn.boundingBox();
      await ic.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      if (!(await btn.evaluate((b) => b.matches(':hover')))) failures.push('icon・滑過：:hover 沒有套上');
      else checkPixels('icon', '滑過', await pixels(ic, icSel, '.avatar-icon-inner > app-icon'), ICON_HOVER_PX, opt);
      cells++;
      await ic.mouse.down();
      if (!(await btn.evaluate((b) => b.matches(':active')))) failures.push('icon・按下：:active 沒有套上');
      else checkPixels('icon', '按下', await pixels(ic, icSel, '.avatar-icon-inner > app-icon'), ICON_HOVER_PX, opt);
      await ic.mouse.move(0, 0);
      await ic.mouse.up();
      cells++;
      await btn.focus();
      if (!(await btn.evaluate((b) => b === document.activeElement && b.matches(':focus-visible')))) {
        // 程式 focus 不一定算鍵盤焦點：改從前一個可聚焦元素按 Tab 過來
        await ic.evaluate((s) => {
          const all = [...document.querySelectorAll('button.avatar-root')];
          const i = all.indexOf(document.querySelector(`${s} button.avatar-root`));
          (all[i - 1] ?? document.body).focus();
        }, icSel);
        await ic.keyboard.press('Tab');
      }
      if (!(await btn.evaluate((b) => b === document.activeElement && b.matches(':focus-visible')))) failures.push('icon・鍵盤焦點：沒有停在圖示頭像上');
      else checkPixels('icon', '鍵盤焦點', await pixels(ic, icSel, '.avatar-icon-inner > app-icon'), ICON_BG, opt);
    } finally {
      await ic.close();
    }

    // ── 疊在頭像上的元素：使用端疊一個沒設 z-index 的方塊，字、圖示不能跑到方塊上面 ──
    // 字和圖示用 z-index:1 畫在滑過的黑色層上面；這個 z-index 要被頭像裡那一層（isolation）關住，否則會蓋過外面的元素。
    const ov = await open('avatar--overlap', { deviceScaleFactor: 2 });
    try {
      for (const k of ['text', 'icon']) {
        cells++;
        const c = `overlap-${k}`;
        const block = ov.locator(`[data-case="${c}"] [data-overlap]`);
        if (!(await block.count())) { failures.push(`${c}：範例裡沒有疊在上面的方塊`); continue; }
        const box = await block.boundingBox();
        // 往內縮 1px，避開方塊邊緣的反鋸齒
        const clip = { x: box.x + 1, y: box.y + 1, width: box.width - 2, height: box.height - 2 };
        const png = await ov.screenshot({ clip, animations: 'disabled', caret: 'hide' });
        const white = await ov.evaluate(async (b64) => {
          const img = new Image();
          img.src = `data:image/png;base64,${b64}`;
          await img.decode();
          const cv = document.createElement('canvas');
          cv.width = img.width;
          cv.height = img.height;
          const ctx = cv.getContext('2d', { colorSpace: 'srgb' });
          ctx.drawImage(img, 0, 0);
          const d = ctx.getImageData(0, 0, cv.width, cv.height).data;
          let n = 0;
          for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 200 && d[i + 2] > 200) n++;
          return n;
        }, png.toString('base64'));
        if (white > 0) failures.push(`${c}：疊在上面的方塊裡有 ${white} 個白色像素，頭像的${k === 'text' ? '字' : '圖示'}跑到外面的元素上了`);
        rows.push({ label: `${c}・疊在上面的方塊`, value: `白色像素 ${white} 個` });
      }
    } finally {
      await ov.close();
    }

    // ── 底色：預設、8 色、沒有對應色 × 平常、滑過、按下、鍵盤焦點 ──
    // 字和底的顏色讀畫面上的像素，不讀樣式：滑過的變暗層（::after）畫在字上面還是下面，只有像素看得出來。
    // 字＝字的範圍裡最亮的像素，底＝最暗的像素；兩倍解析度截圖，字的筆畫中間才有完整的白。
    const pal = await open('avatar--palette', { deviceScaleFactor: 2 });
    try {
      const present = {};
      for (const c of Object.keys(PALETTE)) present[c] = !!(await pal.$(sel(c)));
      for (const [c, want] of Object.entries(PALETTE)) {
        cells++;
        if (!present[c]) {
          failures.push(`${c}・平常：範例裡沒有這一格`);
          cells += PALETTE_STATES.length - 1;
          continue;
        }
        // 平常：樣式上的底色要等於色盤（確認元件真的吃到 token），像素也要對
        const r = await read(pal, sel(c));
        const bg = effectiveBg(r.layers, r.canvas);
        const hexBg = hex(bg);
        if (hexBg !== want) failures.push(`${c}・平常：底色 ${hexBg}，應該是 ${want}`);
        await pal.mouse.move(0, 0);
        checkPixels(c, '平常', await pixels(pal, sel(c)), want);

        // 滑過：確認 :hover 真的套上才讀
        cells++;
        const btn = pal.locator(`${sel(c)} button.avatar-root`);
        if (!(await btn.count())) {
          failures.push(`${c}・滑過：不是可點擊的頭像，量不到滑過、按下`);
          cells++;
          continue;
        }
        const box = await btn.boundingBox();
        await pal.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        if (!(await btn.evaluate((b) => b.matches(':hover')))) failures.push(`${c}・滑過：:hover 沒有套上`);
        else checkPixels(c, '滑過', await pixels(pal, sel(c)), darken(want));

        // 按下：滑鼠還在上面，所以同時是滑過
        cells++;
        await pal.mouse.down();
        if (!(await btn.evaluate((b) => b.matches(':active')))) failures.push(`${c}・按下：:active 沒有套上`);
        else checkPixels(c, '按下', await pixels(pal, sel(c)), darken(want));
        await pal.mouse.move(0, 0);
        await pal.mouse.up();
      }

      // 鍵盤焦點：從頁面最前面按 Tab，依序停在每一格上
      await pal.evaluate(() => { document.activeElement?.blur(); window.getSelection()?.removeAllRanges(); });
      await pal.mouse.click(2, 2);
      await pal.mouse.move(0, 0);
      for (const [c, want] of Object.entries(PALETTE)) {
        if (!present[c]) continue;
        cells++;
        const btn = pal.locator(`${sel(c)} button.avatar-root`);
        // 不能點的那一格滑過時已經報過；Tab 也不會停在它上面，不按 Tab，後面的格子才不會錯開
        if (!(await btn.count())) continue;
        await pal.keyboard.press('Tab');
        if (!(await btn.evaluate((b) => b === document.activeElement && b.matches(':focus-visible')))) {
          failures.push(`${c}・鍵盤焦點：按 Tab 沒停在這一格上`);
          continue;
        }
        checkPixels(c, '鍵盤焦點', await pixels(pal, sel(c)), want);
      }
    } finally {
      await pal.close();
    }

    // ── 兩個字在每個尺寸都放得進圓裡（Noto Sans TC） ──
    const fit = await open('avatar--last-two-sizes');
    try {
      const font = await fit.evaluate(async () => {
        const out = [];
        for (const label of document.querySelectorAll('.avatar-label')) {
          const cs = getComputedStyle(label);
          const faces = await document.fonts.load(`${cs.fontWeight} ${cs.fontSize} "Noto Sans TC"`, label.textContent);
          out.push(faces.some((f) => f.family.replace(/["']/g, '') === 'Noto Sans TC' && f.status === 'loaded'));
        }
        await document.fonts.ready;
        return out;
      });
      if (!font.length || font.some((ok) => !ok)) {
        failures.push('兩個字放得下：Noto Sans TC 沒載入，用後備字型量不準，不比對');
      } else {
        const measured = await fit.evaluate(() =>
          [...document.querySelectorAll('app-avatar')].map((host) => {
            const root = host.querySelector('.avatar-root');
            const inner = host.querySelector('.avatar-text-inner');
            const label = host.querySelector('.avatar-label');
            const c = root.getBoundingClientRect();
            // 字畫在哪裡：用 Range 量字本身的框，不量 span（span 的高是行高）
            const range = document.createRange();
            range.selectNodeContents(label);
            const t = range.getBoundingClientRect();
            const cx = c.left + c.width / 2;
            const cy = c.top + c.height / 2;
            const far = Math.max(...[[t.left, t.top], [t.right, t.top], [t.left, t.bottom], [t.right, t.bottom]].map(([x, y]) => Math.hypot(x - cx, y - cy)));
            return { size: c.width, text: label.textContent.trim(), fontSize: getComputedStyle(label).fontSize, overflow: inner.scrollWidth > inner.clientWidth, far, radius: c.width / 2 };
          }),
        );
        for (const m of measured) {
          cells++;
          const label = `兩個字放得下・${m.size}・${m.text}`;
          if (m.overflow) failures.push(`${label}：字比圓寬`);
          if (m.far > m.radius) failures.push(`${label}：字的角離圓心 ${m.far.toFixed(2)}，超過半徑 ${m.radius}`);
          rows.push({ label, value: `字級 ${m.fontSize}，最遠的角 ${m.far.toFixed(1)}／半徑 ${m.radius}` });
        }
        const sizes = new Set(measured.map((m) => m.size));
        if (SIZES.some((s) => !sizes.has(s))) failures.push(`兩個字放得下：少量了尺寸（量到 ${[...sizes].join('、')}）`);
      }
    } finally {
      await fit.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  if (cells !== EXPECTED_CELLS) failures.push(`量了 ${cells} 格，應該是 ${EXPECTED_CELLS} 格`);
  return { rows, failures, cells };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (flag) => { const i = args.indexOf(flag); if (i < 0) return ''; const v = args[i + 1]; args.splice(i, 2); return v; };
  const breakCss = opt('--break');
  const breakJs = opt('--break-js');
  const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const dir = args[0] ?? path.join(repo, 'storybook-static');
  const { rows, failures, cells } = await checkAvatar(dir, { breakCss, breakJs });
  for (const r of rows) console.log(`${r.label}\t${r.value}`);
  if (failures.length) {
    console.error(`頭像檢查失敗（${failures.length} 項）：`);
    for (const f of failures) console.error(`  - ${f}`);
    // 用 exitCode 而不是 process.exit：輸出接到管線時，process.exit 會截斷還沒寫完的訊息（跟 check-docs 一樣）
    process.exitCode = 1;
  } else {
    console.log(`頭像檢查通過：${cells} 格；六種可點擊頭像的平常、滑過、按下、鍵盤焦點、強制色彩，減少動態不播動畫，報讀念完整名字，照片退回文字，兩個字在每個尺寸都放得進圓裡，圖示頭像四種狀態的圖示是白色、對比過 3，預設底色、8 色、沒有對應色的灰在平常、滑過、按下、鍵盤焦點都是白字、底色對，對比過 4.5，疊在頭像上的元素蓋得住字和圖示`);
  }
}
