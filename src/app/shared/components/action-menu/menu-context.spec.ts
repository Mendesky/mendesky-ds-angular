import { lastInputModality } from './menu-context';

/**
 * 最後一次操作是鍵盤還是滑鼠（2026-12-28 審查 2）。
 * 只按切視窗用的修飾鍵（Cmd、Option、Ctrl）不算改用鍵盤：Cmd+Tab、Alt+Tab 切到別的視窗時，頁面只收到修飾鍵按下，
 * Tab 被系統拿走；切回來時瀏覽器把焦點還給原本的元素，若算成鍵盤，用滑鼠點過的按鈕會跳出「用鍵盤移到時」才有的提示
 */
describe('menu-context — lastInputModality', () => {
  const pointer = () => document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true }));
  const key = (k: string) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));

  for (const k of ['Meta', 'Alt', 'Control', 'OS', 'AltGraph']) {
    it(`只按 ${k}：還是滑鼠`, () => {
      pointer();
      key(k);
      expect(lastInputModality()).toBe('pointer');
    });
  }

  it('按一般的鍵（Tab、字母、Esc）：算鍵盤', () => {
    for (const k of ['Tab', 'a', 'Escape']) {
      pointer();
      key(k);
      expect(lastInputModality()).withContext(k).toBe('keyboard');
    }
  });

  it('按住修飾鍵再按一般的鍵（Cmd+C）：算鍵盤', () => {
    pointer();
    key('Meta');
    key('c');
    expect(lastInputModality()).toBe('keyboard');
  });

  it('只按 Shift：算鍵盤（不用來切視窗，照舊）', () => {
    pointer();
    key('Shift');
    expect(lastInputModality()).toBe('keyboard');
  });
});
