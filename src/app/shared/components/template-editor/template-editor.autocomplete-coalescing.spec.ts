import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TemplateEditorComponent } from './template-editor.component';
import { COALESCING_PROVIDERS, attachWithAutoDetect, waitFrames } from '../../testing/coalescing';

/**
 * 在範本編輯器打出 `%%` 叫出變數面板。
 *
 * 面板在 @if 裡，要等這次輸入的畫面更新後才存在。用鍵盤打字時 keydown 先到、先排了畫面更新，
 * 接著 input 排的動作排在它後面，所以沒事。貼上、拖放、聽寫這類輸入只有 input、前面沒有 keydown，
 * 才測得出「接手的動作比畫面更新早跑」。兩種都測。
 *
 * 合併檢查開或關都跑：開的時候測「等畫面更新」，關的時候測「下一幀就放對位置」。
 */
for (const coalescing of [true, false]) {
  describe(`TemplateEditorComponent — %% 叫出變數面板（合併檢查${coalescing ? '開' : '關'}）`, () => {
    let fixture: ComponentFixture<TemplateEditorComponent>;
    let cleanup: () => void;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [TemplateEditorComponent],
        providers: coalescing ? [...COALESCING_PROVIDERS] : [],
        schemas: [NO_ERRORS_SCHEMA],
      }).compileComponents();
      fixture = TestBed.createComponent(TemplateEditorComponent);
      const c = fixture.componentInstance;
      c.variableDefs = [
        { key: 'DefaultFromName', label: '寄件者', group: 'basic' },
        { key: 'DocumentTitle', label: '文件標題', group: 'basic' },
      ];
      c.variables = { DefaultFromName: '寄件者甲', DocumentTitle: '文件A' };
      c.template = '';
      cleanup = attachWithAutoDetect(fixture);
      await waitFrames(2);
      // 焦點先放進編輯器、等它引起的畫面更新做完；之後的輸入才像「焦點本來就在裡面」的貼上
      editor().focus();
      await waitFrames(3);
    });

    afterEach(() => {
      document.querySelectorAll('body > .tvp-panel').forEach((p) => p.remove());
      cleanup();
      // 聚焦靠近底邊的游標可能讓頁面捲動；捲回原位，不影響後面量位置的測試
      window.scrollTo(0, 0);
    });

    const editor = () => (fixture.nativeElement as HTMLElement).querySelector('.te-field') as HTMLElement;
    // 抓這個編輯器自己的面板：整包跑時別的 spec 可能在 body 留下 .tvp-panel
    const panel = () =>
      ((fixture.componentInstance as unknown as { varPanel?: { panelRef?: { nativeElement: HTMLElement } } })
        .varPanel?.panelRef?.nativeElement ?? null);
    const activeChip = () => panel()?.querySelector('.tvp-chip[aria-selected="true"]') as HTMLElement | null;

    /**
     * 把編輯器內容換成 text、游標放在 offset（模擬輸入後的結果，不經過鍵盤）。
     * 不在這裡 focus：focus 事件本身會先排一次畫面更新，把要測的時序蓋掉。焦點在 beforeEach 先放好。
     */
    function setEditorText(text: string, offset: number): void {
      const el = editorEl();
      el.innerHTML = '';
      const tn = document.createTextNode(text);
      el.appendChild(tn);
      const r = document.createRange();
      r.setStart(tn, offset);
      r.collapse(true);
      const sel = window.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(r);
    }
    const editorEl = editor;
    const input = () => editor().dispatchEvent(new Event('input', { bubbles: true }));
    const keydown = (key: string) =>
      editor().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

    it('貼上（只有 input、沒有 keydown）→ 面板搬到 body、有定位、選中第一項', async () => {
      expect(document.activeElement).withContext('前提：焦點已在編輯器').toBe(editor());
      setEditorText('%%', 2);
      input();
      await waitFrames(4);

      expect(panel()).withContext('面板畫出來了').not.toBeNull();
      expect(panel()!.parentNode).withContext('面板搬到 body').toBe(document.body);
      expect(panel()!.style.top).withContext('面板有定位').not.toBe('');
      expect(activeChip()?.textContent).withContext('選中第一項，Enter 有東西可選').toContain('寄件者');
    });

    it('鍵盤打字（keydown 先到、接著 input）→ 同樣搬到 body、有定位、選中第一項', async () => {
      keydown('%');
      setEditorText('%%', 2);
      input();
      await waitFrames(4);

      expect(panel()).withContext('面板畫出來了').not.toBeNull();
      expect(panel()!.parentNode).withContext('面板搬到 body').toBe(document.body);
      expect(panel()!.style.top).withContext('面板有定位').not.toBe('');
      expect(activeChip()?.textContent).toContain('寄件者');
    });

    /**
     * 面板翻到游標上方時，篩選讓清單變矮：面板下緣要貼著游標上方（間距 6px）。
     * 之前篩選後用單層 rAF 重新定位：比這次輸入的畫面更新早跑，量到的是篩選前的高度，清單變矮後面板浮在半空。
     * 一樣用沒有 keydown 的輸入（貼上），鍵盤打字時 keydown 已先排好畫面更新。
     */
    it('翻到游標上方、貼上讓清單變矮 → 面板下緣仍貼著游標上方', async () => {
      const caretNow = () => window.getSelection()!.getRangeAt(0).getBoundingClientRect().top;
      // 先換成區塊排版再量游標：換排版會讓游標位置跟著動
      const host = fixture.nativeElement as HTMLElement;
      host.style.display = 'block';
      await waitFrames(2);
      editor().focus();
      await waitFrames(3);
      // 先讓編輯器有內容：空→有內容會換版面、游標位置跟著動，那是另一件事，這裡只測篩選後重新定位
      setEditorText('範例', 2);
      input();
      await waitFrames(3);
      // 把游標推到離視窗底邊 60px：下面放不下面板、翻到上方。用量的，不用寫死的高度（Karma 視窗高度不固定）
      host.style.paddingTop = Math.max(0, window.innerHeight - 60 - caretNow()) + 'px';
      await waitFrames(2);
      expect(caretNow()).withContext('前提：游標在視窗裡、靠近底邊').toBeLessThan(window.innerHeight - 30);
      expect(caretNow()).withContext('前提：上面放得下面板').toBeGreaterThan(150);

      setEditorText('%%', 2);
      input();
      await waitFrames(4);
      const caretTop = () => window.getSelection()!.getRangeAt(0).getBoundingClientRect().top;
      const bottomOf = (el: HTMLElement) => parseFloat(el.style.top) + el.offsetHeight;
      const p = panel()!;
      expect(p.parentNode).withContext('前提：面板搬到 body').toBe(document.body);
      const tallH = p.offsetHeight;
      expect(bottomOf(p)).withContext(`前提：面板翻到游標上方（游標上緣 ${caretTop()}、面板高 ${tallH}）`).toBeCloseTo(caretTop() - 6, 0);

      setEditorText('%%Doc', 5);
      input();
      // 沒開合併檢查時，畫面在這次輸入裡就更新了，下一幀就要放對位置（不能先畫出一幀浮在半空的面板）
      await waitFrames(coalescing ? 4 : 1);
      expect(p.offsetHeight).withContext('前提：篩選後清單變矮').toBeLessThan(tallH);
      expect(bottomOf(p)).withContext('面板下緣貼著游標上方').toBeCloseTo(caretTop() - 6, 0);
    });

    /**
     * 連續兩次貼上、間隔一幀：第一次的重新定位還在等（等畫面更新的第二層 rAF 已排好）時，第二次輸入又改了清單。
     * 舊的那筆會在第二次的畫面更新之前跑，量到第一次的高度。所以每次內容改變都要取消舊的、重排，
     * 面板最後要照第二次的高度貼著游標上方。
     */
    it('翻到游標上方、隔一幀連貼兩次（先變矮再變高）→ 面板照最後的高度貼著游標上方', async () => {
      const caretNow = () => window.getSelection()!.getRangeAt(0).getBoundingClientRect().top;
      const host = fixture.nativeElement as HTMLElement;
      host.style.display = 'block';
      await waitFrames(2);
      editor().focus();
      await waitFrames(3);
      setEditorText('範例', 2);
      input();
      await waitFrames(3);
      host.style.paddingTop = Math.max(0, window.innerHeight - 60 - caretNow()) + 'px';
      await waitFrames(2);
      expect(caretNow()).withContext('前提：上面放得下面板').toBeGreaterThan(150);

      setEditorText('%%', 2);
      input();
      await waitFrames(4);
      const p = panel()!;
      const bottomOf = (el: HTMLElement) => parseFloat(el.style.top) + el.offsetHeight;
      const tallH = p.offsetHeight;
      expect(bottomOf(p)).withContext('前提：面板翻到游標上方').toBeCloseTo(caretNow() - 6, 0);

      setEditorText('%%Doc', 5);
      input();
      await waitFrames(1);
      setEditorText('%%', 2);
      input();
      await waitFrames(4);
      expect(p.offsetHeight).withContext('前提：最後的清單跟一開始一樣高').toBe(tallH);
      expect(bottomOf(p)).withContext('面板下緣貼著游標上方').toBeCloseTo(caretNow() - 6, 0);
    });
  });
}
