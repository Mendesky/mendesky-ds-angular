/**
 * 從現在到放開 key 之前，吃掉這個鍵的連發（keydown 的 repeat 為 true）：不執行預設動作、也不再傳下去。
 * 放開那一下也取消預設動作（空白鍵在按鈕上是放開時才按下去）。焦點離開視窗、或沒收到放開就又按了一次時停止。
 * 在 NgZone 外呼叫，等待期間的按鍵才不會觸發整個 app 的畫面檢查
 */
export function swallowRepeatsUntilKeyup(key: string): void {
  const stop = (): void => {
    window.removeEventListener('keydown', onKeydown, true);
    window.removeEventListener('keyup', onKeyup, true);
    window.removeEventListener('blur', stop);
  };
  const onKeydown = (e: KeyboardEvent): void => {
    if (e.key !== key) return;
    if (!e.repeat) {
      stop();
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const onKeyup = (e: KeyboardEvent): void => {
    if (e.key !== key) return;
    e.preventDefault();
    stop();
  };
  window.addEventListener('keydown', onKeydown, true);
  window.addEventListener('keyup', onKeyup, true);
  window.addEventListener('blur', stop);
}
