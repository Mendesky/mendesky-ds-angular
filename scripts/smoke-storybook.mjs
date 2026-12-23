// 冒煙測試：逐一打開文件網站（Storybook 靜態建置）的每一頁，確認有畫出內容、沒有頁面錯誤。
// 說明頁另外檢查：
//   - 本體文字的 #元件id 都換成了 Angular selector（程式碼區塊裡的 #name 是範本變數，不算）。掃整頁文字，第 2 版欄位的區塊也在內。
//   - 說明頁最外層的 data-ds-id 指出這頁是哪個元件，逐頁對照它的規格檢查第 2 版欄位（部位、狀態、可以／不要這樣做、無障礙）：
//     規格有內容的區塊要有標題、文字照共同規格，沒內容的不能有（不畫空標題）；各區標題的先後順序跟共同規格一樣；
//     每一區畫出的項數跟規格一樣、每一項都有文字；無障礙每個分類畫在對的組、條目數對；
//     「看範例」逐項對規格：規格有範例的那一項才有連結，連到範例網站裡有的範例，網址也連到同一個範例。
//   - 有第 2 版欄位的元件都要找得到說明頁，不然等於沒檢查。
// 「可以／不要這樣做」連到的範例，本體文件網站會嵌在半欄寬的框裡（最窄約 240px）：
// 這些範例再用 240px 寬的視窗打開一次，出現橫向捲軸就算失敗（範例外框寫死寬度，在本體網站會被切掉）。
// 上下方向：本體網站的框照範例回報的高度調整（scripts/story-height.mjs）。每支範例都嵌進框裡量：
//   - 「可以／不要這樣做」的範例各用 240px、413px 寬嵌進 140px 高的框；
//   - 其他範例（元件頁「用法」分頁的主範例、指南文章用 StoryEmbed 嵌的範例都在其中）用 688px 寬嵌進 120px 高的框
//     （指南裡 StoryEmbed 最小的 height；用法分頁 260px 比它高，用最小的才不會讓框高蓋掉少算的高度）。
// 等範例畫完（Storybook 自己的渲染階段到了 completed）後，要在時限內收到高度；框照回報調整（跟本體一樣不低於框原本的高度）後，範例裡不能有上下捲動，
// 再等一輪框的高度不能再變（收斂）。
// 「可以／不要這樣做」的範例另外要求：固定定位的元素在框裡、高度不超過本體框的上限 1000px。
// 其他範例不查這兩項：框高由嵌入的人照浮層打開時的高度設，冒煙測試不知道那個高度；
// 範例網站也有不嵌入的長範例（例如圖示總覽），超過 1000px 時框裡會有捲軸，內容不會被切掉。
//
// 用法：npm run build-storybook && node scripts/smoke-storybook.mjs [storybook-static 目錄]
// 自己起一個只綁 127.0.0.1、port 由系統分配的靜態伺服器，跑完就關。
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { findRefs } from '@mendesky/ds/scripts/component-refs.mjs';
import { exportDocs } from './export-docs.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
};

function serve(dir) {
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    let file = path.join(dir, decodeURIComponent(url.pathname));
    if (!file.startsWith(dir)) {
      res.writeHead(403).end();
      return;
    }
    if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!existsSync(file)) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/** 說明頁裡、程式碼區塊以外的每一段文字 */
