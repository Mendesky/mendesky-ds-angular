// 頁籤撐滿平分與分隔線（app-tabs layout="equal"、TabItem.dividerAfter，2026-12-28）：在範例網站上用真的 Chromium、WebKit 量。
//
// 為什麼不只靠 Karma：平分靠 flex: 1 1 0 加上 flex 項目預設「不小於內容寬」，Safari（WebKit）的 flex 版面跟 Chromium 不是同一套，
// 曾經有過最小寬度算錯、項目被壓扁的問題；Karma 只跑 Chromium。強制色彩、觸控裝置、真的鍵盤與滑鼠，Karma 也量不到。
// 這裡在「膠囊撐滿平分＋分隔線」「底線平分＋分隔線」兩個範例逐項量：
//   外框從 1140px 每次縮 1px 到 320px：每一步每顆頁籤的寬度變化不超過 1px（不跳）、托盤不超出外框（不撐破）、內容不凸出頁籤；
//   開始捲動的那一步，每顆頁籤已經是內容寬（跟最窄時一樣寬），不會在還有空間時就捲；
//   夠寬時托盤撐滿外框、平分的頁籤一樣寬，「全部」照內容寬；換字型後重算、還是平分；
//   觸控裝置沒有箭頭、照樣平分；頁籤列在報讀軟體看來只有頁籤（分隔線不念）；
//   真的鍵盤按右方向鍵從「全部」到下一顆、不停在線上；真的滑鼠點線，選中不變；
//   分隔線離兩邊頁籤各 6px，底線外觀上下各縮 8px；強制色彩（只有 Chromium 模擬得到）下線換成系統的文字色；
//   底線外觀也從 1140px 每次縮 1px；元件放進上下排的 flex（含隔一層 display: contents）高度照自己，左右排照說明檔給 flex: 1 1 0 時按鈕不被擠窄。
//
// 自己驗自己：--break '<css>' 在量之前加樣式；--break-js '<js>' 在頁面載入後執行一段程式。
// 本機另外量 Firefox：加 --firefox（CI 只裝 Chromium、WebKit）。
//
// 用法：node scripts/check-tabs-equal.mjs [storybook-static 目錄] [--break '<css>'] [--break-js '<js>'] [--firefox]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit, firefox } from '@playwright/test';
import { serve } from './check-button-colors.mjs';

export const STORY_PILL = 'tabs--pill-equal';
export const STORY_UNDERLINE = 'tabs--underline-equal';
/** 縮放範圍（px） */
export const SWEEP_FROM = 1140;
export const SWEEP_TO = 320;

/** 在頁面裡從 SWEEP_FROM 每次縮 1px 到 SWEEP_TO，每一步量一次 */
const sweep = (page) => page.evaluate(([from, to]) => {
  const frame = document.querySelector('.tabs-equal-frame');
  const tray = document.querySelector('app-tabs .tabs');
  const list = document.querySelector('app-tabs [role="tablist"]');
  const tabs = [...document.querySelectorAll('app-tabs [role="tab"]')];
  frame.style.boxSizing = 'border-box';
  const steps = [];
  for (let w = from; w >= to; w--) {
    frame.style.width = `${w}px`;
    const f = frame.getBoundingClientRect();
    const fs = getComputedStyle(frame);
    const t = tray.getBoundingClientRect();
    steps.push({
      w,
      widths: tabs.map((x) => x.getBoundingClientRect().width),
      // 比外框的內容區右緣，不比外框外緣：外框有右內距，托盤超出內容區、還沒碰到外緣也算撐破
      overflowRight: t.right - (f.right - parseFloat(fs.paddingRight) - parseFloat(fs.borderRightWidth)),
      // 頁籤被壓到比內容窄時，名稱不會在自己的框裡被切，而是凸出頁籤外緣：量頁籤的內容有沒有超出頁籤
      clipped: tabs.filter((x) => x.scrollWidth > x.clientWidth + 0.5).length,
      scrolls: list.scrollWidth > list.clientWidth + 1,
    });
  }
  frame.style.width = '';
  return steps;
}, [SWEEP_FROM, SWEEP_TO]);

