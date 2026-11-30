import { inject } from '@angular/core';
import { REMOVE_STYLES_ON_COMPONENT_DESTROY } from '@angular/platform-browser';

/** 關閉動畫期間加在面板上的 class。樣式由 styles/_popover-motion.scss 的 popover-leave 提供 */
export const OVERLAY_LEAVING_CLASS = 'ds-overlay-leaving';

/** 動畫沒有觸發 animationend（樣式不見、被別的樣式蓋掉）時，最晚多久移除面板 */
export const OVERLAY_LEAVE_FALLBACK_MS = 300;

/**
 * 這個應用程式能不能播關閉動畫。要在建構子或欄位初始值呼叫（需要注入環境）。
 *
 * 面板關閉時元件已經銷毀。Angular 17 預設（REMOVE_STYLES_ON_COMPONENT_DESTROY = true）
 * 會在元件銷毀時把它的樣式從頁面拿掉，這時把面板留在畫面上只會看到沒有樣式的內容，
 * 所以只有使用端把這個設定改成 false 時才播；沒改就照舊直接移除。
 */
export function overlayLeaveEnabled(): boolean {
  return inject(REMOVE_STYLES_ON_COMPONENT_DESTROY, { optional: true }) === false;
}

/**
 * 面板關閉時播縮回動畫，播完再移除。
 *
 * 呼叫時機：元件銷毀（或面板被 @if 拿掉）的同一輪。Angular 拿掉元素與呼叫 ngOnDestroy 的先後
 * 不保證，所以等這一輪跑完（microtask）再看：
 * - 元素已經不在頁面上 → 放回 body 原來的位置（inline 的 top／left 還在），播動畫
 * - 元素還在 body 上 → 直接在原地播
 * - 元素還在別的父層（沒有搬到 body 的面板）→ 不處理，交給 Angular
 *
 * 播放期間面板不能操作、報讀軟體讀不到，也不留 id（避免跟馬上重開的新面板撞 id）。
 */
export function playOverlayLeave(el: HTMLElement): void {
  queueMicrotask(() => {
    if (el.isConnected && el.parentNode !== document.body) return;
    if (!el.isConnected) document.body.appendChild(el);
    el.classList.add(OVERLAY_LEAVING_CLASS);
    el.setAttribute('aria-hidden', 'true');
    el.setAttribute('inert', '');
    el.removeAttribute('id');
    el.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    // 播完或時間到，先到的那個移除面板，並取消另一個
    const finish = () => {
      el.removeEventListener('animationend', onEnd);
      clearTimeout(timer);
      el.remove();
    };
    const onEnd = (e: AnimationEvent) => { if (e.target === el) finish(); };
    el.addEventListener('animationend', onEnd);
    const timer = setTimeout(finish, OVERLAY_LEAVE_FALLBACK_MS);
  });
}
