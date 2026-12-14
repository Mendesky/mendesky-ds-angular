// 選項的狀態顏色（2026-12-14 提案 C）：在範例網站上用真的滑鼠、鍵盤、強制色彩量。
//
// 為什麼不只靠 Karma：Karma 把 :hover、:active、:focus-visible 換成 class 來模擬（state-cascade.ts），
// 量得到規則對不對，量不到瀏覽器真的進入那個狀態時是不是這個顏色。這裡真的滑過、按住、用鍵盤移焦點、開強制色彩。
//
// 量的範例：
//   menu-item--state-colors：左邊放 app-menu-item 的選單（一般、選中、有說明、停用、危險），右邊放 ghost 按鈕的動作選單
//     （藍色款、灰色款有說明、灰色款停用、紅色款）。
//   select--interactive：打開第一個下拉，選第二項，再打開量「目前的值」與其他選項。
//   autocomplete--interactive：點輸入框打開，量第一個選項。
//   result-list--groups：量第一列（有說明）。指令面板的結果就是 app-result-list，沒有另外改樣式，不另外量。
//   menu-item--focus-follows-pointer：用按鈕打開的選單，量焦點跟著滑鼠（2026-12-14 使用者選選項 A）：
//     滑鼠點開時第一項有焦點但不塗色；鍵盤焦點在第一項、滑鼠移到第三項，焦點跟過去、只有第三項有底色；
//     滑鼠停在第二項、改按 ↓，只有第三項有底色。滑鼠點開那格另外用 WebKit 量：Safari 把滑鼠點開後程式放的焦點也當成
//     :focus-visible，只靠 :focus-visible 塗色時第一項會塗滿，Chromium 量不出來。
// 量之前關掉轉場：轉場 0.15 秒，轉到一半讀到的是中間色。
//
// 每一格檢查：
//   底色、字色等於 CASES 寫的值（有說明的另外量說明字）。
//   有底色的狀態：字對選項自己看到的底色 ≥ 4.5（看到的底色＝自己和外層的底色一層層疊在白色上）。
//   選中再滑過、鍵盤移到、按下：底色不變，2px 內框（outline offset -2px）#3a9ccd。
//   停用：滑過、按下時底色、字色跟平常一樣。
//   強制色彩：滑過、鍵盤移到、按下是 2px 系統醒目色（Highlight）內框；選中是系統醒目色實心底，兩者分得出來。
//   焦點跟著滑鼠的格：焦點在量的那一項上；nofill＝沒有底色、沒有外側焦點框；only＝選單裡只有這一列有底色。
// 對比跟門檻比的是沒四捨五入的值；印出來才取到小數第 2 位。
// 每一格都包在 try 裡：找不到元素、逾時都記成失敗，不丟例外；最後再比對量到的格數，少量一格也算失敗。
//
// 自己驗自己：加 --break '<css>' 或 --break-js '<程式>' 會在量之前把範例改壞（不改原始碼），用來確認改壞時會紅。
//
// 用法：node scripts/check-option-colors.mjs [storybook-static 目錄] [--break '<css>'] [--break-js '<js>']
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from '@playwright/test';
import { serve } from './check-button-colors.mjs';

export const C = {
  hover: '#287ea9',
  pressed: '#1a6489',
  selected: '#073045',
  ring: '#3a9ccd',
  dangerHover: '#a53b3b',
  dangerPressed: '#812e2e',
  greyHover: '#686868',
  greyPressed: '#535353',
  white: '#ffffff',
  body: '#686868',
  danger: '#c94848',
};

/**
 * 要量的格：page（範例 id）、target（怎麼找到元素，見 locate）、state、expect。
 * expect：bg 底色、fg 字色、desc 說明字色、ring 要有 2px 內框、same 跟平常一樣（停用）、
 * forced 強制色彩下 'outline'（醒目色內框）或 'fill'（醒目色實心底）。
 * 有 bg 的格一律檢查字對看到的底色 ≥ 4.5。
 */