/** 夠寬時的寬度：第一顆（contentWidth）與其他平分的（停用的也平分） */
const measureWide = (page, width = 1000) => page.evaluate((w) => {
  const frame = document.querySelector('.tabs-equal-frame');
  frame.style.boxSizing = 'border-box';
  frame.style.width = `${w}px`;
  const tabs = [...document.querySelectorAll('app-tabs [role="tab"]')];
  const widths = tabs.map((x) => x.getBoundingClientRect().width);
  const fs = getComputedStyle(frame);
  const inner = frame.getBoundingClientRect().width - parseFloat(fs.paddingLeft) - parseFloat(fs.paddingRight);
  const tray = document.querySelector('app-tabs .tabs').getBoundingClientRect().width;
  return { first: widths[0], rest: widths.slice(1), tray, inner };
}, width);

/** 分隔線與兩邊頁籤的距離、線的上下與頁籤上下的距離 */
const dividerGeometry = (page) => page.evaluate(() => {
  const d = document.querySelector('app-tabs .tabs__divider');
  const tabs = [...document.querySelectorAll('app-tabs [role="tab"]')];
  if (!d) return null;
  const r = d.getBoundingClientRect();
  const a = tabs[0].getBoundingClientRect();
  const b = tabs[1].getBoundingClientRect();
  const s = getComputedStyle(d);
  return {
    gapBefore: r.left - a.right,
    gapAfter: b.left - r.right,
    width: r.width,
    insetTop: r.top - a.top,
    insetBottom: a.bottom - r.bottom,
    color: s.borderLeftColor,
    style: s.borderLeftStyle,
  };
});

