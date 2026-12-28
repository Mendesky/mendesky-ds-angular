import { lastInputModality, returningFromAnotherWindow } from './menu-context';

/**
 * 最後一次操作是鍵盤還是滑鼠（2026-12-28 審查 2）。
 * 只按切視窗用的修飾鍵（Cmd、Option、Ctrl）不算改用鍵盤：Cmd+Tab、Alt+Tab 切到別的視窗時，頁面只收到修飾鍵按下，
 * Tab 被系統拿走；切回來時瀏覽器把焦點還給原本的元素，若算成鍵盤，用滑鼠點過的按鈕會跳出「用鍵盤移到時」才有的提示
 */
describe('menu-context — lastInputModality', () => {
  const pointer = () => document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true }));
  const key = (k: string, init: KeyboardEventInit = {}) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, ...init }));
  const keyUp = (k: string) => document.body.dispatchEvent(new KeyboardEvent('keyup', { key: k, bubbles: true }));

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

  it('單按 Shift：算鍵盤（Shift+Tab 本來就是鍵盤，照舊）', () => {
    pointer();
    key('Shift', { shiftKey: true });
    expect(lastInputModality()).toBe('keyboard');
    pointer();
    key('Shift', { shiftKey: true });
    key('Tab', { shiftKey: true });
    expect(lastInputModality()).withContext('Shift+Tab').toBe('keyboard');
  });

  // 2026-12-28 第二輪審查 N1：帶 Shift 的切分頁、切視窗組合，切走時頁面收到 Shift，不能因此算成鍵盤
  for (const [mod, flag] of [['Control', 'ctrlKey'], ['Meta', 'metaKey'], ['Alt', 'altKey']] as const) {
    it(`先按 ${mod} 再按 Shift（${mod}+Shift+Tab 切走）：還是滑鼠`, () => {
      pointer();
      key(mod, { [flag]: true });
      key('Shift', { [flag]: true, shiftKey: true });
      expect(lastInputModality()).toBe('pointer');
    });

    it(`先按 Shift 再按 ${mod}（同一個組合換順序按）：還是滑鼠`, () => {
      pointer();
      key('Shift', { shiftKey: true });
      key(mod, { [flag]: true, shiftKey: true });
      expect(lastInputModality()).toBe('pointer');
    });
  }

  it('先按住 Shift（按住會連發）再按 Ctrl：還是滑鼠', () => {
    pointer();
    key('Shift', { shiftKey: true });
    key('Shift', { shiftKey: true, repeat: true });
    key('Shift', { shiftKey: true, repeat: true });
    key('Control', { ctrlKey: true, shiftKey: true });
    expect(lastInputModality()).toBe('pointer');
  });

  it('按了 Shift、用滑鼠點了，再按 Shift+Ctrl：還是滑鼠', () => {
    key('Tab');
    key('Shift', { shiftKey: true });
    pointer();
    key('Control', { ctrlKey: true, shiftKey: true });
    expect(lastInputModality()).toBe('pointer');
  });

  // 2026-12-28 第三輪審查的空格
  it('按著 Shift 按 Tab（Shift+Tab 移焦點）之後才按 Ctrl：還是鍵盤（一般的鍵清掉 Shift 的記錄）', () => {
    pointer();
    key('Shift', { shiftKey: true });
    key('Tab', { shiftKey: true });
    key('Control', { ctrlKey: true, shiftKey: true });
    expect(lastInputModality()).toBe('keyboard');
  });

  it('Shift 已經放開（放開那一下頁面沒收到）才按 Ctrl：Shift 照算鍵盤（看 Ctrl 按下時 Shift 還按不按著）', () => {
    pointer();
    key('Shift', { shiftKey: true });
    key('Control', { ctrlKey: true });
    expect(lastInputModality()).toBe('keyboard');
  });

  it('先按 Shift 再按 Ctrl 之前已經是鍵盤：照舊是鍵盤（只撤回這次 Shift 造成的改變）', () => {
    key('Tab');
    key('Shift', { shiftKey: true });
    key('Control', { ctrlKey: true, shiftKey: true });
    expect(lastInputModality()).toBe('keyboard');
  });

  it('單按 Shift 放開，之後才按 Shift+Ctrl：第一次單按的 Shift 照算鍵盤（只撤回第二次）', () => {
    pointer();
    key('Shift', { shiftKey: true });
    keyUp('Shift');
    key('Shift', { shiftKey: true });
    key('Control', { ctrlKey: true, shiftKey: true });
    expect(lastInputModality()).toBe('keyboard');
  });
});

/** 2026-12-28 第二輪審查 N3：焦點是不是正從別的視窗回來 */
describe('menu-context — returningFromAnotherWindow', () => {
  const pointer = () => document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true }));
  const key = (k: string) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
  const windowBlur = () => window.dispatchEvent(new FocusEvent('blur'));

  afterEach(() => pointer());

  it('視窗失去焦點之後：是；按了一般的鍵：不是', () => {
    pointer();
    expect(returningFromAnotherWindow()).withContext('還沒切走').toBeFalse();
    windowBlur();
    expect(returningFromAnotherWindow()).withContext('切走').toBeTrue();
    window.dispatchEvent(new FocusEvent('focus'));
    expect(returningFromAnotherWindow()).withContext('視窗 focus 不算操作').toBeTrue();
    key('Tab');
    expect(returningFromAnotherWindow()).withContext('按 Tab').toBeFalse();
  });

  it('按了滑鼠：不是', () => {
    windowBlur();
    pointer();
    expect(returningFromAnotherWindow()).toBeFalse();
  });

  it('只按修飾鍵（切回來時的 Cmd）：還是', () => {
    windowBlur();
    key('Meta');
    expect(returningFromAnotherWindow()).toBeTrue();
  });

});