function docsTexts() {
  const root = document.querySelector('#storybook-docs');
  if (!root) return [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (node) => (node.parentElement?.closest('pre, code') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const texts = [];
  while (walker.nextNode()) texts.push(walker.currentNode.textContent);
  return texts;
}

/** 規格的第 2 版欄位 → 說明頁上的區塊名稱、每一項的 data-testid、應有的項數（同本體 smoke-guides 的 V2_SECTIONS） */
const V2_SECTIONS = [
  ['部位', 'ds-doc-anatomy-item', (s) => s.anatomy?.length ?? 0],
  ['狀態', 'ds-doc-state-item', (s) => s.states?.length ?? 0],
  ['可以這樣做', 'ds-doc-do-item', (s) => s.dos?.length ?? 0],
  ['不要這樣做', 'ds-doc-dont-item', (s) => s.donts?.length ?? 0],
  ['無障礙', 'ds-doc-a11y-item', (s) => Object.values(s.a11y ?? {}).reduce((n, items) => n + (items?.length ?? 0), 0)],
];
const DODONT = '「可以這樣做、不要這樣做」';

/** 第 2 版欄位每一區的標題：h2 的 data-testid、標題文字（共同規格逐字照抄）、算在這一區的項目。這一區規格是 0 項就不能有標題 */
const V2_HEADINGS = [
  ['ds-doc-anatomy', '部位', ['ds-doc-anatomy-item']],
  ['ds-doc-states', '狀態', ['ds-doc-state-item']],
  ['ds-doc-dodont', '可以這樣做、不要這樣做', ['ds-doc-do-item', 'ds-doc-dont-item']],
  ['ds-doc-a11y', '無障礙', ['ds-doc-a11y-item']],
];

/** 說明頁各區標題（h2 的 data-testid）的先後順序，兩個框架的說明頁一樣；沒畫的區塊略過 */
const SECTION_ORDER = [
  'ds-doc-anatomy', 'ds-doc-states', 'ds-doc-dodont', 'ds-doc-example', 'ds-doc-props', 'ds-doc-usage', 'ds-doc-usage-notes', 'ds-doc-a11y', 'ds-doc-notes',
];

/** 無障礙的分組與分類小標籤（同 .storybook/ds-docs-page.ts 的 A11Y_GROUPS、A11Y_LABEL） */
const A11Y_GROUPS = [
  ['網頁和 APP 都要做到', [['keyboard', '鍵盤'], ['focus', '焦點'], ['screenReader', '報讀軟體'], ['motion', '動態'], ['touch', '觸控']]],
  ['網頁專屬', [['aria', 'ARIA 與 HTML 語意']]],
];

const hasV2 = (spec) => V2_SECTIONS.some(([, , count]) => count(spec) > 0);

/**
 * 在瀏覽器裡讀說明頁；沒有 data-ds-id 回傳 null。
 * 讀出：哪個元件（data-ds-id）、各區 h2 標題（照頁面順序）、每個 data-testid 的每一項（有沒有文字、掛了哪些範例連結）、
 * 無障礙每個分類（所在組的 h3、小標籤、條目數）
 */
function docsPageFacts(testids) {
  const page = document.querySelector('#storybook-docs [data-ds-id]');
  if (!page) return null;
  // 項目本身的文字，不算「看範例」連結
  const textOf = (el) => {
    const copy = el.cloneNode(true);
    copy.querySelectorAll('[data-story-id]').forEach((a) => a.remove());
    return copy.textContent.trim();
  };
  const item = (el) => ({
    empty: textOf(el) === '',
    links: [...el.querySelectorAll('[data-story-id]')].map((a) => ({
      id: a.getAttribute('data-story-id'),
      path: new URL(a.getAttribute('href') ?? '', location.href).searchParams.get('path'),
    })),
  });
  return {
    id: page.getAttribute('data-ds-id'),
    headings: [...page.querySelectorAll('h2[data-testid]')].map((h) => ({ testid: h.getAttribute('data-testid'), text: h.textContent.trim() })),
    items: Object.fromEntries(testids.map((t) => [t, [...page.querySelectorAll(`[data-testid="${t}"]`)].map(item)])),
    a11y: [...page.querySelectorAll('.ds-doc-a11y__label')].map((label) => {
      const group = label.closest('.ds-doc-a11y')?.previousElementSibling;
      return {
        group: group?.tagName === 'H3' ? group.textContent.trim() : '',
        label: label.textContent.trim(),
        count: label.nextElementSibling?.querySelectorAll('[data-testid="ds-doc-a11y-item"]').length ?? 0,
      };
    }),
  };
}

/** 規格「可以／不要這樣做」其中一項的範例，在範例網站的 story id；這一項沒有範例時回傳 null */
const exampleStoryId = (spec, e) => (e.story ? `${spec.id}--${e.story}` : null);

/** 說明頁跟規格的第 2 版欄位對不上的地方。storyIds：範例網站裡有的範例 id */
function v2Problems(spec, facts, storyIds) {
  const out = [];
  const want = Object.fromEntries(V2_SECTIONS.map(([, testid, count]) => [testid, count(spec)]));
  // 標題：規格有內容的區塊要有一個、文字照共同規格；沒內容的不能有（不畫空標題）
  for (const [testid, title, itemTestids] of V2_HEADINGS) {
    const needed = itemTestids.some((t) => want[t] > 0);
    const texts = facts.headings.filter((h) => h.testid === testid).map((h) => h.text);
    if (needed && !texts.length) out.push(`規格有「${title}」，說明頁卻沒有這一區的標題（h2 data-testid="${testid}"）`);
    else if (!needed && texts.length) out.push(`規格沒有「${title}」，說明頁卻畫了這一區的標題`);
    else if (texts.length > 1) out.push(`「${title}」的標題畫了 ${texts.length} 個`);
    else if (needed && texts[0] !== title) out.push(`「${title}」的標題文字是「${texts[0]}」`);
  }
  // 區塊順序
  const shown = facts.headings.filter((h) => SECTION_ORDER.includes(h.testid));
  const sorted = [...shown].sort((a, b) => SECTION_ORDER.indexOf(a.testid) - SECTION_ORDER.indexOf(b.testid));
  if (shown.some((h, i) => h !== sorted[i])) {
    out.push(`區塊順序不對：說明頁是 ${shown.map((h) => h.text).join(' → ')}，應該是 ${sorted.map((h) => h.text).join(' → ')}`);
  }
  // 每一區的項數，以及每一項都有文字
  for (const [label, testid] of V2_SECTIONS) {
    const items = facts.items[testid];
    if (items.length !== want[testid]) out.push(`「${label}」規格有 ${want[testid]} 項，頁面畫出 ${items.length} 項`);
    const empty = items.flatMap((x, i) => (x.empty ? [i + 1] : []));
    if (empty.length) out.push(`「${label}」第 ${empty.join('、')} 項沒有文字`);
  }
  // 可以／不要這樣做：逐項對規格。規格寫了範例代號的那一項，要有一個連到「<元件id>--<代號>」的「看範例」，沒寫的項目不能有；
  // 每個連結都要在範例網站裡（index.json 有這個範例），網址也要連到同一個範例
  for (const [key, label, testid] of [['dos', '可以這樣做', 'ds-doc-do-item'], ['donts', '不要這樣做', 'ds-doc-dont-item']]) {
    const items = facts.items[testid];
    // 少畫的項目上面已經報了項數，這裡只對有畫出來的
    (spec[key] ?? []).slice(0, items.length).forEach((e, i) => {
      const expected = exampleStoryId(spec, e);
      const got = items[i].links.map((l) => l.id);
      if (expected && !(got.length === 1 && got[0] === expected)) {
        out.push(`「${label}」第 ${i + 1} 項應連到範例 ${expected}，頁面${got.length ? `連到 ${got.join('、')}` : '沒有範例連結'}`);
      }
      if (!expected && got.length) out.push(`「${label}」第 ${i + 1} 項規格沒有範例，頁面卻連到 ${got.join('、')}`);
    });
    for (const link of items.flatMap((x) => x.links)) {
      if (!storyIds.has(link.id)) out.push(`${DODONT}連到範例網站沒有的範例 ${link.id}`);
      if (link.path !== `/story/${link.id}`) out.push(`${DODONT}範例 ${link.id} 的連結網址是 ${link.path ?? '（沒有 path）'}，跟 data-story-id 對不上`);
    }
  }
  // 無障礙：每個分類畫在對的組、小標籤對、條目數跟規格一樣（只數總數抓不到放錯分類）
  const a11yWant = A11Y_GROUPS.flatMap(([group, cats]) =>
    cats.filter(([key]) => spec.a11y?.[key]?.length).map(([key, label]) => `${group}／${label} ${spec.a11y[key].length} 項`),
  );
  const a11yGot = facts.a11y.map((c) => `${c.group}／${c.label} ${c.count} 項`);
  if (a11yWant.join('、') !== a11yGot.join('、')) {
    out.push(`「無障礙」的分類跟規格不同：規格是 ${a11yWant.join('、') || '（沒有）'}，頁面是 ${a11yGot.join('、') || '（沒有）'}`);
  }
  return out;
}

const VIEWPORT = { width: 1280, height: 720 };
/** 本體文件網站「可以／不要這樣做」裡嵌入範例的最窄寬度 */
const EMBED_WIDTH = 240;

/** 本體文件網站嵌入「可以／不要這樣做」範例的寬度：最窄（窄視窗、半欄）與最寬（寬視窗、半欄） */
const EMBED_HEIGHT_WIDTHS = [240, 413];
/** 本體文件網站「可以／不要這樣做」那個框原本的高度 */
const EMBED_FRAME_HEIGHT = 140;
/**
 * 其他範例：本體文件網站內文的寬度（寬視窗）與框原本的高度。高度用本體指南裡 StoryEmbed 最小的 height（120px）：
 * 框原本的高度是最小值，比內容高時少算的高度會被蓋掉；「用法」分頁的 260px 比它高，用最小的才查得到
 */
const OTHER_WIDTH = 688;
const OTHER_FRAME_HEIGHT = 120;
/**
 * Storybook 畫完一支範例後的渲染階段（storybook/preview-api 的 StoryRender：rendering → … → completed → afterEach → finished）。
 * Angular 範例會先在 #storybook-root 掛一個空殼元素，等 bootstrap 跑完才畫內容，所以不能只看根節點底下有沒有元素
 */
const RENDERED_PHASES = ['completed', 'afterEach', 'finished'];
/** 本體文件網站的框最高多少（跟本體 scripts/story-frame-height.mjs 的 MAX_FRAME_HEIGHT 相同）；超過時框裡會有捲軸 */
const MAX_FRAME_HEIGHT = 1000;
/** 同時量幾組（每組開一個分頁） */
const HEIGHT_CONCURRENCY = 4;
/** 等範例回報高度的時限 */
const HEIGHT_TIMEOUT = 5000;
/** 跟 scripts/story-height.mjs 的訊息類型相同 */
const HEIGHT_MESSAGE = 'mendesky-ds:story-height';

/** Google Fonts：範例網站在頁首（.storybook/preview-head.html）載入的字型樣式表與字型檔 */
export const FONT_URL = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;

/**
 * 字型請求的快取：同一個網址整次執行只真的向外要一次，之後的分頁都從記憶體回同一份。
 *
 * 為什麼：頁首的字型樣式表會擋住後面的程式，Storybook 要等它載完才開始畫。量高度時每組開一個新的瀏覽器環境，
 * 沒有快取，一次執行要向 Google 要約 420 次，等待時間也算在範例的時限裡；其中一次慢了，就有一支範例「沒有畫完」
 * （2026-12-23 mendesky-ds-angular#119 的 CI 連紅兩次，每次一支、範例不同，重跑就過）。
 * 逐頁打開那一輪先用同一份快取把字型要到（那一輪的時限較長），量高度時就不再碰外部網路；字型照樣是真的，量到的高度不變。
 *
 * 要不到（斷網、逾時、回 4xx/5xx）時，這次的請求失敗，頁面照後備字型畫，不留在快取裡，下一個請求再試一次。
 * fetchFont(route)：真的去要的那一步，回 { status, headers, body }；測試用它模擬慢或卡住的外部網路。
 */
export function fontCache(fetchFont = fetchFontOnce) {
  const cache = new Map();
  return async (route) => {
    const url = route.request().url();
    if (!cache.has(url)) {
      const pending = fetchFont(route).then((res) => {
        if (res.status >= 400) throw new Error(`字型請求回 ${res.status}`);
        return res;
      });
      cache.set(url, pending);
      pending.catch(() => cache.delete(url));
    }
    let res;
    try {
      res = await cache.get(url);
    } catch {
      await route.abort().catch(() => {});
      return;
    }
    // 分頁可能已經關了（例如量完高度），回不回得去都不影響結果
    await route.fulfill(res).catch(() => {});
  };
}

async function fetchFontOnce(route) {
  const res = await route.fetch({ timeout: 30000 });
  return { status: res.status(), headers: res.headers(), body: await res.body() };
}

/** 逾時時列出還沒回應的請求（最多 5 個），下次再紅可以直接看到卡在哪裡 */
function pendingNote(pending, skip) {
  const urls = [...pending].map((r) => r.url()).filter((u) => u !== skip);
  if (!urls.length) return '沒有還沒回應的請求';
  return `還沒回應的請求：${urls.slice(0, 5).join('、')}${urls.length > 5 ? ` 等 ${urls.length} 個` : ''}`;
}
/**
 * 照回報調高框最多幾輪。框太矮時範例裡有捲軸，捲軸佔掉寬度、內容多折行；框調高後捲軸消失，
 * 高度會再少幾 px，要多調一輪才停。調了這麼多輪還在變，就算不收斂。
 */
const HEIGHT_ROUNDS = 5;

/**
 * 把範例嵌進框裡，模擬本體文件網站：框寬 width、高 frameHeight，收到回報就把框調成回報的高度，
 * 但不低於 frameHeight（本體的框原本的高度是最小值）。
 * dodont：是「可以／不要這樣做」的範例，另外檢查固定定位的元素在框裡、高度不超過上限。
 * 回傳這一組的問題（字串陣列，空的就是通過）。
 */
async function embedHeightProblems(browser, base, id, { width, frameHeight, dodont, timeout, fonts }) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const harness = `${base}/__embed-harness.html`;
  // 還沒回應的請求（含框裡的），逾時時列出來
  const pending = new Set();
  page.on('request', (r) => pending.add(r));
  page.on('requestfinished', (r) => pending.delete(r));
  page.on('requestfailed', (r) => pending.delete(r));
  try {
    await page.route(FONT_URL, fonts);
    // 外面的頁面跟範例網站同一個 origin（本體文件網站上線時也是），只收「從這個框送來」的訊息
    await page.route(harness, (route) =>
      route.fulfill({
        contentType: 'text/html; charset=utf-8',
        body:
          `<!doctype html><html><body style="margin:0"><iframe id="f" style="border:0;display:block" width="${width}" height="${frameHeight}"></iframe>` +
          `<script>window.__h = []; addEventListener('message', (e) => { const f = document.getElementById('f');` +
          ` if (e.source === f.contentWindow && e.data && e.data.type === ${JSON.stringify(HEIGHT_MESSAGE)}) window.__h.push(e.data.height); });</script></body></html>`,
      }),
    );
    await page.goto(harness);
    await page.evaluate((src) => (document.getElementById('f').src = src), `${base}/iframe.html?id=${encodeURIComponent(id)}&viewMode=story`);
    const frame = await (await page.$('#f')).contentFrame();
    // 先等框裡的範例畫完：回報程式比範例早啟動，第一則量的是還沒畫的空根節點；只等第一則就量，
    // 範例晚畫出來時量到的是空內容，被切也看不出來。畫完的依據是 Storybook 自己的渲染階段，不看 DOM 長相
    let phase;
    try {
      phase = await (
        await frame.waitForFunction(
          (done) => {
            const p = window.__STORYBOOK_PREVIEW__?.currentRender?.phase;
            return done.includes(p) || p === 'errored' ? p : false;
          },
          RENDERED_PHASES,
          { timeout },
        )
      ).jsonValue();
    } catch {
      return [`嵌在 ${width}px 寬的框裡，${timeout / 1000} 秒內範例沒有畫完，高度沒有量（${pendingNote(pending, harness)}）`];
    }
    if (phase === 'errored') return [`嵌在 ${width}px 寬的框裡，範例畫的時候出錯，高度沒有量`];
    try {
      await page.waitForFunction(() => window.__h.length > 0, null, { timeout });
    } catch {
      return [`嵌在 ${width}px 寬的框裡，${timeout / 1000} 秒內沒有收到範例回報的高度（範例網站沒有啟動 scripts/story-height.mjs？${pendingNote(pending, harness)}）`];
    }
    // 字型與晚一點才畫出的內容：等回報穩定一下再取最後一筆
    await page.waitForTimeout(300);
    const settle = async () => {
      await frame.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      await page.waitForTimeout(200);
    };
    // 照最後一則回報調整框，直到框的高度不再變。回報比框原本矮時框不動：
    // 例如旋轉中的圖示，量到的高度會隨角度差幾 px，但都比框原本矮，框不會跟著抖
    const frameFor = (h) => Math.max(frameHeight, h);
    const trail = [];
    let applied;
    for (let round = 0; round < HEIGHT_ROUNDS; round++) {
      applied = await page.evaluate(() => window.__h.at(-1));
      await page.evaluate((h) => (document.getElementById('f').height = String(h)), frameFor(applied));
      trail.push(applied);
      await settle();
      if (frameFor(await page.evaluate(() => window.__h.at(-1))) === frameFor(applied)) break;
    }
    const adjusted = `框照回報的 ${applied}px 調成 ${frameFor(applied)}px 後`;
    const problems = [];
    const inside = await frame.evaluate(() => {
      const { scrollHeight, clientHeight } = document.documentElement;
      const out = [];
      for (const el of document.querySelectorAll('body *')) {
        if (getComputedStyle(el).position !== 'fixed') continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.top < -1 || r.bottom > innerHeight + 1) out.push(`${el.tagName.toLowerCase()}（上 ${Math.round(r.top)}、下 ${Math.round(r.bottom)}）`);
      }
      return { scrollHeight, clientHeight, fixedOut: out };
    });
    if (inside.scrollHeight > inside.clientHeight) {
      problems.push(`嵌在 ${width}px 寬的框裡，${adjusted}仍有上下捲動（內容高 ${inside.scrollHeight}px）：回報的高度量少了`);
    }
    if (dodont && inside.fixedOut.length) {
      problems.push(`嵌在 ${width}px 寬的框裡，${adjusted}，固定定位的元素超出框：${inside.fixedOut.join('、')}`);
    }
    const last = await page.evaluate(() => window.__h.at(-1));
    if (frameFor(last) !== frameFor(applied)) {
      problems.push(
        `嵌在 ${width}px 寬的框裡，照回報調了 ${HEIGHT_ROUNDS} 次高度還在變（${[...trail, last].join(' → ')}px）：高度沒有收斂（內容的高度跟著框的高度變）`,
      );
    } else if (dodont && applied > MAX_FRAME_HEIGHT) {
      problems.push(`嵌在 ${width}px 寬的框裡，內容高 ${applied}px，超過本體文件網站框的上限 ${MAX_FRAME_HEIGHT}px：框裡會出現上下捲軸`);
    }
    return problems;
  } finally {
    await page.close();
  }
}

