// 範例回報高度（story-height.mjs）的測試：用假的範例頁（版面照 Storybook：html、body 高 100%、body 內距 16px），
// 嵌在另一頁的框裡，量外面收到的訊息。需要瀏覽器，CI 的 smoke job 會跑。
// 用法：node --test scripts/story-height.browser.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from '@playwright/test';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'story-height.mjs');
const PAD = 16; // 假範例頁 body 的內距，跟 Storybook 的 sb-main-padded 一樣

// 假的範例頁：版面跟 Storybook 的 iframe.html 一樣（html、body 高 100%，body 有內距，內容畫在 #storybook-root）
const CHILD = `<!doctype html><html><head><meta charset="utf-8"><style>
  html, body { height: 100%; margin: 0; }
  body { padding: ${PAD}px; box-sizing: border-box; font: 16px/20px sans-serif; }
  .sb-hidden { display: none; }
</style></head><body>
<div class="sb-hidden">載入中</div>
<div id="storybook-root"></div>
<div id="storybook-docs" class="sb-hidden"></div>
<script>
  // 模擬 Safari 畫面外的框：?noraf 時畫面更新永遠不來；?frozen 時畫面更新與計時器都不來
  const q = new URLSearchParams(location.search);
  if (q.has('noraf') || q.has('frozen')) window.requestAnimationFrame = () => 1;
  if (q.has('frozen')) window.setTimeout = () => 1;
</script>
<script type="module">
  import { startStoryHeightReporter } from '/story-height.mjs';
  window.__stop = startStoryHeightReporter(window);
</script></body></html>`;

// 外面的頁面：只收「從這個框送來」的訊息。網址帶 ?late 時先不收，由測試之後再呼叫 __listen()（模擬外面比範例晚開始收）
const PARENT = `<!doctype html><html><head><meta charset="utf-8"><style>body { margin: 0; } iframe { border: 0; display: block; }</style></head><body>
<iframe id="f" width="413" height="140"></iframe>
<script>
  window.__msgs = [];
  window.__listen = () => addEventListener('message', (e) => { if (e.source === document.getElementById('f').contentWindow) window.__msgs.push(e.data); });
  if (!location.search.includes('late')) window.__listen();
</script></body></html>`;

// 框放在畫面外很下面的地方（前面墊 3000px），框裡的範例照常載入
const PARENT_FAR = PARENT.replace('<iframe id="f"', '<div style="height:3000px"></div><iframe id="f"');

let server;
let base;
let browser;

before(async () => {
  server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/story-height.mjs') {
      res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' });
      res.end(readFileSync(SCRIPT));
    } else if (url.pathname === '/iframe.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(CHILD);
    } else if (url.pathname === '/parent.html' || url.pathname === '/parent-far.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(url.pathname === '/parent.html' ? PARENT : PARENT_FAR);
    } else res.writeHead(404).end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  server?.close();
});

/** 打開外面的頁面，框載入假範例頁；回傳 page 與框。using：用哪個瀏覽器（預設共用的那個） */
async function embed(query = 'viewMode=story&id=demo--default', parentQuery = '', using = browser) {
  const page = await using.newPage({ viewport: { width: 800, height: 600 } });
  await page.goto(`${base}/parent.html${parentQuery}`);
  await page.evaluate((src) => {
    document.getElementById('f').src = src;
  }, `${base}/iframe.html?${query}`);
  const frame = await (await page.$('#f')).contentFrame();
  await frame.waitForLoadState('load');
  // polling 用計時器：?noraf、?frozen 的框裡 requestAnimationFrame 不會執行
  await frame.waitForFunction(() => '__stop' in window, null, { polling: 20 });
  return { page, frame };
}

/** 等兩個畫面更新（讓排程的量測跑完、訊息送到） */
async function settle(frame, page) {
  await frame.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.waitForTimeout(50);
}

const msgs = (page) => page.evaluate(() => window.__msgs);
const heights = async (page) => (await msgs(page)).map((m) => m.height);

