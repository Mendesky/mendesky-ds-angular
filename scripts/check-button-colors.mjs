// 按鈕顏色與快速鍵提示：在範例網站上用真的滑鼠、鍵盤、強制色彩量。
//
// 為什麼不放 Karma：Karma 沒辦法讓瀏覽器真的進入滑過（:hover）、按下（:active）、鍵盤焦點（:focus-visible）和強制色彩。
// 平常狀態、拆鍵、各尺寸排版在 Karma（button-shortcut.spec.ts）；這裡量那四種狀態，另外用瀏覽器真的算出來的報讀名稱比對。
//
// 量的範例：button--shortcut-appearances（15 種外觀，每種一顆可用、一顆停用，都帶 ⌘K）、button--shortcut-keys（三種拆鍵）、
// button--shortcut-with-description（15 種外觀，雙行模式：標題加說明；另一顆停用但可點）、
// button--content-colors（會換深藍底的 5 種次要外觀，各一顆帶圖示、一顆放自己的內容）。
// 每種外觀依序量：平常 → 鍵盤焦點（按 Tab 移過去）→ 滑過（滑鼠移上去）→ 按下（按住滑鼠）。
// 量之前關掉轉場（transition: none）：轉場 0.15 秒，轉到一半讀到的是中間色。關掉只影響「多久變過去」，不影響變成什麼顏色。
//
// 每一格檢查：
//   底色、文字色等於 EXPECTED（filled primary 和次要按鈕的深藍、success 和 danger 換過的紅綠是定案的值；其他是改之前的值，防止順手改到）。
//   次要按鈕換深藍的狀態（CHANGED）：outlined 的框線透明，elevated 按下沒有陰影。
//   提示的每個框：字色等於按鈕文字色；框線是文字色的 30%。
//   filled primary 每種狀態、次要按鈕換深藍的狀態（CHANGED）、紅綠換色後的狀態（RECOLORED）：文字、提示對比都 ≥ 4.5。滑過只多 0.02，一樣要過。
//   其他：對比照印出來；低於 4.5 的是按鈕文字本身的既有問題，記下來，不擋。
//   鍵盤焦點：有焦點框，底色等於平常。
//   停用：灰底 #e7e7e7、灰字 #d3d3d3，提示跟著灰字、一樣是 2 框，不要求對比。
//   強制色彩：每種外觀的平常、停用都量，框線對比 ≥ 3、提示字對比 ≥ 4.5（停用不要求字的對比）。
//   雙行模式（15 種外觀）：平常、滑過、按下（滑鼠）、按下（鍵盤空白鍵）。
//     字色：平常是深色標題 #1c1c2e、灰色說明 #939393（filled primary、filled success、filled danger 例外，用按鈕的白字）；滑過、兩種按下，標題和說明都等於按鈕文字色。
//     鍵盤按下的標題、說明跟滑鼠按下一樣（鍵盤按下時滑鼠不在按鈕上，只靠按下的規則）。
//     對比：filled primary 每種狀態、次要按鈕換深藍的狀態（CHANGED）、紅綠換色後的狀態（RECOLORED），標題和說明各自 ≥ 4.5。其他照印、低於 4.5 記下來。
//   雙行模式停用但可點：滑過、按下（滑鼠、鍵盤）時，標題和說明都跟平常一樣，不換成停用的灰字。
//   圖示和自己放的內容：次要按鈕換深藍的狀態，圖示、內容都是白色，對比 ≥ 4.5。
//   新增入口（icon-btn--primary-filled 範例的 app-icon-btn PrimaryFilled 和全域 .app-action-cta-btn）：
//     平常、鍵盤焦點、滑過、按下的底色等於 filled primary，不用透明度淡化，白色圖示對比 ≥ 4.5；停用是 #1a6489 淡到 40%。
//   報讀名稱：瀏覽器算出來的名稱，等於同樣文字用改之前的寫法（文字一段、提示一段）算出來的名稱。
// 對比跟門檻比的是沒四捨五入的值；印出來才取到小數第 2 位（4.495 不能因為印成 4.50 就算過）。
//
// 自己驗自己：加 --break '<css>' 或 --break-js '<程式>' 會在量之前把範例改壞（不改原始碼），用來確認改壞時會紅。
//
// 用法：node scripts/check-button-colors.mjs [storybook-static 目錄] [--break '<css>'] [--break-js '<js>']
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

