// 下拉長名稱（2026-12-22 UX-11）：被切掉時顯示全名、裁中間、觸控換行。在範例網站上用真的 Chromium、WebKit、真的滑鼠與鍵盤量。
//
// 為什麼不只靠 Karma：Karma 沒載 Noto Sans TC（裁中間量的是真字型）、模擬不了觸控裝置、
// 量不到「字型載入完才重裁」「提示框蓋住上一個選項時點得到」這些要真的瀏覽器才看得到的事。這裡逐項量：
//   選項畫出「…」、滑過被切掉的才顯示全名、方向鍵移到顯示（畫面上只留一個）、提示蓋住的選項點得到、
//   選取框滑過顯示、Esc 第一次只關提示不往外傳、裁中間只有一個「…」不溢出（中文、英文）、框變窄重裁、
//   字型晚到（先擋住網路字型、再放行）重裁的結果跟字型一開始就在時一樣、
//   範例嵌在框裡而且框在畫面外時照樣裁中間（WebKit 會停掉畫面外框的下一幀）、電腦視窗拉窄不換行照樣顯示、
//   觸控裝置選項換行顯示全名不裁、選取框照樣裁中間、1000 個長名稱打開清單的時間。
//
// 自己驗自己：--break '<css>' 在量之前加樣式；--break-js '<js>' 在頁面載入後執行一段程式。--shots <目錄> 存截圖。
//
// 用法：node scripts/check-select-truncate.mjs [storybook-static 目錄] [--break '<css>'] [--break-js '<js>'] [--shots <目錄>]
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium, webkit, devices } from '@playwright/test';
import { serve } from './check-button-colors.mjs';

export const STORY = 'select--long-names';
export const STORY_MANY = 'select--long-names-many';
/** 範例裡的選項（跟 select.stories.ts 的 LONG_NAME_OPTIONS 一樣，.test.mjs 對照） */
export const NAMES = [
  '短名稱',
  '示範國際貿易股份有限公司台北第一分公司',
  '示範國際貿易股份有限公司台中第二分公司',
  '示範國際貿易股份有限公司高雄第三分公司',
  '年度報告_第三版_定稿_2026-12-01.pdf',
  '另一個短的',
];
export const LATIN = 'Sample Trading Company Limited Northern Branch Office';
/** 被切掉的選項（240px 寬的面板放不下）與放得下的 */
export const LONG_IDX = [1, 2, 3, 4];
export const SHORT_IDX = [0, 5];
/** 1000 個長名稱打開清單（含畫出 1000 個選項與裁字）的上限，毫秒；原型量的裁字約 30ms */
export const MANY_LIMIT_MS = 1500;
/** 提示框 300ms 才出現；量的時候多等一點 */
const SHOW_WAIT = 700;

const frames = (page, n = 2) => page.evaluate((k) => new Promise((r) => {
  const step = (i) => (i === 0 ? r() : requestAnimationFrame(() => step(i - 1)));
  step(k);
}), n);
/** 畫面上看得到的提示框 */
const tips = (page) => page.evaluate(() => [...document.querySelectorAll('app-tooltip-portal')]
  .filter((el) => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0)
  .map((el) => { const r = el.getBoundingClientRect(); return { text: el.textContent.trim(), top: r.top, bottom: r.bottom, left: r.left, right: r.right }; }));
const trig = (k) => `app-select[data-st="${k}"] [role="combobox"]`;
/** 選取框或選項的字：看得到的（拿掉報讀專用的）、念得到的（拿掉 aria-hidden）、溢出多少 */
const textInfo = (page, sel) => page.evaluate((s) => {
  const el = document.querySelector(s);
  const strip = (q) => { const c = el.cloneNode(true); c.querySelectorAll(q).forEach((n) => n.remove()); return c.textContent.replace(/\s+/g, ''); };
  const box = el.querySelector('.select-field__text') ?? el;
  return { shown: strip('.select-sr, .panel-sr'), spoken: strip('[aria-hidden="true"]'), over: box.scrollWidth - box.clientWidth };
}, sel);
const panelLabels = (page) => page.evaluate(() => [...document.querySelectorAll('app-select-panel:not(.ds-overlay-leaving) .panel-option__label')].map((el) => {
  const btn = el.closest('button');
  const strip = (root, q) => { const c = root.cloneNode(true); c.querySelectorAll(q).forEach((n) => n.remove()); return c.textContent.replace(/\s+/g, ''); };
  const r = btn.getBoundingClientRect();
  const cs = getComputedStyle(el);
  return {
    shown: strip(el, '.panel-sr'), spoken: strip(btn, '[aria-hidden="true"]').replace(/，.*$/, ''),
    over: el.scrollWidth - el.clientWidth, btnOver: btn.scrollWidth - btn.clientWidth,
    textOverflow: cs.textOverflow, whiteSpace: cs.whiteSpace, height: r.height, top: r.top, bottom: r.bottom, left: r.left, right: r.right,
    x: r.left + r.width / 2, y: r.top + r.height / 2,
  };
}));
/**
 * 用小數量看得到的字超出文字層多少（scrollWidth、clientWidth 是整數，量不到不到 1px 的超出；超出時 CSS 刪節號會再畫一個「…」）。
 * 在頁面裡執行。裁過的字量那個 aria-hidden 的 span，沒裁的量整段字
 */
