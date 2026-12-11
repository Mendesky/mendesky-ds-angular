// app-icon-btn 各外觀的狀態顏色：在範例網站上用真的滑鼠、鍵盤、強制色彩量。
//
// 為什麼不放 Karma：Karma 沒辦法讓瀏覽器真的進入滑過（:hover）、按下（:active）、鍵盤焦點（:focus-visible）和強制色彩。
// 選取中（active）是 class，不用滑鼠；它的平常狀態 Karma 也量（icon-btn.component.spec.ts），這裡再量滑過、按下。
//
// 量的範例：icon-btn--state-colors（11 種情況，每種一顆一般、一顆停用）。
// 每種情況依序量：平常 → 鍵盤焦點（按 Tab 的方式移過去）→ 滑過（滑鼠移上去）→ 按下（按住滑鼠）。
// 量之前關掉轉場（transition: none）：轉場 0.15 秒，轉到一半讀到的是中間色。關掉只影響「多久變過去」，不影響變成什麼顏色。
//
// 每一格檢查：
//   按鈕自己的底色、圖示色等於 EXPECTED。2026-12-10 使用者選「深一階」：滑過、按下、選取中、Warning 滑過與按下、CardBtn 按下換成更深的色，
//   其他是改之前的值，防止順手改到。
//   圖示對它看到的底色（往外一路蓋到不透明）至少 3:1（WCAG 1.4.11），每種情況的平常、焦點、滑過、按下都擋。
//   例外只有 KNOWN 列的既有問題：印出來、不擋（這次只改使用者選的滑過、按下、選取中，不動它們）。
//   鍵盤焦點：有焦點框，底色等於平常。焦點框對頁面底色的對比照印；焦點框是全 DS 共用的樣式，不到 3 記成既有問題，不擋。
//   停用：整顆淡成一半（不透明度 0.5），WCAG 不要求對比，只記數字；滑鼠移上去、按下都不換色（先確認 :hover、:active 真的套上）。
//   選取中用鍵盤按住空白鍵（滑鼠不在上面）：底色是 SPACE_SELECTED 記的按下色。
//   強制色彩：每種情況的平常，圖示對底色至少 3:1。
// 對比跟門檻比的是沒四捨五入的值；印出來才取到小數第 2 位。
//
// 自己驗自己：加 --break '<css>' 會在量之前把範例改壞（不改原始碼），用來確認改壞時會紅。
//
// 用法：node scripts/check-icon-btn-colors.mjs [storybook-static 目錄] [--break '<css>']
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { serve, parse, hex, own, over, effectiveBg, contrast, hoverOn, pressOn } from './check-button-colors.mjs';

const W = '#ffffff';
const G = '#686868';
const T = 'rgba(0, 0, 0, 0)';
/** 深一階（2026-12-10）的顏色 */
const HOVER = '#287ea9';
const PRESS = '#1a6489';
const SELECTED = '#538227';
const SELECTED_HOVER = '#446b20';
/**
 * 每種情況四種狀態的 [按鈕自己的底色, 圖示色]。底色比的是按鈕自己的值（含透明度）；對比用蓋在頁面上之後看到的顏色算。
 * focus 的底色、圖示色等於 normal，不另外寫。
 * CardBtnPdSmall 選取中沒有自己的滑過規則，滑過、按下吃到一般的 #287ea9、#1a6489（改之前就這樣：#4fbaef、#3a9ccd），看起來像沒選取。
 * Normal 選取中按下是 #446b20：「選取中＋滑過」的規則權重比按下高，按下時滑鼠也在按鈕上。
 */
export const EXPECTED = {
  normal: { normal: [W, G], hover: [HOVER, W], active: [PRESS, W] },
  'normal-selected': { normal: [SELECTED, W], hover: [SELECTED_HOVER, W], active: [SELECTED_HOVER, W] },
  warning: { normal: [W, '#c94848'], hover: ['#a53b3b', W], active: ['#812e2e', W] },
  'card-btn': { normal: ['#e7e7e7', G], hover: ['#d3d3d3', G], active: ['#bebebe', '#535353'] },
  'card-btn-pd-small': { normal: [W, G], hover: [HOVER, W], active: [PRESS, W] },
  'card-btn-pd-small-selected': { normal: [SELECTED, W], hover: [HOVER, W], active: [PRESS, W] },
  modal: { normal: [T, W], hover: ['rgba(255, 255, 255, 0.15)', W], active: ['rgba(255, 255, 255, 0.3)', W] },
  'section-btn': { normal: [T, G], hover: ['#f1f3f5', G], active: ['#e7e7e7', G] },
  drag: { normal: [T, '#939393'], hover: [T, G], active: [T, G] },
  block: { normal: [W, G], hover: ['#f1f3f5', G], active: ['#e7e7e7', G] },
  'block-transparent': { normal: [T, G], hover: ['#f1f3f5', G], active: ['#e7e7e7', G] },
};
const STATES = { normal: '平常', focus: '鍵盤焦點', hover: '滑過', active: '按下' };
/**
 * 既有的圖示對比不足，不擋、只印：Drag 平常是 #939393 灰圖示、透明底，白頁上 3.07，範例網站的淺灰頁面 #eef1f5 上只有 2.71。
 * 跟著頁面底色走，這次不改。
 */