export async function checkTabsEqual(dir, { breakCss = '', breakJs = '', withFirefox = false } = {}) {
  const server = await serve(path.resolve(dir));
  const base = `http://127.0.0.1:${server.address().port}/iframe.html?viewMode=story&id=`;
  const failures = [];
  let cells = 0;

  const open = async (browser, story, ctxOpts = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 500 }, ...ctxOpts });
    const page = await ctx.newPage();
    await page.goto(`${base}${story}`);
    await page.waitForSelector('app-tabs [role="tab"]', { timeout: 15000 });
    await page.evaluate(() => document.fonts.ready);
    await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation-duration: 0s !important; }' });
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
  const near = (a, b, tol) => Math.abs(a - b) <= tol;

  const browsers = [['Chromium', chromium], ['WebKit', webkit]];
  if (withFirefox) browsers.push(['Firefox', firefox]);
  for (const [bname, type] of browsers) {
    const browser = await type.launch();
    try {
      const p = await open(browser, STORY_PILL);
      let steps = [];
      await cell(`${bname}・膠囊：外框每次縮 1px（${SWEEP_FROM}→${SWEEP_TO}），寬度不跳、托盤不撐破、內容不凸出頁籤`, async () => {
        steps = await sweep(p);
        for (let i = 1; i < steps.length; i++) {
          const jump = Math.max(...steps[i].widths.map((w, k) => Math.abs(w - steps[i - 1].widths[k])));
          if (jump > 1) return `外框 ${steps[i - 1].w}→${steps[i].w}px 時有頁籤寬度變了 ${jump.toFixed(2)}px`;
        }
        const out = steps.find((s) => s.overflowRight > 0.5);
        if (out) return `外框 ${out.w}px 時托盤超出外框 ${out.overflowRight.toFixed(2)}px`;
        const cut = steps.find((s) => s.clipped > 0);
        return cut ? `外框 ${cut.w}px 時有 ${cut.clipped} 顆頁籤的內容凸出頁籤` : '';
      });
      await cell(`${bname}・膠囊：開始捲動時每顆已經是內容寬（不會還有空間就捲）`, async () => {
        if (!steps.length) return '沒有縮放的量測結果';
        const first = steps.findIndex((s) => s.scrolls);
        if (first < 0) return `縮到 ${SWEEP_TO}px 都沒有捲動，範例的頁籤太少`;
        if (first === 0) return `${SWEEP_FROM}px 就已經在捲動，範例的頁籤太多`;
        const natural = steps[steps.length - 1].widths;
        const at = steps[first].widths;
        const off = at.findIndex((w, k) => !near(w, natural[k], 1));
        return off < 0 ? '' : `外框 ${steps[first].w}px 開始捲動時，第 ${off + 1} 顆寬 ${at[off].toFixed(2)}px，內容寬 ${natural[off].toFixed(2)}px`;
      });
      await cell(`${bname}・膠囊：夠寬時托盤撐滿外框，平分的頁籤一樣寬，「全部」照內容寬`, async () => {
        const natural = steps.length ? steps[steps.length - 1].widths[0] : NaN;
        const m = await measureWide(p);
        if (!near(m.tray, m.inner, 1)) return `托盤寬 ${m.tray.toFixed(1)}px，外框內容寬 ${m.inner.toFixed(1)}px`;
        const spread = Math.max(...m.rest) - Math.min(...m.rest);
        if (spread >= 0.5) return `平分的頁籤寬度差 ${spread.toFixed(2)}px（${m.rest.map((w) => w.toFixed(1)).join('／')}）`;
        if (!(m.rest[0] > m.first + 20)) return `平分的頁籤（${m.rest[0].toFixed(1)}px）沒有比「全部」寬，好像沒有平分`;
        return near(m.first, natural, 0.5) ? '' : `「全部」寬 ${m.first.toFixed(2)}px，內容寬 ${natural.toFixed(2)}px`;
      });
      await cell(`${bname}・膠囊：換字型後重算，還是平分、不截字`, async () => {
        await p.addStyleTag({ content: 'app-tabs .tabs__tab { font-family: Georgia, serif !important; letter-spacing: 1px !important; }' });
        await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        const m = await measureWide(p);
        const spread = Math.max(...m.rest) - Math.min(...m.rest);
        if (spread >= 0.5) return `換字型後平分的頁籤寬度差 ${spread.toFixed(2)}px`;
        const clipped = await p.evaluate(() => [...document.querySelectorAll('app-tabs [role="tab"]')].filter((t) => t.scrollWidth > t.clientWidth + 0.5).length);
        return clipped ? `${clipped} 顆頁籤的內容凸出頁籤` : '';
      });
      await cell(`${bname}・膠囊：分隔線離兩邊頁籤各 6px、寬 1px、跟頁籤一樣高，顏色 #D3D3D3 實線`, async () => {
        await p.reload();
        await p.waitForSelector('app-tabs [role="tab"]');
        await p.evaluate(() => document.fonts.ready);
        if (breakCss) await p.addStyleTag({ content: breakCss });
        if (breakJs) await p.evaluate(breakJs);
        const g = await dividerGeometry(p);
        if (!g) return '沒有分隔線';
        const problems = [];
        if (!near(g.gapBefore, 6, 0.5)) problems.push(`離前一顆 ${g.gapBefore.toFixed(2)}px`);
        if (!near(g.gapAfter, 6, 0.5)) problems.push(`離後一顆 ${g.gapAfter.toFixed(2)}px`);
        if (!near(g.width, 1, 0.1)) problems.push(`寬 ${g.width.toFixed(2)}px`);
        if (!near(g.insetTop, 0, 0.5) || !near(g.insetBottom, 0, 0.5)) problems.push(`上下離頁籤 ${g.insetTop.toFixed(1)}／${g.insetBottom.toFixed(1)}px`);
        if (g.color !== 'rgb(211, 211, 211)' || g.style !== 'solid') problems.push(`線是 ${g.style} ${g.color}`);
        return problems.join('、');
      });
      await cell(`${bname}・膠囊：頁籤列在報讀軟體看來只有頁籤，分隔線不念`, async () => {
        const snap = await p.locator('app-tabs [role="tablist"]').ariaSnapshot();
        // 第一行是頁籤列本身；縮排最少的那一層是它的直接子節點，每一個都要是頁籤
        const rows = snap.split('\n').slice(1).filter((l) => l.trim());
        const indent = Math.min(...rows.map((l) => l.search(/\S/)));
        const direct = rows.filter((l) => l.search(/\S/) === indent).map((l) => l.trim());
        const extra = direct.filter((l) => !/^- tab\b/.test(l));
        if (extra.length) return `頁籤列裡多了：${extra.join('；')}`;
        const count = await p.locator('app-tabs [role="tab"]').count();
        return direct.length === count ? '' : `報讀樹裡有 ${direct.length} 個頁籤，畫面上有 ${count} 個`;
      });
      await cell(`${bname}・膠囊：真的鍵盤在「全部」按右方向鍵，到下一顆、不停在線上；再按左回「全部」`, async () => {
        const tabs = p.locator('app-tabs [role="tab"]');
        await tabs.nth(0).click();
        await p.keyboard.press('ArrowRight');
        const one = await p.evaluate(() => [...document.querySelectorAll('app-tabs [role="tab"]')].indexOf(document.activeElement));
        await p.keyboard.press('ArrowLeft');
        const back = await p.evaluate(() => [...document.querySelectorAll('app-tabs [role="tab"]')].indexOf(document.activeElement));
        if (one !== 1) return `按右方向鍵後焦點在${one < 0 ? '頁籤以外的地方' : `第 ${one + 1} 顆`}`;
        return back === 0 ? '' : `按左方向鍵後焦點在${back < 0 ? '頁籤以外的地方' : `第 ${back + 1} 顆`}`;
      });
      await cell(`${bname}・膠囊：真的滑鼠點分隔線，選中不變`, async () => {
        const tabs = p.locator('app-tabs [role="tab"]');
        await tabs.nth(1).click();
        const d = await p.locator('app-tabs .tabs__divider').boundingBox();
        if (!d) return '沒有分隔線';
        await p.mouse.click(d.x + d.width / 2, d.y + d.height / 2);
        const sel = await p.evaluate(() => [...document.querySelectorAll('app-tabs [role="tab"]')].findIndex((t) => t.getAttribute('aria-selected') === 'true'));
        return sel === 1 ? '' : `點線之後選中第 ${sel + 1} 顆`;
      });
      await p.context().close();

      // 元件本身跟一般的 block 一樣（#130 第 2 輪）：放進上下排的 flex 外層（中間隔一層 display: contents 也一樣）高度照自己；
      // 左右排照說明檔給元件 flex: 1 1 0 時，同一排的按鈕不被擠窄。WebKit、Firefox 的 flex 版面要實際量
      const c = await open(browser, STORY_PILL);
      await cell(`${bname}・膠囊：放進上下排的 flex 外層（含隔一層 display: contents）高度照自己；左右排給 flex: 1 1 0 時按鈕不被擠窄`, async () => {
        const r = await c.evaluate(async () => {
          const frames = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
          // 範例裡元件外面還包著別的東西（下方的說明區），另外做一個只放元件的外層，把元件搬進去量
          const appTabs = document.querySelector('.tabs-equal-frame app-tabs');
          const frame = document.createElement('div');
          appTabs.before(frame);
          const tray = () => appTabs.querySelector('.tabs').getBoundingClientRect();
          const measureColumn = async (wrapContents) => {
            frame.replaceChildren();
            frame.style.cssText = 'display:flex;flex-direction:column;height:500px;width:800px';
            const holder = wrapContents ? document.createElement('div') : frame;
            if (wrapContents) {
              holder.style.display = 'contents';
              frame.appendChild(holder);
            }
            holder.appendChild(appTabs);
            const content = document.createElement('div');
            content.style.flex = '1';
            frame.appendChild(content);
            await frames();
            return { host: appTabs.getBoundingClientRect().height, tray: tray().height, width: tray().width, gap: content.getBoundingClientRect().top - appTabs.getBoundingClientRect().bottom };
          };
          const column = await measureColumn(false);
          const contents = await measureColumn(true);
          frame.replaceChildren(appTabs);
          frame.style.cssText = 'display:flex;flex-direction:row;width:800px;gap:8px;align-items:center';
          appTabs.style.flex = '1 1 0';
          appTabs.style.minWidth = '0';
          const btn = document.createElement('button');
          btn.textContent = '新增資料';
          frame.appendChild(btn);
          await frames();
          const squeezed = btn.getBoundingClientRect().width;
          const rest = 800 - 8 - squeezed;
          const trayWidth = tray().width;
          btn.style.flex = 'none';
          const natural = btn.getBoundingClientRect().width;
          return { column, contents, squeezed, natural, rest, trayWidth };
        });
        for (const [name, m] of [['上下排', r.column], ['隔一層 display: contents', r.contents]]) {
          if (Math.abs(m.host - m.tray) > 1) return `${name}：元件高 ${m.host.toFixed(1)}px，托盤高 ${m.tray.toFixed(1)}px`;
          if (Math.abs(m.gap) > 0.5) return `${name}：內容區離元件 ${m.gap.toFixed(1)}px`;
          if (Math.abs(m.width - 800) > 1) return `${name}：托盤寬 ${m.width.toFixed(1)}px，外層 800px`;
        }
        if (Math.abs(r.squeezed - r.natural) > 0.5) return `左右排：按鈕被擠到 ${r.squeezed.toFixed(1)}px，內容寬 ${r.natural.toFixed(1)}px`;
        return Math.abs(r.trayWidth - r.rest) <= 1 ? '' : `左右排：托盤寬 ${r.trayWidth.toFixed(1)}px，剩下的寬度 ${r.rest.toFixed(1)}px`;
      });
      await c.context().close();

      const u = await open(browser, STORY_UNDERLINE);
      await cell(`${bname}・底線：外框每次縮 1px（${SWEEP_FROM}→${SWEEP_TO}），寬度不跳、托盤不撐破、內容不凸出頁籤`, async () => {
        const st = await sweep(u);
        for (let i = 1; i < st.length; i++) {
          const jump = Math.max(...st[i].widths.map((w, k) => Math.abs(w - st[i - 1].widths[k])));
          if (jump > 1) return `外框 ${st[i - 1].w}→${st[i].w}px 時有頁籤寬度變了 ${jump.toFixed(2)}px`;
        }
        const out = st.find((x) => x.overflowRight > 0.5);
        if (out) return `外框 ${out.w}px 時托盤超出外框 ${out.overflowRight.toFixed(2)}px`;
        const cut = st.find((x) => x.clipped > 0);
        if (cut) return `外框 ${cut.w}px 時有 ${cut.clipped} 顆頁籤的內容凸出頁籤`;
        return st.some((x) => x.scrolls) ? '' : `縮到 ${SWEEP_TO}px 都沒有捲動，範例的頁籤太少`;
      });
      await u.reload();
      await u.waitForSelector('app-tabs [role="tab"]');
      await u.evaluate(() => document.fonts.ready);
      if (breakCss) await u.addStyleTag({ content: breakCss });
      if (breakJs) await u.evaluate(breakJs);
      await cell(`${bname}・底線：平分的頁籤一樣寬、尾端按鈕貼著右緣，分隔線上下各縮 8px、離兩邊 6px`, async () => {
        const m = await measureWide(u);
        const spread = Math.max(...m.rest) - Math.min(...m.rest);
        if (spread >= 0.5) return `平分的頁籤寬度差 ${spread.toFixed(2)}px`;
        const endGap = await u.evaluate(() => {
          const t = document.querySelector('app-tabs .tabs').getBoundingClientRect();
          const e = document.querySelector('app-tabs .tabs__end').getBoundingClientRect();
          return t.right - e.right;
        });
        if (!near(endGap, 0, 0.5)) return `尾端按鈕離右緣 ${endGap.toFixed(2)}px`;
        const g = await dividerGeometry(u);
        if (!g) return '沒有分隔線';
        if (!near(g.insetTop, 8, 0.5) || !near(g.insetBottom, 8, 0.5)) return `線上下離頁籤 ${g.insetTop.toFixed(1)}／${g.insetBottom.toFixed(1)}px`;
        return near(g.gapBefore, 6, 0.5) && near(g.gapAfter, 6, 0.5) ? '' : `線離兩邊 ${g.gapBefore.toFixed(1)}／${g.gapAfter.toFixed(1)}px`;
      });
      await u.context().close();

      // 觸控裝置：沒有滑鼠時不出箭頭，只留漸淡；平分照常（Firefox 的 Playwright 不支援 isMobile）
      const touchOpts = bname === 'Firefox' ? { hasTouch: true } : { hasTouch: true, isMobile: true };
      const t = await open(browser, STORY_PILL, { ...touchOpts, viewport: { width: 1000, height: 500 } });
      await cell(`${bname}・觸控裝置：沒有箭頭，照樣平分`, async () => {
        const m = await measureWide(t, 900);
        const spread = Math.max(...m.rest) - Math.min(...m.rest);
        if (spread >= 0.5) return `平分的頁籤寬度差 ${spread.toFixed(2)}px`;
        const shown = await t.evaluate(() => [...document.querySelectorAll('app-tabs .tabs__arrow')].filter((a) => getComputedStyle(a).display !== 'none').length);
        return shown ? `有 ${shown} 顆箭頭沒藏起來` : '';
      });
      await t.context().close();

      if (bname === 'Chromium') {
        const f = await open(browser, STORY_PILL, { forcedColors: 'active' });
        await cell(`${bname}・強制色彩：分隔線照樣看得到（邊框換成系統的文字色 CanvasText，跟底色 Canvas 不同）`, async () => {
          const r = await f.evaluate(() => {
            const d = document.querySelector('app-tabs .tabs__divider');
            const s = getComputedStyle(d);
            // 系統色要實際算出來：放一個用 CanvasText、Canvas 的元素量它的顏色
            const probe = document.createElement('span');
            probe.style.cssText = 'color:CanvasText;background-color:Canvas';
            document.body.appendChild(probe);
            const ps = getComputedStyle(probe);
            const sys = { text: ps.color, canvas: ps.backgroundColor };
            probe.remove();
            return { color: s.borderLeftColor, width: s.borderLeftWidth, style: s.borderLeftStyle, sys };
          });
          if (r.width !== '1px' || r.style !== 'solid') return `邊框是 ${r.style} ${r.width}`;
          if (r.sys.text === r.sys.canvas) return `量不出系統色（CanvasText、Canvas 都是 ${r.sys.text}）`;
          return r.color === r.sys.text ? '' : `邊框是 ${r.color}，不是系統的文字色 ${r.sys.text}`;
        });
        await f.context().close();
      }
    } finally {
      await browser.close();
    }
  }
  server.close();
  return { failures, cells, browsers: browsers.length };
}

/** 每個瀏覽器量的格數（Chromium 多一格強制色彩） */
export const PER_BROWSER = 12;
export const CHROMIUM_EXTRA = 1;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const flag = (name) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : ''; };
  const breakCss = flag('--break');
  const breakJs = flag('--break-js');
  const fi = args.indexOf('--firefox');
  const withFirefox = fi >= 0;
  if (withFirefox) args.splice(fi, 1);
  const dir = args[0] ?? 'storybook-static';
  const { failures, cells, browsers } = await checkTabsEqual(dir, { breakCss, breakJs, withFirefox });
  const expected = PER_BROWSER * browsers + CHROMIUM_EXTRA;
  if (cells !== expected) failures.push(`量了 ${cells} 格，應該是 ${expected} 格`);
  if (failures.length) {
    console.error(`頁籤平分檢查失敗（${failures.length} 項）：`);
    for (const f of failures) console.error(`  - ${f}`);
    process.exitCode = 1;
  } else {
    console.log(`頁籤平分檢查通過：${cells} 格（${browsers} 種瀏覽器各 ${PER_BROWSER} 格，Chromium 另加強制色彩 ${CHROMIUM_EXTRA} 格）`);
  }
}
