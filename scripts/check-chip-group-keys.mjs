// 勾選標籤群組（app-check-chip-group，2026-12-22）：在範例網站上用真的 Chromium、WebKit、真的鍵盤量。
//
// 為什麼不只靠 Karma：Karma 裡的按鍵是程式送的事件，量不到「Tab 真的只停一次」「Shift+Tab 回到哪裡」，
// 量不到焦點框有沒有畫出來，也量不到 WebKit 的 Tab。
// Mac 上的 WebKit（Safari）預設的 Tab 只停在輸入框與設了 tabindex 的元素，沒設 tabindex 的按鈕跳過；按 Option+Tab 才每個都停。
// 群組的停點標籤設了 tabindex，所以一般 Tab 也停在它；新增鈕沒設，一般 Tab 跳過。
// 跳過按鈕是 macOS 的鍵盤設定，Linux 的 WebKit（CI）一般 Tab 每個按鈕都停，跟 Chromium 一樣（2026-12-23 CI 實測）。
// 多數格子在 WebKit 用 Option+Tab 量（每個按鈕都停，跟 Chromium 的 Tab 一樣），一般 Tab 另有一格量。這裡逐項量：
//   整組只停一次 Tab、Shift+Tab 回到同一個標籤；方向鍵、Home、End 在組內移動、繞回；
//   用滑鼠點過標籤後按方向鍵，移過去的標籤有焦點框；
//   移到別的標籤後 Tab 出去再回來，停在剛才那個；Space 勾選；新增自訂項後新標籤用方向鍵到得了；
//   一般 Tab：停點標籤 tabindex 0、其他 -1、新增鈕沒有 tabindex；一般 Tab 停在停點標籤，
//     下一下 Mac 的 WebKit 跳過新增鈕，Chromium 與 Linux 的 WebKit 到新增鈕；
//   方向鍵跳過停用的標籤；全部停用時 Tab 直接跳過這組；群組報讀名稱（欄位標題或 ariaLabel）；
//   手機寬 390px 標籤換行、不超出畫面；接新增自訂項時，新增鈕與打開的輸入框也不超出畫面。
//
// 「前一個」「後一個」按鈕由腳本插進頁面（範例本身不放多餘的按鈕）。
// 自己驗自己：--break '<css>' 在量之前加樣式；--break-js '<js>' 在頁面載入後執行一段程式。
//
// 用法：node scripts/check-chip-group-keys.mjs [storybook-static 目錄] [--break '<css>'] [--break-js '<js>']
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from '@playwright/test';
import { serve } from './check-button-colors.mjs';

/** 手機寬 */
export const NARROW_WIDTH = 390;

/** 焦點在哪：前一個／後一個／某個標籤的字／新增鈕／其他 */
const focusAt = (page) => page.evaluate(() => {
  const a = document.activeElement;
  if (!a) return 'none';
  if (a.hasAttribute('data-ccg-before')) return 'before';
  if (a.hasAttribute('data-ccg-after')) return 'after';
  const chip = a.closest('app-check-chip');
  if (chip) return `chip:${chip.querySelector('.chip__text')?.textContent?.trim()}`;
  if (a.closest('app-inline-add')) return 'add';
  return a.tagName.toLowerCase();
});