/** 範例在目前視窗寬度下有沒有橫向捲軸 */
async function horizontalOverflow(page) {
  // 等兩個畫面更新，讓改過的視窗寬度排版完
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  return page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    return scrollWidth > clientWidth ? scrollWidth : 0;
  });
}

/**
 * 逐頁檢查；回傳 { visited, failures, narrowChecked, heightChecked }
 * （narrowChecked：用窄視窗量過幾個範例；heightChecked：嵌進框裡量過高度的組數＝「可以／不要這樣做」的範例數 × 2 ＋ 其他範例數）。
 * refIds：Angular 有的元件 id；有給就檢查說明頁沒有留下這些 #元件id。給空陣列算失敗（拿不到 id 不等於沒有殘留）。
 * specs：元件規格（exportDocs 的 components[].doc）；有給就逐頁對照說明頁 data-ds-id 的規格檢查第 2 版欄位
 *        （沒有第 2 版欄位的元件也查：不能畫出第 2 版的標題與項目）。
 *        給空陣列、沒有任何元件有第 2 版欄位、說明頁的 data-ds-id 對不到規格，都算失敗（檢查沒有執行不等於通過）。
 * fetchFont：向 Google Fonts 要字型的那一步（見 fontCache）；不給就真的去要。測試用它模擬慢或卡住的外部網路。
 */
