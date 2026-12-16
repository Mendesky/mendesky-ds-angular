import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, NgZone } from '@angular/core';
import { TemplateVarPanelComponent, TemplateVarInlineAnchor } from './template-var-panel.component';
import { COALESCING_PROVIDERS, attachWithAutoDetect, waitFrames } from '../../testing/coalescing';

/**
 * `%%` 叫出的面板在捲動時跟著游標走。
 *
 * 使用端給錨點（TemplateVarInlineAnchor）時，面板每次重新定位都呼叫 rect() 重新量游標；
 * 只給 DOMRect 時位置固定（舊行為，捲動不跟）。游標整個被捲出畫面或外層會裁切的容器時，面板關閉。
 *
 * 用一個 span 當「游標」：移動它、發 scroll，看面板有沒有跟上。合併檢查開或關都跑：
 * 捲動只是游標在動、面板內容沒變，兩種使用端都要在下一幀就跟上。
 */
for (const coalescing of [true, false]) {
  describe(`TemplateVarPanelComponent — %% 面板捲動時跟著游標（合併檢查${coalescing ? '開' : '關'}）`, () => {
    let fixture: ComponentFixture<TemplateVarPanelComponent>;
    let cleanup: () => void;
    let caret: HTMLElement;
    let box: HTMLElement | null;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [TemplateVarPanelComponent],
        providers: coalescing ? [...COALESCING_PROVIDERS] : [],
        schemas: [NO_ERRORS_SCHEMA],
      }).compileComponents();
      fixture = TestBed.createComponent(TemplateVarPanelComponent);
      fixture.componentInstance.varDefs = [
        { key: 'DefaultFromName', label: '寄件者', group: 'basic' },
        { key: 'DocumentTitle', label: '文件標題', group: 'basic' },
      ];
      fixture.componentInstance.variables = { DefaultFromName: '範例團隊', DocumentTitle: '文件A' };
      cleanup = attachWithAutoDetect(fixture);
      caret = document.createElement('span');
      caret.textContent = 'x';
      Object.assign(caret.style, { position: 'fixed', top: '40px', left: '200px', width: '1px', height: '18px' });
      document.body.appendChild(caret);
      box = null;
      await waitFrames(2);
    });

    afterEach(() => {
      fixture.componentInstance.closePanel('destroy');
      cleanup();
      caret.remove();
      box?.remove();
    });

    const cmp = () => fixture.componentInstance;
    const panel = () => cmp().panelRef?.nativeElement ?? null;
    const liveAnchor = (container: Element | null = null): TemplateVarInlineAnchor => ({
      rect: () => caret.getBoundingClientRect(),
      container,
    });
    const gapNow = () => parseFloat(panel()!.style.top) - caret.getBoundingClientRect().bottom;

    /** 由 zone 外的事件打開（像使用端在 input 事件裡呼叫），等面板搬到 body、定位好 */
    async function open(anchor: DOMRect | TemplateVarInlineAnchor): Promise<void> {
      TestBed.inject(NgZone).run(() => cmp().openAt(anchor, ''));
      await waitFrames(4);
      expect(panel()?.parentNode).withContext('前提：面板搬到 body').toBe(document.body);
    }

    it('給錨點：游標連續 6 幀往下移、每次發 scroll → 每一幀面板上緣都在游標下緣 6px', async () => {
      await open(liveAnchor());
      expect(gapNow()).withContext('前提：面板在游標下方').toBeCloseTo(6, 0);
      for (let i = 1; i <= 6; i++) {
        caret.style.top = `${40 + i * 9}px`;
        document.dispatchEvent(new Event('scroll'));
        await waitFrames(1);
        expect(gapNow()).withContext(`第 ${i} 幀`).toBeCloseTo(6, 0);
      }
    });

    it('只給 DOMRect（舊用法）：捲動時位置不變', async () => {
      await open(caret.getBoundingClientRect());
      const top0 = panel()!.style.top;
      caret.style.top = '120px';
      document.dispatchEvent(new Event('scroll'));
      await waitFrames(2);
      expect(panel()!.style.top).toBe(top0);
      expect(cmp().isOpen).toBeTrue();
    });

    /** 可捲動的容器，游標放在裡面的第 offset px；回傳容器 */
    function scrollBox(offset: number): HTMLElement {
      box = document.createElement('div');
      Object.assign(box.style, { position: 'fixed', top: '20px', left: '150px', width: '300px', height: '200px', overflow: 'auto' });
      const inner = document.createElement('div');
      inner.style.height = '2000px';
      inner.style.position = 'relative';
      Object.assign(caret.style, { position: 'absolute', top: `${offset}px`, left: '20px' });
      inner.appendChild(caret);
      box.appendChild(inner);
      document.body.appendChild(box);
      return box;
    }

    it('在外層容器裡捲動（不是整頁）→ 面板跟著游標', async () => {
      const b = scrollBox(100);
      await open(liveAnchor(b));
      expect(gapNow()).withContext('前提').toBeCloseTo(6, 0);
      b.scrollTop = 60;
      b.dispatchEvent(new Event('scroll'));
      await waitFrames(2);
      expect(gapNow()).toBeCloseTo(6, 0);
      expect(cmp().isOpen).toBeTrue();
    });

    it('游標整個被捲出外層容器 → 面板關閉，畫面上的面板也拿掉', async () => {
      const b = scrollBox(100);
      await open(liveAnchor(b));
      b.scrollTop = 130;   // 游標 100–118px，容器頂端捲到 130px：整個在上緣外
      b.dispatchEvent(new Event('scroll'));
      await waitFrames(3);
      expect(cmp().isOpen).toBeFalse();
      expect(panel()).withContext('關閉後畫面有更新（回到 zone 關）').toBeNull();
    });

    it('游標露出一部分 → 不算捲出，面板還開著', async () => {
      const b = scrollBox(100);
      await open(liveAnchor(b));
      b.scrollTop = 110;   // 游標 100–118px，露出 110–118
      b.dispatchEvent(new Event('scroll'));
      await waitFrames(2);
      expect(cmp().isOpen).toBeTrue();
    });

    it('游標整個捲出畫面上緣 → 面板關閉', async () => {
      await open(liveAnchor());
      caret.style.top = '-40px';
      document.dispatchEvent(new Event('scroll'));
      await waitFrames(3);
      expect(cmp().isOpen).toBeFalse();
    });

    it('rect() 量不到（觸發文字被刪）→ 面板關閉', async () => {
      let gone = false;
      await open({ rect: () => (gone ? null : caret.getBoundingClientRect()) });
      gone = true;
      document.dispatchEvent(new Event('scroll'));
      await waitFrames(3);
      expect(cmp().isOpen).toBeFalse();
    });

    it('捲面板自己的清單 → 不重新量游標', async () => {
      const anchor = liveAnchor();
      await open(anchor);
      const spy = spyOn(anchor, 'rect').and.callThrough();
      const list = panel()!.querySelector('.tvp-panel__list') ?? panel()!;
      list.dispatchEvent(new Event('scroll'));
      await waitFrames(2);
      expect(spy).not.toHaveBeenCalled();
    });
  });
}