export const CASES = [
  // ── app-menu-item ──
  { page: 'menu-item--state-colors', target: 'mi:item', state: 'hover', expect: { bg: C.hover, fg: C.white } },
  { page: 'menu-item--state-colors', target: 'mi:item', state: 'focus', expect: { bg: C.hover, fg: C.white } },
  { page: 'menu-item--state-colors', target: 'mi:item', state: 'active', expect: { bg: C.pressed, fg: C.white } },
  { page: 'menu-item--state-colors', target: 'mi:selected', state: 'normal', expect: { bg: C.selected, fg: C.white } },
  { page: 'menu-item--state-colors', target: 'mi:selected', state: 'hover', expect: { bg: C.selected, fg: C.white, ring: true } },
  { page: 'menu-item--state-colors', target: 'mi:selected', state: 'focus', expect: { bg: C.selected, fg: C.white, ring: true } },
  { page: 'menu-item--state-colors', target: 'mi:selected', state: 'active', expect: { bg: C.selected, fg: C.white, ring: true } },
  { page: 'menu-item--state-colors', target: 'mi:desc', state: 'normal', expect: { desc: C.body } },
  { page: 'menu-item--state-colors', target: 'mi:desc', state: 'hover', expect: { bg: C.hover, fg: C.white, desc: C.white } },
  { page: 'menu-item--state-colors', target: 'mi:disabled', state: 'hover', expect: { same: true } },
  { page: 'menu-item--state-colors', target: 'mi:disabled', state: 'active', expect: { same: true } },
  { page: 'menu-item--state-colors', target: 'mi:danger', state: 'normal', expect: { fg: C.danger } },
  { page: 'menu-item--state-colors', target: 'mi:danger', state: 'hover', expect: { bg: C.dangerHover, fg: C.white, desc: C.white } },
  { page: 'menu-item--state-colors', target: 'mi:danger', state: 'focus', expect: { bg: C.dangerHover, fg: C.white } },
  { page: 'menu-item--state-colors', target: 'mi:danger', state: 'active', expect: { bg: C.dangerPressed, fg: C.white } },
  // ── 動作選單裡的 ghost 按鈕 ──
  { page: 'menu-item--state-colors', target: 'btn:ghost-primary', state: 'hover', expect: { bg: C.hover, fg: C.white } },
  { page: 'menu-item--state-colors', target: 'btn:ghost-primary', state: 'focus', expect: { bg: C.hover, fg: C.white } },
  { page: 'menu-item--state-colors', target: 'btn:ghost-primary', state: 'active', expect: { bg: C.pressed, fg: C.white } },
  { page: 'menu-item--state-colors', target: 'btn:ghost-neutral', state: 'normal', expect: { fg: C.body, desc: C.body } },
  { page: 'menu-item--state-colors', target: 'btn:ghost-neutral', state: 'hover', expect: { bg: C.greyHover, fg: C.white, desc: C.white } },
  { page: 'menu-item--state-colors', target: 'btn:ghost-neutral', state: 'focus', expect: { bg: C.greyHover, fg: C.white, desc: C.white } },
  { page: 'menu-item--state-colors', target: 'btn:ghost-neutral', state: 'active', expect: { bg: C.greyPressed, fg: C.white, desc: C.white } },
  { page: 'menu-item--state-colors', target: 'btn:ghost-neutral-off', state: 'hover', expect: { same: true } },
  { page: 'menu-item--state-colors', target: 'btn:ghost-danger', state: 'hover', expect: { bg: C.dangerHover, fg: C.white } },
  { page: 'menu-item--state-colors', target: 'btn:ghost-danger', state: 'focus', expect: { bg: C.dangerHover, fg: C.white } },
  { page: 'menu-item--state-colors', target: 'btn:ghost-danger', state: 'active', expect: { bg: C.dangerPressed, fg: C.white } },
  // ── app-select 下拉（第二項是目前的值） ──
  { page: 'select--interactive', target: 'select:0', state: 'hover', expect: { bg: C.hover, fg: C.white } },
  { page: 'select--interactive', target: 'select:0', state: 'active', expect: { bg: C.pressed, fg: C.white } },
  { page: 'select--interactive', target: 'select:1', state: 'normal', expect: { bg: C.selected, fg: C.white } },
  { page: 'select--interactive', target: 'select:1', state: 'hover', expect: { bg: C.selected, fg: C.white, ring: true } },
  { page: 'select--interactive', target: 'select:1', state: 'keyAway', expect: { bg: C.selected, fg: C.white } },
  // ── app-autocomplete ──
  { page: 'autocomplete--interactive', target: 'ac:0', state: 'hover', expect: { bg: C.hover, fg: C.white } },
  { page: 'autocomplete--interactive', target: 'ac:0', state: 'active', expect: { bg: C.pressed, fg: C.white } },
  // ── app-result-list ──
  { page: 'result-list--groups', target: 'rl:0', state: 'hover', expect: { bg: C.hover, fg: C.white, desc: C.white } },
  { page: 'result-list--groups', target: 'rl:0', state: 'active', expect: { bg: C.pressed, fg: C.white, desc: C.white } },
  // ── 強制色彩 ──
  { page: 'menu-item--state-colors', target: 'mi:item', state: 'hover', forced: true, expect: { forced: 'outline' } },
  { page: 'menu-item--state-colors', target: 'mi:selected', state: 'normal', forced: true, expect: { forced: 'fill' } },
  { page: 'menu-item--state-colors', target: 'btn:ghost-neutral', state: 'hover', forced: true, expect: { forced: 'outline' } },
  { page: 'menu-item--state-colors', target: 'btn:ghost-danger', state: 'active', forced: true, expect: { forced: 'outline' } },
  { page: 'select--interactive', target: 'select:0', state: 'hover', forced: true, expect: { forced: 'outline' } },
  { page: 'select--interactive', target: 'select:1', state: 'normal', forced: true, expect: { forced: 'fill' } },
  { page: 'autocomplete--interactive', target: 'ac:0', state: 'hover', forced: true, expect: { forced: 'outline' } },
  { page: 'result-list--groups', target: 'rl:0', state: 'hover', forced: true, expect: { forced: 'outline' } },
  // ── 焦點跟著滑鼠（選項 A） ──
  { page: 'menu-item--focus-follows-pointer', target: 'mi:open-1', state: 'mouseOpen', expect: { nofill: true } },
  { page: 'menu-item--focus-follows-pointer', target: 'mi:open-1', state: 'mouseOpen', browser: 'webkit', expect: { nofill: true } },
  { page: 'menu-item--focus-follows-pointer', target: 'mi:open-1', state: 'keyOpen', expect: { bg: C.hover, fg: C.white, only: true } },
  { page: 'menu-item--focus-follows-pointer', target: 'mi:open-3', state: 'keyThenMouse', expect: { bg: C.hover, fg: C.white, only: true } },
  { page: 'menu-item--focus-follows-pointer', target: 'mi:open-3', state: 'mouseThenKey', expect: { bg: C.hover, fg: C.white, only: true } },
];