/** 在假範例頁的根節點放一塊指定高度的內容 */
const setBlock = (frame, h) =>
  frame.evaluate((h) => {
    document.getElementById('storybook-root').innerHTML = `<div style="height:${h}px"></div>`;
  }, h);

test('被嵌在框裡、內容 300px → 送一則訊息：類型、範例代號、高度＝內容＋上下內距', async () => {
  const { page, frame } = await embed();
  await setBlock(frame, 300);
  await settle(frame, page);
  const list = await msgs(page);
  assert.deepEqual(list.at(-1), { type: 'mendesky-ds:story-height', id: 'demo--default', height: 300 + PAD * 2 });
  await page.close();
});

test('內容 300 → 500 → 300：依序回報，變回 300 時高度跟著變小（量法不受框高影響）', async () => {
  const { page, frame } = await embed();
  await setBlock(frame, 300);
  await settle(frame, page);
  // 外面照回報把框調高，模擬本體文件網站
  await page.evaluate((h) => (document.getElementById('f').height = h), 300 + PAD * 2);
  await setBlock(frame, 500);
  await settle(frame, page);
  await page.evaluate((h) => (document.getElementById('f').height = h), 500 + PAD * 2);
  await setBlock(frame, 300);
  await settle(frame, page);
  assert.deepEqual((await heights(page)).slice(-3), [332, 532, 332]);
  await page.close();
});

test('框從 413 變 240 寬、文字折行變高，DOM 沒有變動 → 回報新的高度', async () => {
  const { page, frame } = await embed();
  await frame.evaluate(() => {
    document.getElementById('storybook-root').innerHTML = `<p style="margin:0">${'文字 '.repeat(60)}</p>`;
  });
  await settle(frame, page);
  const wide = (await heights(page)).at(-1);
  await page.evaluate(() => (document.getElementById('f').width = 240));
  await settle(frame, page);
  const narrow = (await heights(page)).at(-1);
  assert.ok(narrow > wide, `窄框應該更高：寬 ${wide}、窄 ${narrow}`);
  // 確認真的是折行造成的：框內根節點的高度跟回報一致
  const rootH = await frame.evaluate(() => document.getElementById('storybook-root').scrollHeight);
  assert.equal(narrow, rootH + PAD * 2);
  await page.close();
});

test('內容晚 200ms 才畫出來 → 回報畫出後的高度', async () => {
  const { page, frame } = await embed();
  await frame.evaluate(() => setTimeout(() => {
    document.getElementById('storybook-root').innerHTML = '<div style="height:260px"></div>';
  }, 200));
  await page.waitForTimeout(400);
  await settle(frame, page);
  assert.equal((await heights(page)).at(-1), 260 + PAD * 2);
  await page.close();
});

test('同一個畫面更新裡加 5 個元素 → 只送 1 則；高度沒變的變動 → 不送', async () => {
  const { page, frame } = await embed();
  await setBlock(frame, 100);
  await settle(frame, page);
  const before = (await msgs(page)).length;
  // 每加一個就等一次 microtask：DOM 變動通知會分成 5 次送來，但都在同一個畫面更新之前，只能送 1 則
  await frame.evaluate(async () => {
    const root = document.getElementById('storybook-root');
    for (let i = 0; i < 5; i++) {
      root.insertAdjacentHTML('beforeend', '<div style="height:20px"></div>');
      await Promise.resolve();
    }
  });
  await settle(frame, page);
  const after5 = await msgs(page);
  assert.equal(after5.length - before, 1, `應該只多 1 則，實際多 ${after5.length - before} 則`);
  assert.equal(after5.at(-1).height, 100 + 5 * 20 + PAD * 2);
  // 只改屬性、不影響高度
  await frame.evaluate(() => document.getElementById('storybook-root').setAttribute('data-x', '1'));
  await settle(frame, page);
  assert.equal((await msgs(page)).length, after5.length);
  await page.close();
});

