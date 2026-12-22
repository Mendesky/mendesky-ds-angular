// 範例回報自己的高度：本體文件網站把範例嵌在框（iframe）裡，框原本是固定高度，內容高過框就被切掉。
// 範例網站（Storybook）的單一範例被嵌進別人的頁面時，量出內容高度，用 postMessage 告訴外面的頁面，
// 外面收到後把框調成這個高度（本體 scripts/story-frame-height.mjs）。
//
// 訊息格式（兩個 repo 共用，改了要兩邊一起改）：
//   { type: 'mendesky-ds:story-height', id: '<範例代號，例如 button--default>', height: <內容高度，px，整數> }
// 送給任何 origin（'*'）：範例網站不知道外面是本機開發還是正式網站；內容只有範例代號和一個數字，
// 來源檢查由收的那一邊做。
//
// 補問：外面的頁面可能比範例晚開始收（範例先載入完、先送了高度，那一則就掉了），所以外面開始收時會問一次：
//   { type: 'mendesky-ds:story-height-request' }
// 範例收到後，不管高度有沒有變，都馬上量、再送一次目前的高度（不等下一個畫面更新，理由見下面「畫面外的框」）。只接受「外面那一頁」（window.parent）送來、格式正確的詢問；
// 回覆一樣只送給 window.parent，問的人如果不是外面那一頁，什麼都拿不到。
// 不檢查詢問的 origin：範例網站不知道外面是哪個網址（Firefox 沒有 location.ancestorOrigins），
// 而發送者已經確定是 window.parent。
//
// 畫面外的框：Safari（WebKit）把完全在畫面外的框的 requestAnimationFrame 壓到大約 10 秒一次，
// Safari 又沒有捲動錨定（overflow-anchor），框晚一步變高會把讀者正在看的段落推走（例如從「本頁內容」跳到頁面中段）。
// 所以內容變化時除了排下一個畫面更新，也排一個短計時器當備援，哪個先到就由哪個量；回應詢問則是收到就量。
// （用 Playwright 的 WebKit 實測過：只靠 requestAnimationFrame 時，畫面外的框畫出內容後 4 秒內都沒有回報。）
//
// 在 Storybook 自己的介面（管理介面）裡看單一範例時，預覽框的外面就是管理介面，這支程式也會啟動、把高度送給管理介面；
// 管理介面只認自己格式的訊息，會忽略它。
//
// 這支檔案不依賴 Node，範例網站的瀏覽器端（.storybook/preview.ts）直接用；測試在 story-height.browser.mjs。

export const STORY_HEIGHT_MESSAGE = 'mendesky-ds:story-height';
export const STORY_HEIGHT_REQUEST = 'mendesky-ds:story-height-request';

/** 內容變化後，等下一個畫面更新最多等多久（ms）；畫面外的框在 Safari 裡等不到畫面更新時，由這個計時器量 */
export const REPORT_FALLBACK_MS = 100;

/**
 * 範例內容的高度（px，無條件進位）：範例根節點的內容，加上 body 底下其他看得到、不是固定定位的元素
 * （例如範例自己用絕對定位掛在 body 底下的東西），再加上 body 的下內距、下外距與橫向捲軸的高度。
 * 不量整頁的捲動高度：範例網站的 html、body 高度是 100%，整頁高度最少等於框的高度，用它量的話框變高後就縮不回來。
 * 固定定位（position: fixed）的元素不算：它們跟著框（視窗）走，算進去會跟框的高度互相拉扯。
 * DS 的浮層（下拉選單、日期選擇等）搬到 body 後都是固定定位，所以打開浮層不會讓框變高；
 * 有浮層的範例，嵌入的人要照「打開時的高度」設框的 height（本體 site/guide/contributing.md）。
 * 說明頁（#storybook-docs）不算：單一範例模式下它不顯示，這裡再排除一次，免得說明頁的內容被算進來。
 */
