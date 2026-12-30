/**
 * 每個測試結束後，替測試把按著的鍵放開。寫在最外層，所有測試檔都會跑到。
 *
 * Action Menu、日期選擇器、按鈕群組、行內編輯用鍵盤操作後，會在 window／document 攔住同一個鍵的連發，直到放開為止。
 * 測試常常只送按下、不送放開，攔截就留到下一個測試：下一個測試送連發的 Esc 時收不到，
 * 結果跟測試順序有關（2026-12-30：modal-shell-busy.spec.ts 因此時好時壞）。
 * 不用 window 的 blur 收：menu-context.ts 會記成「離開過視窗」，又影響到下一個測試。
 */
const HELD_KEYS = ['Escape', 'Enter', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

afterEach(() => {
  for (const key of HELD_KEYS) document.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
});
