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
// 範例收到後，不管高度有沒有變，都再送一次目前的高度。只接受「外面那一頁」（window.parent）送來、格式正確的詢問；
// 回覆一樣只送給 window.parent，問的人如果不是外面那一頁，什麼都拿不到。
// 不檢查詢問的 origin：範例網站不知道外面是哪個網址（Firefox 沒有 location.ancestorOrigins），
// 而發送者已經確定是 window.parent。
//
// 這支檔案不依賴 Node，範例網站的瀏覽器端（.storybook/preview.ts）直接用；測試在 story-height.browser.mjs。

export const STORY_HEIGHT_MESSAGE = 'mendesky-ds:story-height';
export const STORY_HEIGHT_REQUEST = 'mendesky-ds:story-height-request';

/** 不算內容的 body 子元素：說明頁（只在說明頁模式出現）與不佔版面的標籤 */
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'TEMPLATE', 'NOSCRIPT']);

/**
 * 範例內容的高度（px，無條件進位）：範例根節點的內容，加上掛在 body 底下的浮層，再加上 body 的下內距與下外距。
 * 不量整頁的捲動高度：範例網站的 html、body 高度是 100%，整頁高度最少等於框的高度，用它量的話框變高後就縮不回來。
 * 固定定位（position: fixed）的元素不算：它們跟著框（視窗）走，算進去會跟框的高度互相拉扯。
 */
export function measureStoryHeight(doc) {
  const view = doc.defaultView;
  const body = doc.body;
  if (!view || !body) return 0;
  const root = doc.getElementById('storybook-root');
  const candidates = [root, ...Array.from(body.children).filter((el) => el !== root && !SKIP_TAGS.has(el.tagName) && el.id !== 'storybook-docs')];
  let bottom = 0;
  for (const el of candidates) {
    // 沒畫出來的（display: none，例如 Storybook 沒在用的載入中、錯誤畫面）不算
    if (!el || el.getClientRects().length === 0) continue;
    if (view.getComputedStyle(el).position === 'fixed') continue;
    // scrollHeight：連同超出這個元素的子元素（例如往下展開的絕對定位浮層）一起算
    bottom = Math.max(bottom, el.getBoundingClientRect().top + view.scrollY + el.scrollHeight);
  }
  const style = view.getComputedStyle(body);
  return Math.ceil(bottom + (parseFloat(style.paddingBottom) || 0) + (parseFloat(style.marginBottom) || 0));
}

/**
 * 被嵌進別人的頁面、而且是單一範例（viewMode=story）時，開始回報高度；回傳停止回報的函式。
 * 不是被嵌入（頂層視窗）、或是說明頁，回傳 null，什麼都不做。
 * 內容變化（DOM 變動、尺寸變化，例如展開收合、字型載入、框變寬變窄）時重新量；
 * 同一個畫面更新裡只量一次，高度沒變就不送；外面的頁面詢問時，高度沒變也再送一次。
 */
export function startStoryHeightReporter(win) {
  if (!win || win.parent === win) return null;
  const params = new URLSearchParams(win.location.search);
  if (params.get('viewMode') !== 'story') return null;
  const id = params.get('id') ?? '';
  const doc = win.document;
  let last = -1;
  let frame = 0;
  const report = () => {
    frame = 0;
    const height = measureStoryHeight(doc);
    if (height === last) return;
    last = height;
    win.parent.postMessage({ type: STORY_HEIGHT_MESSAGE, id, height }, '*');
  };
  const schedule = () => {
    if (!frame) frame = win.requestAnimationFrame(report);
  };
  // 尺寸變化：範例根節點（字型載入、框變寬變窄造成的折行）與 body（框的寬度）
  const resize = new win.ResizeObserver(schedule);
  const root = doc.getElementById('storybook-root');
  if (root) resize.observe(root);
  resize.observe(doc.body);
  // DOM 變動：範例晚一點才畫出來、展開收合、浮層搬到 body
  const mutation = new win.MutationObserver(schedule);
  mutation.observe(doc.body, { childList: true, subtree: true, attributes: true, characterData: true });
  // 補問：外面那一頁開始收的時候問一次，高度沒變也要再送
  const onRequest = (event) => {
    if (event.source !== win.parent) return;
    const data = event.data;
    if (!data || typeof data !== 'object' || data.type !== STORY_HEIGHT_REQUEST) return;
    last = -1;
    schedule();
  };
  win.addEventListener('message', onRequest);
  schedule();
  return () => {
    win.removeEventListener('message', onRequest);
    resize.disconnect();
    mutation.disconnect();
    if (frame) win.cancelAnimationFrame(frame);
    frame = 0;
  };
}
