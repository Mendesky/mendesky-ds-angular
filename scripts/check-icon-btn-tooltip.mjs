// 圖示按鈕用鍵盤移到時的提示（2026-12-28）：在範例網站上用真的 Chromium、WebKit、Firefox，真的鍵盤與滑鼠量。
//
// 為什麼不只靠 Karma：Karma 裡的 Tab、點擊是程式送的事件，焦點也是程式放的；量不到「真的按 Tab 停在哪」「真的點了按鈕焦點去哪」，
// 也量不到各瀏覽器點按鈕給不給焦點（Safari 點按鈕不給焦點）。這裡逐項量：
//   Tab（WebKit 用 Option+Tab，Safari 預設 Tab 跳過按鈕）移到按鈕：0.3 秒後顯示提示（在按鈕上方 8px），Shift+Tab 移走就收起；滑鼠經過再移開不收起。
//   滑鼠點按鈕：不因為焦點顯示；滑鼠移開就收起（不黏著）。
//   提示看得到時按 Esc：只收起提示，焦點留在按鈕上，document 收不到；再按一次才收得到。
//   停用：Tab 跳過；滑過照常顯示。載入中：Tab 停得到，顯示提示。
//   打開選單的按鈕：用 Enter 打開、Esc 關掉，焦點回到按鈕並顯示提示；用滑鼠打開、點選項關掉，焦點回到按鈕但不顯示。
//
// 自己驗自己：--break-js '<js>' 在頁面載入後執行一段程式（例：把裡面按鈕的 focusin 攔下來，Tab 的格子要紅）。
//
// 用法：node scripts/check-icon-btn-tooltip.mjs [storybook-static 目錄] [--break-js '<js>'] [--browsers chromium,webkit,firefox]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit, firefox } from '@playwright/test';
import { serve } from './check-button-colors.mjs';

export const STORY = 'icon-btn--keyboard-tooltip';
/** 範例裡的按鈕（data-ib）與提示文字 */
export const TIPS = { plain: '新增（N）', disabled: '刪除', loading: '產生 PDF 中…', menu: '更多選項' };
/** 提示框跟按鈕的距離（定位服務的 gap） */
export const GAP = 8;
/** 提示框 300ms 才出現；量的時候多等一點 */
const SHOW_WAIT = 700;
const BROWSERS = { chromium: ['Chromium', chromium], webkit: ['WebKit', webkit], firefox: ['Firefox', firefox] };

const frames = (page, n = 2) => page.evaluate((k) => new Promise((r) => {
  const step = (i) => (i === 0 ? r() : requestAnimationFrame(() => step(i - 1)));
  step(k);
}), n);

/** 畫面上看得到的提示框：文字與位置 */
const tips = (page) => page.evaluate(() => [...document.querySelectorAll('app-tooltip-portal')]
  .filter((el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0)
  .map((el) => {
    const r = el.getBoundingClientRect();
    return { text: el.textContent.trim(), top: r.top, bottom: r.bottom, left: r.left, right: r.right };
  }));
const btn = (k) => `app-icon-btn[data-ib="${k}"] button.icon-btn`;
const rectOf = (page, sel) => page.evaluate((s) => {
  const r = document.querySelector(s).getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, x: r.left + r.width / 2, y: r.top + r.height / 2 };
}, sel);
const activeIs = (page, sel) => page.evaluate((s) => document.activeElement === document.querySelector(s), sel);
/** 只有一個提示、字對 */
const onlyTip = (t, text) => (t.length === 1 && t[0].text === text ? '' : `提示是 ${JSON.stringify(t.map((x) => x.text))}`);

