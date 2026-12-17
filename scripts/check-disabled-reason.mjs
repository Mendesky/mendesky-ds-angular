// 停用而且有原因（disabledReason，2026-12-16）：在範例網站上用真的 Chromium、WebKit、真的鍵盤與滑鼠量。
//
// 為什麼不只靠 Karma：Karma 裡的按鍵、滑過是程式送的事件，量不到「Tab 真的停得到」「滑鼠真的移上去」「WebKit 的焦點時機」，
// 也切不到強制色彩與觸控裝置。這裡逐項量：
//   app-button：Tab 停得到（原生停用的照樣跳過）、鍵盤移到與滑過顯示原因（在按鈕上方 8px）、滑鼠操作後程式移焦點不顯示、
//     Enter／Space／點擊沒反應也不往外傳、Esc 關提示框焦點不動、報讀名稱與說明、啟用後恢復、焦點在上面時變停用焦點不掉、
//     13 種外觀與 5 種尺寸的外觀都跟原生停用一樣、強制色彩（只有 Chromium 模擬得了）字與框線跟原生停用一樣、觸控點一下顯示 4 秒。
//   app-menu-item：滑鼠點開選單不自己跳、滑過在右側顯示、鍵盤移到顯示／移走消失、Enter 沒反應選單不關、Esc 選單與提示框一起關、
//     選單貼右邊時換到左側而且不超出視窗、報讀說明、觸控點一下顯示而且選單不關。
//   2026-12-16 審查補：滑鼠停在上面時才變成停用＋原因也顯示；選單裡滑鼠、鍵盤混用只留一個；
//     窄畫面（390px、320px）兩側都放不下時放在選項下方，不蓋住選項；外觀多量陰影、框線與按下；
//     iPad 接鍵盤、觸控板時看得到，按鈕本來有焦點時點一下不會一閃就不見。
//
// 自己驗自己：--break '<css>' 在量之前加樣式；--break-js '<js>' 在頁面載入後執行一段程式。
// --shots <目錄> 存截圖（給 PR 說明的外觀表用）。
//
// 用法：node scripts/check-disabled-reason.mjs [storybook-static 目錄] [--break '<css>'] [--break-js '<js>'] [--shots <目錄>]
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium, webkit, devices, expect } from '@playwright/test';
import { serve, own } from './check-button-colors.mjs';
import { APPEARANCES } from './check-button-loading.mjs';

export const REASON = '請先選擇來源';
/** 原生停用的外觀：停用而且有原因時要一模一樣 */
export const DISABLED_LOOK = { bg: '#e7e7e7', color: '#d3d3d3', cursor: 'not-allowed', shadow: 'none', border: 'rgba(0, 0, 0, 0)' };
/** 窄畫面：手機寬 390px；桌機 1280px 放大到 400% 等於寬 320px */
export const NARROW_WIDTHS = [390, 320];
/** 窄畫面量的選項：短原因、會換行的長原因 */
export const NARROW_ITEMS = ['first', 'long'];
export const SIZES = ['XXS', 'XS', 'S', 'M', 'L'];
/** 提示框跟按鈕的距離（定位服務的 gap） */
export const GAP = 8;
/** 提示框 300ms 才出現；量的時候多等一點 */
const SHOW_WAIT = 700;
const TAP_HIDE_MS = 4000;

const frames = (page, n = 2) => page.evaluate((k) => new Promise((r) => {
  const step = (i) => (i === 0 ? r() : requestAnimationFrame(() => step(i - 1)));
  step(k);
}), n);

