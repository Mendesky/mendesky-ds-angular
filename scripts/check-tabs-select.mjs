// 頁籤的字可以反白（app-tabs，2026-12-28）：在範例網站上用真的 Chromium、WebKit、真的滑鼠與鍵盤量。
//
// 為什麼不只靠 Karma：Karma 送的是程式做的事件，量不到「真的拖曳時瀏覽器有沒有反白」「拖曳完放開算不算點擊」，
// 也量不到 Safari（WebKit）：原生按鈕裡的字 WebKit 連 user-select: text 都不理，頁籤才改成 span role="tab"。
// 這裡在「膠囊＋前置標籤（灰底）」範例逐項量：
//   選中那顆拖曳 → 有反白、不切換；沒選中那顆拖曳 → 沒有反白、切到那顆；
//   點沒選中那顆 → 切換，焦點在那顆（WebKit 點原生按鈕不給焦點，換成 span 後要給），滑鼠點的不畫焦點框；
//   選中那顆點兩下選一個詞、點三下選一整段（名稱），都不切換；
//   沒選中那顆點兩下、點三下 → 切過去、沒有反白（第一下切過去後，後面幾下落在可以反白的頁籤上）；
//   同一串連點跨到隔壁（第一下第 2 顆、後兩下第 3 顆）→ 切到第 3 顆、沒有反白；
//   頁籤列上的空白（兩顆沒選中之間的空隙、托盤左右兩側的內距、托盤外右邊，另外在撐滿平分範例點分隔線）點兩下 → 頁籤裡沒有反白、不切換
//   （Firefox 會跳去選中那顆選一個詞，托盤左側內距緊貼選中的第 1 顆，三家都會）；
//   沒選中那顆按一下、第二下落在空隙、第三下回來 → 切過去、沒有反白；
//   選中那顆反白時，名稱、前置標籤都是 calmblue/20 淺藍底、字對反白底 ≥ 4.5:1（從截圖像素量：Safari 會把不透明的反白底調淡；
//   Chrome 讓小標籤沿用頁籤的反白顏色，Safari、Firefox 不會，小標籤要另外設，只有實際畫面量得到）；
//   從沒選中那顆按下、拖到頁籤列外放開 → 沒有反白、不切換；
//   從前置標籤的字拖到頁籤右緣，反白的字有前置標籤與名稱、沒有報讀用的逗號（Chromium 另外真的複製、讀剪貼簿）；
//   方向鍵、Home、End 換頁籤後焦點還在頁籤上；空白鍵、Enter 不捲頁面。
//
// 自己驗自己：--break '<css>' 在量之前加樣式；--break-js '<js>' 在頁面載入後執行一段程式。
// 加 --firefox 另外量 Firefox（CI 有加：空隙、分隔線點兩下會選到字只有 Firefox 重現得到，托盤內距三家都會，2026-12-29）。
//
// 用法：node scripts/check-tabs-select.mjs [storybook-static 目錄] [--break '<css>'] [--break-js '<js>'] [--firefox]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit, firefox } from '@playwright/test';
import { serve } from './check-button-colors.mjs';