export function serve(dir) {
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

const W = '#ffffff';
const L = '#f1f3f5';
const G = '#686868';
const T = 'rgba(0, 0, 0, 0)';
/**
 * 每種外觀四種狀態的 [按鈕自己的底色, 文字色]。底色比的是按鈕自己的值（含透明度），不是蓋在頁面上之後的顏色：
 * 範例網站的頁面底色不是白色，透明的按鈕蓋上去會跟著頁面變。對比則用蓋在頁面上之後看到的顏色算。
 * filled primary 是定案的深藍。success 和 danger 是 12-08 換的紅綠：filled success 平常 #538227、滑過 #446b20、按下 #355319，三種狀態都是白字；
 * filled danger 白字，2026-12-28 起平常 #c94848、滑過 #a53b3b、按下 #812e2e；ghost danger 平常字 #c94848，滑過、按下跟 filled danger 同底白字；outlined success 按下改 #355319 底白字。
 * outlined danger、tonal danger 是 2026-12-30 新加的：平常紅字（outlined 加紅框），滑過、按下跟 filled danger 同色。
 * filled neutral 是 2026-12-31 換的：白字，底色深一階，平常 #686868、滑過 #535353、按下 #333333。
 * 其他是改之前 button.component.scss 的值，不能變。
 */
export const EXPECTED = {
  'filled-primary': { normal: ['#1a6489', W], hover: ['#287ea9', W], active: ['#0f4a67', W] },
  'filled-success': { normal: ['#538227', W], hover: ['#446b20', W], active: ['#355319', W] },
  'filled-danger': { normal: ['#c94848', W], hover: ['#a53b3b', W], active: ['#812e2e', W] },
  'filled-neutral': { normal: ['#686868', W], hover: ['#535353', W], active: ['#333333', W] },
  'tonal-primary': { normal: [L, G], hover: ['#287ea9', W], active: ['#0f4a67', W] },
  'tonal-neutral': { normal: [L, G], hover: ['#7d7d7d', L], active: ['#535353', L] },
  'tonal-danger': { normal: [L, '#a53b3b'], hover: ['#a53b3b', W], active: ['#812e2e', W] },
  'outlined-primary': { normal: [W, G], hover: ['#287ea9', W], active: ['#0f4a67', W] },
  'outlined-success': { normal: [W, G], hover: [W, G], active: ['#355319', W] },
  'outlined-neutral': { normal: ['rgba(255, 255, 255, 0.7)', G], hover: ['#686868', L], active: ['#0f4a67', W] },
  'outlined-danger': { normal: [W, '#c94848'], hover: ['#a53b3b', W], active: ['#812e2e', W] },
  'ghost-primary': { normal: [T, G], hover: ['#287ea9', W], active: ['#0f4a67', W] },
  'ghost-neutral': { normal: [T, G], hover: ['#939393', L], active: ['#686868', L] },
  'ghost-danger': { normal: [T, '#c94848'], hover: ['#a53b3b', W], active: ['#812e2e', W] },
  'elevated-primary': { normal: [T, G], hover: ['rgba(255, 255, 255, 0.5)', G], active: ['#0f4a67', W] },
};
/** 次要按鈕換成深藍底白字的狀態（滑過 #287ea9、按下 #0f4a67）：文字、提示、圖示、內容對比都要 ≥ 4.5 */
export const CHANGED = {
  'tonal-primary': ['hover', 'active'],
  'outlined-primary': ['hover', 'active'],
  'ghost-primary': ['hover', 'active'],
  'outlined-neutral': ['active'],
  'elevated-primary': ['active'],
};
/**
 * 紅綠換色後過 4.5 的狀態，一樣要擋（不在 CHANGED 裡：CHANGED 另外管框線透明、陰影、圖示與內容的格數）。
 * 12-08 換了 success 和 danger 的滑過、按下；12-28 再把 filled danger 平常、ghost danger 滑過從 #ff7373（白字只有 2.64）換成深紅，這兩格也開始擋。
 * 12-31 換了 filled neutral（原本 3.70），三種狀態都擋。
 * ghost danger 平常沒有底色，對比跟著頁面底色走，不擋。
 */
export const RECOLORED = {
  'filled-success': ['normal', 'hover', 'active'],
  'filled-danger': ['normal', 'hover', 'active'],
  'filled-neutral': ['normal', 'hover', 'active'],
  'outlined-success': ['active'],
  'ghost-danger': ['hover', 'active'],
  'tonal-danger': ['hover', 'active'],
  'outlined-danger': ['hover', 'active'],
};
/**
 * 平常狀態的字也要 ≥ 4.5 的外觀，只管單行。雙行模式平常的說明是共用的灰字 #939393，本來就不到 4.5，不在這裡擋。
 */
export const NORMAL_SINGLE = ['tonal-danger', 'outlined-danger'];
/** 框線有自己顏色的外觀：平常要等於這個值、跟底色對比 ≥ 3；滑過、按下透明 */
export const BORDERED = { 'outlined-danger': '#c94848' };
/**
 * CHANGED、RECOLORED 的外觀名稱要在 EXPECTED 裡、狀態只能是 normal／hover／active。
 * 拼錯的話 enforced() 不會報錯，只會悄悄不擋那一格，所以量之前先檢查，有錯就算失敗。
 */
export function tableProblems(expected = EXPECTED, tables = { CHANGED, RECOLORED }) {
  const problems = [];
  for (const [tableName, table] of Object.entries(tables)) {
    for (const [name, states] of Object.entries(table)) {
      if (!(name in expected)) problems.push(`${tableName} 的外觀「${name}」不在 EXPECTED 裡`);
      for (const st of states) if (!['normal', 'hover', 'active'].includes(st)) problems.push(`${tableName} 的「${name}」狀態「${st}」不是 normal／hover／active`);
    }
  }
  return problems;
}
/** 這格的對比要不要擋：filled primary 每種狀態都擋；次要按鈕只擋換深藍的狀態；紅綠只擋換色後的狀態（鍵盤按下算按下） */
const enforced = (name, state) => {
  const s = state === 'keyActive' ? 'active' : state === 'focus' ? 'normal' : state;
  return name === 'filled-primary' || (CHANGED[name] ?? []).includes(s) || (RECOLORED[name] ?? []).includes(s);
};
const DISABLED = ['#e7e7e7', '#d3d3d3'];
/** 每顆範例按鈕的快速鍵是 ⌘K，應該畫 2 框 */
const KEYS = 2;
/** 雙行模式量的外觀和狀態：15 種外觀都量，按下的規則每種外觀都套到。按下分滑鼠和鍵盤兩種：鍵盤按住時滑鼠不在按鈕上，滑過的規則套不到 */
const DESC_CASES = Object.keys(EXPECTED);
/** 雙行模式平常的標題、說明色（WHITE_DESC 裡的外觀例外，用按鈕的白字） */
const DESC_NORMAL = ['#1c1c2e', '#939393'];
/** 雙行模式平常就用按鈕白字的外觀 */
const WHITE_DESC = ['filled-primary', 'filled-success', 'filled-danger', 'filled-neutral'];
const DESC_STATES = { normal: '平常', hover: '滑過', active: '按下（滑鼠）', keyActive: '按下（鍵盤）' };
/**
 * 頁面主要的新增入口：app-icon-btn PrimaryFilled 和全域 .app-action-cta-btn（本體 core.scss），跟 filled primary 同色。
 * 範例 icon-btn--primary-filled；data-case 是外框，裡面那顆 button 才是按鈕。
 */
const CTA = { 'primary-filled': 'app-icon-btn PrimaryFilled', cta: '.app-action-cta-btn' };
const CTA_STATES = { normal: '平常', focus: '鍵盤焦點', hover: '滑過', active: '按下' };
/**
 * 應該量到的格數：15 種外觀 × 平常、焦點、滑過、按下、停用、強制色彩平常、強制色彩停用 = 105，
 * 加雙行模式 15 種外觀 × 4 種狀態 = 165，加雙行停用但可點的滑過、按下（滑鼠）、按下（鍵盤）= 168，
 * 加新增入口 2 種 × 平常、焦點、滑過、按下、停用 = 178，
 * 加圖示和內容：次要按鈕換深藍的 8 個狀態（CHANGED）× 圖示、內容 = 194；寫死，少量了會失敗
 */
export const EXPECTED_CELLS = 194;

// ── 顏色 ──
export function parse(css) {
  if (css.startsWith('#')) return [1, 3, 5].map((i) => parseInt(css.slice(i, i + 2), 16)).concat(1);
  const srgb = css.match(/^color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.]+))?\)$/);
  if (srgb) return [srgb[1], srgb[2], srgb[3]].map((v) => Math.round(+v * 255)).concat(srgb[4] === undefined ? 1 : +srgb[4]);
  const m = css.match(/^rgba?\(([\d.]+),? ([\d.]+),? ([\d.]+)(?:,? \/? ?([\d.]+))?\)$/);
  if (!m) throw new Error(`讀不懂的顏色：${css}`);
  return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
}
export const hex = ([r, g, b]) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
/** 含透明度的比對用字串：不透明寫 #rrggbb，透明度 < 1 時後面加 /a */
export const own = (css) => { const c = parse(css); return c[3] === 1 ? hex(c) : `${hex(c)}/${+c[3].toFixed(2)}`; };
function lum([r, g, b]) {
  const f = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
/** WCAG 對比，沒四捨五入：跟門檻比用這個值 */
export function contrast(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
/** 只在印出來時取位數：表格取 2 位；失敗訊息取 3 位，免得 4.495 印成 4.50 又說「不到 4.5」 */
const r2 = (v) => (v === null || v === undefined ? '' : v.toFixed(2));
const r3 = (v) => (v === null || v === undefined ? 'null' : v.toFixed(3));
/** 前景（可半透明）蓋在不透明背景上看到的顏色 */
export const over = ([r, g, b, a], [R, G2, B]) => [r * a + R * (1 - a), g * a + G2 * (1 - a), b * a + B * (1 - a), 1];

/** 在頁面裡讀一顆按鈕：底色一路往外蓋到不透明為止（頁面最底當白色）、文字色、標題與說明色、每個框的字色與框線色、焦點框 */
async function read(page, sel) {
  return page.evaluate((sel) => {
    const host = document.querySelector(sel);
    const btn = host.querySelector('button.btn');
    const layers = [];
    for (let e = btn; e; e = e.parentElement) layers.push(getComputedStyle(e).backgroundColor);
    const keys = [...btn.querySelectorAll('.btn__key')].map((k) => {
      const s = getComputedStyle(k);
      let o = 1;
      for (let e = k; e && e !== btn.parentElement; e = e.parentElement) o *= +getComputedStyle(e).opacity;
      return { color: s.color, border: s.borderTopColor, opacity: o };
    });
    const part = (cls) => { const el = btn.querySelector(cls); return el ? getComputedStyle(el).color : null; };
    const s = getComputedStyle(btn);
    return {
      layers, color: s.color, keys, title: part('.btn__text'), desc: part('.btn__desc'),
      outline: s.outlineStyle, outlineColor: s.outlineColor, canvas: getComputedStyle(document.documentElement).backgroundColor,
      border: s.borderTopColor, shadow: s.boxShadow,
    };
  }, sel);
}
export function effectiveBg(layers, canvas) {
  // 由外往內蓋：最外層先蓋在頁面底色（強制色彩時是 Canvas，平常當白色）
  const base = parse(canvas);
  let c = base[3] === 1 ? base : [255, 255, 255, 1];
  for (const l of [...layers].reverse()) c = over(parse(l), c);
  return c;
}

/** 瀏覽器算出來的報讀名稱（Playwright 的無障礙樹） */
async function accName(locator) {
  const snap = await locator.ariaSnapshot();
  const m = snap.match(/- button "(.*)"/);
  return m ? m[1] : null;
}

/**
 * 移到按鈕上，確認 :hover 真的套上才回 true。
 * 按鈕移動過、或 hover 之後版面又動了，滑鼠會落在按鈕外，量到的就是平常的樣子。2026-12-08 CI 出現過一次
 * （elevated primary 雙行的「按下」量到平常的顏色）。所以每次都先確認，沒套上就重新移過去，最多 3 次。
 */
export async function hoverOn(btn) {
  for (let i = 0; i < 3; i++) {
    await btn.hover();
    if (await btn.evaluate((el) => el.matches(':hover'))) return true;
  }
  return false;
}
/** 在按鈕上按下滑鼠，確認 :active 真的套上才回 true；沒套上就放開、重新移過去再按，最多 3 次。按下後由呼叫端放開 */
export async function pressOn(page, btn) {
  for (let i = 0; i < 3; i++) {
    await btn.hover();
    await page.mouse.down();
    if (await btn.evaluate((el) => el.matches(':active'))) return true;
    await page.mouse.up();
  }
  return false;
}

export async function checkButtonColors(dir, { breakCss = '', breakJs = '' } = {}) {
  const server = await serve(path.resolve(dir));
  const base = `http://127.0.0.1:${server.address().port}/iframe.html?viewMode=story&id=`;
  const browser = await chromium.launch();
  const failures = [...tableProblems()];
  const notes = [];
  const rows = [];
  let cells = 0;
  const open = async (story, opts = {}, ready = 'app-button[data-case] .btn__key') => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, ...opts });
    await page.goto(`${base}${story}`);
    await page.waitForSelector(ready, { timeout: 15000 });
    await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' });
    if (breakCss) await page.addStyleTag({ content: breakCss });
    if (breakJs) await page.evaluate(breakJs);
    return page;
  };

  try {
    // ── 外觀 × 狀態 ──
    for (const [name, want] of Object.entries(EXPECTED)) {
      const sel = `app-button[data-case="${name}"]`;
      const page = await open('button--shortcut-appearances');
      try {
        const btn = page.locator(`${sel} button.btn`);
        const states = {};
        states.normal = await read(page, sel);
        // 鍵盤焦點：從前一顆停用的按鈕無法 Tab，改成先按一個鍵（讓瀏覽器認定是鍵盤操作）再把焦點放上去
        await page.keyboard.press('Shift');
        await btn.focus();
        states.focus = await read(page, sel);
        await btn.blur();
        if (!(await hoverOn(btn))) failures.push(`${sel}：滑鼠移不到按鈕上（:hover 沒有套上）`);
        states.hover = await read(page, sel);
        if (!(await pressOn(page, btn))) failures.push(`${sel}：按下沒有套上（:active 不成立）`);
        states.active = await read(page, sel);
        await page.mouse.up();
        await page.mouse.move(0, 0);

        for (const state of ['normal', 'focus', 'hover', 'active']) {
          cells++;
          const r = states[state];
          const label = `${name}・${{ normal: '平常', focus: '鍵盤焦點', hover: '滑過', active: '按下' }[state]}`;
          const bg = effectiveBg(r.layers, r.canvas);
          const text = parse(r.color);
          const [wantBg, wantText] = want[state === 'focus' ? 'normal' : state];
          const row = { label, bg: own(r.layers[0]), text: hex(text), textContrast: contrast(text, bg), keyContrast: null };
          if (own(r.layers[0]) !== own(wantBg)) failures.push(`${label}：底色 ${own(r.layers[0])}，應該是 ${own(wantBg)}`);
          if (hex(text) !== wantText) failures.push(`${label}：文字色 ${hex(text)}，應該是 ${wantText}`);
          if (state === 'focus' && r.outline === 'none') failures.push(`${label}：沒有焦點框`);
          if (r.keys.length !== KEYS) failures.push(`${label}：⌘K 應該 ${KEYS} 框，量到 ${r.keys.length}`);
          for (const [i, k] of r.keys.entries()) {
            const kc = parse(k.color);
            const kb = parse(k.border);
            if (hex(kc) !== hex(text)) failures.push(`${label}：第 ${i + 1} 框字色 ${hex(kc)}，應該等於按鈕文字色 ${hex(text)}`);
            if (k.opacity !== 1) failures.push(`${label}：第 ${i + 1} 框被淡化（透明度 ${k.opacity}）`);
            if (hex(kb) !== hex(text) || Math.abs(kb[3] - 0.3) > 0.01) failures.push(`${label}：第 ${i + 1} 框線 ${k.border}，應該是文字色 ${hex(text)} 的 30%`);
            row.keyContrast = contrast(over([kc[0], kc[1], kc[2], kc[3] * k.opacity], bg), bg);
          }
          const changed = (CHANGED[name] ?? []).includes(state);
          if (changed && name.startsWith('outlined-') && parse(r.border)[3] !== 0) failures.push(`${label}：框線 ${r.border}，應該透明`);
          if (BORDERED[name]) {
            const wantBorder = state === 'normal' || state === 'focus' ? BORDERED[name] : null;
            if (wantBorder ? own(r.border) !== wantBorder : parse(r.border)[3] !== 0) failures.push(`${label}：框線 ${r.border}，應該是 ${wantBorder ?? '透明'}`);
            else if (wantBorder && contrast(parse(r.border), bg) < 3) failures.push(`${label}：框線對比 ${r3(contrast(parse(r.border), bg))}，不到 3`);
          }
          if (changed && name === 'elevated-primary' && r.shadow !== 'none') failures.push(`${label}：陰影 ${r.shadow}，應該沒有`);
          if (enforced(name, state) || (NORMAL_SINGLE.includes(name) && (state === 'normal' || state === 'focus'))) {
            // 每種狀態文字、提示各自一條；滑過只多 0.02，一樣要過
            if (row.textContrast < 4.5) failures.push(`${label}：文字對比 ${r3(row.textContrast)}，不到 4.5`);
            if (row.keyContrast === null || row.keyContrast < 4.5) failures.push(`${label}：提示對比 ${r3(row.keyContrast)}，不到 4.5`);
          } else if (row.textContrast < 4.5) {
            notes.push(`${label}：文字對比 ${r2(row.textContrast)}（既有問題，這次不修）`);
          }
          if (state === 'focus' && own(r.layers[0]) !== own(states.normal.layers[0])) failures.push(`${label}：焦點時底色跟平常不同`);
          rows.push(row);
        }

        // 停用：灰底灰字，提示跟著灰字；框數也要對，一個框都沒有不能算過
        cells++;
        const d = await read(page, `app-button[data-case="${name}-disabled"]`);
        const dbg = effectiveBg(d.layers, d.canvas);
        if (hex(dbg) !== DISABLED[0] || hex(parse(d.color)) !== DISABLED[1]) failures.push(`${name}・停用：${hex(dbg)}／${hex(parse(d.color))}，應該是 ${DISABLED.join('／')}`);
        if (d.keys.length !== KEYS) failures.push(`${name}・停用：⌘K 應該 ${KEYS} 框，量到 ${d.keys.length}`);
        for (const k of d.keys) if (hex(parse(k.color)) !== DISABLED[1]) failures.push(`${name}・停用：提示字色 ${k.color}，應該跟著灰字`);
        rows.push({ label: `${name}・停用`, bg: hex(dbg), text: hex(parse(d.color)), textContrast: contrast(parse(d.color), dbg), keyContrast: null });
      } catch (e) {
        failures.push(`${name}：量的時候出錯（${String(e.message ?? e).split('\n')[0]}）`);
      } finally {
        await page.close();
      }
    }

    // ── 雙行模式：標題、說明在深藍底上都要看得清楚 ──
    for (const descCase of DESC_CASES) {
    const dp = await open('button--shortcut-with-description');
    try {
      const sel = `app-button[data-case="desc-${descCase}"]`;
      const btn = dp.locator(`${sel} button.btn`);
      const states = {};
      states.normal = await read(dp, sel);
      if (!(await hoverOn(btn))) failures.push(`${sel}：滑鼠移不到按鈕上（:hover 沒有套上）`);
      states.hover = await read(dp, sel);
      if (!(await pressOn(dp, btn))) failures.push(`${sel}：按下沒有套上（:active 不成立）`);
      states.active = await read(dp, sel);
      await dp.mouse.up();
      await dp.mouse.move(0, 0);
      // 鍵盤按住空白鍵：滑鼠移開，只剩 :active
      await btn.focus();
      await dp.keyboard.down('Space');
      states.keyActive = await read(dp, sel);
      await dp.keyboard.up('Space');
      const want = EXPECTED[descCase];
      for (const [state, name] of Object.entries(DESC_STATES)) {
        cells++;
        const r = states[state];
        const label = `${descCase} 雙行・${name}`;
        const bg = effectiveBg(r.layers, r.canvas);
        const [wantBg] = want[state === 'keyActive' ? 'active' : state];
        if (own(r.layers[0]) !== own(wantBg)) failures.push(`${label}：底色 ${own(r.layers[0])}，應該是 ${own(wantBg)}`);
        if (!r.title || !r.desc) { failures.push(`${label}：找不到標題或說明`); continue; }
        const [title, desc, text] = [hex(parse(r.title)), hex(parse(r.desc)), hex(parse(r.color))];
        // 字色：平常用深色標題、灰色說明（filled primary、filled success、filled danger、filled neutral 用按鈕的白字）；滑過、按下都換回按鈕文字色
        const [wantTitle, wantDesc] = state === 'normal' && !WHITE_DESC.includes(descCase) ? DESC_NORMAL : [text, text];
        if (title !== wantTitle || desc !== wantDesc) failures.push(`${label}：標題／說明 ${title}／${desc}，應該是 ${wantTitle}／${wantDesc}`);
        if (state === 'keyActive' && states.active.title && (title !== hex(parse(states.active.title)) || desc !== hex(parse(states.active.desc)))) {
          failures.push(`${label}：標題／說明 ${title}／${desc}，跟滑鼠按下的 ${hex(parse(states.active.title))}／${hex(parse(states.active.desc))} 不同`);
        }
        const tc = contrast(parse(r.title), bg);
        const dc = contrast(parse(r.desc), bg);
        if (enforced(descCase, state)) {
          if (tc < 4.5) failures.push(`${label}：標題 ${title} 對比 ${r3(tc)}，不到 4.5`);
          if (dc < 4.5) failures.push(`${label}：說明 ${desc} 對比 ${r3(dc)}，不到 4.5`);
        } else if (tc < 4.5 || dc < 4.5) {
          const why = state === 'keyActive' ? '鍵盤按下這次改成跟滑鼠按下一樣，滑鼠按下原本就是這個值' : '既有問題，這次不修';
          notes.push(`${label}：標題對比 ${r2(tc)}、說明對比 ${r2(dc)}（${why}）`);
        }
        rows.push({ label: `${label}・標題／說明`, bg: own(r.layers[0]), text: `${hex(parse(r.title))}／${hex(parse(r.desc))}`, textContrast: tc, keyContrast: dc });
      }
    } catch (e) {
      failures.push(`${descCase} 雙行：量的時候出錯（${String(e.message ?? e).split('\n')[0]}）`);
    } finally {
      await dp.close();
    }
    }

    // ── 雙行模式停用但可點：滑過、按下（滑鼠、鍵盤）時，標題、說明都不換成停用的灰字 ──
    const ap = await open('button--shortcut-with-description');
    try {
      const sel = 'app-button[data-case="desc-aria-disabled"]';
      const btn = ap.locator(`${sel} button.btn`);
      const got = {};
      got.normal = await read(ap, sel);
      if (!(await hoverOn(btn))) failures.push(`${sel}：滑鼠移不到按鈕上（:hover 沒有套上）`);
      got.hover = await read(ap, sel);
      if (!(await pressOn(ap, btn))) failures.push(`${sel}：按下沒有套上（:active 不成立）`);
      got.active = await read(ap, sel);
      await ap.mouse.up();
      await ap.mouse.move(0, 0);
      await btn.focus();
      await ap.keyboard.down('Space');
      got.keyActive = await read(ap, sel);
      await ap.keyboard.up('Space');
      const pair = (r) => (r.title && r.desc ? `${hex(parse(r.title))}／${hex(parse(r.desc))}` : null);
      const was = pair(got.normal);
      for (const state of ['hover', 'active', 'keyActive']) {
        cells++;
        const label = `雙行停用但可點・${DESC_STATES[state]}`;
        const now = pair(got[state]);
        if (!now || !was) { failures.push(`${label}：找不到標題或說明`); continue; }
        if (now !== was || was !== DESC_NORMAL.join('／')) failures.push(`${label}：標題／說明 ${now}，應該跟平常一樣是 ${DESC_NORMAL.join('／')}（平常量到 ${was}）`);
        rows.push({ label: `${label}・標題／說明`, bg: own(got[state].layers[0]), text: now, textContrast: null, keyContrast: null });
      }
    } catch (e) {
      failures.push(`雙行停用但可點：量的時候出錯（${String(e.message ?? e).split('\n')[0]}）`);
    } finally {
      await ap.close();
    }

    // ── 圖示和自己放的內容：次要按鈕換深藍時跟著變白 ──
    const cp = await open('button--content-colors', {}, 'app-button[data-case="elevated-primary-slot"] button.btn');
    try {
      for (const [name, states] of Object.entries(CHANGED)) {
        for (const kind of ['icon', 'slot']) {
          const sel = `app-button[data-case="${name}-${kind}"]`;
          const btn = cp.locator(`${sel} button.btn`);
          const readPart = () => cp.evaluate(([sel, kind]) => {
            const b = document.querySelector(sel).querySelector('button.btn');
            const layers = [];
            for (let e = b; e; e = e.parentElement) layers.push(getComputedStyle(e).backgroundColor);
            const el = kind === 'icon' ? (b.querySelector('app-icon svg') ?? b.querySelector('app-icon')) : b.querySelector('.btn__slot strong');
            return { layers, part: el ? getComputedStyle(el).color : null, canvas: getComputedStyle(document.documentElement).backgroundColor };
          }, [sel, kind]);
          const got = {};
          if (!(await hoverOn(btn))) failures.push(`${sel}：滑鼠移不到按鈕上（:hover 沒有套上）`);
          got.hover = await readPart();
          if (!(await pressOn(cp, btn))) failures.push(`${sel}：按下沒有套上（:active 不成立）`);
          got.active = await readPart();
          await cp.mouse.up();
          await cp.mouse.move(0, 0);
          for (const state of states) {
            cells++;
            const r = got[state];
            const label = `${name}・${kind === 'icon' ? '圖示' : '內容'}・${state === 'hover' ? '滑過' : '按下'}`;
            const [wantBg] = EXPECTED[name][state];
            if (own(r.layers[0]) !== own(wantBg)) failures.push(`${label}：底色 ${own(r.layers[0])}，應該是 ${own(wantBg)}`);
            if (!r.part) { failures.push(`${label}：找不到${kind === 'icon' ? '圖示' : '內容'}`); continue; }
            const bg = effectiveBg(r.layers, r.canvas);
            const pc = contrast(over(parse(r.part), bg), bg);
            if (hex(parse(r.part)) !== W) failures.push(`${label}：顏色 ${hex(parse(r.part))}，應該是白色`);
            if (pc < 4.5) failures.push(`${label}：對比 ${r3(pc)}，不到 4.5`);
            rows.push({ label, bg: own(r.layers[0]), text: hex(parse(r.part)), textContrast: pc, keyContrast: null });
          }
        }
      }
    } catch (e) {
      failures.push(`圖示和內容：量的時候出錯（${String(e.message ?? e).split('\n')[0]}）`);
    } finally {
      await cp.close();
    }

    // ── 新增入口：PrimaryFilled 和 .app-action-cta-btn，每種狀態跟 filled primary 同色、不用透明度淡化 ──
    for (const [name, title] of Object.entries(CTA)) {
      const page = await open('icon-btn--primary-filled', {}, '[data-case="cta"] button');
      try {
        const sel = `[data-case="${name}"] button`;
        const btn = page.locator(sel);
        const readCta = () => page.evaluate((sel) => {
          const b = document.querySelector(sel);
          const layers = [];
          for (let e = b; e; e = e.parentElement) layers.push(getComputedStyle(e).backgroundColor);
          const icon = b.querySelector('app-icon') ?? b;
          const s = getComputedStyle(b);
          return { layers, opacity: +s.opacity, icon: getComputedStyle(icon).color, outline: s.outlineStyle, canvas: getComputedStyle(document.documentElement).backgroundColor };
        }, sel);
        const states = {};
        states.normal = await readCta();
        await page.keyboard.press('Shift');
        await btn.focus();
        states.focus = await readCta();
        await btn.blur();
        if (!(await hoverOn(btn))) failures.push(`${sel}：滑鼠移不到按鈕上（:hover 沒有套上）`);
        states.hover = await readCta();
        if (!(await pressOn(page, btn))) failures.push(`${sel}：按下沒有套上（:active 不成立）`);
        states.active = await readCta();
        await page.mouse.move(0, 0);
        await page.mouse.up();
        for (const [state, stateName] of Object.entries(CTA_STATES)) {
          cells++;
          const r = states[state];
          const label = `${title}・${stateName}`;
          const [wantBg] = EXPECTED['filled-primary'][state === 'focus' ? 'normal' : state];
          const bg = effectiveBg(r.layers, r.canvas);
          const ic = contrast(parse(r.icon), bg);
          if (own(r.layers[0]) !== own(wantBg)) failures.push(`${label}：底色 ${own(r.layers[0])}，應該是 ${own(wantBg)}`);
          if (r.opacity !== 1) failures.push(`${label}：被淡化（透明度 ${r.opacity}），應該換底色、不淡化`);
          if (hex(parse(r.icon)) !== W) failures.push(`${label}：圖示 ${hex(parse(r.icon))}，應該是白色`);
          if (ic < 4.5) failures.push(`${label}：圖示對比 ${r3(ic)}，不到 4.5`);
          if (state === 'focus' && r.outline === 'none') failures.push(`${label}：沒有焦點框`);
          rows.push({ label, bg: own(r.layers[0]), text: hex(parse(r.icon)), textContrast: ic, keyContrast: null });
        }
        // 停用：底色不變、整顆淡到 40%
        cells++;
        const d = await page.evaluate((sel) => {
          const b = document.querySelector(sel);
          const s = getComputedStyle(b);
          return { bg: s.backgroundColor, opacity: +s.opacity };
        }, `[data-case="${name}-disabled"] button`);
        if (own(d.bg) !== own(EXPECTED['filled-primary'].normal[0]) || d.opacity !== 0.4) failures.push(`${title}・停用：底色 ${own(d.bg)}、透明度 ${d.opacity}，應該是 #1a6489、0.4`);
        rows.push({ label: `${title}・停用`, bg: `${own(d.bg)} ×${d.opacity}`, text: '', textContrast: null, keyContrast: null });
      } catch (e) {
        failures.push(`${title}：量的時候出錯（${String(e.message ?? e).split('\n')[0]}）`);
      } finally {
        await page.close();
      }
    }

    // ── 強制色彩：框線、提示字看得到 ──
    const fc = await open('button--shortcut-appearances');
    try {
      await fc.emulateMedia({ forcedColors: 'active' });
      await fc.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      for (const name of Object.keys(EXPECTED)) {
        for (const suffix of ['', '-disabled']) {
          cells++;
          const label = `${name}${suffix ? '・停用' : ''}・強制色彩`;
          const r = await read(fc, `app-button[data-case="${name}${suffix}"]`);
          const bg = effectiveBg(r.layers, r.canvas);
          if (r.keys.length !== KEYS) { failures.push(`${label}：⌘K 應該 ${KEYS} 框，量到 ${r.keys.length}`); continue; }
          for (const [i, k] of r.keys.entries()) {
            const kb = over(parse(k.border), bg);
            const kc = over(parse(k.color), bg);
            const bc = contrast(kb, bg);
            const tc = contrast(kc, bg);
            if (bc < 3) failures.push(`${label}：第 ${i + 1} 框線對比 ${r3(bc)}，不到 3，看不到框`);
            if (!suffix && tc < 4.5) failures.push(`${label}：第 ${i + 1} 框字對比 ${r3(tc)}，不到 4.5`);
            if (i === 0) rows.push({ label, bg: hex(bg), text: hex(kc), textContrast: tc, keyContrast: bc });
          }
        }
      }
    } finally {
      await fc.close();
    }

    // ── 報讀名稱：跟改之前的寫法一樣 ──
    const kp = await open('button--shortcut-keys');
    try {
      for (const c of ['mac-2', 'mac-3', 'plus-3']) {
        const host = kp.locator(`app-button[data-case="${c}"]`);
        const now = await accName(host.locator('button.btn'));
        // 改之前的寫法：文字一段、提示一段（v0.21.8 的 button.component.html），放進同一頁算名稱
        const before = await kp.evaluate((c) => {
          const src = document.querySelector(`app-button[data-case="${c}"]`);
          const b = document.createElement('button');
          b.type = 'button';
          b.id = `before-${c}`;
          b.style.display = 'inline-flex';
          const t = document.createElement('span');
          t.className = 'btn__text';
          t.textContent = src.querySelector('.btn__text').textContent;
          const s = document.createElement('span');
          s.className = 'btn__shortcut';
          s.style.cssText = 'margin-left:auto;padding-left:8px;font-size:11px;opacity:.45;flex-shrink:0';
          s.textContent = src.querySelector('.btn__shortcut-text').textContent;
          b.append(t, s);
          document.body.append(b);
        }, c);
        const was = await accName(kp.locator(`#before-${c}`));
        if (!now || now !== was) failures.push(`報讀名稱（${c}）：現在念「${now}」，改之前念「${was}」`);
        rows.push({ label: `報讀名稱・${c}`, bg: '', text: `${now}`, textContrast: null, keyContrast: null });
      }
    } finally {
      await kp.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  if (cells !== EXPECTED_CELLS) failures.push(`量了 ${cells} 格，應該是 ${EXPECTED_CELLS} 格`);
  return { rows, failures, notes, cells };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (flag) => { const i = args.indexOf(flag); if (i < 0) return ''; const v = args[i + 1]; args.splice(i, 2); return v; };
  const breakCss = opt('--break');
  const breakJs = opt('--break-js');
  const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const dir = args[0] ?? path.join(repo, 'storybook-static');
  const { rows, failures, notes, cells } = await checkButtonColors(dir, { breakCss, breakJs });
  console.log('格\t底色\t字色\t字對比\t提示對比（強制色彩時是框線對比；雙行時是說明對比）');
  for (const r of rows) console.log(`${r.label}\t${r.bg}\t${r.text}\t${r2(r.textContrast)}\t${r2(r.keyContrast)}`);
  if (notes.length) {
    console.log(`既有的對比不足（${notes.length} 格，不擋）：`);
    for (const n of notes) console.log(`  - ${n}`);
  }
  if (failures.length) {
    console.error(`按鈕顏色檢查失敗（${failures.length} 項）：`);
    for (const f of failures) console.error(`  - ${f}`);
    // 用 exitCode 而不是 process.exit：輸出接到管線時，process.exit 會截斷還沒寫完的訊息（跟 check-docs 一樣）
    process.exitCode = 1;
  } else {
    console.log(`按鈕顏色檢查通過：${cells} 格；filled primary、次要按鈕換深藍的狀態、紅綠換色後的狀態，文字、提示、雙行的標題和說明對比都 ≥ 4.5，次要按鈕的圖示、內容也是，新增入口兩種跟 filled primary 同色，其他外觀照記錄的值沒變，強制色彩下框線看得到，報讀名稱跟改之前一樣`);
  }
}
