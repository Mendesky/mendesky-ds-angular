import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component, NO_ERRORS_SCHEMA } from '@angular/core';
import { By } from '@angular/platform-browser';
import { REMOVE_STYLES_ON_COMPONENT_DESTROY } from '@angular/platform-browser';
import { TemplateEditorComponent } from './template-editor.component';
import { TemplateVarPanelComponent } from '../template-var-panel/template-var-panel.component';
import { attachWithAutoDetect, waitFrames } from '../../testing/coalescing';

/**
 * 焦點在 `%%` 面板的情境下拉（真的 app-select）時，面板怎麼收、焦點去哪、失焦存檔誰做、下一次 Esc 給誰。
 *
 * 下拉的清單開著時按 Esc：清單收起，下拉讓自己失焦，焦點掉到頁面最外層（body）。
 * - 第二次 Esc：只關面板，焦點和游標還給編輯器，外層收不到（不然報價視窗直接關掉，這次打的字沒存到）。
 * - 第三次 Esc：焦點在編輯器、面板已關，才輪到外層。
 *
 * 焦點在下拉時編輯器被移除（關視窗、上一頁）、變唯讀、變數清單變空：補做失焦（blurChange）。
 */
/** 跟使用端一樣用屬性綁定傳值、用事件綁定收 blurChange（輸入值改變時才會走 ngOnChanges） */
@Component({
  standalone: true,
  imports: [TemplateEditorComponent],
  template: `<app-template-editor [variableDefs]="defs" [variables]="vars" [varContexts]="ctx"
    [disabled]="disabled" [template]="''" (blurChange)="blurs.push($event)"></app-template-editor>`,
})
class HostComponent {
  defs = [
    { key: 'DefaultFromName', label: '寄件者', group: 'basic' },
    { key: 'DocumentTitle', label: '文件標題', group: 'basic' },
  ];
  vars: Record<string, string> = { DefaultFromName: '寄件者甲', DocumentTitle: '文件A' };
  ctx = [
    { id: 'a', label: '方案甲', options: [{ id: '1', label: '選項一' }, { id: '2', label: '選項二' }] },
    { id: 'b', label: '方案乙', options: [{ id: '3', label: '選項三' }] },
  ];
  disabled = false;
  blurs: string[] = [];
}

