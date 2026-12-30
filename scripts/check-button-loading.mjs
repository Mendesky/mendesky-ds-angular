// app-button 處理中（loading）：在範例網站上用真的 Chrome、真的鍵盤與滑鼠量。
//
// 為什麼不只靠 Karma：Karma 量得到「焦點被丟到 body」（要等兩幀，見 button-loading-focus.spec.ts），
// 但量不到滑過、按住、Space 按住時的顏色，也不是真的鍵盤、滑鼠事件。這裡在範例網站上用真的 Chrome 量。
//
// 2026-12-11：處理中不設原生 disabled，改用 aria-disabled＋aria-busy，焦點留在按鈕上；點擊、Enter、Space 都不送出；
// 外觀跟改之前的處理中一樣（灰底 #e7e7e7、字 #686868、沒有框線、沒有陰影），滑過、按下、Space 按住都不換色。
//
// 量的範例：
//   button--loading-appearances：15 種外觀的處理中，加一顆處理中＋停用。
//   button--loading-keeps-focus：按「完成」進入處理中；用 release 事件結束處理中（不移動焦點）。
//   button--loading-in-modal：同上，放在 app-modal-shell 裡。
//
// 自己驗自己：--break '<css>' 在量之前加樣式；--break-js '<js>' 在頁面載入後執行一段程式（例如模擬處理中又設回原生 disabled）。
//
// 用法：node scripts/check-button-loading.mjs [storybook-static 目錄] [--break '<css>'] [--break-js '<js>']
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { serve, parse, own, hex, over, contrast } from './check-button-colors.mjs';

/**
 * 滑鼠移上去、按住：確認 :hover、:active 真的套上才回 true。
 * 跟 check-button-colors 的 hoverOn、pressOn 一樣最多試 3 次，另外每次只等 3 秒：
 * 處理中如果又用了 pointer-events: none（或原生停用），滑鼠移不上去，Playwright 會一直等到 30 秒逾時、整支當掉；
 * 這裡改成記一條失敗，其他格照量。
 */
async function hoverOn(btn) {
  for (let i = 0; i < 3; i++) {
    try { await btn.hover({ timeout: 3000 }); } catch { return false; }
    if (await btn.evaluate((el) => el.matches(':hover'))) return true;
  }
  return false;
}
async function pressOn(page, btn) {
  for (let i = 0; i < 3; i++) {
    try { await btn.hover({ timeout: 3000 }); } catch { return false; }
    await page.mouse.down();
    if (await btn.evaluate((el) => el.matches(':active'))) return true;
    await page.mouse.up();
  }
  return false;
}

export const APPEARANCES = [
  'filled-primary', 'filled-success', 'filled-danger', 'filled-neutral',
  'tonal-primary', 'tonal-neutral', 'tonal-danger',
  'outlined-primary', 'outlined-success', 'outlined-neutral', 'outlined-danger',
  'ghost-primary', 'ghost-neutral', 'ghost-danger',
  'elevated-primary',
];
/**
 * 處理中的外觀（改之前由 .btn:disabled 與 .btn--loading:disabled 給的值）。
 * 字與轉圈另有 opacity 0.85（.btn--loading .btn__text，原本就有），畫面上的字是 #686868 疊 85% 在 #e7e7e7 上＝#7b7b7b，
 * 對比約 3.42:1。處理中算暫時不能用的元件，WCAG 1.4.3 不要求 4.5:1；這裡記下實際值，改深、改淺都會被抓到。
 */
export const LOADING_LOOK = { bg: '#e7e7e7', color: '#686868', textOpacity: 0.85, shownText: '#7b7b7b', ratio: 3.42, border: 'rgba(0, 0, 0, 0)', shadow: 'none' };
/** 按鈕字的透明度一路乘到按鈕，疊在底色上，算出畫面上的字色 */
export const shownText = (color, opacity, bg) => over([...parse(color).slice(0, 3), parse(color)[3] * opacity], parse(bg));
const STATES = { normal: '平常', focus: '鍵盤焦點', hover: '滑過', press: '滑鼠按住', space: 'Space 按住（只套 :active）' };
/** 強制色彩量的狀態：滑過、按下也要跟原生停用一樣（樣式另外寫了 :hover、:active，要各量一次） */
export const FC_STATES = { normal: '平常', hover: '滑過', press: '滑鼠按住' };
/** 外觀檢查的格數：15 種 × 5 個狀態 ＋ 強制色彩 15 種 × 3 個狀態 ＋ 處理中＋停用 1 */
export const EXPECTED_CELLS = APPEARANCES.length * Object.keys(STATES).length + APPEARANCES.length * Object.keys(FC_STATES).length + 1;

