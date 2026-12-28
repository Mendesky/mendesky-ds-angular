/**
 * 把頁面上正在跑的 CSS 動畫與轉場（transition）直接跳到結尾。
 *
 * 彈出元件打開時有 150ms 的縮放進場（0.9 → 1，styles/_popover-motion.scss），
 * 動畫第一幀量到的寬高、位置是縮小的。要量面板的實際尺寸或位置時，先呼叫這個。
 * 換色的轉場也一樣：要量轉場結束後的顏色，改完狀態就呼叫這個，不要用 setTimeout 等。
 * 動畫、轉場只在瀏覽器畫畫面時往前走；等待期間剛好沒畫畫面（CI 機器忙），量到的就還是起點的值（2026-12-29 v0.26.1 CI 偶發紅）。
 */
export function finishAnimations(): void {
  // 無限循環的動畫（轉圈、骨架屏）沒有結尾，finish() 會丟錯；跳過它們
  document.getAnimations()
    .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
    .forEach((a) => a.finish());
}