describe('TemplateVarPanelComponent — 捲動、縮放的監聽在 NgZone 外', () => {
  let fixture: ComponentFixture<TemplateVarPanelComponent>;
  let cleanup: () => void;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TemplateVarPanelComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(TemplateVarPanelComponent);
    fixture.componentInstance.varDefs = [{ key: 'DocumentTitle', label: '文件標題', group: 'basic' }];
    cleanup = attachWithAutoDetect(fixture);
    await waitFrames(2);
  });

  afterEach(() => {
    fixture.componentInstance.closePanel('destroy');
    cleanup();
  });

  function recordZone(): Record<string, boolean> {
    const seen: Record<string, boolean> = {};
    for (const target of [document, window] as EventTarget[]) {
      const orig = target.addEventListener.bind(target);
      spyOn(target, 'addEventListener').and.callFake((type: string, fn: EventListenerOrEventListenerObject, opts?: boolean | AddEventListenerOptions) => {
        seen[type] = NgZone.isInAngularZone();
        orig(type, fn, opts);
      });
    }
    return seen;
  }

  it('%% 模式：在 zone 裡打開，scroll、resize 仍在 zone 外掛', async () => {
    const seen = recordZone();
    TestBed.inject(NgZone).run(() => fixture.componentInstance.openAt(new DOMRect(200, 40, 0, 18), ''));
    await waitFrames(4);
    expect(seen['scroll']).withContext('scroll').toBeFalse();
    expect(seen['resize']).withContext('resize').toBeFalse();
  });

  it('ⓘ 模式：點按鈕打開，scroll、resize 在 zone 外掛', async () => {
    const seen = recordZone();
    ((fixture.nativeElement as HTMLElement).querySelector('button') as HTMLButtonElement).click();
    await waitFrames(4);
    expect(seen['scroll']).withContext('scroll').toBeFalse();
    expect(seen['resize']).withContext('resize').toBeFalse();
  });
});