async function read(page, sel) {
  return page.evaluate((s) => {
    const btn = document.querySelector(s);
    if (!btn) return null;
    const cs = getComputedStyle(btn);
    const text = btn.querySelector('.btn__text');
    const sp = btn.querySelector('.btn__spinner');
    let textOpacity = 1;
    for (let e = text; e && e !== btn.parentElement; e = e.parentElement) textOpacity *= +getComputedStyle(e).opacity;
    return {
      textOpacity, spinnerColor: sp ? getComputedStyle(sp).color : null,
      bg: cs.backgroundColor, color: cs.color, border: cs.borderTopColor, shadow: cs.boxShadow, cursor: cs.cursor,
      text: text ? getComputedStyle(text).color : null,
      disabled: btn.hasAttribute('disabled'),
      ariaDisabled: btn.getAttribute('aria-disabled'), ariaBusy: btn.getAttribute('aria-busy'),
      spinner: !!btn.querySelector('.btn__spinner'),
    };
  }, sel);
}

const active = (page) => page.evaluate(() => {
  const a = document.activeElement;
  if (!a || a === document.body) return 'BODY';
  return a.closest('[data-submit],[data-modal-submit]') ? 'submit'
    : a.matches('[data-after]') ? 'after' : a.matches('[data-before]') ? 'before'
      : a.matches('[data-modal-cancel]') ? 'cancel' : a.matches('[data-modal-input]') ? 'modal-input'
        : `${a.tagName}.${a.className}`;
});

