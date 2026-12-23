// 冒煙測試腳本本身的測試（需要瀏覽器，所以不放進 `npm run test:scripts`；CI 的 smoke job 會跑）。
// 用法：node --test scripts/smoke-storybook.browser.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { smokeStorybook } from './smoke-storybook.mjs';

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), '__fixtures__', 'smoke');

test('每頁都畫出內容、沒有錯誤 → 通過', async () => {
  const result = await smokeStorybook(path.join(fixtures, 'ok'));
  assert.equal(result.visited, 2);
  assert.deepEqual(result.failures, []);
});

test('有一頁丟錯 → 失敗並指出哪一頁；畫不出來的範例也沒量到高度，少量的組數一起列出', async () => {
  const result = await smokeStorybook(path.join(fixtures, 'bad'), { timeout: 3000 });
  assert.equal(result.failures.length, 2, result.failures.join('\n'));
  assert.match(result.failures[0], /^demo--bad：/);
  assert.match(result.failures[1], /高度應該量 2 組.*實際只量了 1 組/);
});

test('一頁都沒有 → 失敗', async () => {
  const result = await smokeStorybook(path.join(fixtures, 'empty'));
  assert.equal(result.visited, 0);
  assert.equal(result.failures.length, 1);
  assert.match(result.failures[0], /0 頁/);
});

