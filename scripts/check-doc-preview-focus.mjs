// 文件預覽的鍵盤焦點（app-doc-preview）：在範例網站上用真的鍵盤、滑鼠量，Chromium＋WebKit＋Firefox。
//
// 為什麼不只靠 Karma：程式送的 Tab 不會真的移動焦點，焦點框、強制色彩也量不到。
// 量的範例是 doc-preview--over-modal：視窗裡有「刪除」「檢視」兩顆按鈕，從「檢視」打開三份圖片。逐項量：
//   鍵盤打開 → 焦點在文件內容、有焦點框，框貼著的兩側都是 --surface/card，對比 ≥ 3:1；
//   Tab、Shift+Tab 各繞兩圈半 → 只停在檢視視窗裡，順序正確、按得到「下載文件」，每一站都有合格的焦點框；
//   在「下載文件」按 Enter → 真的觸發下載；按住 Enter 打開 → 不會觸發下載；
//   Enter 按「下一份」到最後一份、「上一份」回第一份 → 焦點移到文件內容；按住 Enter 翻到底就停；方向鍵照樣換份；
//   底下的視窗還在進場就打開 → 進場播完不搶焦點；Tab 繞圈時底下的頁面不捲；
//   Esc、點背景關閉 → 淡出途中焦點就回到「檢視」，底下的視窗還開著；淡出途中再打開也正常；
//   報讀：對話視窗，名稱是檔名；強制色彩下焦點框看得到。
//
// Mac 的 WebKit 預設 Tab 不停按鈕（系統設定），在 Mac 上按 Alt+Tab 才會停每一站。
//
// 自己驗自己：--break '<css>' 在量之前加樣式；--break-js '<js>' 在每次打開檢視視窗之後執行一段程式。
// 用法：node scripts/check-doc-preview-focus.mjs [storybook-static 目錄] [--break '<css>'] [--break-js '<js>']
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit, firefox } from '@playwright/test';
import { serve } from './check-button-colors.mjs';

const STORY = 'doc-preview--over-modal';
const LIVE = '.doc-preview-overlay:not(.ds-overlay-leaving)';
const VIEWPORT = '文件內容';
const [PREV, NEXT, DOWNLOAD] = ['上一份文件', '下一份文件', '下載文件'];
/** 每個瀏覽器量的格數 */
export const PER_BROWSER = 14;