export const KNOWN = { drag: ['normal', 'focus'] };
/**
 * 選取中用鍵盤按住空白鍵（滑鼠不在按鈕上）：只套 :active、不套 :hover，「選取中＋滑過」那條不成立，吃到一般的按下色。
 * 說明檔寫了這件事，這裡鎖住（2026-12-11 實測：Normal、CardBtnPdSmall 都是 #1a6489）。
 */
export const SPACE_SELECTED = { 'normal-selected': PRESS, 'card-btn-pd-small-selected': PRESS };
/** 圖示（WCAG 1.4.11 非文字）、焦點框的門檻 */
const MIN = 3;
/**
 * 應該量到的格數：11 種情況 × 平常、焦點、滑過、按下、停用、強制色彩 = 66；寫死，少量了會失敗
 */
export const EXPECTED_CELLS = 66;

/** EXPECTED 的每種情況都要有 normal／hover／active，顏色字串讀得懂；不然量的時候只會報「量的時候出錯」 */
export function tableProblems(expected = EXPECTED) {
  const problems = [];
  for (const [name, states] of Object.entries(expected)) {
    for (const st of ['normal', 'hover', 'active']) {
      if (!states[st]) { problems.push(`「${name}」少了 ${st}`); continue; }
      for (const c of states[st]) {
        let ok = /^#[0-9a-f]{6}$/i.test(c) || c.startsWith('rgb');
        if (ok) { try { ok = !parse(c).some(Number.isNaN); } catch { ok = false; } }
        if (!ok) problems.push(`「${name}」${st} 的顏色「${c}」讀不懂`);
      }
    }
    for (const st of Object.keys(states)) if (!['normal', 'hover', 'active'].includes(st)) problems.push(`「${name}」的狀態「${st}」不是 normal／hover／active`);
  }
  return problems;
}

/** 在頁面裡讀一顆按鈕：底色一路往外到頁面最底、圖示色、不透明度、焦點框 */
async function read(page, sel) {
  return page.evaluate((sel) => {
    const btn = document.querySelector(sel);
    const layers = [];
    for (let e = btn; e; e = e.parentElement) layers.push(getComputedStyle(e).backgroundColor);
    const icon = btn.querySelector('app-icon svg') ?? btn.querySelector('app-icon') ?? btn;
    let opacity = 1;
    for (let e = btn; e; e = e.parentElement) opacity *= +getComputedStyle(e).opacity;
    const s = getComputedStyle(btn);
    const outer = [];
    for (let e = btn.parentElement; e; e = e.parentElement) outer.push(getComputedStyle(e).backgroundColor);
    return {
      layers, outer, icon: getComputedStyle(icon).color, opacity,
      outline: s.outlineStyle, outlineColor: s.outlineColor, outlineWidth: s.outlineWidth,
      canvas: getComputedStyle(document.documentElement).backgroundColor,
    };
  }, sel);
}