test('說明頁有沒換掉的 #元件id → 失敗並指出是哪個；程式碼、色碼、網址裡的 # 不算', async () => {
  const result = await smokeStorybook(path.join(fixtures, 'refs'), { refIds: ['button', 'select'] });
  assert.equal(result.failures.length, 1);
  assert.match(result.failures[0], /demo--docs/);
  assert.match(result.failures[0], /#button/);
  assert.doesNotMatch(result.failures[0], /#select|#fff/);
});

test('說明頁的 #元件id 都換掉了 → 通過', async () => {
  const result = await smokeStorybook(path.join(fixtures, 'ok'), { refIds: ['button'] });
  assert.deepEqual(result.failures, []);
});

test('要檢查 #元件id 卻拿不到任何元件 id → 失敗，不能當成沒有殘留', async () => {
  const result = await smokeStorybook(path.join(fixtures, 'ok'), { refIds: [] });
  assert.equal(result.failures.length, 1);
  assert.match(result.failures[0], /元件 id/);
});

// ── 規格第 2 版欄位（部位、狀態、可以／不要這樣做、無障礙） ──────────
// 規格由參數傳入（fixture 沒有安裝本體套件）；fixture 的說明頁照 demoSpec 畫
const demoSpec = {
  id: 'demo',
  anatomy: [
    { name: '外框', description: '可以點的範圍' },
    { name: '文字', description: '說明這個操作' },
  ],
  states: [{ name: '停用', description: '灰底灰字' }],
  dos: [{ text: '需要撐滿寬度時用 fullWidth', story: 'full-width' }],
  donts: [{ text: '不要在裡面放另一個可以點的東西' }],
  a11y: { keyboard: ['Tab 移到元件'], aria: ['用原生 button 元素'] },
};
// 沒有第 2 版欄位的元件
const plainSpec = { id: 'plain', notes: [] };

test('「可以／不要這樣做」嵌入的範例在窄視窗出現橫向捲軸 → 失敗，指出範例；沒有被嵌入的範例不查', async () => {
  // 本體文件網站把這些範例嵌在半欄寬的框裡，最窄約 240px
  const result = await smokeStorybook(path.join(fixtures, 'narrow-overflow'), { specs: [demoSpec] });
  assert.equal(result.visited, 3);
  assert.equal(result.failures.length, 1, result.failures.join('\n'));
  assert.match(result.failures[0], /^demo--full-width：.*240px.*橫向捲軸/);
  // 規格引用的範例（full-width）要真的量過
  assert.equal(result.narrowChecked, 1);
});

// 上下方向：「可以／不要這樣做」的範例各用 240、413px 寬嵌進 140px 高的框，其他範例用 688px 寬嵌進 120px 高的框，照回報調高後檢查
const heightSpec = {
  id: 'demo',
  dos: ['fits', 'settles', 'silent', 'short', 'late', 'tall'].map((story) => ({ text: '示範項目', story })),
  donts: ['grows', 'fixed-out'].map((story) => ({ text: '示範項目', story })),
};
const forStory = (failures, story) => failures.filter((f) => f.startsWith(`demo--${story}：`));

test('嵌入的範例上下被切的各種情況 → 各自失敗並指出範例與寬度；回報正確的範例通過', async () => {
  const { failures, heightChecked } = await smokeStorybook(path.join(fixtures, 'height'), { specs: [heightSpec], heightTimeout: 1500 });
  // 「可以／不要這樣做」8 支 × 2 種寬度，加上沒被嵌入的 7 支各 1 組，都量過
  assert.equal(heightChecked, 8 * 2 + 7);
  assert.deepEqual(forStory(failures, 'fits'), []);
  assert.deepEqual(forStory(failures, 'plain'), []);
  // 沒被「可以／不要這樣做」嵌入的範例：固定定位的元素在框外、超過 1000px 都不查
  assert.deepEqual(forStory(failures, 'loose'), []);
  // 回報一直小幅跳動、但都比框原本矮：框不動，不算不收斂
  assert.deepEqual(forStory(failures, 'spin'), []);
  // 第一次回報偏高、調高後改正的範例：多調一輪就收斂，不算失敗
  assert.deepEqual(forStory(failures, 'settles'), []);
  const expects = {
    silent: /240px 寬的框裡，1\.5 秒內沒有收到範例回報的高度.*413px 寬的框裡，1\.5 秒內沒有收到/,
    short: /240px 寬的框裡，框照回報的 \d+px 調成 \d+px 後仍有上下捲動.*413px/,
    grows: /240px 寬的框裡，照回報調了 5 次高度還在變（(\d+ → ){5}\d+px）：高度沒有收斂.*413px/,
    'fixed-out': /240px 寬的框裡，框照回報的 \d+px 調成 \d+px 後，固定定位的元素超出框：div（上 500、下 520）.*413px/,
    // 範例晚畫出來：要等 Storybook 的渲染階段到 completed 才量，不能拿第一則或空殼判定沒被切
    late: /240px 寬的框裡，框照回報的 32px 調成 140px 後仍有上下捲動.*413px 寬的框裡，框照回報的 32px 調成 140px 後仍有上下捲動/,
    tall: /240px 寬的框裡，內容高 1132px，超過本體文件網站框的上限 1000px.*413px/,
    // 沒被「可以／不要這樣做」嵌入的範例也要查收斂（元件頁「用法」分頁、指南文章會嵌）
    vh: /^demo--vh：.*688px 寬的框裡，照回報調了 5 次高度還在變.*高度沒有收斂/,
    // 嵌進框裡一直沒畫完、或渲染出錯：量不到高度，不能當成通過
    frameless: /^demo--frameless：嵌在 688px 寬的框裡，1\.5 秒內範例沒有畫完，高度沒有量（沒有還沒回應的請求）$/,
    broken: /^demo--broken：嵌在 688px 寬的框裡，範例畫的時候出錯，高度沒有量$/,
    // 回報少算、內容比用法分頁的 260 矮：框用指南最小的 120 當最小值才查得到
    small: /^demo--small：嵌在 688px 寬的框裡，框照回報的 162px 調成 162px 後仍有上下捲動/,
  };
  for (const [story, re] of Object.entries(expects)) {
    const got = forStory(failures, story);
    assert.equal(got.length, 1, `demo--${story} 應該失敗：\n${failures.join('\n')}`);
    assert.match(got[0], re);
  }
  // 每支範例只會有自己那一種問題，不會誤報別的
  assert.doesNotMatch(forStory(failures, 'short')[0], /收斂|固定定位|沒有收到/);
  assert.doesNotMatch(forStory(failures, 'fixed-out')[0], /上下捲動|收斂|沒有收到/);
});

test('嵌入的範例回報正確、沒有被切 → 不因為上下方向失敗，量過的組數＝範例數 × 2', async () => {
  const result = await smokeStorybook(path.join(fixtures, 'v2-ok'), { specs: [demoSpec] });
  assert.equal(result.heightChecked, 2);
  assert.deepEqual(result.failures, []);
});

test('嵌入的範例畫不出來、高度沒量到 → 少量的組數也要算失敗，不能當成通過', async () => {
  const spec = { id: 'demo', dos: [{ text: '示範項目', story: 'bad' }] };
  const result = await smokeStorybook(path.join(fixtures, 'bad'), { specs: [spec], heightTimeout: 1500 });
  // 只有沒被嵌入、畫得出來的 demo--default 量到
  assert.equal(result.heightChecked, 1);
  assert.ok(result.failures.some((f) => /高度應該量 3 組.*實際只量了 1 組/.test(f)), result.failures.join('\n'));
});

test('「可以／不要這樣做」引用的範例一個都對不上範例網站 → 失敗，不能當成窄視窗都沒問題', async () => {
  const spec = { ...demoSpec, dos: [{ text: '需要撐滿寬度時用 fullWidth', story: 'gone' }] };
  const result = await smokeStorybook(path.join(fixtures, 'narrow-overflow'), { specs: [spec] });
  assert.equal(result.narrowChecked, 0);
  // 一個範例都沒量到，但說明頁的範例連結檢查會指出規格的範例在範例網站找不到，整體不會通過
  assert.ok(result.failures.some((f) => /demo--gone/.test(f)), result.failures.join('\n'));
});

test('第 2 版欄位每一區的標題、項數、順序、無障礙分類都跟規格一樣，範例連結掛在對的項目、連到範例網站裡的範例 → 通過', async () => {
  const result = await smokeStorybook(path.join(fixtures, 'v2-ok'), { specs: [demoSpec, plainSpec], refIds: ['button'] });
  assert.equal(result.visited, 2);
  assert.deepEqual(result.failures, []);
});

test('說明頁少畫一項、範例連到範例網站沒有的範例、第 2 版區塊留下沒換的 #元件id → 失敗並指出哪一頁哪一區', async () => {
  const result = await smokeStorybook(path.join(fixtures, 'v2-bad'), { specs: [demoSpec], refIds: ['button'] });
  assert.equal(result.failures.length, 1, result.failures.join('\n'));
  const [failure] = result.failures;
  assert.match(failure, /^demo--docs：/);
  assert.match(failure, /「部位」規格有 2 項，頁面畫出 1 項/);
  assert.match(failure, /「可以這樣做、不要這樣做」連到範例網站沒有的範例 demo--full-width/);
  // 未翻譯檢查掃整頁文字，第 2 版區塊也在內
  assert.match(failure, /沒換掉的元件代號：#button/);
  // 畫對的區塊不列
  assert.doesNotMatch(failure, /「(狀態|可以這樣做|不要這樣做|無障礙)」/);
});

test('規格的範例代號在說明頁沒有畫出連結 → 失敗並指出哪一欄第幾項、該連到哪個範例', async () => {
  const spec = { ...demoSpec, donts: [{ text: '不要在裡面放另一個可以點的東西', story: 'nested' }] };
  const result = await smokeStorybook(path.join(fixtures, 'v2-ok'), { specs: [spec] });
  assert.equal(result.failures.length, 1, result.failures.join('\n'));
  assert.match(result.failures[0], /^demo--docs：「不要這樣做」第 1 項應連到範例 demo--nested，頁面沒有範例連結$/);
});

test('範例連結掛錯項（規格的範例在「不要這樣做」，頁面掛在「可以這樣做」）→ 失敗並指出兩邊各是哪一項', async () => {
  // 頁面照 demoSpec 畫（連結在「可以這樣做」第 1 項）；這裡的規格把範例移到「不要這樣做」第 1 項，範例 id 還在範例網站裡
  const spec = { ...demoSpec, dos: [{ text: '需要撐滿寬度時用 fullWidth' }], donts: [{ text: '不要在裡面放另一個可以點的東西', story: 'full-width' }] };
  const result = await smokeStorybook(path.join(fixtures, 'v2-ok'), { specs: [spec] });
  assert.equal(result.failures.length, 1, result.failures.join('\n'));
  const [failure] = result.failures;
  assert.match(failure, /「可以這樣做」第 1 項規格沒有範例，頁面卻連到 demo--full-width/);
  assert.match(failure, /「不要這樣做」第 1 項應連到範例 demo--full-width，頁面沒有範例連結/);
});

test('項數都對但內容畫錯（標題不見或文字不對、項目沒有文字、連結網址跟範例對不上、區塊順序不對、無障礙放錯分類）→ 失敗並逐一指出', async () => {
  const result = await smokeStorybook(path.join(fixtures, 'v2-wrong-page'), { specs: [demoSpec] });
  assert.equal(result.failures.length, 1, result.failures.join('\n'));
  const [failure] = result.failures;
  assert.match(failure, /^demo--docs：/);
  assert.match(failure, /規格有「狀態」，說明頁卻沒有這一區的標題（h2 data-testid="ds-doc-states"）/);
  assert.match(failure, /「可以這樣做、不要這樣做」的標題文字是「可以、不要」/);
  assert.match(failure, /「部位」第 2 項沒有文字/);
  assert.match(failure, /範例 demo--full-width 的連結網址是 \/story\/nope--nope，跟 data-story-id 對不上/);
  assert.match(failure, /區塊順序不對：說明頁是 部位 → 可以、不要 → 無障礙 → 範例，應該是 部位 → 可以、不要 → 範例 → 無障礙/);
  assert.match(failure, /「無障礙」的分類跟規格不同：規格是 網頁和 APP 都要做到／鍵盤 1 項、網頁專屬／ARIA 與 HTML 語意 1 項，頁面是 網頁和 APP 都要做到／鍵盤 2 項/);
  // 項數、連結的位置都對，不列
  assert.doesNotMatch(failure, /規格有 \d+ 項，頁面畫出|應連到範例|規格沒有範例/);
});

test('沒有第 2 版欄位的元件，說明頁畫了第 2 版區塊 → 失敗（不畫空標題）', async () => {
  // demo 的規格沒有第 2 版欄位，頁面卻畫了；other 只是讓「有第 2 版欄位的元件數」不是 0，它找不到說明頁另外報
  const result = await smokeStorybook(path.join(fixtures, 'v2-ok'), { specs: [{ id: 'demo', notes: [] }, { ...demoSpec, id: 'other' }] });
  const failure = result.failures.find((f) => f.startsWith('demo--docs：'));
  assert.ok(failure, result.failures.join('\n'));
  assert.match(failure, /規格沒有「部位」，說明頁卻畫了這一區的標題/);
  assert.match(failure, /「部位」規格有 0 項，頁面畫出 2 項/);
});

test('有第 2 版欄位的元件找不到說明頁（頁面沒有 data-ds-id）→ 失敗，不能當成沒問題', async () => {
  const result = await smokeStorybook(path.join(fixtures, 'v2-no-ds-id'), { specs: [demoSpec] });
  assert.equal(result.failures.length, 1, result.failures.join('\n'));
  assert.match(result.failures[0], /^demo：.*找不到 data-ds-id="demo" 的說明頁/);
});

test('範例網站只有範例、一個說明頁都沒有 → 失敗，不能當成沒問題', async () => {
  const result = await smokeStorybook(path.join(fixtures, 'v2-no-docs'), { specs: [demoSpec] });
  assert.equal(result.visited, 1);
  assert.equal(result.failures.length, 1, result.failures.join('\n'));
  assert.match(result.failures[0], /^demo：.*找不到 data-ds-id="demo" 的說明頁/);
});

test('說明頁的 data-ds-id 在規格裡找不到 → 失敗，不能當成沒問題', async () => {
  const result = await smokeStorybook(path.join(fixtures, 'v2-ok'), { specs: [{ ...demoSpec, id: 'other' }] });
  // demo 的說明頁對不到規格；規格的 other 也找不到說明頁
  assert.equal(result.failures.length, 2, result.failures.join('\n'));
  assert.match(result.failures[0], /^demo--docs：說明頁標的元件 demo（data-ds-id）在規格裡找不到，無法檢查第 2 版欄位$/);
  assert.match(result.failures[1], /^other：/);
});

test('要檢查第 2 版欄位卻拿不到任何元件規格 → 失敗，不能當成通過', async () => {
  const result = await smokeStorybook(path.join(fixtures, 'v2-ok'), { specs: [] });
  assert.equal(result.visited, 0);
  assert.equal(result.failures.length, 1);
  assert.match(result.failures[0], /沒有拿到任何元件規格/);
});

test('規格裡沒有任何元件有第 2 版欄位 → 失敗，不能當成通過', async () => {
  const result = await smokeStorybook(path.join(fixtures, 'v2-ok'), { specs: [plainSpec] });
  assert.equal(result.visited, 0);
  assert.equal(result.failures.length, 1);
  assert.match(result.failures[0], /沒有任何元件有第 2 版欄位/);
});

// ── 外部字型（Google Fonts） ──────────
// fixture 的頁首跟範例網站一樣先載字型樣式表，樣式表擋住後面的程式；fetchFont 模擬外部網路，不真的連 Google
// fixture 嵌進框裡時要看到 --fixture-font 才畫（見 fixture 的 iframe.html）
const FIXTURE_CSS = { status: 200, headers: { 'content-type': 'text/css; charset=utf-8' }, body: ':root { --fixture-font: 1; }' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('字型樣式表要比量高度的時限還久才回 → 逐頁那一輪先要到，量高度時不再等；整次執行只向外要一次', async () => {
  const urls = [];
  const fetchFont = async (route) => {
    urls.push(route.request().url());
    await sleep(2500);
    return FIXTURE_CSS;
  };
  // 量高度的時限 1.5 秒、字型 2.5 秒才回：每組都向外要的話，3 組都會「沒有畫完」
  const result = await smokeStorybook(path.join(fixtures, 'fonts'), { heightTimeout: 1500, fetchFont });
  assert.deepEqual(result.failures, []);
  assert.equal(result.heightChecked, 3);
  assert.deepEqual(urls, ['https://fonts.googleapis.com/css2?family=Fixture']);
});

test('字型要不到（回 503）→ 不留在快取裡，下一頁再向外要一次；要到之後其他頁與量高度都用快取', async () => {
  // 要不到的那一頁照舊算失敗（主控台的載入錯誤），這支只改「同一份字型要幾次」
  let calls = 0;
  const fetchFont = async () => {
    calls++;
    return calls === 1 ? { ...FIXTURE_CSS, status: 503 } : FIXTURE_CSS;
  };
  const result = await smokeStorybook(path.join(fixtures, 'fonts'), { fetchFont });
  assert.deepEqual(result.failures, ['demo--a：Failed to load resource: net::ERR_FAILED']);
  assert.equal(calls, 2);
  assert.equal(result.heightChecked, 3);
});

test('範例被一直不回的外部請求擋住、沒有畫完 → 失敗訊息列出還沒回應的網址', async () => {
  const fetchFont = (route) => (route.request().url().includes('Stall') ? new Promise(() => {}) : Promise.resolve(FIXTURE_CSS));
  const result = await smokeStorybook(path.join(fixtures, 'fonts-stall'), { heightTimeout: 1500, fetchFont });
  assert.equal(result.failures.length, 1, result.failures.join('\n'));
  assert.match(result.failures[0], /^demo--stall：.*沒有畫完，高度沒有量（還沒回應的請求：https:\/\/fonts\.googleapis\.com\/css2\?family=Stall）$/);
});
