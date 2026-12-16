import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TemplateEditorComponent } from './template-editor.component';
import { TemplateVarPanelComponent } from '../template-var-panel/template-var-panel.component';
import { attachWithAutoDetect, waitFrames } from '../../testing/coalescing';

/**
 * 範本編輯器打 `%%` 叫出面板後捲動：編輯器交給面板的錨點每次都重新量「`%%query` 結尾」的位置，
 * 所以面板跟著游標走；觸發文字不在編輯器裡時量不到，面板關閉。
 *
 * 面板被捲出畫面而自己關掉後，編輯器還記著觸發位置。這時：
 * - 再打字 → 重新打開（`%%` 和查詢字都還在）。
 * - 按 Enter → 交還編輯器（不被面板吃掉）。
 * - 從 ⓘ 面板插入 → 不刪使用者打的 `%%query`。
 */
describe('TemplateEditorComponent — %% 面板捲動時跟著游標', () => {
  let fixture: ComponentFixture<TemplateEditorComponent>;
  let cleanup: () => void;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TemplateEditorComponent],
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
    const host = fixture.nativeElement as HTMLElement;
    Object.assign(host.style, { position: 'fixed', top: '40px', left: '200px', width: '400px' });
    await waitFrames(2);
    editor().focus();
    await waitFrames(3);
  });

  afterEach(() => {
    vp().closePanel('destroy');
    cleanup();
  });

  const host = () => fixture.nativeElement as HTMLElement;
  const editor = () => host().querySelector('.te-field') as HTMLElement;
  const vp = () => (fixture.componentInstance as unknown as { varPanel: TemplateVarPanelComponent }).varPanel;
  const panelEl = () => vp().panelRef?.nativeElement ?? null;
  const input = () => editor().dispatchEvent(new Event('input', { bubbles: true }));

  function setEditorText(text: string, offset: number): Text {
    const el = editor();
    el.innerHTML = '';
    const tn = document.createTextNode(text);
    el.appendChild(tn);
    placeCaret(tn, offset);
    return tn;
  }
  function placeCaret(node: Node, offset: number): void {
    const r = document.createRange();
    r.setStart(node, offset);
    r.collapse(true);
    const sel = window.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(r);
  }
  /** 目前編輯器裡第一個文字節點第 offset 字前的位置 */
  function caretRectAt(offset: number): DOMRect {
    const tn = Array.from(editor().childNodes).find((n) => n.nodeType === Node.TEXT_NODE) as Text;
    const r = document.createRange();
    r.setStart(tn, offset);
    r.collapse(true);
    return r.getBoundingClientRect();
  }

  async function openWith(text: string, offset: number): Promise<void> {
    setEditorText(text, offset);
    input();
    await waitFrames(4);
    expect(vp().isOpen).withContext('前提：面板打開').toBeTrue();
    expect(panelEl()?.parentNode).withContext('前提：面板搬到 body').toBe(document.body);
  }

  it('編輯器往下移、發 scroll → 每一幀面板上緣都在游標下緣 6px', async () => {
    await openWith('%%', 2);
    const gap = () => parseFloat(panelEl()!.style.top) - caretRectAt(2).bottom;
    expect(gap()).withContext('前提').toBeCloseTo(6, 0);
    for (let i = 1; i <= 4; i++) {
      host().style.top = `${40 + i * 11}px`;
      document.dispatchEvent(new Event('scroll'));
      await waitFrames(1);
      expect(gap()).withContext(`第 ${i} 幀`).toBeCloseTo(6, 0);
    }
  });

  it('打字後量的是新的游標位置（查詢字結尾）', async () => {
    const tn = setEditorText('%%Do', 3);
    input();
    await waitFrames(4);
    const left3 = parseFloat(panelEl()!.style.left);
    placeCaret(tn, 4);
    input();
    await waitFrames(3);
    document.dispatchEvent(new Event('scroll'));
    await waitFrames(2);
    expect(parseFloat(panelEl()!.style.left)).toBeCloseTo(caretRectAt(4).left, 0);
    expect(parseFloat(panelEl()!.style.left)).toBeGreaterThan(left3);
  });

  it('觸發文字不在編輯器裡了 → 捲動時量不到，面板關閉', async () => {
    await openWith('%%', 2);
    editor().innerHTML = '';
    document.dispatchEvent(new Event('scroll'));
    await waitFrames(3);
    expect(vp().isOpen).toBeFalse();
  });

  it('觸發文字被搬出編輯器（還在畫面上）→ 不再跟著它，面板關閉', async () => {
    await openWith('%%', 2);
    const tn = editor().firstChild as Text;
    const elsewhere = document.createElement('div');
    Object.assign(elsewhere.style, { position: 'fixed', top: '300px', left: '20px' });
    document.body.appendChild(elsewhere);
    try {
      elsewhere.appendChild(tn);
      document.dispatchEvent(new Event('scroll'));
      await waitFrames(3);
      expect(vp().isOpen).toBeFalse();
    } finally {
      elsewhere.remove();
    }
  });

  it('游標捲出畫面 → 面板關閉；回來再打一個字 → 重新打開', async () => {
    const tn = setEditorText('%%Do', 4);
    input();
    await waitFrames(4);
    host().style.top = '-200px';
    document.dispatchEvent(new Event('scroll'));
    await waitFrames(3);
    expect(vp().isOpen).withContext('捲出畫面就關').toBeFalse();

    host().style.top = '40px';
    tn.textContent = '%%Doc';
    placeCaret(tn, 5);
    input();
    await waitFrames(4);
    expect(vp().isOpen).withContext('再打字重開').toBeTrue();
    expect(vp().query).toBe('Doc');
  });

  it('面板捲出畫面關掉後按 Enter → 不攔（交還編輯器換行）', async () => {
    await openWith('%%Do', 4);
    host().style.top = '-200px';
    document.dispatchEvent(new Event('scroll'));
    await waitFrames(3);
    expect(vp().isOpen).withContext('前提：已關閉').toBeFalse();

    const ev = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    editor().dispatchEvent(ev);
    expect(ev.defaultPrevented).toBeFalse();
  });

  it('面板捲出畫面關掉後，從 ⓘ 面板插入 → 不刪使用者打的 %%query', async () => {
    await openWith('%%Do', 4);
    host().style.top = '-200px';
    document.dispatchEvent(new Event('scroll'));
    await waitFrames(3);
    expect(vp().isOpen).withContext('前提：已關閉').toBeFalse();
    host().style.top = '40px';

    // ⓘ 面板送出插入時不是 inline 模式
    expect(vp().inline).withContext('前提：不是 %% 模式').toBeFalse();
    fixture.componentInstance.insertVariable('DocumentTitle');
    await waitFrames(2);
    expect(editor().textContent).toContain('%%Do');
  });
});