function fracOverIn(el) {
  const cs = getComputedStyle(el);
  const px = (v) => parseFloat(v) || 0;
  const content = el.getBoundingClientRect().width - px(cs.paddingLeft) - px(cs.paddingRight) - px(cs.borderLeftWidth) - px(cs.borderRightWidth);
  const cut = el.querySelector(':scope > [aria-hidden="true"]:not(.select-status):not(.panel-status)');
  let w;
  if (cut) w = cut.getBoundingClientRect().width;
  else { const r = document.createRange(); r.selectNodeContents(el); w = r.getBoundingClientRect().width; }
  return w - content;
}
const fracInfo = (page, sel) => page.evaluate(({ s, fn }) => {
  const over = new Function(`return (${fn})`)();
  const el = document.querySelector(s);
  const box = el.querySelector('.select-field__text') ?? el;
  const c = box.cloneNode(true); c.querySelectorAll('.select-sr').forEach((n) => n.remove());
  return { shown: c.textContent.replace(/\s+/g, ''), over: over(box) };
}, { s: sel, fn: fracOverIn.toString() });
/** 清單裡每個選項的字與小數超出（在頁面裡執行） */
const fracLabels = new Function(`const over = ${fracOverIn.toString()};
  return [...document.querySelectorAll('app-select-panel:not(.ds-overlay-leaving) .panel-option__label')].map((el) => {
    const c = el.cloneNode(true); c.querySelectorAll('.panel-sr').forEach((n) => n.remove());
    return { shown: c.textContent.replace(/\\s+/g, ''), over: over(el) };
  });`);

/** 「開頭…結尾」：只有一個「…」，開頭與結尾都取自全名 */
const middleProblem = (shown, full) => {
  const parts = shown.split('…');
  if (parts.length !== 2) return `「…」有 ${parts.length - 1} 個（${shown}）`;
  const f = full.replace(/\s+/g, '');
  if (!parts[0] || !f.startsWith(parts[0])) return `開頭不對（${shown}）`;
  if (!parts[1] || !f.endsWith(parts[1])) return `結尾不對（${shown}）`;
  return '';
};

