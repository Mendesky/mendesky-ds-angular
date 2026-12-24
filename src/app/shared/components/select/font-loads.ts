import { NgZone } from '@angular/core';

export interface FontLoadWatch {
  /** 停止監聽 */
  stop(): void;
  /** 剛量完字時呼叫：如果還有字型在載入，等全部載完再呼叫一次 onLoaded（已經在等就不重複排） */
  recheck(): void;
}

/**
 * 字型載入完就呼叫 onLoaded（量字的元件用：字型換了，量出來的寬度就變了）。
 *
 * 兩條路一起看：
 * - document.fonts 的 loadingdone 事件：網頁之後才載入的字型。
 * - document.fonts.ready：開始監聽時、每次量完字時，還有字型在載入，就等全部載完再呼叫一次。
 *   WebKit 用程式（FontFace.load）載入字型時不發 loadingdone（2026-12-21 原型實測），只靠事件會漏。
 * 監聽與等待都在 Angular zone 外：本身不觸發整頁的畫面檢查，onLoaded 自己決定要不要更新畫面。
 * fonts 預設是這一頁的 document.fonts；null 表示這個環境沒有（什麼都不做）。
 */
export function watchFontLoads(
  onLoaded: () => void,
  zone: NgZone,
  fonts: FontFaceSet | null = typeof document !== 'undefined' ? document.fonts ?? null : null,
): FontLoadWatch {
  if (!fonts) return { stop() {}, recheck() {} };
  let stopped = false;
  let waiting = false;
  const handler = () => { if (!stopped) onLoaded(); };
  const recheck = () => {
    if (stopped || waiting || fonts.status !== 'loading') return;
    waiting = true;
    zone.runOutsideAngular(() => fonts.ready.then(() => {
      waiting = false;
      handler();
    }));
  };
  zone.runOutsideAngular(() => fonts.addEventListener('loadingdone', handler));
  recheck();
  return {
    stop() {
      stopped = true;
      fonts.removeEventListener('loadingdone', handler);
    },
    recheck,
  };
}
