import { DestroyRef, NgZone, inject } from '@angular/core';

/**
 * 等「這次狀態改變」畫到畫面上之後再執行 fn（聚焦新出現的格子、量新內容的高度、把剛畫出來的面板搬到 body）。
 *
 * 為什麼是兩層 requestAnimationFrame：使用端的 app 可能開了合併檢查（eventCoalescing）。
 * 開了之後，事件處理完不會馬上更新畫面，而是在下一個 rAF 才更新。事件裡排的單層 rAF 比那次更新還早執行，
 * setTimeout(0) 也常常比它早，兩者都會讀到舊畫面。第二層 rAF 一定在那次更新之後。沒開合併檢查時畫面在事件結束時
 * 就更新了，兩層 rAF 會比需要的晚一幀才執行：聚焦這類動作晚一幀沒有差別；量高度、定位這類動作，
 * 晚一幀就會先畫出一幀錯的位置，要另外在下一幀（單層 rAF）先修一次。
 *
 * 不用 Angular 的 afterNextRender：17.3 只在整個 app 更新畫面（ApplicationRef.tick）時才執行它，
 * 使用端或測試只更新元件自己的畫面（detectChanges）時永遠不會執行。
 *
 * 給了 zone 時，兩層 rAF 都排在 Angular zone 外（等待本身不觸發整個 app 的畫面檢查），只有 fn 回到 zone 內執行。
 * 回傳取消函式。元件裡請用 {@link injectRunAfterRender}，它會在元件銷毀時自動取消。
 */
export function runAfterRender(fn: () => void, zone?: NgZone): () => void {
  let id = 0;
  let cancelled = false;
  const schedule = (): void => {
    id = requestAnimationFrame(() => {
      if (cancelled) return;
      id = requestAnimationFrame(() => {
        if (cancelled) return;
        if (zone) zone.run(fn);
        else fn();
      });
    });
  };
  if (zone) zone.runOutsideAngular(schedule);
  else schedule();
  return () => {
    cancelled = true;
    cancelAnimationFrame(id);
  };
}

/**
 * 元件用的 runAfterRender：要在注入環境（欄位初始值）呼叫一次，拿回排程函式。
 * - 兩層 rAF 在 Angular zone 外，只有 callback 回到 zone 內。
 * - 元件銷毀時取消所有還沒執行的 callback（兩幀內被關掉的面板，不會去聚焦已銷毀的元素）。
 * - 排程函式回傳單次的取消函式。
 */
export function injectRunAfterRender(): (fn: () => void) => () => void {
  const zone = inject(NgZone);
  const pending = new Set<() => void>();
  let destroyed = false;
  inject(DestroyRef).onDestroy(() => {
    destroyed = true;
    for (const cancel of pending) cancel();
    pending.clear();
  });
  return (fn) => {
    if (destroyed) return () => {};
    const cancel = runAfterRender(() => {
      pending.delete(cancel);
      fn();
    }, zone);
    pending.add(cancel);
    return () => {
      pending.delete(cancel);
      cancel();
    };
  };
}
