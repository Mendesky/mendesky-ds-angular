/**
 * 這個按鍵是不是輸入法選字中的（注音、拼音按 Enter 確定、↑↓ 挑字、Esc 取消）。
 * Safari 確定選字的 Enter 已經不算選字中（isComposing 是 false），只看得出 keyCode 229，兩個都要看。
 */
export function isImeKey(event: KeyboardEvent): boolean {
  return event.isComposing || event.keyCode === 229;
}

/**
 * 輸入框的 keydown 開頭用：選字中的按鍵交給輸入法，回傳 true 時元件不處理。
 * Enter、Esc 另外不往外傳：外層的表單會誤送出、對話框會跟著關。有的瀏覽器選字時 key 是 "Process"，所以也看 code
 */
export function yieldToIme(event: KeyboardEvent): boolean {
  if (!isImeKey(event)) return false;
  if (event.key === 'Enter' || event.key === 'Escape' || ['Enter', 'NumpadEnter', 'Escape'].includes(event.code)) {
    event.stopPropagation();
  }
  return true;
}