describe('TemplateEditorComponent — 焦點在 %% 面板的情境下拉（真的 app-select）', () => {
  let fixture: ComponentFixture<HostComponent>;
  let cleanup: (() => void) | null;
  let blurs: string[];
  let outer: string[];
  const onOuter = (e: KeyboardEvent): void => { outer.push(e.key); };

  async function setup(providers: unknown[] = []): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: providers as never[],
    }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    blurs = fixture.componentInstance.blurs;
    cleanup = attachWithAutoDetect(fixture);
    Object.assign(host().style, { position: 'fixed', top: '40px', left: '200px', width: '400px' });
    await waitFrames(2);
    editor().focus();
    await waitFrames(3);
    outer = [];
    window.addEventListener('keydown', onOuter);
  }

  afterEach(async () => {
    window.removeEventListener('keydown', onOuter);
    vp()?.closePanel('destroy');
    cleanup?.();
    cleanup = null;
    // 開了關閉動畫時，關掉的面板複本在這一輪結束（microtask）才放回 body 播縮回；等它放回來再一起清掉，不留給下一條測試
    await Promise.resolve(); await Promise.resolve();
    document.querySelectorAll('app-select-panel, .tvp-panel.ds-overlay-leaving').forEach((el) => el.remove());
  });

  const host = () => fixture.nativeElement as HTMLElement;
  const editor = () => host().querySelector('.te-field') as HTMLElement;
  const cmp = () => fixture.debugElement.query(By.directive(TemplateEditorComponent))?.componentInstance as TemplateEditorComponent;
  const vp = () => (cmp() as unknown as { varPanel?: TemplateVarPanelComponent } | undefined)?.varPanel;
  const panelEl = () => vp()?.panelRef?.nativeElement ?? null;
  const field = () => panelEl()!.querySelector('[data-testid="tvp-context-select"] .select-field') as HTMLElement;
  const openList = () => document.querySelector('app-select-panel:not(.ds-overlay-leaving)');
  const te = () => cmp() as unknown as { focused: boolean; isEditing: boolean };
  const esc = () => (document.activeElement ?? document.body)
    .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));

  /** 打 `%%Do`，點情境下拉打開清單（焦點移進面板） */
  async function openPanelAndList(): Promise<void> {
    const el = editor();
    el.innerHTML = '';
    const tn = document.createTextNode('%%Do');
    el.appendChild(tn);
    const r = document.createRange();
    r.setStart(tn, 4);
    r.collapse(true);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(r);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    await waitFrames(4);
    expect(vp()?.isOpen).withContext('前提：%% 面板打開').toBeTrue();
    const f = field();
    expect(f).withContext('前提：面板裡有情境下拉').not.toBeNull();
    f.focus();
    f.click();
    await waitFrames(3);
    expect(openList()).withContext('前提：下拉清單打開').not.toBeNull();
    expect(blurs).withContext('前提：焦點移進面板，失焦先不處理').toEqual([]);
  }

  describe('一般情況', () => {
    beforeEach(async () => setup());

    it('清單開著 Esc → 收清單；再 Esc → 只關面板、焦點與游標回到編輯器；第三次 Esc 才輪到外層', async () => {
      await openPanelAndList();

      esc();
      await waitFrames(3);
      expect(openList()).withContext('第一次 Esc 收起清單').toBeNull();
      expect(vp()!.isOpen).withContext('面板還開著').toBeTrue();
      expect(document.activeElement).withContext('前提：下拉讓自己失焦，焦點掉到 body').toBe(document.body);
      expect(outer).withContext('第一次 Esc 外層收不到').toEqual([]);

      esc();
      await waitFrames(3);
      expect(vp()!.isOpen).withContext('第二次 Esc 關面板').toBeFalse();
      expect(outer).withContext('第二次 Esc 外層收不到').toEqual([]);
      expect(document.activeElement).withContext('焦點回到編輯器').toBe(editor());
      const sel = window.getSelection()!.getRangeAt(0);
      expect(sel.startContainer).withContext('游標回到 %%Do 後面').toBe(editor().firstChild as Node);
      expect(sel.startOffset).toBe(4);
      expect(blurs).withContext('沒有離開編輯器，不送 blurChange').toEqual([]);
      expect(te().isEditing).toBeTrue();

      esc();
      await waitFrames(2);
      expect(outer).withContext('第三次 Esc 輪到外層').toEqual(['Escape']);
    });

    it('下拉沒開清單、焦點從下拉掉到 body（例如點面板裡不能聚焦的地方）→ Esc 只關面板、焦點回到編輯器', async () => {
      await openPanelAndList();
      esc();
      await waitFrames(3);
      // 用點的方式重新聚焦下拉，再讓它失焦：焦點不落到任何元素
      field().focus();
      await waitFrames(1);
      (document.activeElement as HTMLElement).blur();
      await waitFrames(1);
      expect(document.activeElement).withContext('前提：焦點在 body').toBe(document.body);
      esc();
      await waitFrames(3);
      expect(vp()!.isOpen).toBeFalse();
      expect(outer).toEqual([]);
      expect(document.activeElement).toBe(editor());
    });

    it('焦點從面板掉到 body 之後又落到別的元素 → Esc 不歸面板管（外層收到）', async () => {
      await openPanelAndList();
      esc();
      await waitFrames(3);
      const other = document.createElement('input');
      document.body.appendChild(other);
      try {
        other.focus();
        await waitFrames(2);
        expect(blurs).withContext('焦點落到別處，補做失焦').toEqual(['%%Do']);
        esc();
        await waitFrames(2);
        expect(outer).toEqual(['Escape']);
        // 焦點從別的欄位掉到 body：不是從面板掉出來的，Esc 照樣給外層
        other.blur();
        await waitFrames(1);
        expect(document.activeElement).withContext('前提：焦點在 body').toBe(document.body);
        esc();
        await waitFrames(2);
        expect(vp()?.isOpen ?? false).toBeFalse();
        expect(outer).toEqual(['Escape', 'Escape']);
      } finally {
        other.remove();
      }
    });

    it('焦點在下拉時編輯器被移除（關視窗、上一頁）→ 補送 blurChange，使用端的事件綁定收得到', async () => {
      await openPanelAndList();
      cleanup?.();
      cleanup = null;
      fixture.destroy();
      expect(blurs).toEqual(['%%Do']);
    });

    it('焦點在下拉時編輯器變唯讀 → 補做失焦，面板關閉', async () => {
      await openPanelAndList();
      fixture.componentInstance.disabled = true;
      fixture.detectChanges();
      await new Promise((r) => setTimeout(r, 10));
      await waitFrames(2);
      expect(blurs).toEqual(['%%Do']);
      expect(te().isEditing).toBeFalse();
      expect(vp()!.isOpen).toBeFalse();
    });

    it('焦點在下拉時變數清單變空（面板被移除）→ 補做失焦', async () => {
      await openPanelAndList();
      fixture.componentInstance.vars = {};
      fixture.detectChanges();
      await new Promise((r) => setTimeout(r, 10));
      await waitFrames(2);
      expect(vp()).withContext('前提：面板被移除').toBeUndefined();
      expect(blurs).toEqual(['%%Do']);
      expect(te().isEditing).toBeFalse();
    });

    it('瀏覽器不發焦點事件（視窗沒有焦點）→ 第二次 Esc 照樣只關面板，外層收不到', async () => {
      await openPanelAndList();
      // 掛在 window 的捕獲階段：比面板掛在 document 的監聽先收到，才吞得掉
      const swallow = (e: Event): void => { if (e.isTrusted) e.stopImmediatePropagation(); };
      const types = ['focus', 'blur', 'focusin', 'focusout'];
      types.forEach((t) => window.addEventListener(t, swallow, true));
      try {
        esc();
        await waitFrames(3);
        expect(openList()).toBeNull();
        expect(document.activeElement).withContext('前提：焦點掉到 body').toBe(document.body);
        esc();
        await waitFrames(3);
        expect(vp()!.isOpen).toBeFalse();
        expect(outer).toEqual([]);
      } finally {
        types.forEach((t) => window.removeEventListener(t, swallow, true));
      }
    });
  });

  describe('使用端開了關閉動畫（REMOVE_STYLES_ON_COMPONENT_DESTROY = false）', () => {
    beforeEach(async () => setup([{ provide: REMOVE_STYLES_ON_COMPONENT_DESTROY, useValue: false }]));

    it('清單還在播收起動畫時按 Esc → 只關面板（收起中的清單不算開著）', async () => {
      await openPanelAndList();
      esc();
      await Promise.resolve();
      await Promise.resolve();
      expect(document.querySelector('app-select-panel.ds-overlay-leaving'))
        .withContext('前提：收起中的清單還在畫面上').not.toBeNull();
      esc();
      await waitFrames(2);
      expect(vp()!.isOpen).toBeFalse();
      expect(outer).toEqual([]);
      expect(document.activeElement).toBe(editor());
    });
  });
});