export async function smokeStorybook(dir, { timeout = 15000, refIds, specs, heightTimeout = HEIGHT_TIMEOUT, fetchFont } = {}) {
  const root = path.resolve(dir);
  const index = JSON.parse(readFileSync(path.join(root, 'index.json'), 'utf8'));
  const entries = Object.values(index.entries);
  if (entries.length === 0) return { visited: 0, failures: [`index.json 裡有 0 頁，文件網站沒有內容`] };
  if (refIds && refIds.length === 0) return { visited: 0, failures: ['沒有拿到任何元件 id，無法檢查說明頁的 #元件id'] };
  if (specs && specs.length === 0) return { visited: 0, failures: ['沒有拿到任何元件規格，無法檢查說明頁的第 2 版欄位'] };
  const v2Specs = (specs ?? []).filter(hasV2);
  if (specs && v2Specs.length === 0) {
    return { visited: 0, failures: ['規格裡沒有任何元件有第 2 版欄位（部位、狀態、可以／不要這樣做、無障礙），第 2 版欄位檢查沒有執行'] };
  }
  const known = new Set(refIds ?? []);
  const specById = new Map((specs ?? []).map((s) => [s.id, s]));
  const storyIds = new Set(entries.filter((e) => e.type === 'story').map((e) => e.id));
  // 本體文件網站在「可以／不要這樣做」裡嵌入的範例。代號跟說明頁「看範例」用同一個換算：
  // 換算寫錯時，說明頁的範例連結檢查會先失敗，不會變成一個都沒量卻通過
  const embedded = new Set(
    (specs ?? []).flatMap((s) => [...(s.dos ?? []), ...(s.donts ?? [])].map((e) => exampleStoryId(s, e)).filter(Boolean)),
  );
  const narrowChecked = new Set(); // 真的用窄視窗量過的範例
  let heightChecked = 0; // 真的嵌進框裡量過高度的組數
  const heightJobs = []; // 要嵌進框裡量高度的組：{ id, width, frameHeight, dodont }
  const errorsById = new Map(); // 每一頁的問題，量完高度再一起整理成 failures
  const testids = V2_SECTIONS.map(([, testid]) => testid);
  const seen = new Set(); // 找得到說明頁的元件 id（data-ds-id）

  const server = await serve(root);
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const failures = [];
  let visited = 0;
  const fonts = fontCache(fetchFont);
  try {
    const page = await browser.newPage({ viewport: VIEWPORT });
    // 逐頁打開這一輪先把字型要到快取裡，量高度時就不再向外要（見 fontCache）
    await page.route(FONT_URL, fonts);
    for (const entry of entries) {
      const errors = [];
      const onError = (e) => errors.push(e.message);
      const onConsole = (msg) => {
        if (msg.type() === 'error') errors.push(msg.text());
      };
      page.on('pageerror', onError);
      page.on('console', onConsole);
      const docs = entry.type === 'docs';
      const target = docs ? '#storybook-docs .sbdocs' : '#storybook-root > *';
      let rendered = false;
      try {
        await page.goto(`${base}/iframe.html?id=${encodeURIComponent(entry.id)}&viewMode=${docs ? 'docs' : 'story'}`);
        await page.waitForSelector(target, { state: 'attached', timeout });
        // 給元件一點時間跑完初始化（延遲丟出的錯誤也要抓到）
        await page.waitForTimeout(150);
        rendered = true;
      } catch (e) {
        errors.push(`沒有畫出內容（等不到 ${target}）`);
      }
      if (rendered && !docs && embedded.has(entry.id)) {
        try {
          await page.setViewportSize({ width: EMBED_WIDTH, height: VIEWPORT.height });
          const width = await horizontalOverflow(page);
          narrowChecked.add(entry.id);
          if (width) {
            errors.push(
              `「可以／不要這樣做」會嵌入這個範例，在 ${EMBED_WIDTH}px 寬的視窗出現橫向捲軸（內容寬 ${width}px）：範例外框不要寫死寬度，改用 max-width`,
            );
          }
        } catch (e) {
          errors.push(`檢查窄視窗時出錯：${e.message}`);
        } finally {
          await page.setViewportSize(VIEWPORT);
        }
      }
      if (rendered && docs && known.size) {
        try {
          const left = (await page.evaluate(docsTexts)).flatMap((t) => findRefs(t)).filter((id) => known.has(id));
          if (left.length) errors.push(`說明頁有沒換掉的元件代號：${[...new Set(left)].map((id) => '#' + id).join('、')}`);
        } catch (e) {
          errors.push(`檢查元件代號時出錯：${e.message}`);
        }
      }
      if (rendered && docs && specs) {
        try {
          const facts = await page.evaluate(docsPageFacts, testids);
          if (facts) {
            seen.add(facts.id);
            const spec = specById.get(facts.id);
            if (spec) errors.push(...v2Problems(spec, facts, storyIds));
            else errors.push(`說明頁標的元件 ${facts.id}（data-ds-id）在規格裡找不到，無法檢查第 2 版欄位`);
          }
        } catch (e) {
          errors.push(`檢查第 2 版欄位時出錯：${e.message}`);
        }
      }
      page.off('pageerror', onError);
      page.off('console', onConsole);
      if (rendered && !docs) {
        if (embedded.has(entry.id)) {
          for (const width of EMBED_HEIGHT_WIDTHS) heightJobs.push({ id: entry.id, width, frameHeight: EMBED_FRAME_HEIGHT, dodont: true });
        } else {
          heightJobs.push({ id: entry.id, width: OTHER_WIDTH, frameHeight: OTHER_FRAME_HEIGHT, dodont: false });
        }
      }
      visited++;
      errorsById.set(entry.id, errors);
    }
    // 嵌進框裡量高度：每組開自己的分頁，同時量幾組；結果照組的順序放回，訊息順序不受誰先量完影響
    const results = new Array(heightJobs.length);
    let next = 0;
    const worker = async () => {
      while (next < heightJobs.length) {
        const i = next++;
        const job = heightJobs[i];
        try {
          results[i] = await embedHeightProblems(browser, base, job.id, { ...job, timeout: heightTimeout, fonts });
          heightChecked++;
        } catch (e) {
          results[i] = [`嵌在 ${job.width}px 寬的框裡量高度時出錯：${e.message}`];
        }
      }
    };
    await Promise.all(Array.from({ length: HEIGHT_CONCURRENCY }, worker));
    heightJobs.forEach((job, i) => errorsById.get(job.id).push(...results[i]));
    for (const entry of entries) {
      const errors = errorsById.get(entry.id) ?? [];
      if (errors.length) failures.push(`${entry.id}：${[...new Set(errors)].join('；')}`);
    }
  } finally {
    await browser.close();
    server.close();
  }
  for (const spec of v2Specs) {
    if (!seen.has(spec.id)) failures.push(`${spec.id}：規格有第 2 版欄位，但範例網站找不到 data-ds-id="${spec.id}" 的說明頁，第 2 版欄位沒有檢查到`);
  }
  // 範例網站的每支範例都要量到：「可以／不要這樣做」的每個寬度各一組，其他範例一組；少量了不能當成通過
  // （照 index.json 算，不照畫出來的範例算：畫不出來的範例也算少量）
  const embeddedCount = [...storyIds].filter((id) => embedded.has(id)).length;
  const expectHeights = embeddedCount * EMBED_HEIGHT_WIDTHS.length + (storyIds.size - embeddedCount);
  if (heightChecked !== expectHeights) {
    failures.push(
      `範例的高度應該量 ${expectHeights} 組（「可以／不要這樣做」的 ${embeddedCount} 支 × ${EMBED_HEIGHT_WIDTHS.length} 種寬度，其他 ${storyIds.size - embeddedCount} 支各 1 組），實際只量了 ${heightChecked} 組`,
    );
  }
  return { visited, failures, narrowChecked: narrowChecked.size, heightChecked };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const dir = process.argv[2] ?? path.join(repo, 'storybook-static');
  const specs = (await exportDocs(repo)).components.map((c) => c.doc);
  const refIds = specs.map((s) => s.id);
  const { visited, failures, narrowChecked, heightChecked } = await smokeStorybook(dir, { refIds, specs });
  if (failures.length) {
    console.error(`冒煙測試失敗（${failures.length} 項，共 ${visited} 頁）：`);
    for (const f of failures) console.error(`  - ${f}`);
    // 用 exitCode 而不是 process.exit：輸出接到管線時，process.exit 會截斷還沒寫完的訊息（跟 check-docs 一樣）
    process.exitCode = 1;
  } else {
    console.log(`冒煙測試通過：${visited} 頁都畫出內容、沒有錯誤；${specs.filter(hasV2).length} 個元件的第 2 版欄位都跟規格一致；${narrowChecked} 個嵌入的範例在 ${EMBED_WIDTH}px 寬沒有橫向捲軸；${heightChecked} 組範例嵌進框裡（「可以／不要這樣做」${EMBED_HEIGHT_WIDTHS.join('、')}px 寬，其他 ${OTHER_WIDTH}px 寬），照回報調高後上下沒被切`);
  }
}