export const STORY = 'tabs--pill-with-prefix';
/** 有分隔線（TabItem.dividerAfter）的膠囊範例：第 1 顆「全部」後面一條線，選中第 2 顆。底線平分範例（tabs--underline-equal）也有分隔線，這裡量膠囊這個 */
export const STORY_DIVIDER = 'tabs--pill-equal';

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

  const open = async (browser, bname, story = STORY) => {
    const opts = { viewport: { width: 1100, height: 500 } };
    // 只有 Chromium 給讀寫剪貼簿的權限（WebKit、Firefox 的 Playwright 不支援這兩個權限名稱）
    if (bname === 'Chromium') opts.permissions = ['clipboard-read', 'clipboard-write'];
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    await page.goto(`${base}${story}`);
    await page.waitForSelector(story === STORY ? 'app-tabs [role="tab"] app-label' : 'app-tabs .tabs__divider', { timeout: 15000 });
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
  /** 從截圖量一塊區域的底色（最多的顏色）與字色（佔 0.5% 以上、跟底色對比最高的顏色） */
  const measure = async (page, box) => {
    const buf = await page.screenshot({ clip: box });
    return page.evaluate(async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      [c.width, c.height] = [img.width, img.height];
      const x = c.getContext('2d');
      x.drawImage(img, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      const count = new Map();
      for (let i = 0; i < d.length; i += 4) {
        const k = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
        count.set(k, (count.get(k) ?? 0) + 1);
      }
      const sorted = [...count.entries()].sort((a, b) => b[1] - a[1]);
      const lum = (k) => {
        const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
        return 0.2126 * f((k >> 16) & 255) + 0.7152 * f((k >> 8) & 255) + 0.0722 * f(k & 255);
      };
      const ratio = (a, b) => { const [h, l] = [lum(a), lum(b)].sort((m, n) => n - m); return (h + 0.05) / (l + 0.05); };
      const bg = sorted[0][0];
      let best = 1;
      let fg = bg;
      for (const [k, n] of sorted) {
        if (n < (d.length / 4) * 0.005) break;
        const r = ratio(k, bg);
        if (r > best) { best = r; fg = k; }
      }
      const hex = (k) => `#${k.toString(16).padStart(6, '0')}`;
      return { bg: hex(bg), fg: hex(fg), ratio: Math.round(best * 100) / 100 };
    }, buf.toString('base64'));
  };
  /**
   * 元件裡有沒有反白到字。不算的兩種：選到頁面上別處的字（Chromium、WebKit 在空白處點兩下有時會這樣，那是瀏覽器的事）；
   * 只選到換行（Chromium、WebKit 在 app-tabs 本身、頁籤列外點兩下，範圍從選中那顆的字尾到下一個區塊，內容只有一個換行，
   * 加不加 .tabs__list 那條規則都一樣，畫面上沒有反白底：12-29 截圖比對，Chromium 0 個像素不同）
   */
  const selInTabs = (page) => page.evaluate(() => {
    const s = getSelection();
    const host = document.querySelector('app-tabs');
    if (!s || s.isCollapsed || !s.rangeCount) return '';
    return s.getRangeAt(0).intersectsNode(host) ? s.toString().replace(/\s+/g, ' ').trim() : '';
  });
  /** 頁籤列上的空白：第 2、3 顆（都沒選中）中間的空隙、第 1 顆左邊與最後一顆右邊的托盤內距、托盤外右邊（app-tabs 裡、頁籤列外） */
  const blanks = (page) => page.evaluate(() => {
    const ts = [...document.querySelectorAll('app-tabs [role="tab"]')].map((t) => t.getBoundingClientRect());
    const list = document.querySelector('app-tabs .tabs__list').getBoundingClientRect();
    const host = document.querySelector('app-tabs').getBoundingClientRect();
    const y = ts[0].y + ts[0].height / 2;
    const last = ts[ts.length - 1];
    return {
      gap: { xy: [(ts[1].right + ts[2].left) / 2, y], w: ts[2].left - ts[1].right },
      pad: { xy: [(list.left + ts[0].left) / 2, y], w: ts[0].left - list.left },
      padR: { xy: [(last.right + list.right) / 2, y], w: list.right - last.right },
      after: { xy: [(list.right + host.right) / 2, y], w: host.right - list.right },
    };
  });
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
      // 12-28 第二輪審查：第一下按第 2 顆（切過去），同一串後兩下按第 3 顆。第二下切到第 3 顆，第三下落在已經選中的第 3 顆上
      await cell(`${bname}・同一串連點跨到隔壁（第 2 顆一下、第 3 顆兩下）：切到第 3 顆，沒有反白`, async () => {
        await fromFirst(p);
        const at = async (i, clickCount) => {
          const b = await nameBox(p, i);
          await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
          await p.mouse.down({ clickCount });
          await p.mouse.up({ clickCount });
        };
        await at(1, 1);
        await at(2, 2);
        await at(2, 3);
        const s = await state(p);
        if (s.selected !== 2) return `選中的是第 ${s.selected + 1} 顆，應該切到第 3 顆`;
        return s.text ? `反白了「${s.text}」` : '';
      });
      // 12-29：頁籤列本身沒設不能反白時，在空白處點兩下，瀏覽器會去找最近的詞。Firefox 跳去選中那顆選一個詞；
      // 膠囊的托盤左側內距緊貼選中的第 1 顆，三家都會選到它的字。拿掉 .tabs__list 的 user-select: none 會紅哪幾處，見 PR #132 故障注入
      await cell(`${bname}・頁籤列上的空白點兩下（空隙、托盤左右兩側內距、托盤外右邊、分隔線）：頁籤裡沒有反白、不切換`, async () => {
        const out = [];
        const g = await blanks(p);
        for (const [name, spot] of [['空隙', g.gap], ['托盤左側內距', g.pad], ['托盤右側內距', g.padR], ['托盤外右邊', g.after]]) {
          if (spot.w < 2) { out.push(`${name}只有 ${spot.w.toFixed(1)}px，點不到`); continue; }
          await fromFirst(p);
          await p.mouse.click(...spot.xy, { clickCount: 2 });
          const s = await state(p);
          const text = await selInTabs(p);
          if (s.selected !== 0) out.push(`${name}點兩下切到第 ${s.selected + 1} 顆`);
          else if (text) out.push(`${name}點兩下反白了「${text}」`);
        }
        // 分隔線（#130）也在頁籤列裡：撐滿平分範例，「全部」後面那條線，選中的是第 2 顆「北區」
        // 範例打不開時，前面幾處量到的結果照樣回報（open 放在 try 裡）
        let d;
        try {
          d = await open(browser, bname, STORY_DIVIDER);
          const box = await d.locator('app-tabs .tabs__divider').boundingBox();
          if (!box) out.push('分隔線找不到');
          else {
            await d.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { clickCount: 2 });
            const s = await state(d);
            const text = await selInTabs(d);
            if (s.selected !== 1) out.push(`分隔線點兩下切到第 ${s.selected + 1} 顆`);
            else if (text) out.push(`分隔線點兩下反白了「${text}」`);
          }
        } catch (e) {
          out.push(`分隔線範例打不開：${e.message.split('\n')[0]}`);
        } finally {
          if (d) await d.context().close();
        }
        return out.join('；');
      });
      // 12-29：從沒選中那顆開始連點，第二下落在空隙（不是頁籤，連點防護不管），Firefox 在這一下選到剛切過去那顆的字，第三下擋不回來
      await cell(`${bname}・沒選中那顆按一下、第二下落在空隙、第三下回來：切過去，沒有反白`, async () => {
        await fromFirst(p);
        const g = await blanks(p);
        const b = await nameBox(p, 1);
        const at = async (xy, clickCount) => { await p.mouse.move(...xy); await p.mouse.down({ clickCount }); await p.mouse.up({ clickCount }); };
        const name = [b.x + b.width / 2, b.y + b.height / 2];
        await at(name, 1);
        await at(g.gap.xy, 2); // 第 2、3 顆之間的空隙，緊貼剛按的第 2 顆
        await at(name, 3);
        const s = await state(p);
        if (s.selected !== 1) return `選中的是第 ${s.selected + 1} 顆，應該切到第 2 顆`;
        const text = await selInTabs(p);
        return text ? `反白了「${text}」` : '';
      });
      // 使用者 12-28 選 B：選中的膠囊頁籤反白用淺藍底、標題色字
      await cell(`${bname}・選中那顆反白：名稱、前置標籤都是淺藍底，字對反白底 ≥ 4.5:1`, async () => {
        await fromFirst(p);
        const tab = p.locator('app-tabs [role="tab"]').nth(0);
        await p.evaluate(() => {
          const t = document.querySelectorAll('app-tabs [role="tab"]')[0];
          const r = document.createRange();
          r.selectNodeContents(t);
          getSelection().removeAllRanges();
          getSelection().addRange(r);
        });
        await p.mouse.move(5, 450);
        const out = [];
        for (const [what, loc] of [['名稱', tab.locator('.tabs__label')], ['前置標籤', tab.locator('app-label .label__text').first()]]) {
          const box = await loc.boundingBox();
          if (!box) { out.push(`${what}：找不到`); continue; }
          const m = await measure(p, box);
          // 底色要是 calmblue/20 疊 99% 在下面的底上（約 #c6eafd）：只看對比的話，瀏覽器預設的反白疊在白標籤上也可能過
          const [r, g, b] = [1, 3, 5].map((i) => parseInt(m.bg.slice(i, i + 2), 16));
          const near = Math.max(Math.abs(r - 198), Math.abs(g - 234), Math.abs(b - 253)) <= 6;
          if (!near || m.ratio < 4.5) out.push(`${what}：反白底 ${m.bg}（應該約 #c6eafd）、字 ${m.fg}，${m.ratio}:1`);
        }
        await reset(p);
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
export const PER_BROWSER = 13;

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