export async function checkButtonLoading(dir, { breakCss = '', breakJs = '' } = {}) {
  const server = await serve(path.resolve(dir));
  const base = `http://127.0.0.1:${server.address().port}/iframe.html?viewMode=story&id=`;
  const browser = await chromium.launch();
  const failures = [];
  let cells = 0;
  const open = async (id, waitSel, opts = {}) => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, ...opts });
    await page.goto(`${base}${id}`);
    await page.waitForSelector(waitSel, { timeout: 15000 });
    await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' });
    if (breakCss) await page.addStyleTag({ content: breakCss });
    if (breakJs) await page.evaluate(breakJs);
    return page;
  };

  try {
    // ── 外觀：15 種 × 平常、鍵盤焦點、滑過、滑鼠按住、Space 按住 ──
    const page = await open('button--loading-appearances', 'app-button[data-case="filled-primary-disabled"] button.btn');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const nodeOf = async (selector) => {
      const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
      const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
      return nodeId;
    };
    for (const name of APPEARANCES) {
      const sel = `app-button[data-case="${name}"] button.btn`;
      // 範例裡找不到這一種：每一格記一條失敗後換下一種。不要往下用 locator 操作，它會等 30 秒逾時丟例外，腳本中途結束、失敗清單印不出來
      if (!(await page.$(sel))) {
        for (const label of Object.values(STATES)) { cells++; failures.push(`${name}・${label}：找不到按鈕`); }
        continue;
      }
      const btn = page.locator(sel);
      const got = {};
      got.normal = await read(page, sel);
      await page.keyboard.press('Shift');
      await btn.focus({ timeout: 3000 }).catch(() => undefined);
      got.focus = await read(page, sel);
      if (!(await btn.evaluate((el) => el === document.activeElement))) failures.push(`${name}・鍵盤焦點：焦點放不上去（處理中不能是原生停用）`);
      const ring = await btn.evaluate((el) => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle !== 'none');
      if (!ring) failures.push(`${name}・鍵盤焦點：沒有焦點框`);
      // Space 按住：處理中的 Space 被擋下，Chrome 就不套 :active；別的瀏覽器或觸控可能只套 :active、不套 :hover。
      // 所以按住 Space 時再用開發者協定強制套 :active（滑鼠不在按鈕上），量 :active 那條規則有沒有蓋住各外觀的按下色
      await page.keyboard.down('Space');
      const nodeId = await nodeOf(sel);
      await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['active'] });
      got.space = await read(page, sel);
      await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] });
      await page.keyboard.up('Space');
      await btn.blur();
      if (!(await hoverOn(btn))) failures.push(`${name}・滑過：滑鼠移不到按鈕上（:hover 沒有套上；處理中不能再用 pointer-events: none）`);
      got.hover = await read(page, sel);
      if (!(await pressOn(page, btn))) failures.push(`${name}・滑鼠按住：:active 沒有套上`);
      got.press = await read(page, sel);
      await page.mouse.up();
      await page.mouse.move(0, 0);
      for (const [k, label] of Object.entries(STATES)) {
        const g = got[k];
        cells++;
        if (!g) { failures.push(`${name}・${label}：找不到按鈕`); continue; }
        const where = `${name}・${label}`;
        if (own(g.bg) !== LOADING_LOOK.bg) failures.push(`${where}：底色 ${own(g.bg)}，應該是 ${LOADING_LOOK.bg}`);
        if (own(g.color) !== LOADING_LOOK.color) failures.push(`${where}：字色 ${own(g.color)}，應該是 ${LOADING_LOOK.color}`);
        if (g.text && own(g.text) !== LOADING_LOOK.color) failures.push(`${where}：處理中文字 ${own(g.text)}，應該是 ${LOADING_LOOK.color}`);
        if (g.border !== LOADING_LOOK.border) failures.push(`${where}：框線 ${g.border}，應該是透明`);
        if (g.shadow !== LOADING_LOOK.shadow) failures.push(`${where}：陰影 ${g.shadow}，應該沒有`);
        if (k !== 'focus' && k !== 'space' && g.cursor !== 'wait') failures.push(`${where}：游標 ${g.cursor}，應該是 wait`);
        if (g.disabled) failures.push(`${where}：內層 button 有原生 disabled（焦點會掉到 body）`);
        if (g.ariaDisabled !== 'true') failures.push(`${where}：aria-disabled 是 ${g.ariaDisabled}，應該是 true`);
        if (g.ariaBusy !== 'true') failures.push(`${where}：aria-busy 是 ${g.ariaBusy}，應該是 true`);
        if (!g.spinner) failures.push(`${where}：沒有轉圈`);
        if (g.text) {
          const shown = shownText(g.text, g.textOpacity, g.bg);
          const ratio = contrast(shown, parse(g.bg));
          if (hex(shown) !== LOADING_LOOK.shownText || Math.abs(ratio - LOADING_LOOK.ratio) > 0.01) {
            failures.push(`${where}：畫面上的字 ${hex(shown)}（透明度 ${+g.textOpacity.toFixed(2)}）對底色 ${ratio.toFixed(2)}，應該是 ${LOADING_LOOK.shownText}、${LOADING_LOOK.ratio}`);
          }
        }
      }
    }
    // 處理中＋停用：以 disabled 為準（原生停用），外觀同改之前
    {
      const g = await read(page, 'app-button[data-case="filled-primary-disabled"] button.btn');
      cells++;
      if (!g) failures.push('處理中＋停用：找不到按鈕');
      else {
        if (!g.disabled) failures.push('處理中＋停用：內層 button 應該是原生 disabled');
        if (g.ariaBusy !== null) failures.push(`處理中＋停用：不該有 aria-busy（是 ${g.ariaBusy}）`);
        if (own(g.bg) !== LOADING_LOOK.bg || own(g.color) !== LOADING_LOOK.color) failures.push(`處理中＋停用：${own(g.bg)}／${own(g.color)}，應該是 ${LOADING_LOOK.bg}／${LOADING_LOOK.color}`);
      }
    }
    await page.close();

    // ── 強制色彩：處理中跟原生停用一樣是系統的停用字色（GrayText）──
    // 原生停用由瀏覽器換成 GrayText；處理中改用 aria-disabled，瀏覽器不認得，要靠樣式換。拿同一頁的原生停用那顆當標準。
    const fc = await open('button--loading-appearances', 'app-button[data-case="filled-primary-disabled"] button.btn', { forcedColors: 'active' });
    const ref = await read(fc, 'app-button[data-case="filled-primary-disabled"] button.btn');
    const plain = await fc.evaluate(() => { const b = document.createElement('button'); document.body.appendChild(b); const c = getComputedStyle(b).color; b.remove(); return c; });
    // 找不到當標準的原生停用按鈕：整段沒有東西可比，記一條失敗、格數照算，跳過量測（不要讀 null 讓腳本中途丟例外，後面的檢查都沒跑）
    if (!ref) {
      failures.push('強制色彩：找不到當標準的原生停用按鈕（filled-primary-disabled），強制色彩整段沒量');
      cells += APPEARANCES.length * Object.keys(FC_STATES).length;
    } else if (ref.color === plain) failures.push(`強制色彩：原生停用的字 ${ref.color} 跟一般按鈕一樣，量不出停用色（標準失效）`);
    for (const name of ref ? APPEARANCES : []) {
      const sel = `app-button[data-case="${name}"] button.btn`;
      if (!(await fc.$(sel))) {
        for (const label of Object.values(FC_STATES)) { cells++; failures.push(`${name}・強制色彩・${label}：找不到按鈕`); }
        continue;
      }
      const btn = fc.locator(sel);
      const got = { normal: await read(fc, sel) };
      if (!(await hoverOn(btn))) failures.push(`${name}・強制色彩・滑過：:hover 沒有套上`);
      got.hover = await read(fc, sel);
      if (!(await pressOn(fc, btn))) failures.push(`${name}・強制色彩・滑鼠按住：:active 沒有套上`);
      got.press = await read(fc, sel);
      await fc.mouse.up();
      await fc.mouse.move(0, 0);
      for (const [k, label] of Object.entries(FC_STATES)) {
        const g = got[k];
        cells++;
        const where = `${name}・強制色彩・${label}`;
        if (!g) { failures.push(`${where}：找不到按鈕`); continue; }
        for (const [part, a, b] of [['字', g.color, ref.color], ['處理中文字', g.text, ref.text], ['轉圈', g.spinnerColor, ref.spinnerColor], ['底色', g.bg, ref.bg]]) {
          if (a !== b) failures.push(`${where}：${part} ${a}，應該跟原生停用一樣是 ${b}`);
        }
        if (g.border !== 'rgba(0, 0, 0, 0)' && g.border !== ref.border) failures.push(`${where}：框線 ${g.border}，應該跟原生停用一樣是 ${ref.border}`);
      }
    }
    await fc.close();

    // ── 焦點：Enter、Space、滑鼠點進入處理中，焦點都留在按鈕上 ──
    const demoSel = '[data-submit] button.btn';
    const count = (p) => p.evaluate(() => ({
      submits: Number(document.querySelector('[data-count]').textContent.match(/\d+/)[0]),
      host: Number(document.querySelector('[data-host-clicks]').textContent.trim()),
      status: document.querySelector('[data-submit] [role="status"]')?.textContent.trim() ?? null,
      spinner: !!document.querySelector('[data-submit] .btn__spinner'),
      outerKeys: Number(document.querySelector('[data-outer-keys]').textContent.trim()),
    }));
    const release = async (p) => {
      await p.evaluate(() => document.querySelector('[data-demo]').dispatchEvent(new Event('release')));
      await p.waitForSelector('[data-submit] .btn__spinner', { state: 'detached', timeout: 5000 });
    };
    for (const how of ['Enter', 'Space', '滑鼠']) {
      const p = await open('button--loading-keeps-focus', demoSel);
      const tag = `焦點（用 ${how} 送出）`;
      try {
        const st0 = await count(p);
        if (st0.status !== '') failures.push(`${tag}：還沒處理中，報讀區應該已經在而且是空的（是 ${JSON.stringify(st0.status)}）`);
        await p.click('[data-before]');
        await p.keyboard.press('Tab');
        if ((await active(p)) !== 'submit') failures.push(`${tag}：從備註按 Tab 沒有到「完成」（到了 ${await active(p)}）`);
        if (how === '滑鼠') await p.click(demoSel); else await p.keyboard.press(how);
        await p.waitForSelector('[data-submit] .btn__spinner', { timeout: 5000 });
        const st1 = await count(p);
        if (!st1.spinner) failures.push(`${tag}：沒有進入處理中`);
        if ((await active(p)) !== 'submit') failures.push(`${tag}：進入處理中後焦點在 ${await active(p)}，應該留在按鈕上`);
        if (st1.status !== '送出中') failures.push(`${tag}：處理中報讀區是 ${JSON.stringify(st1.status)}，應該是「送出中」`);
        // 處理中再按：Enter、Space、滑鼠點都不送出，也不冒泡到外層 (click)
        await p.keyboard.press('Enter');
        await p.keyboard.press('Space');
        // 處理中是 aria-disabled，Playwright 預設會等它變成可用；force 照樣真的用滑鼠點下去（點在按鈕的位置，落在誰身上就是誰）
        await p.click(demoSel, { force: true, timeout: 3000 }).catch(() => failures.push(`${tag}：處理中滑鼠點不到按鈕`));
        const st2 = await count(p);
        if (st2.submits !== 1) failures.push(`${tag}：處理中再按，送出變成 ${st2.submits} 次，應該還是 1`);
        if (st2.outerKeys !== st1.outerKeys) failures.push(`${tag}：處理中按 Enter、Space，外層的 keydown 從 ${st1.outerKeys} 變成 ${st2.outerKeys}，應該不變`);
        if (st2.host !== st1.host) failures.push(`${tag}：處理中再按，外層 (click) 從 ${st1.host} 變成 ${st2.host}，應該不變`);
        if ((await active(p)) !== 'submit') failures.push(`${tag}：處理中再按之後焦點在 ${await active(p)}`);
        // 結束處理中（不移動焦點）
        await release(p);
        const st3 = await count(p);
        if ((await active(p)) !== 'submit') failures.push(`${tag}：處理中結束後焦點在 ${await active(p)}，應該還在按鈕上`);
        if (st3.status !== '') failures.push(`${tag}：處理中結束後報讀區應該清空（是 ${JSON.stringify(st3.status)}）`);
        await p.keyboard.press('Tab');
        if ((await active(p)) !== 'after') failures.push(`${tag}：處理中結束後按 Tab 到了 ${await active(p)}，應該是下一個按鈕`);
        cells++;
      } finally {
        await p.close();
      }
    }
    // 處理中按下、處理結束時還按著：Enter 連發、Space 放開都不能再送一次；放開後再按照常送出
    {
      const spinnerUp = (p) => p.waitForSelector('[data-submit] .btn__spinner', { timeout: 5000 }).then(() => true, () => false);
      const p = await open('button--loading-keeps-focus', demoSel);
      try {
        await p.click('[data-before]');
        await p.keyboard.press('Tab');
        await p.keyboard.press('Enter');
        if (!(await spinnerUp(p))) throw new Error('用 Enter 送出後沒有進入處理中（焦點不在按鈕上？）');
        await p.keyboard.down('Enter');
        await release(p);
        await p.keyboard.down('Enter');
        await p.keyboard.down('Enter');
        await p.keyboard.up('Enter');
        let st = await count(p);
        if (st.submits !== 1) failures.push(`按住 Enter 跨過處理結束：連發又送出，變成 ${st.submits} 次，應該還是 1`);
        await p.keyboard.press('Enter');
        if (!(await spinnerUp(p))) throw new Error('放開 Enter 後再按 Enter，沒有進入處理中（焦點不在按鈕上？）');
        await p.keyboard.down(' ');
        await release(p);
        await p.keyboard.up(' ');
        st = await count(p);
        if (st.submits !== 2) failures.push(`按住 Space 跨過處理結束：放開又送出，變成 ${st.submits} 次，應該是 2`);
        await release(p).catch(() => undefined);
        await p.keyboard.press(' ');
        await spinnerUp(p);
        st = await count(p);
        if (st.submits !== 3) failures.push(`放開後再按 Space：送出 ${st.submits} 次，應該是 3（按鍵防護沒有解除）`);
        cells++;
      } catch (e) {
        // 等不到處理中就記一條失敗，不讓整支腳本當掉、吞掉前面收集到的失敗
        failures.push(`按住跨過處理結束：${String(e.message).split('\n')[0]}`);
      } finally {
        await p.close();
      }
    }
    // 處理中按住 Space、按著時 Tab 走開（放開落在下一顆）：回來第一次按 Space 照常送出
    {
      const spinnerUp = (p) => p.waitForSelector('[data-submit] .btn__spinner', { timeout: 5000 }).then(() => true, () => false);
      const p = await open('button--loading-keeps-focus', demoSel);
      try {
        await p.click('[data-before]');
        await p.keyboard.press('Tab');
        await p.keyboard.press('Enter');
        if (!(await spinnerUp(p))) throw new Error('用 Enter 送出後沒有進入處理中（焦點不在按鈕上？）');
        await p.keyboard.down(' ');
        await p.keyboard.press('Tab');
        await release(p);
        await p.keyboard.up(' ');
        if ((await active(p)) !== 'after') failures.push(`按住 Space 再 Tab 走開：焦點在 ${await active(p)}，應該到下一個按鈕`);
        await p.keyboard.press('Shift+Tab');
        if ((await active(p)) !== 'submit') failures.push(`按住 Space 再 Tab 走開：Shift+Tab 回來焦點在 ${await active(p)}`);
        const before = (await count(p)).submits;
        await p.keyboard.press(' ');
        await spinnerUp(p);
        const st = await count(p);
        if (st.submits !== before + 1) failures.push(`按住 Space 再 Tab 走開：回來按 Space 送出 ${st.submits - before} 次，應該是 1（按鍵紀錄沒在離開時清掉）`);
        cells++;
      } catch (e) {
        failures.push(`按住 Space 再 Tab 走開：${String(e.message).split('\n')[0]}`);
      } finally {
        await p.close();
      }
    }
    // 焦點不在按鈕上時進入處理中：焦點不動
    {
      const p = await open('button--loading-keeps-focus', demoSel);
      await p.click('[data-before]');
      await p.evaluate(() => (document.querySelector('[data-submit] button.btn')).click());
      await p.waitForSelector('[data-submit] .btn__spinner', { timeout: 5000 });
      if ((await active(p)) !== 'before') failures.push(`焦點在別處時進入處理中：焦點跑到 ${await active(p)}，應該留在備註`);
      cells++;
      await p.close();
    }
    // 對話框裡：處理中焦點留在對話框的按鈕上，Tab 在對話框裡
    {
      const p = await open('button--loading-in-modal', '[data-modal-submit] button.btn');
      await p.click('[data-modal-input]');
      await p.keyboard.press('Tab');
      if ((await active(p)) !== 'submit') failures.push(`對話框：從備註按 Tab 沒有到「確認」（到了 ${await active(p)}）`);
      await p.keyboard.press('Enter');
      await p.waitForSelector('[data-modal-submit] .btn__spinner', { timeout: 5000 });
      if ((await active(p)) !== 'submit') failures.push(`對話框：進入處理中後焦點在 ${await active(p)}，應該留在按鈕上`);
      await p.keyboard.press('Tab');
      if ((await active(p)) !== 'cancel') failures.push(`對話框：處理中按 Tab 到了 ${await active(p)}，應該是「取消」`);
      cells++;
      await p.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  const want = EXPECTED_CELLS + 7;
  if (cells !== want) failures.push(`量了 ${cells} 格，應該是 ${want} 格`);
  return { failures, cells };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : ''; };
  const breakCss = flag('--break');
  const breakJs = flag('--break-js');
  const dir = args[0] ?? 'storybook-static';
  const { failures, cells } = await checkButtonLoading(dir, { breakCss, breakJs });
  if (failures.length) {
    console.error(`app-button 處理中檢查失敗（${failures.length} 項）：`);
    for (const f of failures) console.error(`  - ${f}`);
    // 用 exitCode 而不是 process.exit：輸出接到管線時，process.exit 會截斷還沒寫完的訊息（跟 check-docs 一樣）
    process.exitCode = 1;
  } else {
    console.log(`app-button 處理中檢查通過：${cells} 格；15 種外觀處理中的平常、鍵盤焦點、滑過、滑鼠按住、Space 按住都是灰底 #e7e7e7、字 #686868（疊 85% 後畫面上 #7b7b7b、3.42:1），沒有原生 disabled，有 aria-disabled、aria-busy；強制色彩下平常、滑過、滑鼠按住的字、處理中文字、轉圈、底色都跟原生停用一樣；Enter、Space、滑鼠送出後焦點留在按鈕上，處理中再按不送出、不冒泡、按鍵不往外層傳，按住跨過處理結束不再送，按住時 Tab 走開、回來按 Space 照常送出；結束後 Tab 到下一個；報讀區先在、處理中有字、結束清空；對話框裡焦點不跑出去`);
  }
}