export async function checkIconBtnColors(dir, { breakCss = '' } = {}) {
  const server = await serve(path.resolve(dir));
  const base = `http://127.0.0.1:${server.address().port}/iframe.html?viewMode=story&id=`;
  const browser = await chromium.launch();
  const failures = [...tableProblems()];
  const notes = [];
  const rows = [];
  let cells = 0;
  let spaceChecked = 0;
  const open = async (opts = {}) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1200 }, ...opts });
    await page.goto(`${base}icon-btn--state-colors`);
    await page.waitForSelector('app-icon-btn[data-case="block-transparent-disabled"] button.icon-btn app-icon svg', { timeout: 15000 });
    await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' });
    if (breakCss) await page.addStyleTag({ content: breakCss });
    return page;
  };
  const btnSel = (name) => `app-icon-btn[data-case="${name}"] button.icon-btn`;

  try {
    for (const [name, want] of Object.entries(EXPECTED)) {
      const page = await open();
      try {
        const sel = btnSel(name);
        const btn = page.locator(sel);
        const states = {};
        states.normal = await read(page, sel);
        // 鍵盤焦點：先按一個鍵讓瀏覽器認定是鍵盤操作，再把焦點放上去（:focus-visible）
        await page.keyboard.press('Shift');
        await btn.focus();
        states.focus = await read(page, sel);
        await btn.blur();
        if (!(await hoverOn(btn))) failures.push(`${name}：滑鼠移不到按鈕上（:hover 沒有套上）`);
        states.hover = await read(page, sel);
        if (!(await pressOn(page, btn))) failures.push(`${name}：按下沒有套上（:active 不成立）`);
        states.active = await read(page, sel);
        await page.mouse.up();
        await page.mouse.move(0, 0);
        if (SPACE_SELECTED[name]) {
          spaceChecked++;
          await page.keyboard.press('Shift');
          await btn.focus();
          await page.keyboard.down(' ');
          const k = await btn.evaluate((el) => ({ active: el.matches(':active'), hover: el.matches(':hover'), bg: getComputedStyle(el).backgroundColor }));
          await page.keyboard.up(' ');
          await btn.blur();
          if (!k.active || k.hover) failures.push(`${name}・鍵盤按住空白鍵：狀態不對（:active ${k.active}、:hover ${k.hover}），量不到「只套按下」的情況`);
          else if (own(k.bg) !== own(SPACE_SELECTED[name])) failures.push(`${name}・鍵盤按住空白鍵：底色 ${own(k.bg)}，說明檔寫的是 ${SPACE_SELECTED[name]}`);
        }

        for (const [state, stateName] of Object.entries(STATES)) {
          cells++;
          const r = states[state];
          const label = `${name}・${stateName}`;
          const [wantBg, wantIcon] = want[state === 'focus' ? 'normal' : state];
          const bg = effectiveBg(r.layers, r.canvas);
          const icon = parse(r.icon);
          const ic = contrast(over(icon, bg), bg);
          if (own(r.layers[0]) !== own(wantBg)) failures.push(`${label}：底色 ${own(r.layers[0])}，應該是 ${own(wantBg)}`);
          if (hex(icon) !== wantIcon) failures.push(`${label}：圖示 ${hex(icon)}，應該是 ${wantIcon}`);
          if (r.opacity !== 1) failures.push(`${label}：被淡化（不透明度 ${r.opacity}）`);
          if (ic < MIN) {
            if ((KNOWN[name] ?? []).includes(state)) notes.push(`${label}：圖示對比 ${ic.toFixed(2)}（既有問題，這次不修）`);
            else failures.push(`${label}：圖示對比 ${ic.toFixed(3)}，不到 ${MIN}`);
          }
          const row = { label, bg: own(r.layers[0]), seen: hex(bg), icon: hex(icon), contrast: ic, ring: null };
          if (state === 'focus') {
            if (r.outline === 'none' || r.outlineWidth === '0px') failures.push(`${label}：沒有焦點框`);
            else {
              // 焦點框畫在按鈕外面，跟它旁邊的頁面底色比
              const page_ = effectiveBg(r.outer, r.canvas);
              row.ring = contrast(over(parse(r.outlineColor), page_), page_);
              if (row.ring < MIN) notes.push(`${label}：焦點框 ${hex(parse(r.outlineColor))} 對頁面底色 ${hex(page_)} 只有 ${row.ring.toFixed(2)}（全 DS 共用的焦點框，既有問題，這次不修）`);
            }
          }
          rows.push(row);
        }

        // 停用：整顆淡成一半；WCAG 1.4.3／1.4.11 不要求停用元件的對比，只記數字
        cells++;
        const dSel = btnSel(`${name}-disabled`);
        const d = await read(page, dSel);
        // 停用時滑過、按下都不換色（:hover:not(:disabled)、:active:not(:disabled) 的防護）
        const dBtn = page.locator(dSel);
        await dBtn.hover({ force: true });
        // 先確認停用的按鈕真的進入了滑過、按下（Chrome 會套 :hover、:active），否則「不換色」會空過
        if (!(await dBtn.evaluate((el) => el.matches(':hover')))) failures.push(`${name}・停用・滑過：:hover 沒有套上，量不到防護`);
        const dHover = await read(page, dSel);
        await page.mouse.down();
        if (!(await dBtn.evaluate((el) => el.matches(':active')))) failures.push(`${name}・停用・按下：:active 沒有套上，量不到防護`);
        const dPress = await read(page, dSel);
        await page.mouse.up();
        await page.mouse.move(0, 0);
        for (const [what, x] of [['滑過', dHover], ['按下', dPress]]) {
          if (own(x.layers[0]) !== own(d.layers[0]) || x.icon !== d.icon) failures.push(`${name}・停用・${what}：變成 ${own(x.layers[0])}／${hex(parse(x.icon))}，應該跟停用平常一樣 ${own(d.layers[0])}／${hex(parse(d.icon))}`);
        }
        const dbg = effectiveBg(d.layers, d.canvas);
        const dIcon = parse(d.icon);
        if (d.opacity !== 0.5) failures.push(`${name}・停用：不透明度 ${d.opacity}，應該是 0.5`);
        if (own(d.layers[0]) !== own(want.normal[0])) failures.push(`${name}・停用：底色 ${own(d.layers[0])}，應該跟平常一樣是 ${own(want.normal[0])}`);
        rows.push({ label: `${name}・停用（不要求）`, bg: `${own(d.layers[0])} ×${d.opacity}`, seen: hex(dbg), icon: hex(dIcon), contrast: contrast(over(dIcon, dbg), dbg), ring: null });
      } catch (e) {
        failures.push(`${name}：量的時候出錯（${String(e.message ?? e).split('\n')[0]}）`);
      } finally {
        await page.close();
      }
    }

    // ── 強制色彩：圖示看得到 ──
    const fc = await open();
    try {
      await fc.emulateMedia({ forcedColors: 'active' });
      await fc.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      for (const name of Object.keys(EXPECTED)) {
        cells++;
        const label = `${name}・強制色彩`;
        const r = await read(fc, btnSel(name));
        const bg = effectiveBg(r.layers, r.canvas);
        const icon = over(parse(r.icon), bg);
        const ic = contrast(icon, bg);
        if (ic < MIN) failures.push(`${label}：圖示對比 ${ic.toFixed(3)}，不到 ${MIN}`);
        rows.push({ label, bg: own(r.layers[0]), seen: hex(bg), icon: hex(icon), contrast: ic, ring: null });
      }
    } finally {
      await fc.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  if (cells !== EXPECTED_CELLS) failures.push(`量了 ${cells} 格，應該是 ${EXPECTED_CELLS} 格`);
  if (spaceChecked !== Object.keys(SPACE_SELECTED).length) failures.push(`鍵盤按住空白鍵只量了 ${spaceChecked} 種，應該是 ${Object.keys(SPACE_SELECTED).length} 種（範例的 data-case 改名了？）`);
  return { rows, failures, notes, cells };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (flag) => { const i = args.indexOf(flag); if (i < 0) return ''; const v = args[i + 1]; args.splice(i, 2); return v; };
  const breakCss = opt('--break');
  const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const dir = args[0] ?? path.join(repo, 'storybook-static');
  const { rows, failures, notes, cells } = await checkIconBtnColors(dir, { breakCss });
  const r2 = (v) => (v === null || v === undefined ? '' : v.toFixed(2));
  console.log('格\t按鈕底色\t看到的底色\t圖示\t圖示對比\t焦點框對比');
  for (const r of rows) console.log(`${r.label}\t${r.bg}\t${r.seen}\t${r.icon}\t${r2(r.contrast)}\t${r2(r.ring)}`);
  if (notes.length) {
    console.log(`既有的對比不足（${notes.length} 格，不擋）：`);
    for (const n of notes) console.log(`  - ${n}`);
  }
  if (failures.length) {
    console.error(`icon-btn 顏色檢查失敗（${failures.length} 項）：`);
    for (const f of failures) console.error(`  - ${f}`);
    // 用 exitCode 而不是 process.exit：輸出接到管線時，process.exit 會截斷還沒寫完的訊息（跟 check-docs 一樣）
    process.exitCode = 1;
  } else {
    console.log(`icon-btn 顏色檢查通過：${cells} 格；每種外觀的平常、鍵盤焦點、滑過、按下、強制色彩，圖示對比都 ≥ ${MIN}（上面列的既有問題除外），顏色等於記錄的值，停用淡成一半、滑過按下都不變色（先確認 :hover、:active 真的套上）；選取中用鍵盤按住空白鍵是按下的藍`);
  }
}