export async function checkIconBtnTooltip(dir, { breakJs = '', browsers = Object.keys(BROWSERS) } = {}) {
  const server = await serve(path.resolve(dir));
  const base = `http://127.0.0.1:${server.address().port}/iframe.html?viewMode=story&id=`;
  const failures = [];
  let cells = 0;

  const open = async (browser) => {
    const ctx = await browser.newContext({ viewport: { width: 900, height: 500 } });
    const page = await ctx.newPage();
    await page.goto(`${base}${STORY}`);
    await page.waitForSelector(btn('plain'), { timeout: 15000 });
    await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation-duration: 0s !important; }' });
    // document 收到幾次 Esc（看外層收不收得到）
    await page.evaluate(() => {
      window.__esc = 0;
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.__esc++; });
    });
    if (breakJs) await page.evaluate(breakJs);
    await page.evaluate(() => document.fonts.ready);
    // 滑鼠先停在左下角空白處：不在任何按鈕上
    await page.mouse.move(5, 480);
    await frames(page, 3);
    return page;
  };
  const cell = async (label, fn) => {
    cells++;
    try {
      const problem = await fn();
      if (problem) failures.push(`${label}：${problem}`);
    } catch (e) {
      failures.push(`${label}：${String(e.message ?? e).split('\n')[0]}`);
    }
  };
  /** 從「前一個」按 Tab 移到 plain */
  const tabToPlain = async (p, TAB) => {
    await p.focus('[data-ib-before]');
    await p.keyboard.press(TAB);
    await p.waitForTimeout(SHOW_WAIT);
  };

  for (const key of browsers) {
    const [bname, type] = BROWSERS[key];
    // Mac 上的 WebKit（Safari）預設的 Tab 跳過按鈕，按 Option+Tab 才每個都停；量「Safari 使用者實際按的鍵」。
    // Linux 的 WebKit（CI）一般 Tab 就每個都停，Alt+Tab 在 CI 照樣通過（同 check-chip-group-keys）
    const TAB = type === webkit ? 'Alt+Tab' : 'Tab';
    const browser = await type.launch();
    try {
      const p = await open(browser);

      await cell(`${bname}・Tab 移到按鈕：顯示提示，在按鈕上方 ${GAP}px`, async () => {
        await p.focus('[data-ib-before]');
        await p.keyboard.press(TAB);
        if (!(await activeIs(p, btn('plain')))) return '焦點不在按鈕上';
        await p.waitForTimeout(150);
        if ((await tips(p)).length) return '0.15 秒就出現（應該 0.3 秒）';
        await p.waitForTimeout(SHOW_WAIT);
        const t = await tips(p);
        const miss = onlyTip(t, TIPS.plain);
        if (miss) return miss;
        const b = await rectOf(p, btn('plain'));
        const gap = b.top - t[0].bottom;
        return Math.abs(gap - GAP) <= 1.5 ? '' : `跟按鈕的距離是 ${gap.toFixed(1)}px`;
      });

      await cell(`${bname}・Tab 移到時出現的：滑鼠經過再移開不收起`, async () => {
        const b = await rectOf(p, btn('plain'));
        await p.mouse.move(b.x, b.y);
        await p.waitForTimeout(100);
        await p.mouse.move(5, 480);
        await p.waitForTimeout(200);
        return onlyTip(await tips(p), TIPS.plain);
      });

      await cell(`${bname}・Shift+Tab 移走：提示收起`, async () => {
        await p.keyboard.press(`Shift+${TAB}`);
        await p.waitForTimeout(100);
        if (!(await activeIs(p, '[data-ib-before]'))) return '焦點不在前一個';
        const t = await tips(p);
        return t.length === 0 ? '' : `還有提示 ${JSON.stringify(t.map((x) => x.text))}`;
      });

      await cell(`${bname}・提示看得到時按 Esc：只收起提示，焦點留著，document 收不到；再按一次才收得到`, async () => {
        await tabToPlain(p, TAB);
        if ((await tips(p)).length !== 1) return '沒有提示可以關';
        const before = await p.evaluate(() => window.__esc);
        await p.keyboard.press('Escape');
        await p.waitForTimeout(100);
        if ((await tips(p)).length) return '提示沒收起';
        if (!(await activeIs(p, btn('plain')))) return '焦點離開了按鈕';
        if ((await p.evaluate(() => window.__esc)) !== before) return '第一次 Esc 傳到 document';
        await p.keyboard.press('Escape');
        return (await p.evaluate(() => window.__esc)) === before + 1 ? '' : '第二次 Esc 沒傳到 document';
      });

      await cell(`${bname}・滑鼠點按鈕：不因為焦點顯示；移開就收起`, async () => {
        await p.focus('[data-ib-after]');
        await p.mouse.move(5, 480);
        await p.waitForTimeout(200);
        const b = await rectOf(p, btn('plain'));
        // 直接點下去（不先停 0.3 秒），點完馬上移開：滑過的提示還沒出現，焦點的不該出現
        await p.mouse.click(b.x, b.y);
        await p.mouse.move(5, 480);
        await p.waitForTimeout(SHOW_WAIT);
        const t = await tips(p);
        return t.length === 0 ? '' : `出現提示 ${JSON.stringify(t.map((x) => x.text))}`;
      });

      await cell(`${bname}・滑鼠停在上面、點了、再移開：提示收起（不黏著）`, async () => {
        const b = await rectOf(p, btn('plain'));
        await p.mouse.move(b.x, b.y);
        await p.waitForTimeout(SHOW_WAIT);
        if ((await tips(p)).length !== 1) return '滑過沒出現提示';
        await p.mouse.click(b.x, b.y);
        await p.mouse.move(5, 480);
        await p.waitForTimeout(200);
        const t = await tips(p);
        return t.length === 0 ? '' : `移開後還有提示 ${JSON.stringify(t.map((x) => x.text))}`;
      });

      await cell(`${bname}・停用：Tab 跳過；滑過照常顯示`, async () => {
        await p.focus(btn('plain'));
        await p.keyboard.press(TAB);
        if (await activeIs(p, btn('disabled'))) return 'Tab 停在停用的按鈕上';
        if (!(await activeIs(p, btn('loading')))) return 'Tab 沒有跳到載入中的按鈕';
        // 焦點放回前一個：載入中按鈕的提示不要混進來
        await p.focus('[data-ib-before]');
        await p.waitForTimeout(100);
        const b = await rectOf(p, btn('disabled'));
        await p.mouse.move(b.x, b.y);
        await p.waitForTimeout(SHOW_WAIT);
        const t = await tips(p);
        await p.mouse.move(5, 480);
        await p.waitForTimeout(200);
        return onlyTip(t, TIPS.disabled);
      });

      await cell(`${bname}・載入中：Tab 停得到，顯示提示`, async () => {
        await p.focus(btn('plain'));
        await p.keyboard.press(TAB);
        if (!(await activeIs(p, btn('loading')))) return 'Tab 沒停在載入中的按鈕';
        await p.waitForTimeout(SHOW_WAIT);
        return onlyTip(await tips(p), TIPS.loading);
      });

      await cell(`${bname}・選單：Enter 打開、Esc 關掉，焦點回到按鈕，顯示提示`, async () => {
        await p.focus(btn('loading'));
        await p.keyboard.press(TAB);
        if (!(await activeIs(p, btn('menu')))) return 'Tab 沒停在選單按鈕';
        await p.waitForTimeout(SHOW_WAIT);
        await p.keyboard.press('Enter');
        await p.waitForSelector('[data-ib-item]', { timeout: 3000 });
        await p.waitForTimeout(200);
        const inMenu = await tips(p);
        if (inMenu.some((x) => x.text === TIPS.menu)) return '選單開著時按鈕的提示還在';
        await p.keyboard.press('Escape');
        await p.waitForTimeout(200);
        if (await p.$('[data-ib-item]')) return '選單沒關';
        if (!(await activeIs(p, btn('menu')))) return '焦點沒回到按鈕';
        await p.waitForTimeout(SHOW_WAIT);
        return onlyTip(await tips(p), TIPS.menu);
      });

      await cell(`${bname}・選單：滑鼠打開、點選項關掉，焦點回到按鈕也不顯示`, async () => {
        await p.focus('[data-ib-after]');
        await p.waitForTimeout(100);
        const b = await rectOf(p, btn('menu'));
        await p.mouse.click(b.x, b.y);
        await p.waitForSelector('[data-ib-item]', { timeout: 3000 });
        await p.waitForTimeout(200);
        const item = await rectOf(p, '[data-ib-item]');
        await p.mouse.click(item.x, item.y);
        await p.waitForTimeout(200);
        if (await p.$('[data-ib-item]')) return '選單沒關';
        await p.mouse.move(5, 480);
        await p.waitForTimeout(SHOW_WAIT);
        const t = await tips(p);
        return t.length === 0 ? '' : `出現提示 ${JSON.stringify(t.map((x) => x.text))}`;
      });

      await p.context().close();
    } finally {
      await browser.close();
    }
  }
  server.close();
  return { failures, cells };
}

/** 每個瀏覽器量的格數 */
export const PER_BROWSER = 10;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : ''; };
  const breakJs = flag('--break-js');
  const browsers = (flag('--browsers') || Object.keys(BROWSERS).join(',')).split(',');
  const dir = args[0] ?? 'storybook-static';
  const { failures, cells } = await checkIconBtnTooltip(dir, { breakJs, browsers });
  const expected = PER_BROWSER * browsers.length;
  if (cells !== expected) failures.push(`量了 ${cells} 格，應該是 ${expected} 格`);
  if (failures.length) {
    console.error(`圖示按鈕鍵盤提示檢查失敗（${failures.length} 項）：`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exitCode = 1;
  } else {
    console.log(`圖示按鈕鍵盤提示檢查通過：${cells} 格（${browsers.map((b) => BROWSERS[b][0]).join('、')} 各 ${PER_BROWSER} 格）`);
  }
}
