/**
 * 畫面更新之後做一件事（給裁中間的重裁用）：排下一幀（requestAnimationFrame），同時排一個 100ms 的計時器當備援，
 * 哪個先到就由哪個做，另一個取消。回傳取消函式：停止或銷毀時呼叫，兩個都會清掉。
 *
 * 為什麼要計時器：WebKit（Safari）把完全在畫面外的框（iframe）的 requestAnimationFrame 壓到大約 10 秒一次。
 * 範例嵌在文件網站的框裡、框在畫面外時，只靠下一幀的話，選取框一直不裁中間；捲進畫面後才裁，
 * 會先看到裁後面、再跳成裁中間（2026-12-22 用 Playwright WebKit 量到：畫面外 4 秒都沒裁）。
 * 畫面上看得到時，下一幀大約 16ms 就到，計時器用不到。
 */
export const FRAME_FALLBACK_MS = 100;

export function afterNextFrame(run: () => void): () => void {
  let done = false;
  let frame = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const cancel = () => {
    done = true;
    cancelAnimationFrame(frame);
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const go = () => {
    if (done) return;
    cancel();
    run();
  };
  frame = requestAnimationFrame(go);
  timer = setTimeout(go, FRAME_FALLBACK_MS);
  return cancel;
}
