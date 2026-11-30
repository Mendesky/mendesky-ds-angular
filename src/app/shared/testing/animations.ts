/**
 * 把頁面上正在跑的 CSS 動畫直接跳到結尾。
 *
 * 彈出元件打開時有 150ms 的縮放進場（0.9 → 1，styles/_popover-motion.scss），
 * 動畫第一幀量到的寬高、位置是縮小的。要量面板的實際尺寸或位置時，先呼叫這個。
 */
export function finishAnimations(): void {
  document.getAnimations().forEach((a) => a.finish());
}