test('往下超出根節點的絕對定位元素算進高度；固定定位、放在很下面的元素不算', async () => {
  const { page, frame } = await embed();
  await frame.evaluate(() => {
    document.getElementById('storybook-root').innerHTML =
      '<div style="position:relative;height:100px"><div style="position:absolute;top:400px;height:50px;width:10px"></div></div>';
    // 掛在 body 底下的固定定位浮層，放在很下面
    document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;top:900px;left:0;height:40px;width:10px"></div>');
  });
  await settle(frame, page);
  assert.equal((await heights(page)).at(-1), 450 + PAD * 2);
  await page.close();
});

test('之後才掛到 body 底下、不是固定定位的元素也算（例如範例自己用絕對定位掛到 body）；根節點與 body 的尺寸都沒變，只有 DOM 變動通知得到', async () => {
  const { page, frame } = await embed();
  await setBlock(frame, 80);
  await settle(frame, page);
  assert.equal((await heights(page)).at(-1), 80 + PAD * 2);
  await frame.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<div style="position:absolute;top:300px;left:0;height:60px;width:10px"></div>');
  });
  await settle(frame, page);
  assert.equal((await heights(page)).at(-1), 360 + PAD);
  await page.close();
});

test('不是被嵌入（直接打開範例頁）→ 什麼都不做', async () => {
  const page = await browser.newPage();
  const own = [];
  await page.exposeFunction('__collect', (d) => own.push(d));
  await page.addInitScript(() => addEventListener('message', (e) => window.__collect(e.data)));
  await page.goto(`${base}/iframe.html?viewMode=story&id=demo--default`);
  await page.waitForFunction(() => '__stop' in window);
  assert.equal(await page.evaluate(() => window.__stop), null);
  await page.evaluate(() => (document.getElementById('storybook-root').innerHTML = '<div style="height:300px"></div>'));
  await page.waitForTimeout(200);
  assert.deepEqual(own, []);
  await page.close();
});

test('說明頁模式 → 什麼都不做', async () => {
  const { page, frame } = await embed('viewMode=docs&id=demo--docs');
  await setBlock(frame, 300);
  await settle(frame, page);
  assert.deepEqual(await msgs(page), []);
  assert.equal(await frame.evaluate(() => window.__stop), null);
  await page.close();
});

// ── 補問：外面的頁面開始收時問一次，範例再送一次目前的高度 ─────────────

const REQUEST = 'mendesky-ds:story-height-request';
/** 外面那一頁對框送詢問 */
const ask = (page, data) => page.evaluate((d) => document.getElementById('f').contentWindow.postMessage(d, '*'), data);

test('範例先送了高度、外面那時還沒開始收 → 外面開始收後詢問，範例再送一次目前的高度', async () => {
  const { page, frame } = await embed(undefined, '?late');
  await setBlock(frame, 300);
  await settle(frame, page);
  // 範例已經送過，但外面還沒在收：一則都沒收到
  assert.deepEqual(await msgs(page), []);
  await page.evaluate(() => window.__listen());
  await ask(page, { type: REQUEST });
  await settle(frame, page);
  assert.deepEqual(await msgs(page), [{ type: 'mendesky-ds:story-height', id: 'demo--default', height: 300 + PAD * 2 }]);
  await page.close();
});

test('外面一開始就在收（文件網站先載入）→ 照常收到；再詢問一次，高度沒變也再送一次', async () => {
  const { page, frame } = await embed();
  await setBlock(frame, 200);
  await settle(frame, page);
  const before = (await msgs(page)).length;
  assert.equal((await heights(page)).at(-1), 200 + PAD * 2);
  await ask(page, { type: REQUEST });
  await settle(frame, page);
  const after = await msgs(page);
  assert.equal(after.length, before + 1);
  assert.equal(after.at(-1).height, 200 + PAD * 2);
  await page.close();
});

test('詢問的格式不對 → 不回應', async () => {
  const { page, frame } = await embed();
  await setBlock(frame, 200);
  await settle(frame, page);
  const before = (await msgs(page)).length;
  for (const bad of [null, REQUEST, { type: 'other' }, { kind: REQUEST }, { type: 'mendesky-ds:story-height' }]) await ask(page, bad);
  await settle(frame, page);
  assert.equal((await msgs(page)).length, before);
  await page.close();
});