/** 畫面上的提示框（在 body 底下）：文字、位置；沒有就 null */
const tooltip = (page) => page.evaluate(() => {
  const el = document.querySelector('app-tooltip-portal');
  if (!el) return null;
  // 量整個提示框（含箭頭）：定位服務的 8px 是從觸發元素量到這一層
  const r = el.getBoundingClientRect();
  return {
    text: el.textContent.trim(), shown: getComputedStyle(el).display !== 'none' && r.width > 0,
    top: r.top, bottom: r.bottom, left: r.left, right: r.right, cls: el.className,
  };
});
const rectOf = (page, sel) => page.evaluate((s) => {
  const r = document.querySelector(s).getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, left: r.left, right: r.right };
}, sel);
/** 畫面上看得到的提示框有幾個 */
const tooltipCount = (page) => page.evaluate(() => [...document.querySelectorAll('app-tooltip-portal')]
  .filter((el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0).length);
const overlaps = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
const activeIs = (page, sel) => page.evaluate((s) => document.activeElement === document.querySelector(s), sel);
const num = (page, sel) => page.evaluate((s) => +document.querySelector(s).textContent.trim(), sel);

export async function checkDisabledReason(dir, { breakCss = '', breakJs = '', shots = '' } = {}) {
  const server = await serve(path.resolve(dir));
  const base = `http://127.0.0.1:${server.address().port}/iframe.html?viewMode=story&id=`;
  const failures = [];
  let cells = 0;
  if (shots) mkdirSync(shots, { recursive: true });

  const open = async (browser, id, waitSel, opts = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 }, ...opts });
    const page = await ctx.newPage();
    await page.goto(`${base}${id}`);
    await page.waitForSelector(waitSel, { timeout: 15000 });
    await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation-duration: 0s !important; }' });
    if (breakCss) await page.addStyleTag({ content: breakCss });
    if (breakJs) await page.evaluate(breakJs);
    return page;
  };
  /** 一格：跑 fn，丟例外也記一條失敗（例如找不到元素），不讓整支中斷 */
  const cell = async (label, fn) => {
    cells++;
    try {
      const problem = await fn();
      if (problem) failures.push(`${label}：${problem}`);
    } catch (e) {
      failures.push(`${label}：${String(e.message ?? e).split('\n')[0]}`);
    }
  };

  const T = '[data-dr-target] button.btn';
  let TAB = 'Tab';
  for (const [bname, type] of [['Chromium', chromium], ['WebKit', webkit]]) {
    const browser = await type.launch();
    // Safari 預設 Tab 不停在按鈕上（所有按鈕都一樣），按 Option+Tab 才停；量「停得到」要用 Safari 使用者實際按的鍵
    TAB = type === webkit ? 'Alt+Tab' : 'Tab';
    try {
      // ── 按鈕：鍵盤 ──
      {
        const p = await open(browser, 'button--disabled-reason', T);
        await cell(`${bname}・按鈕・Tab 停得到、原生停用的照樣跳過`, async () => {
          await p.focus('[data-dr-before]');
          await p.keyboard.press(TAB);
          if (!(await activeIs(p, T))) return '從「前一個」按 Tab 沒有到停用的按鈕';
          await p.keyboard.press(TAB);
          if (!(await activeIs(p, '[data-dr-after]'))) return '再按 Tab 沒有跳過原生停用的按鈕、到「後一個」';
          await p.keyboard.press(`Shift+${TAB}`);
          return (await activeIs(p, T)) ? '' : 'Shift+Tab 沒有回到停用的按鈕';
        });
        await cell(`${bname}・按鈕・鍵盤移到時上方 ${GAP}px 顯示原因`, async () => {
          await p.waitForTimeout(SHOW_WAIT);
          const t = await tooltip(p);
          if (!t?.shown) return '沒有出現提示框';
          if (t.text !== REASON) return `文字是「${t.text}」`;
          const b = await rectOf(p, T);
          const gap = Math.round(b.top - t.bottom);
          return gap === GAP ? '' : `提示框底部離按鈕 ${gap}px（應為 ${GAP}，在上方）`;
        });
        await cell(`${bname}・按鈕・Enter、Space、按住 Enter 沒反應，也不往外層傳`, async () => {
          const keys0 = await num(p, '[data-dr-outer-keys]');
          await p.keyboard.press('Enter');
          await p.keyboard.press('Space');
          await p.keyboard.down('Enter');
          await p.keyboard.down('Enter');
          await p.keyboard.up('Enter');
          await frames(p);
          const clicks = await num(p, '[data-dr-clicks]');
          const keys = (await num(p, '[data-dr-outer-keys]')) - keys0;
          if (clicks) return `送出了 ${clicks} 次`;
          return keys ? `外層收到 ${keys} 次按鍵` : '';
        });
        await cell(`${bname}・按鈕・Esc 關提示框，焦點留在按鈕上`, async () => {
          if (!(await tooltip(p))?.shown) return '按 Esc 前提示框就不在（量不到）';
          await p.keyboard.press('Escape');
          await frames(p);
          if (await tooltip(p)) return '提示框還在';
          return (await activeIs(p, T)) ? '' : '焦點離開了按鈕';
        });
        await cell(`${bname}・按鈕・報讀名稱是「匯入」，說明是原因`, async () => {
          const loc = p.locator(T);
          await expect(loc).toHaveAccessibleName('匯入', { timeout: 2000 });
          await expect(loc).toHaveAccessibleDescription(REASON, { timeout: 2000 });
          return (await loc.getAttribute('aria-disabled')) === 'true' ? '' : '沒有 aria-disabled="true"';
        });
        await cell(`${bname}・按鈕・Tab 離開提示框就關`, async () => {
          await p.keyboard.press(TAB);
          await p.waitForTimeout(SHOW_WAIT);
          return (await tooltip(p)) ? '提示框還在' : '';
        });
        await p.context().close();
      }
      // ── 按鈕：滑鼠 ──
      {
        const p = await open(browser, 'button--disabled-reason', T);
        await cell(`${bname}・按鈕・滑鼠點了沒反應，也不冒泡到外層`, async () => {
          const c0 = await num(p, '[data-dr-outer-clicks]');
          await p.click(T, { force: true });
          await frames(p);
          if (await num(p, '[data-dr-clicks]')) return '送出了';
          const c = (await num(p, '[data-dr-outer-clicks]')) - c0;
          return c ? `外層收到 ${c} 次點擊` : '';
        });
        await cell(`${bname}・按鈕・滑過顯示原因，移開就關`, async () => {
          await p.mouse.move(5, 5);
          await p.waitForTimeout(100);
          await p.hover(T);
          await p.waitForTimeout(SHOW_WAIT);
          const t = await tooltip(p);
          if (!t?.shown || t.text !== REASON) return '滑過沒有顯示原因';
          if (shots) await p.screenshot({ path: path.join(shots, `${bname}-button-hover.png`), clip: { x: 0, y: 0, width: 700, height: 140 } });
          await p.mouse.move(5, 5);
          await p.waitForTimeout(200);
          return (await tooltip(p)) ? '移開後提示框還在' : '';
        });
        await cell(`${bname}・按鈕・滑鼠點了別處之後程式移焦點：不顯示`, async () => {
          await p.click('[data-dr-before]');
          await p.mouse.move(5, 5);
          await p.evaluate((s) => document.querySelector(s).focus(), T);
          await p.waitForTimeout(SHOW_WAIT);
          if (!(await activeIs(p, T))) return '焦點放不上去';
          return (await tooltip(p)) ? '沒滑過就跳出提示框' : '';
        });
        await cell(`${bname}・按鈕・改成啟用：沒有提示框，點了會送出；改回停用時焦點不掉`, async () => {
          await p.evaluate(() => document.querySelector('[data-dr-toggle]').click());
          await frames(p);
          await p.hover(T);
          await p.waitForTimeout(SHOW_WAIT);
          if (await tooltip(p)) return '啟用後滑過還有提示框';
          await p.click(T);
          if ((await num(p, '[data-dr-clicks]')) !== 1) return '啟用後點了沒有送出';
          await p.evaluate((s) => document.querySelector(s).focus(), T);
          await p.evaluate(() => document.querySelector('[data-dr-toggle]').click());
          await frames(p, 3);
          return (await activeIs(p, T)) ? '' : '焦點在按鈕上時變停用，焦點掉了';
        });
        await cell(`${bname}・按鈕・滑鼠停在上面時才變成停用＋原因：不用移開就顯示原因`, async () => {
          await p.mouse.move(5, 5);
          await p.evaluate(() => document.querySelector('[data-dr-toggle]').click());
          await frames(p);
          if ((await p.locator(T).getAttribute('aria-disabled')) === 'true') return '改不成啟用（量不到）';
          await p.hover(T);
          await p.waitForTimeout(SHOW_WAIT);
          if (await tooltip(p)) return '啟用時就有提示框（量不到）';
          await p.evaluate(() => document.querySelector('[data-dr-toggle]').click());
          await p.waitForTimeout(SHOW_WAIT);
          const t = await tooltip(p);
          return t?.shown && t.text === REASON ? '' : '變成停用後滑鼠還在上面，沒有顯示原因';
        });
        await p.context().close();
      }
      // ── 按鈕：各種外觀、尺寸、內容 ──
      {
        const p = await open(browser, 'button--disabled-reason-appearances', '[data-dr-appearance="filled-primary"] button.btn');
        for (const a of APPEARANCES) {
          await cell(`${bname}・按鈕外觀・${a}：平常、滑過都跟原生停用一樣`, async () => {
            const sel = `[data-dr-appearance="${a}"] button.btn`;
            const look = async () => p.evaluate((s) => {
              const el = document.querySelector(s);
              const cs = getComputedStyle(el);
              return {
                bg: cs.backgroundColor, color: cs.color, cursor: cs.cursor, shadow: cs.boxShadow, border: cs.borderTopColor,
                native: el.disabled, aria: el.getAttribute('aria-disabled'),
              };
            }, sel);
            const n = await look();
            if (n.native || n.aria !== 'true') return '不是 aria-disabled（或還是原生停用）';
            await p.hover(sel);
            const h = await look();
            // 按下：滑鼠按著量，再到按鈕外面放開（停用的按鈕點了本來就沒反應）
            await p.mouse.down();
            const d = await look();
            await p.mouse.move(1000, 650);
            await p.mouse.up();
            for (const [state, v] of [['平常', n], ['滑過', h], ['按下', d]]) {
              if (own(v.bg) !== DISABLED_LOOK.bg || own(v.color) !== DISABLED_LOOK.color || v.cursor !== DISABLED_LOOK.cursor
                || v.shadow !== DISABLED_LOOK.shadow || v.border !== DISABLED_LOOK.border) {
                return `${state}：底 ${own(v.bg)}、字 ${own(v.color)}、游標 ${v.cursor}、陰影 ${v.shadow}、框線 ${v.border}`;
              }
            }
            return '';
          });
        }
        for (const s of SIZES) {
          await cell(`${bname}・按鈕尺寸・${s}：提示框在上方 ${GAP}px`, async () => {
            const sel = `[data-dr-size="${s}"] button.btn`;
            await p.mouse.move(1000, 650);
            await p.waitForTimeout(150);
            await p.hover(sel);
            await p.waitForTimeout(SHOW_WAIT);
            const t = await tooltip(p);
            if (!t?.shown) return '沒有出現提示框';
            const gap = Math.round((await rectOf(p, sel)).top - t.bottom);
            return gap === GAP ? '' : `距離 ${gap}px`;
          });
        }
        for (const c of ['icon', 'label', 'desc', 'shortcut', 'long', 'full']) {
          await cell(`${bname}・按鈕內容・${c}：滑過顯示原因、外觀是停用灰`, async () => {
            const sel = `[data-dr-content="${c}"] button.btn`;
            await p.mouse.move(1000, 650);
            await p.waitForTimeout(150);
            await p.hover(sel);
            await p.waitForTimeout(SHOW_WAIT);
            const t = await tooltip(p);
            if (!t?.shown) return '沒有出現提示框';
            if (c === 'long' && t.right - t.left > 540) return `長原因沒有換行（寬 ${Math.round(t.right - t.left)}px）`;
            const bg = await p.evaluate((s2) => getComputedStyle(document.querySelector(s2)).backgroundColor, sel);
            return own(bg) === DISABLED_LOOK.bg ? '' : `底色 ${own(bg)}`;
          });
        }
        if (shots) {
          await p.mouse.move(1000, 650);
          await p.screenshot({ path: path.join(shots, `${bname}-button-appearances.png`), fullPage: true });
        }
        await p.context().close();
      }
      // ── 強制色彩：只有 Chromium 模擬得了 ──
      if (type === chromium) {
        const p = await open(browser, 'button--disabled-reason', T);
        await p.emulateMedia({ forcedColors: 'active' });
        const fc = (sel) => p.evaluate((s) => {
          const cs = getComputedStyle(document.querySelector(s));
          return `${cs.color}|${cs.borderTopColor}`;
        }, sel);
        await cell(`${bname}・強制色彩・平常：字與框線跟原生停用一樣（GrayText）`, async () => {
          await p.mouse.move(5, 5);
          const want = await fc('[data-dr-native] button.btn');
          const got = await fc(T);
          return got === want ? '' : `停用＋原因 ${got}，原生停用 ${want}`;
        });
        await cell(`${bname}・強制色彩・滑過：字與框線跟原生停用一樣`, async () => {
          const want = await fc('[data-dr-native] button.btn');
          await p.hover(T);
          const got = await fc(T);
          return got === want ? '' : `停用＋原因 ${got}，原生停用 ${want}`;
        });
        await p.context().close();
      }

      // ── 選單：滑鼠 ──
      const TRIG = '[data-dr-trigger] button.btn';
      const ITEM = (k) => `[data-dr-item="${k}"] button`;
      {
        const p = await open(browser, 'menu-item--disabled-reason', TRIG);
        await cell(`${bname}・選單・滑鼠點開：焦點在停用的第一項也不自己跳`, async () => {
          await p.click(TRIG);
          await p.waitForSelector(ITEM('first'));
          await p.mouse.move(5, 300);
          await p.waitForTimeout(SHOW_WAIT);
          if (!(await activeIs(p, ITEM('first')))) return '焦點沒有在第一項（量不到這一格）';
          return (await tooltip(p)) ? '沒滑過就跳出提示框' : '';
        });
        await cell(`${bname}・選單・滑過停用選項：右側顯示原因`, async () => {
          await p.hover(ITEM('first'));
          await p.waitForTimeout(SHOW_WAIT);
          const t = await tooltip(p);
          if (!t?.shown || t.text !== '來源一還沒有資料') return `沒有顯示原因（${t?.text ?? '無'}）`;
          const r = await rectOf(p, ITEM('first'));
          if (shots) await p.screenshot({ path: path.join(shots, `${bname}-menu-right.png`), clip: { x: 0, y: 0, width: 600, height: 220 } });
          return t.left >= r.right ? '' : `提示框左邊 ${Math.round(t.left)} 蓋到選項（右邊 ${Math.round(r.right)}）`;
        });
        await cell(`${bname}・選單・滑到可以用的選項：提示框關掉`, async () => {
          await p.hover(ITEM('ok'));
          await p.waitForTimeout(200);
          return (await tooltip(p)) ? '提示框還在' : '';
        });
        await cell(`${bname}・選單・點停用選項：沒反應，選單不關`, async () => {
          await p.click(ITEM('second'), { force: true });
          await frames(p);
          if (!(await p.$(ITEM('second')))) return '選單關了';
          return (await num(p, '[data-dr-picked]')) ? '選到了' : '';
        });
        await cell(`${bname}・選單・停用選項的報讀說明是原因`, async () => {
          await expect(p.locator(ITEM('second'))).toHaveAccessibleDescription('先完成上一步才能使用', { timeout: 2000 });
          await expect(p.locator(ITEM('second'))).toHaveAccessibleName('從來源二匯入', { timeout: 2000 });
          return '';
        });
        await p.context().close();
      }
      // ── 選單：鍵盤 ──
      {
        const p = await open(browser, 'menu-item--disabled-reason', TRIG);
        await cell(`${bname}・選單・鍵盤打開：焦點在停用的第一項就顯示原因`, async () => {
          await p.focus(TRIG);
          await p.keyboard.press('Enter');
          await p.waitForSelector(ITEM('first'));
          await p.waitForTimeout(SHOW_WAIT);
          const t = await tooltip(p);
          return t?.shown && t.text === '來源一還沒有資料' ? '' : `沒有顯示原因（${t?.text ?? '無'}）`;
        });
        await cell(`${bname}・選單・↓ 移走就關、移到另一個停用選項顯示它的原因`, async () => {
          await p.keyboard.press('ArrowDown');
          await p.waitForTimeout(200);
          if (await tooltip(p)) return '移到可以用的選項，提示框還在';
          await p.keyboard.press('ArrowDown');
          await p.waitForTimeout(SHOW_WAIT);
          const t = await tooltip(p);
          return t?.shown && t.text === '先完成上一步才能使用' ? '' : `沒有顯示第二個原因（${t?.text ?? '無'}）`;
        });
        await cell(`${bname}・選單・停用選項上按 Enter、Space：沒反應，選單不關`, async () => {
          await p.keyboard.press('Enter');
          await p.keyboard.press('Space');
          await frames(p);
          if (!(await p.$(ITEM('second')))) return '選單關了';
          return (await num(p, '[data-dr-picked]')) ? '選到了' : '';
        });
        await cell(`${bname}・選單・滑鼠停在停用選項、再用方向鍵移走：只留一個原因`, async () => {
          // 接在 Enter、Space 那格後面：焦點在「從來源二匯入」（停用，原因顯示中）。這格最後焦點停在可以用的選項，
          // 所以要排在按 Enter 的格子後面，不然 Enter 會真的選到。滑鼠停到「從來源一匯入」（停用）：只剩來源一的原因
          await p.hover(ITEM('first'));
          await p.waitForTimeout(SHOW_WAIT);
          let n = await tooltipCount(p);
          let t = await tooltip(p);
          if (n !== 1 || t?.text !== '來源一還沒有資料') return `滑過後有 ${n} 個提示框（${t?.text ?? '無'}）`;
          // 滑鼠不動，用方向鍵移到「從共用資料夾匯入」（停用）：來源一的收掉，只剩它的
          await p.keyboard.press('ArrowDown');
          await p.waitForTimeout(SHOW_WAIT);
          n = await tooltipCount(p);
          t = await tooltip(p);
          if (n !== 1 || !t?.text.startsWith('共用資料夾')) return `方向鍵移到另一個停用項後有 ${n} 個提示框（${t?.text ?? '無'}）`;
          // 再移到可以用的「從檔案匯入」：全部收掉（↓ 繞回第一項，再 ↓ 到「從檔案匯入」）
          await p.keyboard.press('ArrowDown');
          await p.keyboard.press('ArrowDown');
          await p.waitForTimeout(SHOW_WAIT);
          if (!(await activeIs(p, ITEM('ok')))) return '焦點沒有到「從檔案匯入」（量不到）';
          n = await tooltipCount(p);
          return n === 0 ? '' : `移到可以用的選項，還有 ${n} 個提示框（${(await tooltip(p))?.text}）`;
        });
        await cell(`${bname}・選單・Esc：選單關、提示框一起消失、焦點回到觸發鈕`, async () => {
          await p.keyboard.press('Escape');
          await p.waitForTimeout(400);
          if (await p.$(ITEM('second'))) return '選單沒關';
          if (await tooltip(p)) return '提示框還在';
          return (await activeIs(p, TRIG)) ? '' : '焦點沒有回到觸發鈕';
        });
        await p.context().close();
      }
      // ── 2026-12-17 第 2 輪審查：字剛出現時已在上面、排著的顯示、一般提示框 ──
      {
        const p = await open(browser, 'button--disabled-reason', T);
        await cell(`${bname}・按鈕・滑鼠與鍵盤焦點都在上面時才變成停用＋原因：滑鼠移開不關，焦點還在`, async () => {
          await p.evaluate(() => document.querySelector('[data-dr-toggle]').click());
          await frames(p);
          if ((await p.locator(T).getAttribute('aria-disabled')) === 'true') return '改不成啟用（量不到）';
          await p.hover(T);
          await p.focus('[data-dr-before]');
          await p.keyboard.press(TAB);
          if (!(await activeIs(p, T))) return '焦點沒有到按鈕上（量不到）';
          await p.waitForTimeout(SHOW_WAIT);
          if (await tooltip(p)) return '啟用時就有提示框（量不到）';
          await p.evaluate(() => document.querySelector('[data-dr-toggle]').click());
          await p.waitForTimeout(SHOW_WAIT);
          if (!(await tooltip(p))?.shown) return '變成停用後沒有顯示原因（量不到）';
          await p.mouse.move(1000, 650);
          await p.waitForTimeout(300);
          if (!(await activeIs(p, T))) return '焦點不在按鈕上了（量不到）';
          return (await tooltip(p))?.shown ? '' : '滑鼠移開就關了，焦點還在按鈕上';
        });
        await cell(`${bname}・按鈕・Tab 到按鈕、滑鼠在別處動一下才變成停用＋原因：照焦點顯示`, async () => {
          await p.evaluate(() => document.querySelector('[data-dr-toggle]').click());
          await frames(p);
          if ((await p.locator(T).getAttribute('aria-disabled')) === 'true') return '改不成啟用（量不到）';
          await p.mouse.move(1000, 650);
          await p.focus('[data-dr-before]');
          await p.keyboard.press(TAB);
          if (!(await activeIs(p, T))) return '焦點沒有到按鈕上（量不到）';
          await p.mouse.move(900, 600);
          await p.mouse.move(950, 620);
          await p.evaluate(() => document.querySelector('[data-dr-toggle]').click());
          await p.waitForTimeout(SHOW_WAIT);
          return (await tooltip(p))?.shown ? '' : '焦點是 Tab 移來的，滑鼠動過之後變停用就不顯示';
        });
        await cell(`${bname}・按鈕・滑過後 300ms 內程式把焦點移到別處：滑鼠還停著，照常顯示原因`, async () => {
          if ((await p.locator(T).getAttribute('aria-disabled')) !== 'true') return '按鈕不是停用（量不到）';
          await p.mouse.move(1000, 650);
          await p.focus('[data-dr-before]');
          await p.waitForTimeout(100);
          await p.hover(T);
          await p.waitForTimeout(80);
          await p.evaluate(() => document.querySelector('[data-dr-after]').focus());
          await p.waitForTimeout(SHOW_WAIT);
          const t = await tooltip(p);
          await p.mouse.move(1000, 650);
          return t?.shown ? '' : '程式移焦點把排著的顯示取消了';
        });
        await cell(`${bname}・按鈕・「按了 2 秒後變停用」、滑鼠停著：變停用後接著顯示原因`, async () => {
          const D = '[data-dr-delayed] button.btn';
          await p.click('[data-dr-delayed-reset]');
          await p.click(D);
          await p.waitForTimeout(2000 + SHOW_WAIT);
          if ((await p.locator(D).getAttribute('aria-disabled')) !== 'true') return '2 秒後沒有變停用（量不到）';
          const t = await tooltip(p);
          await p.mouse.move(1000, 650);
          await p.click('[data-dr-delayed-reset]');
          return t?.shown && t.text === '已經送出，處理完才能再送一次' ? '' : `滑鼠停著卻沒有顯示原因（${t?.text ?? '無'}）`;
        });
        await p.context().close();
      }
      {
        const p = await open(browser, 'menu-item--disabled-reason', TRIG);
        await cell(`${bname}・選單・滑到停用選項、300ms 內用方向鍵移走：之後不跳出它的原因`, async () => {
          await p.click(TRIG);
          await p.waitForSelector(ITEM('first'));
          await frames(p);
          if (!(await activeIs(p, ITEM('first')))) return '打開後焦點不在第一項（量不到）';
          // 滑到的是沒有焦點的「從來源二匯入」（停用）：焦點留在第一項，滑鼠那一項從來沒拿到焦點，不會因為失焦而取消
          await p.hover(ITEM('second'));
          if (!(await activeIs(p, ITEM('first')))) return '滑過把焦點帶走了（量不到）';
          await p.keyboard.press('ArrowDown');
          if (!(await activeIs(p, ITEM('ok')))) return '方向鍵沒有移到「從檔案匯入」（量不到）';
          await p.waitForTimeout(SHOW_WAIT);
          const n = await tooltipCount(p);
          return n === 0 ? '' : `移走之後跳出 ${n} 個提示框（${(await tooltip(p))?.text}）`;
        });
        await p.context().close();
      }
      {
        const p = await open(browser, 'button-group--view-with-menu', '.btn-group__item.is-menu-trigger');
        await cell(`${bname}・一般提示框（按鈕組）・用滑鼠選完選單項：焦點回到觸發鈕，提示框不自己跳出來`, async () => {
          const trig = p.locator('.btn-group__item.is-menu-trigger').first();
          await trig.click();
          await p.waitForSelector('[role^=menuitem]');
          await p.locator('[role^=menuitem]').last().click();
          await p.mouse.move(1000, 650);
          await p.waitForTimeout(SHOW_WAIT);
          if (await p.$('[role^=menuitem]')) return '選單沒關（量不到）';
          const label = await trig.getAttribute('aria-label');
          const focused = await p.evaluate(() => document.activeElement?.classList.contains('is-menu-trigger'));
          if (!focused) return `焦點沒有回到觸發鈕（量不到，${label}）`;
          const n = await tooltipCount(p);
          return n === 0 ? '' : `滑鼠不在上面，提示框自己跳出來（${(await tooltip(p))?.text}）`;
        });
        await p.context().close();
      }
      // ── 選單貼右邊：換到左側 ──
      {
        const p = await open(browser, 'menu-item--disabled-reason-at-right-edge', TRIG);
        await cell(`${bname}・選單貼右邊・提示框換到左側、不超出視窗`, async () => {
          await p.click(TRIG);
          await p.waitForSelector(ITEM('first'));
          await p.hover(ITEM('first'));
          await p.waitForTimeout(SHOW_WAIT);
          const t = await tooltip(p);
          if (!t?.shown) return '沒有出現提示框';
          const r = await rectOf(p, ITEM('first'));
          if (shots) await p.screenshot({ path: path.join(shots, `${bname}-menu-left-at-edge.png`), clip: { x: 500, y: 0, width: 600, height: 220 } });
          if (t.right > r.left) return `提示框右邊 ${Math.round(t.right)} 蓋到選項（左邊 ${Math.round(r.left)}）`;
          return t.left >= 0 ? '' : '超出視窗左邊';
        });
        await p.context().close();
      }
      // ── 窄畫面：兩側都放不下時放在選項下方，不蓋住選項（2026-12-16 使用者選 A）──
      for (const w of NARROW_WIDTHS) {
        const p = await open(browser, 'menu-item--disabled-reason', TRIG, { viewport: { width: w, height: 700 } });
        await p.click(TRIG);
        await p.waitForSelector(ITEM('first'));
        for (const k of NARROW_ITEMS) {
          await cell(`${bname}・窄畫面 ${w}px・${k === 'long' ? '會換行的長原因' : '短原因'}：不蓋住選項、離視窗邊留 4px`, async () => {
            await p.mouse.move(w - 2, 690);
            await p.waitForTimeout(200);
            await p.hover(ITEM(k), { force: true });
            await p.waitForTimeout(SHOW_WAIT);
            const t = await tooltip(p);
            if (!t?.shown) return '沒有出現提示框';
            const r = await rectOf(p, ITEM(k));
            if (shots) await p.screenshot({ path: path.join(shots, `${bname}-narrow-${w}-${k}.png`), clip: { x: 0, y: 0, width: w, height: 320 } });
            if (overlaps(t, r)) return `提示框（${Math.round(t.left)},${Math.round(t.top)}–${Math.round(t.right)},${Math.round(t.bottom)}）蓋到選項（${Math.round(r.left)},${Math.round(r.top)}–${Math.round(r.right)},${Math.round(r.bottom)}）`;
            // 定位服務離視窗邊至少留 4px；長原因的寬度上限要跟著視窗縮，右邊才留得出這 4px
            return t.left >= 4 - 0.5 && t.right <= w - 4 + 0.5 ? '' : `離視窗邊不到 4px（${Math.round(t.left)}–${Math.round(t.right)}，視窗寬 ${w}）`;
          });
        }
        await p.context().close();
      }
      // ── 選單：各種選項 ──
      {
        const p = await open(browser, 'menu-item--disabled-reason-appearances', '[data-dr-kind="plain"] button');
        for (const k of ['plain', 'icon', 'danger', 'radio-on', 'radio-off', 'label']) {
          await cell(`${bname}・選項外觀・${k}：灰 50、滑過顯示原因`, async () => {
            const sel = `[data-dr-kind="${k}"] button`;
            await p.mouse.move(1000, 650);
            await p.waitForTimeout(150);
            await p.hover(sel);
            await p.waitForTimeout(SHOW_WAIT);
            const t = await tooltip(p);
            if (!t?.shown) return '沒有出現提示框';
            const color = await p.evaluate((s) => getComputedStyle(document.querySelector(s)).color, sel);
            return own(color) === '#aaaaaa' ? '' : `字色 ${own(color)}`;
          });
        }
        if (shots) {
          await p.mouse.move(1000, 650);
          await p.screenshot({ path: path.join(shots, `${bname}-menu-appearances.png`), clip: { x: 0, y: 0, width: 400, height: 380 } });
        }
        await p.context().close();
      }
    } finally {
      await browser.close();
    }
  }

  // ── 觸控（iPad，WebKit）：2026-12-16 使用者選 A，點一下顯示、點別處或 4 秒後關 ──
  {
    const browser = await webkit.launch();
    try {
      const touch = { ...devices['iPad Pro 11'] };
      delete touch.defaultBrowserType;
      const p = await open(browser, 'button--disabled-reason', T, touch);
      await cell('iPad・按鈕・點一下立刻顯示原因，4 秒後自動關', async () => {
        if (!(await p.evaluate(() => matchMedia('(hover: none) and (pointer: coarse)').matches))) return '模擬的裝置不算觸控（量不到）';
        await p.tap(T, { force: true });
        await p.waitForTimeout(100);
        const t = await tooltip(p);
        if (!t?.shown || t.text !== REASON) return '點了沒有顯示原因';
        if (shots) await p.screenshot({ path: path.join(shots, 'iPad-button-tap.png'), clip: { x: 0, y: 0, width: 700, height: 140 } });
        await p.waitForTimeout(TAP_HIDE_MS + 300);
        return (await tooltip(p))?.shown ? '4 秒後還在' : '';
      });
      await cell('iPad・按鈕・點別處就關', async () => {
        await p.tap(T, { force: true });
        await p.waitForTimeout(100);
        if (!(await tooltip(p))?.shown) return '點了沒有顯示（量不到）';
        await p.tap('[data-dr-after]');
        await p.waitForTimeout(200);
        return (await tooltip(p))?.shown ? '點別處後還在' : '';
      });
      await cell('iPad・接鍵盤：Tab 到停用的按鈕，看得到原因', async () => {
        await p.mouse.move(1, 1);
        await p.focus('[data-dr-before]');
        await p.keyboard.press('Alt+Tab');
        if (!(await activeIs(p, T))) return 'Tab 沒有停在停用的按鈕（量不到）';
        await p.waitForTimeout(SHOW_WAIT);
        const t = await tooltip(p);
        await p.keyboard.press('Escape');
        return t?.shown ? '' : (t ? '提示框有建立但藏起來（display:none）' : '沒有提示框');
      });
      await cell('iPad・接觸控板：滑過停用的按鈕，看得到原因', async () => {
        await p.mouse.move(1, 1);
        await p.waitForTimeout(100);
        await p.hover(T, { force: true });
        await p.waitForTimeout(SHOW_WAIT);
        const t = await tooltip(p);
        await p.mouse.move(1, 1);
        await p.waitForTimeout(200);
        return t?.shown ? '' : (t ? '提示框有建立但藏起來（display:none）' : '沒有提示框');
      });
      await cell('iPad・按鈕本來有焦點時點一下：原因不會一閃就不見', async () => {
        await p.evaluate((s) => document.querySelector(s).focus(), T);
        await p.waitForTimeout(100);
        await p.tap(T, { force: true });
        await p.waitForTimeout(400);
        const t = await tooltip(p);
        await p.tap('[data-dr-after]');
        await p.waitForTimeout(200);
        return t?.shown ? '' : '點了之後提示框不見了';
      });
      // 2026-12-17 第 3 輪（使用者選甲）：手指點過之後按鈕才變成停用＋原因，不自己跳出來，再點一下才顯示
      const tapThenDisable = async (between) => {
        await p.evaluate(() => document.querySelector('[data-dr-toggle]').click());
        await p.waitForTimeout(100);
        if ((await p.locator(T).getAttribute('aria-disabled')) === 'true') return '改不成啟用（量不到）';
        await p.tap(T);
        await p.waitForTimeout(100);
        if (between) await between();
        await p.evaluate(() => document.querySelector('[data-dr-toggle]').click());
        await p.waitForTimeout(SHOW_WAIT);
        if (await tooltip(p)) return '點過之後變停用，原因自己跳出來了';
        await p.tap(T, { force: true });
        await p.waitForTimeout(100);
        const t = await tooltip(p);
        await p.tap('[data-dr-after]');
        await p.waitForTimeout(200);
        return t?.shown ? '' : '再點一下沒有顯示原因';
      };
      await cell('iPad・點過啟用的按鈕、才變成停用＋原因：不自己跳出來，再點一下才顯示', () => tapThenDisable(null));
      await cell('iPad・點過按鈕、按了外接鍵盤的鍵才變停用：一樣不跳出來', () => tapThenDisable(() => p.keyboard.press('Shift')));
      await cell('iPad・點別處、程式把焦點放到按鈕上才變停用：不跳出來', async () => {
        await p.evaluate(() => document.querySelector('[data-dr-toggle]').click());
        await p.waitForTimeout(100);
        await p.touchscreen.tap(400, 1000);
        await p.evaluate((s) => document.querySelector(s).focus(), T);
        await p.evaluate(() => document.querySelector('[data-dr-toggle]').click());
        await p.waitForTimeout(SHOW_WAIT);
        const t = await tooltip(p);
        await p.evaluate(() => document.activeElement.blur());
        return t ? '沒點過這顆，原因自己跳出來了' : '';
      });
      await cell('iPad・「按了 2 秒後變停用」：點了不自己跳出來，再點一下才顯示', async () => {
        const D = '[data-dr-delayed] button.btn';
        await p.tap('[data-dr-delayed-reset]');
        await p.tap(D);
        await p.waitForTimeout(2000 + SHOW_WAIT);
        if ((await p.locator(D).getAttribute('aria-disabled')) !== 'true') return '2 秒後沒有變停用（量不到）';
        if (await tooltip(p)) return '原因自己跳出來了';
        await p.tap(D, { force: true });
        await p.waitForTimeout(100);
        const t = await tooltip(p);
        await p.tap('[data-dr-after]');
        await p.tap('[data-dr-delayed-reset]');
        return t?.shown && t.text === '已經送出，處理完才能再送一次' ? '' : '再點一下沒有顯示原因';
      });
      await cell('iPad・一般提示照舊藏起來（只有點一下打開的停用原因例外）', async () => {
        // 點一下打開後拿掉觸控標記，等於一般的滑過提示：觸控裝置上要藏起來
        await p.tap(T, { force: true });
        await p.waitForTimeout(100);
        if (!(await tooltip(p))?.shown) return '點了沒有顯示（量不到）';
        const display = await p.evaluate(() => {
          const el = document.querySelector('app-tooltip-portal');
          el.classList.remove('tooltip-portal--touch');
          return getComputedStyle(el).display;
        });
        await p.tap('[data-dr-after]');
        return display === 'none' ? '' : `沒有觸控標記的提示框 display 是 ${display}`;
      });
      await p.context().close();
      const m = await open(browser, 'menu-item--disabled-reason', '[data-dr-trigger] button.btn', touch);
      await cell('iPad・選單・點停用選項：顯示原因，選單不關', async () => {
        await m.tap('[data-dr-trigger] button.btn');
        await m.waitForSelector('[data-dr-item="second"] button');
        await m.tap('[data-dr-item="second"] button', { force: true });
        await m.waitForTimeout(150);
        const t = await tooltip(m);
        if (!t?.shown || t.text !== '先完成上一步才能使用') return `沒有顯示原因（${t?.text ?? '無'}）`;
        if (shots) await m.screenshot({ path: path.join(shots, 'iPad-menu-tap.png'), clip: { x: 0, y: 0, width: 700, height: 220 } });
        return (await m.$('[data-dr-item="second"] button')) ? '' : '選單關了';
      });
      await m.context().close();
    } finally {
      await browser.close();
    }
  }
  server.close();
  return { failures, cells };
}

/** iPad 的格數 */
export const IPAD_CELLS = 11;
/** 格數：兩個瀏覽器各量的格數＋Chromium 的強制色彩 2 格＋iPad 的格數 */
export const PER_BROWSER = 6 + 5 + APPEARANCES.length + SIZES.length + 6 + 5 + 5 + 1 + NARROW_WIDTHS.length * NARROW_ITEMS.length + 6 + 6;
export const EXPECTED_CELLS = PER_BROWSER * 2 + 2 + IPAD_CELLS;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : ''; };
  const breakCss = flag('--break');
  const breakJs = flag('--break-js');
  const shots = flag('--shots');
  const dir = args[0] ?? 'storybook-static';
  const { failures, cells } = await checkDisabledReason(dir, { breakCss, breakJs, shots });
  if (cells !== EXPECTED_CELLS) failures.push(`量了 ${cells} 格，應該是 ${EXPECTED_CELLS} 格`);
  if (failures.length) {
    console.error(`停用原因檢查失敗（${failures.length} 項）：`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exitCode = 1;
  } else {
    console.log(`停用原因檢查通過：${cells} 格（Chromium、WebKit 各 ${PER_BROWSER} 格，強制色彩 2 格，iPad ${IPAD_CELLS} 格）`);
  }
}
