import { NgZone, inject } from '@angular/core';
import { REMOVE_STYLES_ON_COMPONENT_DESTROY } from '@angular/platform-browser';

/** 關閉動畫期間加在面板上的 class。樣式由 styles/_popover-motion.scss 的 popover-leave 提供 */
export const OVERLAY_LEAVING_CLASS = 'ds-overlay-leaving';

/** 動畫沒有觸發 animationend（樣式不見、被別的樣式蓋掉）時，最晚多久移除面板 */
export const OVERLAY_LEAVE_FALLBACK_MS = 300;

/** 放回頁面之後、開始播之前，給呼叫端補上複製不到的狀態（例如捲動位置） */
export type OverlayLeavePrepare = (el: HTMLElement) => void;

/** fallbackMs：動畫比 OVERLAY_LEAVE_FALLBACK_MS 長或一樣長的，要自己給更久的保底時間，不然會提早被移除 */
export type PlayOverlayLeave = (el: HTMLElement, prepare?: OverlayLeavePrepare, fallbackMs?: number) => void;

/**
 * 取得「播關閉動畫」的函式；這個應用程式不能播時回傳 null。要在建構子或欄位初始值呼叫（需要注入環境）。
 *
 * 面板關閉時元件已經銷毀，或面板裡的子元件（例如變數面板裡的下拉選單）跟著銷毀。Angular 17 預設
 * （REMOVE_STYLES_ON_COMPONENT_DESTROY = true）會在某種元件最後一個實例銷毀時把它的樣式從頁面拿掉，
 * 這時把面板留在畫面上可能只剩沒有樣式的內容。所以只有使用端把這個設定改成 false 時才播；沒改就照舊直接移除。
 * 看設定、不看當下樣式在不在：同一種元件頁面上還有別的實例時也一樣，行為固定。
 *
 * 動畫的監聽與保底計時放在 Angular zone 外，播完移除面板不會多觸發整頁變更偵測。
 */
export function injectOverlayLeave(): PlayOverlayLeave | null {
  if (inject(REMOVE_STYLES_ON_COMPONENT_DESTROY, { optional: true }) !== false) return null;
  const zone = inject(NgZone);
  return (el, prepare, fallbackMs) => zone.runOutsideAngular(() => playOverlayLeave(el, prepare, fallbackMs));
}

/**
 * 面板關閉時播縮回動畫，播完再移除。一般不直接呼叫，用 injectOverlayLeave() 拿到的函式。
 *
 * 呼叫時機：元件銷毀（或面板被 @if 拿掉）的同一輪。Angular 拿掉元素與呼叫 ngOnDestroy 的先後
 * 不保證，所以等這一輪跑完（microtask）再看：
 * - 元素已經不在頁面上 → 放回 body 原來的位置（inline 的 top／left 還在），播動畫
 * - 元素還在 body 上 → 直接在原地播
 * - 元素還在別的父層（沒有搬到 body 的面板）→ 不處理，交給 Angular
 *
 * 播放期間面板不能操作、報讀軟體讀不到，也不留 id 與 data-testid（避免跟馬上重開的新面板撞名）。
 */
export function playOverlayLeave(el: HTMLElement, prepare?: OverlayLeavePrepare, fallbackMs = OVERLAY_LEAVE_FALLBACK_MS): void {
  queueMicrotask(() => {
    if (el.isConnected && el.parentNode !== document.body) return;
    if (!el.isConnected) document.body.appendChild(el);
    el.classList.add(OVERLAY_LEAVING_CLASS);
    el.setAttribute('aria-hidden', 'true');
    el.setAttribute('inert', '');
    for (const attr of ['id', 'data-testid']) {
      el.removeAttribute(attr);
      el.querySelectorAll(`[${attr}]`).forEach((n) => n.removeAttribute(attr));
    }
    prepare?.(el);
    // 播完或時間到，先到的那個移除面板，並取消另一個
    const finish = () => {
      el.removeEventListener('animationend', onEnd);
      clearTimeout(timer);
      el.remove();
    };
    const onEnd = (e: AnimationEvent) => { if (e.target === el) finish(); };
    el.addEventListener('animationend', onEnd);
    const timer = setTimeout(finish, fallbackMs);
  });
}