test('詢問不是外面那一頁送的（例如範例頁自己送）→ 不回應', async () => {
  const { page, frame } = await embed();
  await setBlock(frame, 200);
  await settle(frame, page);
  const before = (await msgs(page)).length;
  await frame.evaluate((t) => window.postMessage({ type: t }, '*'), REQUEST);
  await settle(frame, page);
  assert.equal((await msgs(page)).length, before);
  await page.close();
});

// ── 量法的其他分支 ─────────────────────────────────────────────

test('body 有下外距 → 算進高度', async () => {
  const { page, frame } = await embed();
  await frame.evaluate(() => (document.body.style.marginBottom = '10px'));
  await setBlock(frame, 300);
  await settle(frame, page);
  assert.equal((await heights(page)).at(-1), 300 + PAD * 2 + 10);
  await page.close();
});

test('說明頁區塊（#storybook-docs）顯示出來也不算', async () => {
  const { page, frame } = await embed();
  await frame.evaluate(() => {
    const docs = document.getElementById('storybook-docs');
    docs.classList.remove('sb-hidden');
    docs.innerHTML = '<div style="height:500px"></div>';
  });
  await setBlock(frame, 100);
  await settle(frame, page);
  // 根節點排在說明頁區塊前面，說明頁不算時只有根節點的內容
  assert.equal((await heights(page)).at(-1), 100 + PAD * 2);
  await page.close();
});

test('內容比框寬、底部有橫向捲軸 → 捲軸的高度也算，框調成回報的高度後沒有上下捲動', async () => {
  // 無頭模式預設不畫捲軸（--hide-scrollbars），這條測試要真的畫出來
  const withBars = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
  // 失敗時也要關掉這個瀏覽器，不然測試程式不會結束
  try {
    const { page, frame } = await embed(undefined, '', withBars);
    await frame.evaluate(() => {
      // 範例網站載入 DS 的 core.scss，它把捲軸設成 6px，Chrome 因此畫出佔空間的捲軸（無頭模式預設不畫捲軸）
      document.head.insertAdjacentHTML('beforeend', '<style>::-webkit-scrollbar { width: 6px; height: 6px; }</style>');
      document.getElementById('storybook-root').innerHTML = '<div style="width:1000px;height:100px"></div>';
    });
    await settle(frame, page);
    const h = (await heights(page)).at(-1);
    await page.evaluate((h) => (document.getElementById('f').height = h), h);
    await settle(frame, page);
    const doc = await frame.evaluate(() => {
      const { scrollHeight, clientHeight } = document.documentElement;
      return { scrollHeight, clientHeight, bar: innerHeight - clientHeight };
    });
    assert.ok(doc.bar > 0, '測試前提：框底部要有橫向捲軸');
    assert.equal(h, 100 + PAD * 2 + doc.bar);
    assert.ok(doc.scrollHeight <= doc.clientHeight, `框調成 ${h}px 後仍有上下捲動（內容 ${doc.scrollHeight}、可視 ${doc.clientHeight}）`);
  } finally {
    await withBars.close();
  }
});

// ── 畫面外的框（Safari 把畫面更新壓到大約 10 秒一次） ─────────────────

test('畫面更新一直不來 → 內容變化仍由計時器量、送出高度', async () => {
  const { page, frame } = await embed('viewMode=story&id=demo--default&noraf');
  await setBlock(frame, 300);
  await page.waitForTimeout(400);
  assert.equal((await heights(page)).at(-1), 300 + PAD * 2);
  await page.close();
});