export function measureStoryHeight(doc) {
  const view = doc.defaultView;
  const body = doc.body;
  if (!view || !body) return 0;
  const root = doc.getElementById('storybook-root');
  const candidates = [root, ...Array.from(body.children).filter((el) => el !== root && el.id !== 'storybook-docs')];
  let bottom = 0;
  for (const el of candidates) {
    // 沒畫出來的（display: none，例如 Storybook 沒在用的載入中、錯誤畫面，以及 script、style 這類本來就不顯示的標籤）不算
    if (!el || el.getClientRects().length === 0) continue;
    if (view.getComputedStyle(el).position === 'fixed') continue;
    // scrollHeight：連同超出這個元素的子元素（例如往下展開的絕對定位浮層）一起算
    bottom = Math.max(bottom, el.getBoundingClientRect().top + view.scrollY + el.scrollHeight);
  }
  const style = view.getComputedStyle(body);
  // 內容比框寬時，框底部有橫向捲軸，它佔掉的高度也要給
  const scrollbar = Math.max(0, view.innerHeight - doc.documentElement.clientHeight);
  return Math.ceil(bottom + (parseFloat(style.paddingBottom) || 0) + (parseFloat(style.marginBottom) || 0) + scrollbar);
}

/**
 * 被嵌進別人的頁面、而且是單一範例（viewMode=story）時，開始回報高度；回傳停止回報的函式。
 * 不是被嵌入（頂層視窗）、或一開始是說明頁，回傳 null，什麼都不做。
 * 內容變化（DOM 變動、尺寸變化，例如展開收合、字型載入、框變寬變窄）時重新量；
 * 同一個畫面更新裡只量一次，高度沒變就不送；外面的頁面詢問時，馬上量，高度沒變也再送一次。
 * 範例代號與是不是單一範例，每次送之前從網址重讀：Storybook 管理介面換範例時不重新載入框，只改網址；
 * 換到說明頁就不送。
 */
export function startStoryHeightReporter(win) {
  if (!win || win.parent === win) return null;
  const params = () => new URLSearchParams(win.location.search);
  if (params().get('viewMode') !== 'story') return null;
  const doc = win.document;
  let last = -1;
  let lastId = null;
  let frame = 0;
  let timer = 0;
  const report = () => {
    if (frame) win.cancelAnimationFrame(frame);
    if (timer) win.clearTimeout(timer);
    frame = 0;
    timer = 0;
    const now = params();
    if (now.get('viewMode') !== 'story') return;
    const height = measureStoryHeight(doc);
    const id = now.get('id') ?? '';
    // 高度沒變、範例也沒換就不送；原地換成另一支範例時，高度剛好一樣也要送一次新代號
    if (height === last && id === lastId) return;
    last = height;
    lastId = id;
    win.parent.postMessage({ type: STORY_HEIGHT_MESSAGE, id, height }, '*');
  };
  // 下一個畫面更新量；畫面外的框等不到畫面更新時，由計時器量（哪個先到就用哪個，另一個取消）
  const schedule = () => {
    if (frame || timer) return;
    frame = win.requestAnimationFrame(report);
    timer = win.setTimeout(report, REPORT_FALLBACK_MS);
  };
  // 尺寸變化：範例根節點（字型載入、框變寬變窄造成的折行）與 body（框的寬度）
  const resize = new win.ResizeObserver(schedule);
  const root = doc.getElementById('storybook-root');
  if (root) resize.observe(root);
  resize.observe(doc.body);
  // DOM 變動：範例晚一點才畫出來、展開收合、body 底下新增元素
  const mutation = new win.MutationObserver(schedule);
  mutation.observe(doc.body, { childList: true, subtree: true, attributes: true, characterData: true });
  // 補問：外面那一頁開始收的時候問一次，馬上量，高度沒變也要再送
  const onRequest = (event) => {
    if (event.source !== win.parent) return;
    const data = event.data;
    if (!data || typeof data !== 'object' || data.type !== STORY_HEIGHT_REQUEST) return;
    last = -1;
    report();
  };
  win.addEventListener('message', onRequest);
  schedule();
  return () => {
    win.removeEventListener('message', onRequest);
    resize.disconnect();
    mutation.disconnect();
    if (frame) win.cancelAnimationFrame(frame);
    if (timer) win.clearTimeout(timer);
    frame = 0;
    timer = 0;
  };
}