/** 焦點跟著滑鼠的狀態：每一格都從還沒打開選單的範例開始 */
const FLOW_STATES = ['mouseOpen', 'keyOpen', 'keyThenMouse', 'mouseThenKey'];
const STATES = ['normal', 'hover', 'focus', 'active', 'keyAway', ...FLOW_STATES];
const EXPECT_KEYS = ['bg', 'fg', 'desc', 'ring', 'same', 'forced', 'nofill', 'only'];
const BROWSERS = { chromium, webkit };
const TARGET = /^(mi|btn|select|ac|rl):[\w-]+$/;

/** CASES 打錯字時 runner 不會報錯、只會量錯東西，量之前先檢查 */
export function caseProblems(cases = CASES) {
  const problems = [];
  for (const [i, c] of cases.entries()) {
    const at = `第 ${i + 1} 格（${c.target} ${c.state}）`;
    if (!STATES.includes(c.state)) problems.push(`${at}：狀態「${c.state}」不是 ${STATES.join('／')}`);
    if (!TARGET.test(c.target ?? '')) problems.push(`${at}：target「${c.target}」格式不對`);
    for (const k of Object.keys(c.expect ?? {})) if (!EXPECT_KEYS.includes(k)) problems.push(`${at}：expect 的「${k}」不認得`);
    for (const k of ['bg', 'fg', 'desc']) if (c.expect?.[k] && !/^#[0-9a-f]{6}$/.test(c.expect[k])) problems.push(`${at}：${k}「${c.expect[k]}」不是小寫 6 碼色碼`);
    if (c.forced && !['outline', 'fill'].includes(c.expect?.forced)) problems.push(`${at}：強制色彩的格要寫 forced: 'outline' 或 'fill'`);
    if (c.browser && !BROWSERS[c.browser]) problems.push(`${at}：瀏覽器「${c.browser}」不是 ${Object.keys(BROWSERS).join('／')}`);
    if (!Object.keys(c.expect ?? {}).length) problems.push(`${at}：沒有要檢查的東西`);
  }
  return problems;
}

/** 'rgb(1, 2, 3)'、'rgba(1, 2, 3, 0.5)' → [r, g, b, a] */
export function parse(css) {
  const m = String(css).match(/[\d.]+/g);
  if (!m || m.length < 3) return null;
  return [+m[0], +m[1], +m[2], m.length > 3 ? +m[3] : 1];
}
/** 完全透明的印成 transparent，不印成 #000000（失敗訊息才看得懂） */
export const hex = (c) => (!c ? String(c) : c[3] === 0 ? 'transparent' : '#' + c.slice(0, 3).map((n) => Math.round(n).toString(16).padStart(2, '0')).join(''));
/** 上面一層（含透明度）蓋在下面一層（不透明）上 */
export const over = (top, below) => [0, 1, 2].map((i) => top[i] * top[3] + below[i] * (1 - top[3])).concat(1);
/** 由外到內的底色一層層疊在白色上 */
export function composite(layers) {
  let c = [255, 255, 255, 1];
  for (const l of layers) { const p = parse(l); if (p) c = over(p, c); }
  return c;
}
const lum = (c) => {
  const [r, g, b] = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contrast(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
const r2 = (n) => (n == null ? '' : n.toFixed(2));

/** 在頁面裡找元素：選單類直接找，下拉、自動完成的面板要先打開 */
async function locate(page, target) {
  const [kind, key] = target.split(':');
  if (kind === 'mi') return page.locator(`app-menu-item[data-case="${key}"] button.mi`);
  if (kind === 'btn') return page.locator(`app-button[data-case="${key}"] button.btn`);
  if (kind === 'rl') return page.locator('.rl__option').nth(+key);
  if (kind === 'select') return page.locator('.panel-option').nth(+key);
  if (kind === 'ac') return page.locator('.autocomplete-option').nth(+key);
  throw new Error(`不認得的 target ${target}`);
}

/** 打開範例要量的面板：下拉選第二項後再打開；自動完成點輸入框 */
async function prepare(page, id) {
  if (id === 'select--interactive') {
    const field = page.locator('app-select').first().locator('.select-field');
    await field.click();
    await page.locator('.panel-option').nth(1).click();
    await page.mouse.move(1, 1);
    await field.click();
    await page.locator('.panel-option').first().waitFor();
  } else if (id === 'autocomplete--interactive') {
    await page.locator('app-autocomplete .autocomplete-box').first().click();
    await page.locator('.autocomplete-option').first().waitFor();
  } else if (id === 'menu-item--focus-follows-pointer') {
    await page.locator('app-button[data-case="open-trigger"] button').waitFor();
  } else if (id === 'result-list--groups') {
    await page.locator('.rl__option').first().waitFor();
  } else {
    await page.locator('app-action-menu').first().waitFor();
  }
}

async function read(loc) {
  return loc.evaluate((el) => {
    const layers = [];
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) layers.unshift(getComputedStyle(n).backgroundColor);
    const cs = getComputedStyle(el);
    const d = el.querySelector('.mi__desc, .btn__desc, .rl__desc');
    const probe = document.createElement('span');
    probe.style.color = 'Highlight';
    document.body.append(probe);
    const highlight = getComputedStyle(probe).color;
    probe.remove();
    return {
      layers,
      bg: cs.backgroundColor,
      fg: cs.color,
      desc: d ? getComputedStyle(d).color : null,
      outline: { style: cs.outlineStyle, width: cs.outlineWidth, offset: cs.outlineOffset, color: cs.outlineColor },
      focusVisible: el.matches(':focus-visible'),
      focused: document.activeElement === el,
      // 同一個選單裡有底色的選項（only 用）
      filled: (() => {
        const menu = el.closest('app-action-menu');
        if (!menu) return [];
        return Array.from(menu.querySelectorAll('[role="menuitem"], [role="menuitemradio"]'))
          .filter((o) => getComputedStyle(o).backgroundColor !== 'rgba(0, 0, 0, 0)')
          .map((o) => o.closest('[data-case]')?.getAttribute('data-case') ?? '?');
      })(),
      caseName: el.closest('[data-case]')?.getAttribute('data-case') ?? null,
      highlight,
    };
  });
}

/**
 * 把真的滑鼠移到元素正中間。不用 locator.hover()：它會等元素能接收滑鼠事件，停用的按鈕永遠等不到；
 * 停用的格要量的正是「滑鼠在上面時樣子不變」
 */
async function pointAt(page, loc) {
  await loc.scrollIntoViewIfNeeded();
  const b = await loc.boundingBox();
  if (!b) throw new Error('元素沒有畫在畫面上');
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
}

/** 等兩幀：焦點移動、標記選項的處理都做完 */
const settle = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

/** 讓元素進入某個狀態；回傳收尾要做的事 */
async function enter(page, loc, state) {
  await page.mouse.move(1, 1);
  if (state === 'normal') return async () => {};
  if (state === 'hover') { await pointAt(page, loc); return async () => page.mouse.move(1, 1); }
  if (state === 'active') {
    await pointAt(page, loc);
    await page.mouse.down();
    // 移開再放開：不觸發點擊，不改範例的狀態
    return async () => { await page.mouse.move(1, 1); await page.mouse.up(); };
  }
  if (state === 'focus') {
    // 先按一個不做事的鍵，讓瀏覽器把接下來的焦點當成鍵盤造成的（:focus-visible）
    await page.keyboard.press('Shift');
    await loc.focus();
    return async () => loc.evaluate((el) => el.blur());
  }
  if (FLOW_STATES.includes(state)) {
    const trigger = page.locator('app-button[data-case="open-trigger"] button');
    const item = (n) => page.locator(`app-menu-item[data-case="open-${n}"] button.mi`);
    if (state === 'mouseOpen' || state === 'mouseThenKey') {
      // 真的滑鼠點開：最後一次操作是滑鼠，選單把焦點放到第一項
      await pointAt(page, trigger);
      await page.mouse.down();
      await page.mouse.up();
    } else {
      // 鍵盤打開：焦點在按鈕上按 Enter
      await page.keyboard.press('Shift');
      await trigger.focus();
      await page.keyboard.press('Enter');
    }
    await item(1).waitFor();
    // 選單下一幀才把焦點放到第一項。WebKit（Playwright）裡焦點事件會晚一點到，中間 activeElement 可能短暫是 body：
    // 等到焦點在第一項、再等兩幀、再確認一次，焦點穩了才往下做
    const onFirst = () => document.activeElement?.closest('app-menu-item[data-case="open-1"]');
    await page.waitForFunction(onFirst);
    await settle(page);
    await page.waitForFunction(onFirst);
    if (state === 'keyThenMouse') await pointAt(page, item(3));
    if (state === 'mouseThenKey') {
      await pointAt(page, item(2));
      await page.keyboard.press('ArrowDown');
    }
    await settle(page);
    return async () => {};
  }
  if (state === 'keyAway') {
    // 下拉打開後按 ↓ 把鍵盤移到別的選項：目前的值要留著深藍
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    return async () => {};
  }
  throw new Error(`不認得的狀態 ${state}`);
}

export async function checkOptionColors(dir, { breakCss = '', breakJs = '', cases = CASES } = {}) {
  const failures = [];
  const rows = [];
  let cells = 0;
  const problems = caseProblems(cases);
  if (problems.length) return { rows, failures: problems, cells };
  const server = await serve(dir);
  const base = `http://127.0.0.1:${server.address().port}`;
  const launched = new Map();
  const browserFor = async (name) => {
    if (!launched.has(name)) launched.set(name, await BROWSERS[name].launch());
    return launched.get(name);
  };
  try {
    // 同一頁同一種模式只開一次；每一格量完都把狀態收回
    const groups = new Map();
    for (const c of cases) {
      const k = `${c.page}|${c.forced ? 'forced' : 'normal'}|${c.browser ?? 'chromium'}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(c);
    }
    for (const [k, list] of groups) {
      const [id, mode, browserName] = k.split('|');
      let browser;
      try {
        browser = await browserFor(browserName);
      } catch (e) {
        for (const c of list) failures.push(`${id} ${c.target} ${c.state}・${browserName}：開不了瀏覽器（${String(e).split('\n')[0]}）`);
        continue;
      }
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, forcedColors: mode === 'forced' ? 'active' : 'none' });
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      const load = async () => {
        // 第一次開 WebKit 載範例比較慢，載入給 30 秒；其他步驟照舊 5 秒
        await page.goto(`${base}/iframe.html?id=${id}&viewMode=story`, { timeout: 30000 });
        await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' });
        if (breakCss) await page.addStyleTag({ content: breakCss });
        if (breakJs) await page.evaluate(breakJs);
        await prepare(page, id);
      };
      try {
        await load();
      } catch (e) {
        for (const c of list) failures.push(`${id} ${c.target} ${c.state}${c.forced ? '・強制色彩' : ''}：打不開範例（${String(e).split('\n')[0]}）`);
        await context.close();
        continue;
      }
      for (const c of list) {
        const label = `${id} ${c.target} ${c.state}${c.forced ? '・強制色彩' : ''}${c.browser ? `・${c.browser}` : ''}`;
        try {
          // 焦點跟著滑鼠的格每一格都從頭來：重新載入範例，選單關著、滑鼠在左上角
          if (FLOW_STATES.includes(c.state)) { await load(); await page.mouse.move(1, 1); }
          const loc = await locate(page, c.target);
          // 焦點跟著滑鼠的格，要量的選項在打開選單後才有（enter 裡會等）
          if (!FLOW_STATES.includes(c.state)) await loc.waitFor();
          const rest = c.expect.same ? await read(loc) : null;
          const done = await enter(page, loc, c.state);
          const r = await read(loc);
          await done();
          cells++;
          const e = c.expect;
          const seen = composite(r.layers);
          const fg = parse(r.fg);
          if (c.state === 'focus' && !r.focusVisible) failures.push(`${label}：沒有進入鍵盤焦點（:focus-visible）`);
          if (FLOW_STATES.includes(c.state) && !r.focused) failures.push(`${label}：焦點不在這一項（焦點沒有跟過來）`);
          if (e.nofill) {
            if (parse(r.bg)?.[3] !== 0) failures.push(`${label}：滑鼠點開時這一項不該有底色，量到 ${hex(parse(r.bg))}`);
            if (r.outline.style !== 'none') failures.push(`${label}：滑鼠點開時這一項不該有焦點框，量到 ${r.outline.style} ${r.outline.width} ${hex(parse(r.outline.color))}`);
          }
          if (e.only && (r.filled.length !== 1 || r.filled[0] !== r.caseName)) {
            failures.push(`${label}：選單裡應該只有這一列有底色，有底色的是 ${r.filled.join('、') || '（沒有）'}`);
          }
          if (e.bg && hex(parse(r.bg)) !== e.bg) failures.push(`${label}：底色 ${hex(parse(r.bg))}，應該是 ${e.bg}`);
          if (e.fg && hex(fg) !== e.fg) failures.push(`${label}：字色 ${hex(fg)}，應該是 ${e.fg}`);
          if (e.desc && hex(parse(r.desc)) !== e.desc) failures.push(`${label}：說明字 ${r.desc ? hex(parse(r.desc)) : '找不到'}，應該是 ${e.desc}`);
          let tc = null;
          if (e.bg) {
            tc = contrast(over(fg, seen), seen);
            if (tc < 4.5) failures.push(`${label}：字對底 ${r2(tc)}，不到 4.5`);
            if (e.desc && r.desc) {
              const dc = contrast(over(parse(r.desc), seen), seen);
              if (dc < 4.5) failures.push(`${label}：說明字對底 ${r2(dc)}，不到 4.5`);
            }
          }
          if (e.ring) {
            const o = r.outline;
            if (o.style !== 'solid' || o.width !== '2px' || o.offset !== '-2px' || hex(parse(o.color)) !== C.ring) {
              failures.push(`${label}：內框是 ${o.style} ${o.width} offset ${o.offset} ${hex(parse(o.color))}，應該是 solid 2px offset -2px ${C.ring}`);
            }
          }
          if (e.same && (r.bg !== rest.bg || r.fg !== rest.fg)) failures.push(`${label}：停用的樣子變了（平常 ${rest.bg}／${rest.fg}，現在 ${r.bg}／${r.fg}）`);
          if (e.forced === 'outline') {
            const o = r.outline;
            if (o.style !== 'solid' || o.width !== '2px' || o.offset !== '-2px' || o.color !== r.highlight) {
              failures.push(`${label}：應該是 2px 系統醒目色內框，量到 ${o.style} ${o.width} offset ${o.offset} ${o.color}（醒目色 ${r.highlight}）`);
            }
            if (r.bg === r.highlight) failures.push(`${label}：底色塗滿系統醒目色，會跟選中分不出來`);
          }
          if (e.forced === 'fill' && r.bg !== r.highlight) failures.push(`${label}：選中應該是系統醒目色實心底，量到 ${r.bg}（醒目色 ${r.highlight}）`);
          rows.push({ label, bg: e.forced ? r.bg : hex(seen), fg: e.forced ? r.fg : hex(fg), contrast: tc });
        } catch (err) {
          failures.push(`${label}：量不到（${String(err).split('\n')[0]}）`);
        }
      }
      await context.close();
    }
  } finally {
    for (const b of launched.values()) await b.close();
    server.close();
  }
  if (cells !== cases.length) failures.push(`量了 ${cells} 格，應該是 ${cases.length} 格`);
  return { rows, failures, cells };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (flag) => { const i = args.indexOf(flag); if (i < 0) return ''; const v = args[i + 1]; args.splice(i, 2); return v; };
  const breakCss = opt('--break');
  const breakJs = opt('--break-js');
  const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const dir = path.resolve(args[0] ?? path.join(repo, 'storybook-static'));
  const { rows, failures, cells } = await checkOptionColors(dir, { breakCss, breakJs });
  console.log('格\t看到的底色\t字色\t字對比');
  for (const r of rows) console.log(`${r.label}\t${r.bg}\t${r.fg}\t${r2(r.contrast)}`);
  if (failures.length) {
    console.error(`選項狀態顏色檢查失敗（${failures.length} 項）：`);
    for (const f of failures) console.error(`  - ${f}`);
    // 用 exitCode 而不是 process.exit：輸出接到管線時，process.exit 會截斷還沒寫完的訊息
    process.exitCode = 1;
  } else {
    console.log(`選項狀態顏色檢查通過：${cells} 格；滑過、鍵盤移到、按下、選中、選中再滑過的顏色照提案 C，選單裡的灰色款照方案一，有底色的字對比都 ≥ 4.5，停用不變，強制色彩下滑過畫內框、選中塗滿；焦點跟著滑鼠、選單裡只有一列有底色、滑鼠點開時第一項不塗色（Chromium、WebKit）`);
  }
}