export async function checkSelectTruncate(dir, { breakCss = '', breakJs = '', shots = '' } = {}) {
  const server = await serve(path.resolve(dir));
  const base = `http://127.0.0.1:${server.address().port}/iframe.html?viewMode=story&id=`;
  const failures = [];
  const notes = [];
  let cells = 0;
  if (shots) mkdirSync(shots, { recursive: true });

  const open = async (browser, id, opts = {}, { holdFonts = null } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 }, ...opts });
    const page = await ctx.newPage();
    if (holdFonts) await page.route('https://fonts.gstatic.com/**', (route) => holdFonts.push(route));
    await page.goto(`${base}${id}`);
    await page.waitForSelector('app-select [role="combobox"]', { timeout: 15000 });
    await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation-duration: 0s !important; }' });
    if (breakCss) await page.addStyleTag({ content: breakCss });
    if (breakJs) await page.evaluate(breakJs);
    if (!holdFonts) await page.evaluate(() => document.fonts.ready);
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
  const openByMouse = async (p, k) => {
    await p.click(trig(k));
    await p.waitForSelector('app-select-panel:not(.ds-overlay-leaving) .panel-option__label');
    await frames(p, 3);
  };
  const closePanel = async (p) => {
    await p.mouse.click(1000, 700);
    await frames(p, 2);
    await p.mouse.move(1050, 740);
    await p.waitForTimeout(100);
  };

  for (const [bname, type] of [['Chromium', chromium], ['WebKit', webkit]]) {
    const browser = await type.launch();
    try {
      // ── 選項：刪節號、滑過、方向鍵、蓋住時點得到 ──
      {
        const p = await open(browser, STORY);
        await openByMouse(p, 'end');
        await cell(`${bname}・選項・被切掉的畫出「…」（字在文字層、按鈕本身不溢出）`, async () => {
          const ls = await panelLabels(p);
          if (ls.length !== NAMES.length) return `選項有 ${ls.length} 個`;
          for (const i of LONG_IDX) {
            if (ls[i].textOverflow !== 'ellipsis') return `第 ${i + 1} 項 text-overflow 是 ${ls[i].textOverflow}`;
            if (ls[i].over <= 1) return `第 ${i + 1} 項沒被切掉（面板太寬？）`;
            if (ls[i].btnOver > 1) return `第 ${i + 1} 項按鈕本身溢出 ${ls[i].btnOver}px（「…」畫不出來）`;
          }
          for (const i of SHORT_IDX) if (ls[i].over > 1) return `短名稱第 ${i + 1} 項被切掉`;
          if (shots) await p.screenshot({ path: path.join(shots, `${bname}-end-panel.png`), clip: { x: 0, y: 0, width: 400, height: 420 } });
          return '';
        });
        await cell(`${bname}・選項・滑過被切掉的顯示全名，在選項上方；滑過短的不顯示`, async () => {
          const ls = await panelLabels(p);
          await p.mouse.move(ls[2].x, ls[2].y);
          await p.waitForTimeout(SHOW_WAIT);
          const t = await tips(p);
          if (t.length !== 1 || t[0].text !== NAMES[2]) return `提示是 ${JSON.stringify(t.map((x) => x.text))}`;
          if (t[0].bottom > ls[2].top + 1) return `提示不在選項上方（提示底 ${t[0].bottom}、選項頂 ${ls[2].top}）`;
          if (shots) await p.screenshot({ path: path.join(shots, `${bname}-end-hover.png`), clip: { x: 0, y: 0, width: 600, height: 420 } });
          await p.mouse.move(ls[0].x, ls[0].y);
          await p.waitForTimeout(SHOW_WAIT);
          const t2 = await tips(p);
          return t2.length === 0 ? '' : `滑過短名稱出現提示 ${JSON.stringify(t2.map((x) => x.text))}`;
        });
        await cell(`${bname}・選項・提示蓋住上一個選項時，那裡點得到選項（提示不攔點擊）`, async () => {
          const ls = await panelLabels(p);
          await p.mouse.move(ls[2].x, ls[2].y);
          await p.waitForTimeout(SHOW_WAIT);
          const t = await tips(p);
          if (t.length !== 1) return `提示有 ${t.length} 個`;
          // 提示與上一個選項重疊的地方
          const x = Math.max(t[0].left, ls[1].left) + 4;
          const y = Math.max(t[0].top, ls[1].top) + 2;
          if (y >= Math.min(t[0].bottom, ls[1].bottom)) return '提示沒有蓋到上一個選項（量不到）';
          const hit = await p.evaluate(([px, py]) => {
            const el = document.elementFromPoint(px, py);
            return el?.closest('.panel-option')?.textContent.replace(/\s+/g, '') ?? el?.tagName;
          }, [x, y]);
          return hit === NAMES[1] ? '' : `點到的是 ${hit}`;
        });
        await closePanel(p);
        await cell(`${bname}・選項・方向鍵移到被切掉的顯示全名、短的不顯示，畫面上只有一個`, async () => {
          await p.focus(trig('end'));
          await p.keyboard.press('ArrowDown'); // 打開，停在目前的值（第 2 項）
          await p.waitForSelector('app-select-panel:not(.ds-overlay-leaving) .panel-option__label');
          const seen = [];
          for (let i = 0; i < 5; i++) {
            await p.waitForTimeout(SHOW_WAIT);
            seen.push((await tips(p)).map((x) => x.text));
            await p.keyboard.press('ArrowDown');
          }
          const want = [[NAMES[1]], [NAMES[2]], [NAMES[3]], [NAMES[4]], []];
          return JSON.stringify(seen) === JSON.stringify(want) ? '' : `依序看到 ${JSON.stringify(seen)}`;
        });
        await cell(`${bname}・選項・滑鼠停在一項、再用方向鍵移到別項：只留移到的那個`, async () => {
          await p.keyboard.press('Escape');
          await closePanel(p);
          await openByMouse(p, 'end'); // 停在目前的值（第 2 項），不捲動
          const ls = await panelLabels(p);
          await p.mouse.move(ls[3].x, ls[3].y);
          await p.waitForTimeout(SHOW_WAIT);
          const hovered = (await tips(p)).map((x) => x.text);
          if (JSON.stringify(hovered) !== JSON.stringify([NAMES[3]])) return `滑過時看到 ${JSON.stringify(hovered)}`;
          await p.keyboard.press('ArrowDown'); // 移到第 3 項
          await p.waitForTimeout(SHOW_WAIT);
          const t = (await tips(p)).map((x) => x.text);
          return JSON.stringify(t) === JSON.stringify([NAMES[2]]) ? '' : `看到 ${JSON.stringify(t)}`;
        });
        await p.keyboard.press('Escape');
        await closePanel(p);
        await p.context().close();
      }

      // ── 選取框：滑過、Esc ──
      {
        const p = await open(browser, STORY);
        await cell(`${bname}・選取框・選好的值被切掉，滑過顯示全名`, async () => {
          await p.hover(trig('end'));
          await p.waitForTimeout(SHOW_WAIT);
          const t = (await tips(p)).map((x) => x.text);
          await p.mouse.move(1050, 740);
          await p.waitForTimeout(100);
          return JSON.stringify(t) === JSON.stringify([NAMES[1]]) ? '' : `看到 ${JSON.stringify(t)}`;
        });
        await cell(`${bname}・選取框・鍵盤移到顯示全名；Esc 只關提示、焦點留著、不往外傳；再按一次才往外傳`, async () => {
          await p.evaluate(() => { window.__escSeen = 0; document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.__escSeen++; }); });
          await p.focus('[data-st-before]');
          await p.keyboard.press('Shift'); // 最後一次操作是鍵盤
          await p.focus(trig('end'));
          await p.waitForTimeout(SHOW_WAIT);
          const t = (await tips(p)).map((x) => x.text);
          if (JSON.stringify(t) !== JSON.stringify([NAMES[1]])) return `鍵盤移到時看到 ${JSON.stringify(t)}`;
          await p.keyboard.press('Escape');
          await frames(p, 2);
          const after = await p.evaluate((s) => ({ seen: window.__escSeen, focused: document.activeElement === document.querySelector(s) }), trig('end'));
          if ((await tips(p)).length) return '第一次 Esc 後提示還在';
          if (!after.focused) return '第一次 Esc 後焦點離開選取框';
          if (after.seen !== 0) return '第一次 Esc 往外傳了';
          await p.keyboard.press('Escape');
          const seen2 = await p.evaluate(() => window.__escSeen);
          return seen2 === 1 ? '' : `第二次 Esc 外層收到 ${seen2} 次`;
        });
        await p.context().close();
      }

      // ── 裁中間 ──
      {
        const p = await open(browser, STORY);
        await cell(`${bname}・裁中間・選取框只有一個「…」、開頭結尾都在、不溢出，報讀念全名`, async () => {
          const a = await textInfo(p, trig('middle'));
          const bad = middleProblem(a.shown, NAMES[1]);
          if (bad) return bad;
          if (a.over > 1) return `溢出 ${a.over}px`;
          return a.spoken === NAMES[1] ? '' : `報讀念「${a.spoken}」`;
        });
        await cell(`${bname}・裁中間・英文名稱：只有一個「…」、不溢出（「…」用別的字型補時畫好再量）`, async () => {
          const a = await textInfo(p, trig('latin'));
          const bad = middleProblem(a.shown, LATIN);
          if (bad) return bad;
          return a.over > 1 ? `溢出 ${a.over}px` : '';
        });
        await cell(`${bname}・裁中間・選項：被切掉的只有一個「…」、不溢出；放得下的原樣；滑過顯示全名`, async () => {
          await openByMouse(p, 'middle');
          const ls = await panelLabels(p);
          for (const i of LONG_IDX) {
            const bad = middleProblem(ls[i].shown, NAMES[i]);
            if (bad) return `第 ${i + 1} 項${bad}`;
            if (ls[i].over > 1) return `第 ${i + 1} 項溢出 ${ls[i].over}px`;
            if (ls[i].spoken !== NAMES[i]) return `第 ${i + 1} 項報讀念「${ls[i].spoken}」`;
          }
          for (const i of SHORT_IDX) if (ls[i].shown !== NAMES[i]) return `短名稱第 ${i + 1} 項變成「${ls[i].shown}」`;
          if (shots) await p.screenshot({ path: path.join(shots, `${bname}-middle-panel.png`), clip: { x: 0, y: 0, width: 400, height: 520 } });
          await p.mouse.move(ls[1].x, ls[1].y);
          await p.waitForTimeout(SHOW_WAIT);
          const t = (await tips(p)).map((x) => x.text);
          await closePanel(p);
          return JSON.stringify(t) === JSON.stringify([NAMES[1]]) ? '' : `滑過看到 ${JSON.stringify(t)}`;
        });
        await cell(`${bname}・裁中間・框從 240px 改成 180px：重裁、不溢出、留的字變少`, async () => {
          const before = await textInfo(p, trig('middle'));
          await p.evaluate(() => { document.querySelector('[data-st-box="middle"]').style.width = '180px'; });
          await frames(p, 4);
          const after = await textInfo(p, trig('middle'));
          const bad = middleProblem(after.shown, NAMES[1]);
          if (bad) return bad;
          if (after.over > 1) return `溢出 ${after.over}px`;
          return after.shown.length < before.shown.length ? '' : `沒有重裁（前「${before.shown}」後「${after.shown}」）`;
        });
        await cell(`${bname}・裁中間・英文短名稱放得下：清單裡原樣，不被裁（2026-12-23 第一輪審查 A）`, async () => {
          await openByMouse(p, 'latin');
          const ls = await panelLabels(p);
          await closePanel(p);
          const short = ls.find((l) => l.spoken === 'Short');
          if (!short) return `找不到「Short」（${JSON.stringify(ls.map((l) => l.shown))}）`;
          return short.shown === 'Short' ? '' : `「Short」顯示成「${short.shown}」`;
        });
        await cell(`${bname}・裁中間・框寬帶小數：裁好的字不超出（不會再畫第二個「…」），選取框與清單都是（2026-12-23 第一輪審查 A）`, async () => {
          for (const w of ['200.3px', '213.5px', '227.7px', '239.6px']) {
            await p.evaluate((x) => { document.querySelector('[data-st-box="middle"]').style.width = x; }, w);
            await frames(p, 4);
            await p.waitForTimeout(150);
            const t = await fracInfo(p, trig('middle'));
            if (middleProblem(t.shown, NAMES[1])) return `${w} 選取框：${middleProblem(t.shown, NAMES[1])}`;
            if (t.over > 0.01) return `${w} 選取框超出 ${t.over.toFixed(2)}px（「${t.shown}」）`;
            await openByMouse(p, 'middle');
            const ls = await p.evaluate(fracLabels);
            await closePanel(p);
            for (const i of LONG_IDX) if (ls[i].over > 0.01) return `${w} 第 ${i + 1} 項超出 ${ls[i].over.toFixed(2)}px（「${ls[i].shown}」）`;
          }
          return '';
        });
        await p.context().close();
      }

      // ── 字型晚到：先擋住網路字型，畫好之後再放行 ──
      await cell(`${bname}・裁中間・字型晚到：載入完重裁，結果跟字型一開始就在時一樣`, async () => {
        const ref = await open(browser, STORY);
        const want = { middle: (await textInfo(ref, trig('middle'))).shown, latin: (await textInfo(ref, trig('latin'))).shown };
        await ref.context().close();
        const held = [];
        const p = await open(browser, STORY, {}, { holdFonts: held });
        await p.waitForTimeout(400);
        const early = { middle: (await textInfo(p, trig('middle'))).shown, latin: (await textInfo(p, trig('latin'))).shown };
        if (held.length === 0) { await p.context().close(); return '沒有擋到網路字型（量不到字型晚到）'; }
        // 載入前就跟字型一開始就在時一樣：備用字型量起來一樣寬，這一格量不到「重裁」，算失敗（2026-12-23 第一輪審查 nit）
        if (early.middle === want.middle && early.latin === want.latin) { await p.context().close(); return `載入前就是「${early.latin}」，跟預期一樣，量不到字型晚到後重裁`; }
        for (const r of held) await r.continue();
        await p.unroute('https://fonts.gstatic.com/**');
        await p.evaluate(() => document.fonts.ready);
        await frames(p, 4);
        const late = { middle: await textInfo(p, trig('middle')), latin: await textInfo(p, trig('latin')) };
        await p.context().close();
        notes.push(`${bname} 字型晚到：載入前「${early.latin}」→ 載入後「${late.latin.shown}」`);
        for (const k of ['middle', 'latin']) {
          if (late[k].over > 1) return `${k} 溢出 ${late[k].over}px`;
          if (late[k].shown !== want[k]) return `${k} 是「${late[k].shown}」，字型一開始就在時是「${want[k]}」`;
        }
        return '';
      });

      // ── 範例嵌在框裡、框在畫面外：WebKit 把畫面外框的下一幀壓到約 10 秒一次，重裁靠計時器備援（after-next-frame.ts） ──
      await cell(`${bname}・裁中間・範例嵌在框裡、框在畫面外：1 秒內裁好`, async () => {
        const ctx = await browser.newContext({ viewport: { width: 800, height: 600 } });
        const page = await ctx.newPage();
        // 外面那一頁跟範例同一個網址來源：文件網站嵌範例的樣子，框前面墊 3000px，框整個在畫面外
        const host = `http://127.0.0.1:${server.address().port}/__offscreen-host.html`;
        await page.route(host, (r) => r.fulfill({
          contentType: 'text/html; charset=utf-8',
          body: `<!doctype html><html><body style="margin:0"><div style="height:3000px"></div><iframe id="f" src="${base}${STORY}" width="400" height="500"></iframe></body></html>`,
        }));
        await page.goto(host);
        const frame = await (await page.waitForSelector('#f')).contentFrame();
        await frame.waitForSelector(trig('middle'), { timeout: 15000 });
        if (breakJs) await frame.evaluate(breakJs);
        const start = Date.now();
        let shown = '';
        while (Date.now() - start < 1000) {
          shown = (await textInfo(frame, trig('middle'))).shown;
          if (!middleProblem(shown, NAMES[1])) break;
          await page.waitForTimeout(50);
        }
        const offscreen = await page.evaluate(() => document.getElementById('f').getBoundingClientRect().top >= innerHeight);
        await ctx.close();
        if (!offscreen) return '框不在畫面外（量不到畫面外的情況）';
        const bad = middleProblem(shown, NAMES[1]);
        return bad ? `框在畫面外，1 秒內沒裁好：${bad}` : '';
      });

      // ── 電腦視窗拉窄：不換行，照樣滑過顯示 ──
      {
        const p = await open(browser, STORY, { viewport: { width: 375, height: 760 } });
        await cell(`${bname}・電腦視窗 375px：選項不換行（高 32px），滑過照樣顯示全名`, async () => {
          await openByMouse(p, 'end');
          const ls = await panelLabels(p);
          if (ls.some((l) => Math.round(l.height) !== 32)) return `選項高度 ${ls.map((l) => Math.round(l.height))}`;
          if (ls[1].whiteSpace !== 'nowrap') return `white-space 是 ${ls[1].whiteSpace}`;
          await p.mouse.move(ls[1].x, ls[1].y);
          await p.waitForTimeout(SHOW_WAIT);
          const t = (await tips(p)).map((x) => x.text);
          return JSON.stringify(t) === JSON.stringify([NAMES[1]]) ? '' : `滑過看到 ${JSON.stringify(t)}`;
        });
        await p.context().close();
      }

      // ── 觸控裝置（手機）：選項換行顯示全名，不裁、不顯示提示；選取框照樣裁中間 ──
      {
        const phone = { ...devices['iPhone 13'] };
        delete phone.defaultBrowserType;
        const p = await open(browser, STORY, phone);
        await cell(`${bname}・觸控・選項換行顯示全名（變高、不溢出）`, async () => {
          await p.tap(trig('end'));
          await p.waitForSelector('app-select-panel:not(.ds-overlay-leaving) .panel-option__label');
          await frames(p, 3);
          const ls = await panelLabels(p);
          if (ls[1].whiteSpace !== 'normal') return `white-space 是 ${ls[1].whiteSpace}`;
          if (!(ls[1].height > 32)) return `長選項高 ${ls[1].height}px`;
          for (const i of LONG_IDX) if (ls[i].over > 1 || ls[i].shown !== NAMES[i]) return `第 ${i + 1} 項沒有顯示全名（${ls[i].shown}，溢出 ${ls[i].over}）`;
          if (shots) await p.screenshot({ path: path.join(shots, `${bname}-touch-panel.png`) });
          return '';
        });
        // 關清單：清單換行後變高，會蓋住下面的選取框，點旁邊可能點到選項
        await p.keyboard.press('Escape');
        await frames(p, 3);
        await p.waitForTimeout(200);
        await cell(`${bname}・觸控・裁中間：選項不裁（換行顯示全名），選取框照樣裁中間`, async () => {
          const a = await textInfo(p, trig('middle'));
          const bad = middleProblem(a.shown, NAMES[1]);
          if (bad) return `選取框${bad}`;
          await p.tap(trig('middle'));
          await p.waitForSelector('app-select-panel:not(.ds-overlay-leaving) .panel-option__label');
          await frames(p, 3);
          const ls = await panelLabels(p);
          for (const i of LONG_IDX) if (ls[i].shown !== NAMES[i]) return `第 ${i + 1} 項是「${ls[i].shown}」`;
          return '';
        });
        await p.keyboard.press('Escape');
        await frames(p, 3);
        await p.waitForTimeout(200);
        // 真的叫出提示：滑鼠移到被切掉的選取框上（觸控裝置接觸控板、滑鼠時會有），提示建立了但被樣式藏起來。
        // 沒叫出提示（一個都沒建立）就量不到「藏起來」，這一格算失敗（2026-12-23 第一輪審查 nit）
        await cell(`${bname}・觸控・選取框被切掉、滑鼠移過去：提示建立了但看不到`, async () => {
          const box = await p.locator(trig('end')).boundingBox();
          await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
          await p.waitForTimeout(SHOW_WAIT);
          const created = await p.evaluate(() => document.querySelectorAll('app-tooltip-portal').length);
          const t = await tips(p);
          await p.mouse.move(1, 1);
          if (created === 0) return '沒有叫出提示（量不到藏起來）';
          return t.length === 0 ? '' : `看得到提示 ${JSON.stringify(t.map((x) => x.text))}`;
        });
        await p.context().close();
      }

      // ── 1000 個長名稱 ──
      await cell(`${bname}・1000 個長名稱裁中間：打開清單（畫選項＋裁字）在 ${MANY_LIMIT_MS}ms 內`, async () => {
        const p = await open(browser, STORY_MANY);
        const ms = await p.evaluate(() => new Promise((resolve) => {
          const t0 = performance.now();
          document.querySelector('app-select[data-st="many"] .select-wrap').click();
          const done = () => {
            const ls = document.querySelectorAll('app-select-panel .panel-option__label');
            if (ls.length === 1000 && ls[999].querySelector('[aria-hidden="true"]')) resolve(performance.now() - t0);
            else requestAnimationFrame(done);
          };
          requestAnimationFrame(done);
        }));
        const over = await p.evaluate(() => [...document.querySelectorAll('app-select-panel .panel-option__label')].filter((el) => el.scrollWidth > el.clientWidth + 1).length);
        await p.context().close();
        notes.push(`${bname} 1000 個長名稱打開清單：${Math.round(ms)}ms`);
        if (over) return `${over} 個選項溢出`;
        return ms <= MANY_LIMIT_MS ? '' : `花了 ${Math.round(ms)}ms`;
      });
    } finally {
      await browser.close();
    }
  }
  server.close();
  return { failures, cells, notes };
}

/** 每個瀏覽器量的格數 */
export const PER_BROWSER = 20;
export const EXPECTED_CELLS = PER_BROWSER * 2;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : ''; };
  const breakCss = flag('--break');
  const breakJs = flag('--break-js');
  const shots = flag('--shots');
  const dir = args[0] ?? 'storybook-static';
  const { failures, cells, notes } = await checkSelectTruncate(dir, { breakCss, breakJs, shots });
  if (cells !== EXPECTED_CELLS) failures.push(`量了 ${cells} 格，應該是 ${EXPECTED_CELLS} 格`);
  for (const n of notes) console.log(`  ・${n}`);
  if (failures.length) {
    console.error(`下拉長名稱檢查失敗（${failures.length} 項）：`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exitCode = 1;
  } else {
    console.log(`下拉長名稱檢查通過：${cells} 格（Chromium、WebKit 各 ${PER_BROWSER} 格）`);
  }
}