export async function checkChipGroupKeys(dir, { breakCss = '', breakJs = '' } = {}) {
  const server = await serve(path.resolve(dir));
  const base = `http://127.0.0.1:${server.address().port}/iframe.html?viewMode=story&id=`;
  const failures = [];
  let cells = 0;

  const open = async (browser, id, opts = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 600 }, ...opts });
    const page = await ctx.newPage();
    await page.goto(`${base}${id}`);
    await page.waitForSelector('app-check-chip-group app-check-chip button.chip', { timeout: 15000 });
    await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation-duration: 0s !important; }' });
    if (breakCss) await page.addStyleTag({ content: breakCss });
    if (breakJs) await page.evaluate(breakJs);
    // 群組前後各插一個按鈕，量 Tab 從哪裡來、往哪裡去
    await page.evaluate(() => {
      const root = document.querySelector('#storybook-root') ?? document.body;
      const make = (attr, text) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute(attr, '');
        b.textContent = text;
        return b;
      };
      root.prepend(make('data-ccg-before', '前一個'));
      root.append(make('data-ccg-after', '後一個'));
    });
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

  for (const [bname, type] of [['Chromium', chromium], ['WebKit', webkit]]) {
    const browser = await type.launch();
    // Mac 上的 WebKit 預設的 Tab 跳過沒設 tabindex 的按鈕（「前一個」「後一個」、新增鈕），按 Option+Tab 才每個都停。
    // Linux 的 WebKit（CI）一般 Tab 就每個都停，用 Alt+Tab 量的格子在 CI 照樣通過，兩個作業系統用同一個鍵
    const TAB = type === webkit ? 'Alt+Tab' : 'Tab';
    const SHIFT_TAB = `Shift+${TAB}`;
    try {
      {
        const p = await open(browser, 'check-chip-group--default');
        await cell(`${bname}・預設・整組只停一次 Tab，Shift+Tab 回到同一個標籤`, async () => {
          await p.focus('[data-ccg-before]');
          await p.keyboard.press(TAB);
          if ((await focusAt(p)) !== 'chip:閱讀') return `從「前一個」按 Tab 到了 ${await focusAt(p)}，應該是第一個標籤`;
          await p.keyboard.press(TAB);
          if ((await focusAt(p)) !== 'after') return `再按 Tab 到了 ${await focusAt(p)}，應該離開這組`;
          await p.keyboard.press(SHIFT_TAB);
          return (await focusAt(p)) === 'chip:閱讀' ? '' : `Shift+Tab 回到 ${await focusAt(p)}`;
        });
        await cell(`${bname}・預設・方向鍵、Home、End 在組內移動，頭尾繞回`, async () => {
          await p.focus('[data-ccg-before]');
          await p.keyboard.press(TAB);
          const seq = [];
          for (const k of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowLeft', 'Home', 'End', 'ArrowRight']) {
            await p.keyboard.press(k);
            seq.push(await focusAt(p));
          }
          const want = ['chip:跑步', 'chip:烹飪', 'chip:跑步', 'chip:閱讀', 'chip:園藝', 'chip:閱讀', 'chip:園藝', 'chip:閱讀'];
          return JSON.stringify(seq) === JSON.stringify(want) ? '' : `依序到了 ${seq.join(' → ')}`;
        });
        await cell(`${bname}・預設・用滑鼠點過標籤後按方向鍵，移過去的標籤有焦點框`, async () => {
          await p.click('app-check-chip:nth-of-type(2) button.chip');
          await p.keyboard.press('ArrowRight');
          const r = await p.evaluate(() => {
            const a = document.activeElement;
            return { at: a.closest('app-check-chip')?.querySelector('.chip__text')?.textContent?.trim(), fv: a.matches(':focus-visible'), outline: getComputedStyle(a).outlineStyle };
          });
          if (r.at !== '烹飪') return `按 → 後焦點在 ${r.at}，應該是第三個標籤`;
          return r.fv && r.outline !== 'none' ? '' : `焦點在第三個標籤，但沒有焦點框（:focus-visible ${r.fv}、outline ${r.outline}）`;
        });
        await cell(`${bname}・預設・移到第三個後 Tab 出去，再 Shift+Tab 回來停在第三個`, async () => {
          await p.focus('[data-ccg-before]');
          await p.keyboard.press(TAB);
          await p.keyboard.press('Home');
          await p.keyboard.press('ArrowRight');
          await p.keyboard.press('ArrowRight');
          await p.keyboard.press(TAB);
          if ((await focusAt(p)) !== 'after') return `Tab 到了 ${await focusAt(p)}`;
          await p.keyboard.press(SHIFT_TAB);
          return (await focusAt(p)) === 'chip:烹飪' ? '' : `回到 ${await focusAt(p)}`;
        });
        await cell(`${bname}・預設・Space 勾選目前的標籤`, async () => {
          await p.focus('[data-ccg-before]');
          await p.keyboard.press(TAB);
          const pressed = () => p.evaluate(() => document.activeElement?.getAttribute('aria-pressed'));
          const before = await pressed();
          await p.keyboard.press('Space');
          const after = await pressed();
          return before !== after ? '' : `按 Space 前後 aria-pressed 都是 ${after}`;
        });
        await p.context().close();
      }
      {
        const p = await open(browser, 'check-chip-group--with-inline-add');
        await cell(`${bname}・接新增自訂項・新增鈕有自己的停點，新標籤用方向鍵到得了`, async () => {
          await p.focus('[data-ccg-before]');
          await p.keyboard.press(TAB);
          if ((await focusAt(p)) !== 'chip:朋友推薦') return `第一個停點是 ${await focusAt(p)}`;
          await p.keyboard.press(TAB);
          if ((await focusAt(p)) !== 'add') return `第二個停點是 ${await focusAt(p)}，應該是新增鈕`;
          await p.keyboard.press('Enter');
          await p.waitForSelector('app-inline-add input', { timeout: 3000 });
          await p.keyboard.type('廣播');
          await p.keyboard.press('Enter');
          await p.waitForFunction(() => [...document.querySelectorAll('app-check-chip .chip__text')].some((t) => t.textContent.trim() === '廣播'), null, { timeout: 3000 });
          await p.focus('[data-ccg-before]');
          await p.keyboard.press(TAB);
          await p.keyboard.press('End');
          return (await focusAt(p)) === 'chip:廣播' ? '' : `按 End 到了 ${await focusAt(p)}，應該是新加的標籤`;
        });
        // 一般 Tab 跳不跳過按鈕看作業系統（見檔頭），只有 Mac 的 WebKit 跳過
        const skipsButtons = type === webkit && process.platform === 'darwin';
        await cell(`${bname}・接新增自訂項・停點標籤有 tabindex、新增鈕沒有；一般 Tab 停在停點標籤，下一下${skipsButtons ? '跳過新增鈕' : '到新增鈕'}`, async () => {
          // 先直接量屬性：Linux 的 WebKit 一般 Tab 每個按鈕都停，只按 Tab 抓不到「停點標籤沒有 tabindex」
          const attrs = await p.evaluate(() => ({
            chips: [...document.querySelectorAll('app-check-chip button')].map((b) => b.getAttribute('tabindex')),
            add: document.querySelector('app-inline-add button')?.getAttribute('tabindex') ?? null,
          }));
          const zeros = attrs.chips.filter((t) => t === '0').length;
          if (zeros !== 1 || attrs.chips.some((t) => t !== '0' && t !== '-1')) {
            return `標籤的 tabindex 是 ${attrs.chips.map(String).join('、')}，應該只有停點一個 0、其他 -1`;
          }
          if (attrs.add !== null) return `新增鈕的 tabindex 是 ${attrs.add}，應該沒有（一般 Tab 才照瀏覽器的設定處理）`;
          await p.focus('[data-ccg-before]');
          await p.keyboard.press('Tab');
          const first = await focusAt(p);
          if (!first.startsWith('chip:')) return `從「前一個」按一般 Tab 到了 ${first}，應該是停點標籤`;
          await p.keyboard.press('Tab');
          const second = await focusAt(p);
          if (skipsButtons) return second === 'add' || second.startsWith('chip:') ? `再按一般 Tab 到了 ${second}，Mac 的 WebKit 應該離開這組、跳過新增鈕` : '';
          return second === 'add' ? '' : `再按 Tab 到了 ${second}，應該是新增鈕`;
        });
        await p.context().close();
      }
      {
        const p = await open(browser, 'check-chip-group--partly-disabled');
        await cell(`${bname}・部分停用・方向鍵跳過停用的標籤`, async () => {
          await p.focus('[data-ccg-before]');
          await p.keyboard.press(TAB);
          await p.keyboard.press('ArrowRight');
          const a = await focusAt(p);
          await p.keyboard.press('ArrowLeft');
          const b = await focusAt(p);
          return a === 'chip:下午' && b === 'chip:早上' ? '' : `→ 到 ${a}、← 到 ${b}`;
        });
        await p.context().close();
      }
      {
        const p = await open(browser, 'check-chip-group--disabled');
        await cell(`${bname}・全部停用・Tab 直接跳過這組`, async () => {
          await p.focus('[data-ccg-before]');
          await p.keyboard.press(TAB);
          return (await focusAt(p)) === 'after' ? '' : `Tab 到了 ${await focusAt(p)}`;
        });
        await p.context().close();
      }
      {
        const p = await open(browser, 'check-chip-group--default');
        await cell(`${bname}・群組報讀名稱是欄位標題`, async () => {
          const n = await p.getByRole('group', { name: '興趣', exact: true }).count();
          return n === 1 ? '' : `名稱是「興趣」的群組有 ${n} 個`;
        });
        await p.context().close();
      }
      {
        const p = await open(browser, 'check-chip-group--with-aria-label');
        await cell(`${bname}・不在欄位裡・群組報讀名稱是 ariaLabel`, async () => {
          const n = await p.getByRole('group', { name: '篩選郵件', exact: true }).count();
          return n === 1 ? '' : `名稱是「篩選郵件」的群組有 ${n} 個`;
        });
        await p.context().close();
      }
      {
        const p = await open(browser, 'check-chip-group--default', { viewport: { width: NARROW_WIDTH, height: 700 } });
        await cell(`${bname}・${NARROW_WIDTH}px・標籤換行，不超出畫面`, async () => {
          const r = await p.evaluate(() => {
            const g = document.querySelector('app-check-chip-group');
            const tops = new Set([...g.querySelectorAll('app-check-chip')].map((c) => Math.round(c.getBoundingClientRect().top)));
            return { rows: tops.size, right: g.getBoundingClientRect().right, over: document.documentElement.scrollWidth - innerWidth };
          });
          if (r.rows < 2) return `只排了 ${r.rows} 行，沒有換行`;
          if (r.right > NARROW_WIDTH) return `群組右緣在 ${Math.round(r.right)}px，超出畫面`;
          return r.over > 0 ? `畫面多出 ${r.over}px 橫向捲動` : '';
        });
        await p.context().close();
      }
      {
        const p = await open(browser, 'check-chip-group--with-inline-add', { viewport: { width: NARROW_WIDTH, height: 700 } });
        await cell(`${bname}・${NARROW_WIDTH}px・接新增自訂項，新增鈕與打開的輸入框不超出畫面`, async () => {
          const measure = () => p.evaluate(() => {
            const g = document.querySelector('app-check-chip-group');
            // 新增鈕外框、打開後的輸入框本身都要量：外框收住了，裡面的輸入框還是可能凸出去被切掉
            const parts = [g, g.querySelector('app-inline-add'), g.querySelector('app-inline-add input')].filter(Boolean);
            return { right: Math.max(...parts.map((el) => el.getBoundingClientRect().right)), over: document.documentElement.scrollWidth - innerWidth };
          });
          // 輸入框的預設寬度照字型算（Safari 用 Noto Sans TC 時比後備字型寬很多），字型沒載入就量不準
          const loaded = await p.evaluate(async () => {
            const faces = await document.fonts.load('16px "Noto Sans TC"', '輸入');
            await document.fonts.ready;
            return faces.length;
          });
          if (!loaded) return 'Noto Sans TC 沒載入，用後備字型量不準，不比對';
          const closed = await measure();
          if (closed.right > NARROW_WIDTH || closed.over > 0) return `新增鈕右緣 ${Math.round(closed.right)}px、橫向多出 ${closed.over}px`;
          await p.click('app-inline-add button');
          await p.waitForSelector('app-inline-add input', { timeout: 3000 });
          const open = await measure();
          return open.right > NARROW_WIDTH || open.over > 0 ? `打開輸入框後右緣（含輸入框本身）${Math.round(open.right)}px、橫向多出 ${open.over}px` : '';
        });
        await p.context().close();
      }
    } finally {
      await browser.close();
    }
  }
  server.close();
  return { failures, cells };
}

/** 每個瀏覽器量的格數 */
export const PER_BROWSER = 13;
export const EXPECTED_CELLS = PER_BROWSER * 2;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : ''; };
  const breakCss = flag('--break');
  const breakJs = flag('--break-js');
  const dir = args[0] ?? 'storybook-static';
  const { failures, cells } = await checkChipGroupKeys(dir, { breakCss, breakJs });
  if (cells !== EXPECTED_CELLS) failures.push(`量了 ${cells} 格，應該是 ${EXPECTED_CELLS} 格`);
  if (failures.length) {
    console.error(`勾選標籤群組檢查失敗（${failures.length} 項）：`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exitCode = 1;
  } else {
    console.log(`勾選標籤群組檢查通過：${cells} 格（Chromium、WebKit 各 ${PER_BROWSER} 格）`);
  }
}
