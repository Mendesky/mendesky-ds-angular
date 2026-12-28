// 頁籤的字可以反白（app-tabs，2026-12-28）：在範例網站上用真的 Chromium、WebKit、真的滑鼠與鍵盤量。
//
// 為什麼不只靠 Karma：Karma 送的是程式做的事件，量不到「真的拖曳時瀏覽器有沒有反白」「拖曳完放開算不算點擊」，
// 也量不到 Safari（WebKit）：原生按鈕裡的字 WebKit 連 user-select: text 都不理，頁籤才改成 span role="tab"。
// 這裡在「膠囊＋前置標籤（灰底）」範例逐項量：
//   選中那顆拖曳 → 有反白、不切換；沒選中那顆拖曳 → 沒有反白、切到那顆；
//   點沒選中那顆 → 切換，焦點在那顆（WebKit 點原生按鈕不給焦點，換成 span 後要給），滑鼠點的不畫焦點框；
//   選中那顆點兩下選一個詞、點三下選一整段（名稱），都不切換；
//   沒選中那顆點兩下、點三下 → 切過去、沒有反白（第一下切過去後，後面幾下落在可以反白的頁籤上）；
//   從沒選中那顆按下、拖到頁籤列外放開 → 沒有反白、不切換；
//   從前置標籤的字拖到頁籤右緣，反白的字有前置標籤與名稱、沒有報讀用的逗號（Chromium 另外真的複製、讀剪貼簿）；
//   方向鍵、Home、End 換頁籤後焦點還在頁籤上；空白鍵、Enter 不捲頁面。
//
// 自己驗自己：--break '<css>' 在量之前加樣式；--break-js '<js>' 在頁面載入後執行一段程式。
// 本機另外量 Firefox：加 --firefox（CI 只裝 Chromium、WebKit）。
//
// 用法：node scripts/check-tabs-select.mjs [storybook-static 目錄] [--break '<css>'] [--break-js '<js>'] [--firefox]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit, firefox } from '@playwright/test';
import { serve } from './check-button-colors.mjs';

export const STORY = 'tabs--pill-with-prefix';

/** 第 i 顆頁籤（從 0 算）的狀態：選中哪顆、焦點在哪、反白了什麼 */
const state = (page) => page.evaluate(() => {
  const tabs = [...document.querySelectorAll('app-tabs [role="tab"]')];
  const a = document.activeElement;
  const sel = getSelection();
  const text = sel ? sel.toString() : '';
  const inTab = !!sel && sel.rangeCount > 0 && !sel.isCollapsed && tabs.some((t) => t.contains(sel.anchorNode) || t.contains(sel.focusNode));
  return {
    selected: tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true'),
    focus: tabs.indexOf(a),
    focusVisible: !!a && a.matches(':focus-visible'),
    text,
    inTab,
  };
});