test('WebKit（Safari）：畫面外的框，範例畫出內容後 1 秒內送出高度，不用等捲進畫面', async () => {
  // WebKit 把完全在畫面外的框的畫面更新壓到大約 10 秒一次；只靠畫面更新時，這條 4 秒內都收不到
  const wk = await webkit.launch();
  try {
    const page = await wk.newPage({ viewport: { width: 800, height: 600 } });
    await page.goto(`${base}/parent-far.html`);
    await page.evaluate((src) => (document.getElementById('f').src = src), `${base}/iframe.html?viewMode=story&id=demo--default`);
    const frame = await (await page.$('#f')).contentFrame();
    await frame.waitForFunction(() => '__stop' in window, null, { polling: 20 });
    // 測試前提：框確實在畫面外
    assert.ok(await page.evaluate(() => document.getElementById('f').getBoundingClientRect().top > innerHeight));
    await page.waitForTimeout(300);
    await setBlock(frame, 300);
    await page.waitForFunction((h) => window.__msgs.some((m) => m.height === h), 300 + PAD * 2, { timeout: 1000, polling: 20 });
  } finally {
    await wk.close();
  }
});

test('WebKit（Safari）：畫面外的框只改寬度（文字折行變高、DOM 沒變）→ 1 秒內送出新高度', async () => {
  const wk = await webkit.launch();
  try {
    const page = await wk.newPage({ viewport: { width: 800, height: 600 } });
    await page.goto(`${base}/parent-far.html`);
    await page.evaluate((src) => (document.getElementById('f').src = src), `${base}/iframe.html?viewMode=story&id=demo--default`);
    const frame = await (await page.$('#f')).contentFrame();
    await frame.waitForFunction(() => '__stop' in window, null, { polling: 20 });
    assert.ok(await page.evaluate(() => document.getElementById('f').getBoundingClientRect().top > innerHeight));
    await frame.evaluate(() => {
      document.getElementById('storybook-root').innerHTML = `<p style="margin:0">${'文字 '.repeat(60)}</p>`;
    });
    await page.waitForFunction(() => window.__msgs.length > 0 && window.__msgs.at(-1).height > 100, null, { timeout: 1000, polling: 20 });
    const wide = await page.evaluate(() => window.__msgs.at(-1).height);
    await page.evaluate(() => (document.getElementById('f').width = 200));
    await page.waitForFunction((w) => window.__msgs.at(-1).height > w, wide, { timeout: 1000, polling: 20 });
  } finally {
    await wk.close();
  }
});

test('畫面更新與計時器都不來 → 外面詢問時馬上量、送出高度', async () => {
  const { page, frame } = await embed('viewMode=story&id=demo--default&frozen', '?late');
  await setBlock(frame, 300);
  await page.waitForTimeout(200);
  await page.evaluate(() => window.__listen());
  await ask(page, { type: REQUEST });
  await page.waitForTimeout(100);
  assert.deepEqual(await msgs(page), [{ type: 'mendesky-ds:story-height', id: 'demo--default', height: 300 + PAD * 2 }]);
  await page.close();
});

// ── 停止回報、原地換頁 ─────────────────────────────────────────────

test('呼叫回傳的停止函式後 → 內容變化、外面詢問都不再送', async () => {
  const { page, frame } = await embed();
  await setBlock(frame, 200);
  await settle(frame, page);
  const before = (await msgs(page)).length;
  await frame.evaluate(() => window.__stop());
  await setBlock(frame, 400);
  await settle(frame, page);
  await ask(page, { type: REQUEST });
  await page.waitForTimeout(300);
  assert.equal((await msgs(page)).length, before);
  await page.close();
});

test('Storybook 原地換頁（只改網址）：換到說明頁就不送；換到別的範例，高度剛好一樣也送出新代號', async () => {
  const { page, frame } = await embed();
  await setBlock(frame, 200);
  await settle(frame, page);
  const before = (await msgs(page)).length;
  await frame.evaluate(() => history.replaceState(null, '', '?viewMode=docs&id=demo--docs'));
  await setBlock(frame, 400);
  await settle(frame, page);
  assert.equal((await msgs(page)).length, before);
  await frame.evaluate(() => history.replaceState(null, '', '?viewMode=story&id=demo--other'));
  // 新範例的高度跟換頁前送出的一樣（200）
  await setBlock(frame, 200);
  await settle(frame, page);
  assert.deepEqual((await msgs(page)).at(-1), { type: 'mendesky-ds:story-height', id: 'demo--other', height: 200 + PAD * 2 });
  await page.close();
});