const luminance = (rgb) => {
  const [r, g, b] = rgb.map((v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const rgb = (css) => (css.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);

/** 焦點在哪：檢視視窗裡的用報讀名稱；外面的加「外面：」 */
const focused = (page) => page.evaluate((live) => {
  const a = document.activeElement;
  if (!a || a === document.body) return '沒有焦點';
  const name = a.getAttribute('aria-label') || a.textContent.trim();
  return document.querySelector(live)?.contains(a) ? name : `外面：${name}`;
}, LIVE);

/** 焦點框的顏色，和墊在框兩側的顏色、寬度 */
const ring = (page) => page.evaluate(() => {
  const a = document.activeElement;
  const s = getComputedStyle(a);
  const pad = getComputedStyle(a.closest('app-icon-btn') ?? a).boxShadow;
  return { visible: a.matches(':focus-visible'), style: s.outlineStyle, width: parseFloat(s.outlineWidth), offset: parseFloat(s.outlineOffset), color: s.outlineColor, pad };
});
const ringProblem = async (page) => {
  const r = await ring(page);
  const at = await focused(page);
  if (!r.visible || r.style === 'none' || r.width < 2) return `「${at}」沒有焦點框`;
  const [, padColor, spread] = r.pad.match(/^(rgba?\([^)]+\)) 0px 0px 0px ([\d.]+)px$/) ?? [];
  if (!padColor || Number(spread) < r.offset + r.width + 1) return `「${at}」的焦點框兩側沒有墊底色（${r.pad}）`;
  const ratio = contrast(rgb(r.color), rgb(padColor));
  return ratio >= 3 ? '' : `「${at}」的焦點框對比 ${ratio.toFixed(2)}，要 3`;
};

export async function checkDocPreviewFocus(dir, { breakCss = '', breakJs = '' } = {}) {
  const server = await serve(path.resolve(dir));
  const url = `http://127.0.0.1:${server.address().port}/iframe.html?viewMode=story&id=${STORY}`;
  const failures = [];
  let cells = 0;

  const run = async (type, bname) => {
    const browser = await type.launch();
    const tab = bname === 'WebKit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab';
    const back = tab.replace('Tab', 'Shift+Tab');
    const cell = async (label, fn, { holdShellTimers = false, ...context } = {}) => {
      cells++;
      const page = await browser.newPage({ viewport: { width: 1100, height: 700 }, ...context });
      try {
        // 視窗外殼用 450ms 的計時器等進場播完。扣住它、由測試自己放行，機器快慢都量得到「還在進場」
        if (holdShellTimers) await page.addInitScript(() => {
          const real = window.setTimeout;
          window.shellTimers = [];
          window.setTimeout = (fn, ms, ...args) => (ms === 450 ? (window.shellTimers.push(fn), 0) : real(fn, ms, ...args));
        });
        await page.goto(url);
        await page.getByRole('button', { name: '檢視' }).waitFor({ timeout: 15000 });
        if (breakCss) await page.addStyleTag({ content: breakCss });
        await page.waitForTimeout(500); // 底下視窗的進場動畫 0.45 秒播完才接管焦點
        const problem = await fn(page);
        if (problem) failures.push(`${bname}・${label}：${problem}`);
      } catch (e) {
        failures.push(`${bname}・${label}：${String(e.message ?? e).split('\n')[0]}`);
      } finally {
        await page.close();
      }
    };
    const opened = async (page) => {
      await page.locator(LIVE).waitFor();
      if (breakJs) await page.evaluate(breakJs);
    };
    const open = async (page) => {
      await page.getByRole('button', { name: '檢視' }).focus();
      await page.keyboard.press('Enter');
      await opened(page);
    };
    /** 按 n 次，回傳每次停在哪；每一站都檢查焦點框 */
    const walk = async (page, key, n) => {
      const stops = [];
      for (let i = 0; i < n; i++) {
        await page.keyboard.press(key);
        stops.push(await focused(page));
        const problem = await ringProblem(page);
        if (problem) return { stops, problem };
      }
      return { stops, problem: '' };
    };
    const same = (got, want) => (JSON.stringify(got) === JSON.stringify(want) ? '' : `停在 ${got.join('、')}，應該是 ${want.join('、')}`);
    const goTo = async (page, name) => {
      for (let i = 0; i < 6; i++) {
        if ((await focused(page)) === name) return;
        await page.keyboard.press(tab);
      }
      throw new Error(`Tab 走不到「${name}」`);
    };
    const shown = (page) => page.locator(`${LIVE} img`).getAttribute('alt');

    try {
      await cell('用鍵盤打開，焦點在文件內容、看得到焦點框', async (page) => {
        await open(page);
        return same([await focused(page)], [VIEWPORT]) || ringProblem(page);
      });
      await cell('Tab 只在檢視視窗裡循環', async (page) => {
        await open(page);
        const { stops, problem } = await walk(page, tab, 7);
        return problem || same(stops, [NEXT, DOWNLOAD, VIEWPORT, NEXT, DOWNLOAD, VIEWPORT, NEXT]);
      });
      await cell('Shift+Tab 只在檢視視窗裡循環', async (page) => {
        await open(page);
        const { stops, problem } = await walk(page, back, 7);
        return problem || same(stops, [DOWNLOAD, NEXT, VIEWPORT, DOWNLOAD, NEXT, VIEWPORT, DOWNLOAD]);
      });
      await cell('在「下載文件」按 Enter 會下載', async (page) => {
        await open(page);
        await goTo(page, DOWNLOAD);
        const [download] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), page.keyboard.press('Enter')]);
        return download ? '' : '沒有下載';
      });
      await cell('按住 Enter 打開，不會觸發下載', async (page) => {
        let downloads = 0;
        page.on('download', () => downloads++);
        await page.getByRole('button', { name: '檢視' }).focus();
        for (let i = 0; i < 6; i++) await page.keyboard.down('Enter');
        await opened(page);
        for (let i = 0; i < 6; i++) await page.keyboard.down('Enter');
        await page.keyboard.up('Enter');
        await page.waitForTimeout(300);
        return downloads ? `下載了 ${downloads} 次` : same([await focused(page)], [VIEWPORT]);
      });
      await cell('按到最後一份、第一份，焦點移到文件內容', async (page) => {
        await open(page);
        await goTo(page, NEXT);
        await page.keyboard.press('Enter');
        const middle = await focused(page);
        await page.keyboard.press('Enter');
        const last = [await focused(page), await shown(page)];
        const lastRing = await ringProblem(page);
        const { stops } = await walk(page, tab, 3);
        await goTo(page, PREV);
        await page.keyboard.press('Enter');
        await page.keyboard.press('Enter');
        const first = [await focused(page), await shown(page)];
        return lastRing || same([middle, ...last, ...stops, ...first], [NEXT, VIEWPORT, '範例圖片-3.svg', PREV, DOWNLOAD, VIEWPORT, VIEWPORT, '範例圖片-1.svg']);
      });
      await cell('按住 Enter 翻到最後一份就停，不會自己往回翻', async (page) => {
        await open(page);
        await goTo(page, NEXT);
        const got = [];
        for (let i = 0; i < 6; i++) {
          await page.keyboard.down('Enter');
          got.push((await shown(page)).match(/\d/)[0]);
        }
        await page.keyboard.up('Enter');
        return same(got, ['2', '3', '3', '3', '3', '3']);
      });
      await cell('底下的視窗還在進場就打開：進場播完不搶焦點，Tab 照樣只在檢視視窗裡', async (page) => {
        await open(page);
        const early = await page.evaluate(() => window.shellTimers.length);
        await page.evaluate(() => window.shellTimers.splice(0).forEach((fn) => fn()));
        await page.waitForTimeout(100);
        const after = await focused(page);
        const { stops, problem } = await walk(page, tab, 4);
        return problem || same([early > 0, after, ...stops], [true, VIEWPORT, NEXT, DOWNLOAD, VIEWPORT, NEXT]);
      }, { holdShellTimers: true });
      await cell('Tab 繞圈時，底下的頁面不會跟著捲', async (page) => {
        await page.addStyleTag({ content: '#storybook-root { padding-bottom: 3000px !important; }' });
        await open(page);
        const { problem } = await walk(page, tab, 7);
        const y = await page.evaluate(() => scrollY);
        return problem || (y ? `頁面捲了 ${y}px` : '');
      });
      await cell('左右方向鍵換份', async (page) => {
        await open(page);
        const got = [];
        for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft']) {
          await page.keyboard.press(key);
          got.push(await shown(page));
        }
        return same([...got, await focused(page)], ['範例圖片-2.svg', '範例圖片-3.svg', '範例圖片-3.svg', '範例圖片-2.svg', VIEWPORT]);
      });
      await cell('Esc 關閉：淡出途中焦點就回去，底下的視窗還開著；馬上再打開也正常', async (page) => {
        await open(page);
        await goTo(page, DOWNLOAD);
        // 淡出只有 0.3 秒：在頁面裡、Esc 處理完的下一刻就記下來，機器忙也不會量到淡出之後
        await page.evaluate(() => addEventListener('keydown', () => setTimeout(() => {
          window.duringLeave = [document.activeElement.textContent.trim(), document.querySelectorAll('.ds-overlay-leaving').length];
        }), { once: true, capture: true }));
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => window.duringLeave);
        const during = await page.evaluate(() => window.duringLeave);
        await page.keyboard.press('Enter'); // 焦點已經在「檢視」上，直接再打開
        await opened(page);
        const again = await focused(page);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(600);
        return same(
          [...during, again, await focused(page), await page.locator('.doc-preview-overlay').count(), await page.locator('.modal-card:not(.modal-card--leaving)').count()],
          ['檢視', 1, VIEWPORT, '外面：檢視', 0, 1],
        );
      });
      await cell('點背景關閉：焦點回到「檢視」', async (page) => {
        await open(page);
        await page.mouse.click(10, 10);
        await page.waitForTimeout(100);
        const got = [await focused(page)];
        await page.waitForTimeout(500);
        return same([...got, await focused(page)], ['外面：檢視', '外面：檢視']);
      });
      await cell('報讀：對話視窗，名稱是檔名', async (page) => {
        await open(page);
        const first = await page.getByRole('dialog', { name: '範例圖片-1.svg', exact: true }).count();
        await page.keyboard.press('ArrowRight');
        const second = await page.getByRole('dialog', { name: '範例圖片-2.svg', exact: true }).count();
        return same([first, second], [1, 1]);
      });
      await cell('強制色彩：每一站都有焦點框', async (page) => {
        await open(page);
        for (let i = 0; i < 3; i++) {
          const r = await ring(page);
          if (!r.visible || r.style === 'none' || r.width < 2) return `「${await focused(page)}」沒有焦點框`;
          await page.keyboard.press(tab);
        }
        return '';
      }, { forcedColors: 'active' });
    } finally {
      await browser.close();
    }
  };

  const browsers = [[chromium, 'Chromium'], [webkit, 'WebKit'], [firefox, 'Firefox']];
  try {
    await Promise.all(browsers.map(([type, name]) => run(type, name)));
  } finally {
    server.close();
  }
  return { failures, cells, browsers: browsers.length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : ''; };
  const breakCss = flag('--break');
  const breakJs = flag('--break-js');
  const { failures, cells, browsers } = await checkDocPreviewFocus(args[0] ?? 'storybook-static', { breakCss, breakJs });
  if (cells !== PER_BROWSER * browsers) failures.push(`量了 ${cells} 格，應該是 ${PER_BROWSER * browsers} 格`);
  if (failures.length) {
    console.error(`文件預覽焦點檢查失敗（${failures.length} 項）：`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exitCode = 1;
  } else {
    console.log(`文件預覽焦點檢查通過：${cells} 格（${browsers} 種瀏覽器各 ${PER_BROWSER} 格）`);
  }
}