export async function checkTabsSelect(dir, { breakCss = '', breakJs = '', withFirefox = false } = {}) {
  const server = await serve(path.resolve(dir));
  const base = `http://127.0.0.1:${server.address().port}/iframe.html?viewMode=story&id=`;
  const failures = [];
  let cells = 0;

  const open = async (browser, bname) => {
    const opts = { viewport: { width: 1100, height: 500 } };
    // 只有 Chromium 給讀寫剪貼簿的權限（WebKit、Firefox 的 Playwright 不支援這兩個權限名稱）
    if (bname === 'Chromium') opts.permissions = ['clipboard-read', 'clipboard-write'];
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    await page.goto(`${base}${STORY}`);
    await page.waitForSelector('app-tabs [role="tab"] app-label', { timeout: 15000 });
    await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation-duration: 0s !important; }' });
    // 頁面加高，量得到空白鍵有沒有捲頁面
    await page.addStyleTag({ content: '#storybook-root { padding-bottom: 2000px; }' });
    if (breakCss) await page.addStyleTag({ content: breakCss });
    if (breakJs) await page.evaluate(breakJs);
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
  /** 第 i 顆頁籤名稱的位置 */
  const nameBox = (page, i) => page.locator('app-tabs [role="tab"]').nth(i).locator('.tabs__label').boundingBox();
  /** 從名稱左邊拖到右邊 */
  const drag = async (page, i) => {
    const b = await nameBox(page, i);
    const y = b.y + b.height / 2;
    await page.mouse.move(b.x + 2, y);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, y, { steps: 4 });
    await page.mouse.move(b.x + b.width - 2, y, { steps: 4 });
    await page.mouse.up();
  };
  const reset = async (page) => {
    await page.evaluate(() => getSelection()?.removeAllRanges());
    await page.mouse.click(5, 450);
  };
  /** 先點第 1 顆選回來，再清掉反白：每一格從「第 1 顆選中、沒有反白」開始 */
  const fromFirst = async (page) => {
    await reset(page);
    const b = await nameBox(page, 0);
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await reset(page);
  };

  const browsers = [['Chromium', chromium], ['WebKit', webkit]];
  if (withFirefox) browsers.push(['Firefox', firefox]);
  for (const [bname, type] of browsers) {
    const browser = await type.launch();
    try {
      const p = await open(browser, bname);
      await cell(`${bname}・選中那顆拖曳：有反白、不切換`, async () => {
        await reset(p);
        await drag(p, 0);
        const s = await state(p);
        if (s.selected !== 0) return `切到了第 ${s.selected + 1} 顆`;
        return s.inTab && s.text.length > 0 ? '' : `沒有反白（反白的字「${s.text}」）`;
      });
      await cell(`${bname}・沒選中那顆拖曳：沒有反白、切到那顆`, async () => {
        await reset(p);
        await drag(p, 1);
        const s = await state(p);
        if (s.inTab) return `反白了「${s.text}」`;
        return s.selected === 1 ? '' : `選中的是第 ${s.selected + 1} 顆，應該切到第 2 顆`;
      });
      await cell(`${bname}・點沒選中那顆：切換，焦點在那顆，滑鼠點的不畫焦點框`, async () => {
        await reset(p);
        const b = await nameBox(p, 2);
        await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
        const s = await state(p);
        if (s.selected !== 2) return `選中的是第 ${s.selected + 1} 顆`;
        if (s.focus !== 2) return `焦點不在第 3 顆（${s.focus < 0 ? '不在頁籤上' : `在第 ${s.focus + 1} 顆`}）`;
        return s.focusVisible ? '滑鼠點的也畫了焦點框' : '';
      });
      await cell(`${bname}・選中那顆點兩下選一個詞、點三下選一整段（名稱），都不切換`, async () => {
        await reset(p);
        const b0 = await nameBox(p, 0);
        await p.mouse.click(b0.x + b0.width / 2, b0.y + b0.height / 2);
        await reset(p);
        const b = await nameBox(p, 0);
        const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
        await p.mouse.dblclick(x, y);
        const two = await state(p);
        await reset(p);
        await p.mouse.click(x, y, { clickCount: 3 });
        const three = await state(p);
        if (two.selected !== 0 || three.selected !== 0) return `切換了（點兩下後第 ${two.selected + 1} 顆、點三下後第 ${three.selected + 1} 顆）`;
        if (!two.inTab || !two.text) return '點兩下沒有選到字';
        // 點三下選的是一段：前置標籤是 inline-flex，自成一段，所以點在名稱上只選到名稱（三家實測一樣）
        const name = (await p.locator('app-tabs [role="tab"]').nth(0).locator('.tabs__label').textContent()).trim();
        return three.inTab && three.text.includes(name) ? '' : `點三下選到「${three.text}」，應該有整個名稱「${name}」`;
      });
      // 使用者 12-28：沒選中的點了就是切換、不能反白。連點時第一下已經切過去，後面幾下落在「已經選中、可以反白」的頁籤上，
      // 元件要擋掉，不然點兩下會選到一個詞
      await cell(`${bname}・沒選中那顆點兩下、點三下：切過去，沒有反白`, async () => {
        const out = [];
        for (const [n, label, target] of [[2, '點兩下', 1], [3, '點三下', 2]]) {
          await fromFirst(p);
          const b = await nameBox(p, target);
          await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2, { clickCount: n });
          const s = await state(p);
          if (s.selected !== target) out.push(`${label}後選中第 ${s.selected + 1} 顆，應該切到第 ${target + 1} 顆`);
          else if (s.text) out.push(`${label}反白了「${s.text}」`);
        }
        return out.join('；');
      });
      await cell(`${bname}・從沒選中那顆按下、拖到頁籤列外放開：沒有反白、不切換`, async () => {
        await fromFirst(p);
        const b = await nameBox(p, 1);
        const y = b.y + b.height / 2;
        await p.mouse.move(b.x + 2, y);
        await p.mouse.down();
        await p.mouse.move(b.x + 2, y + 120, { steps: 6 });
        await p.mouse.up();
        const s = await state(p);
        // 只看頁籤裡：WebKit 從不能反白的地方按下、拖到頁面上別的字，會選到那些字（頁籤外面，跟元件無關）
        if (s.inTab) return `頁籤裡反白了「${s.text}」`;
        return s.selected === 0 ? '' : `切到了第 ${s.selected + 1} 顆`;
      });
      await cell(`${bname}・從前置標籤拖到頁籤右緣：反白有前置標籤與名稱，沒有報讀用的逗號${bname === 'Chromium' ? '（真的複製、讀剪貼簿）' : ''}`, async () => {
        await fromFirst(p);
        const tab = p.locator('app-tabs [role="tab"]').nth(0);
        const t = await tab.boundingBox();
        const lb = await tab.locator('app-label .label__text').first().boundingBox();
        const y = t.y + t.height / 2;
        // 從前置標籤的字拖到頁籤右緣，整顆選起來。起點要在標籤的字上：WebKit 從標籤左邊的內距開始拖，
        // 起點會落在標籤後面、只選到名稱（2026-12-28 實測；Chromium、Firefox 從內距開始也選得到標籤）
        await p.mouse.move(lb.x + 1, y);
        await p.mouse.down();
        await p.mouse.move(t.x + t.width - 1, y, { steps: 8 });
        await p.mouse.up();
        const s = await state(p);
        if (s.selected !== 0) return `切到了第 ${s.selected + 1} 顆`;
        let copied = s.text;
        if (bname === 'Chromium') {
          await p.keyboard.press('ControlOrMeta+c');
          copied = await p.evaluate(() => navigator.clipboard.readText());
        }
        const name = await tab.locator('.tabs__label').textContent();
        const pre = await tab.locator('app-label').first().textContent();
        if (!copied.includes(name.trim()) || !copied.includes(pre.trim())) return `複製到「${copied}」，少了前置標籤或名稱`;
        return copied.includes('，') ? `複製到「${copied}」，帶了報讀用的逗號` : '';
      });
      await cell(`${bname}・方向鍵、Home、End 換頁籤後，焦點還在頁籤上`, async () => {
        await reset(p);
        const b0 = await nameBox(p, 0);
        await p.mouse.click(b0.x + b0.width / 2, b0.y + b0.height / 2);
        await p.locator('app-tabs [role="tab"]').nth(0).focus();
        const seq = [];
        for (const k of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'Home', 'End', 'ArrowLeft']) {
          await p.keyboard.press(k);
          const s = await state(p);
          seq.push(`${k}→選中${s.selected + 1}/焦點${s.focus + 1}`);
          if (s.focus < 0 || s.focus !== s.selected) return `${seq.join('、')}：焦點不在選中的頁籤上`;
        }
        // 第 4 顆停用：→ 從第 3 顆繞回第 1 顆；End 停在第 3 顆
        const want = [2, 3, 1, 1, 3, 2];
        const got = seq.map((x) => Number(x.match(/選中(\d+)/)[1]));
        return JSON.stringify(got) === JSON.stringify(want) ? '' : `依序選中 ${got.join('、')}，應該是 ${want.join('、')}`;
      });
      await cell(`${bname}・頁籤上按空白鍵、Enter：頁面不捲`, async () => {
        await reset(p);
        await p.evaluate(() => scrollTo(0, 0));
        await p.locator('app-tabs [role="tab"]').nth(0).focus();
        await p.keyboard.press('Space');
        await p.keyboard.press('Enter');
        const y = await p.evaluate(() => scrollY);
        return y === 0 ? '' : `頁面捲了 ${y}px`;
      });
      await p.context().close();
    } finally {
      await browser.close();
    }
  }
  server.close();
  return { failures, cells, browsers: browsers.length };
}

/** 每個瀏覽器量的格數 */
export const PER_BROWSER = 9;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : ''; };
  const breakCss = flag('--break');
  const breakJs = flag('--break-js');
  const fi = args.indexOf('--firefox');
  const withFirefox = fi >= 0;
  if (withFirefox) args.splice(fi, 1);
  const dir = args[0] ?? 'storybook-static';
  const { failures, cells, browsers } = await checkTabsSelect(dir, { breakCss, breakJs, withFirefox });
  if (cells !== PER_BROWSER * browsers) failures.push(`量了 ${cells} 格，應該是 ${PER_BROWSER * browsers} 格`);
  if (failures.length) {
    console.error(`頁籤反白檢查失敗（${failures.length} 項）：`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exitCode = 1;
  } else {
    console.log(`頁籤反白檢查通過：${cells} 格（${browsers} 種瀏覽器各 ${PER_BROWSER} 格）`);
  }
}
