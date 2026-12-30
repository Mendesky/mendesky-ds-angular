import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, NgZone } from '@angular/core';
import { TemplateVarPanelComponent, TemplateVarInlineAnchor, TemplateVarPanelClosed } from './template-var-panel.component';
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

    it('只給 DOMRect（舊用法）：位置在畫面外也不關（不判斷捲出）', async () => {
      await open(new DOMRect(200, -80, 0, 18));
      document.dispatchEvent(new Event('scroll'));
      await waitFrames(3);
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

    it('游標所在的元素不裁切、外層才裁切 → 捲出外層就關', async () => {
      const b = scrollBox(100);
      const inner = b.firstElementChild as HTMLElement;   // overflow: visible，裁切的是外層 b
      await open(liveAnchor(inner));
      b.scrollTop = 130;
      b.dispatchEvent(new Event('scroll'));
      await waitFrames(3);
      expect(cmp().isOpen).toBeFalse();
    });

    it('游標整個在外層容器下緣外 → 面板關閉', async () => {
      const b = scrollBox(100);
      await open(liveAnchor(b));
      caret.style.top = '230px';   // 容器高 200px，沒捲動：游標 230–248px 在下緣外
      b.dispatchEvent(new Event('scroll'));
      await waitFrames(3);
      expect(cmp().isOpen).toBeFalse();
    });

    it('游標整個在外層容器左緣外 → 面板關閉', async () => {
      const b = scrollBox(100);
      await open(liveAnchor(b));
      caret.style.left = '-40px';
      b.dispatchEvent(new Event('scroll'));
      await waitFrames(3);
      expect(cmp().isOpen).toBeFalse();
    });

    it('游標整個在外層容器右緣外 → 面板關閉', async () => {
      const b = scrollBox(100);
      await open(liveAnchor(b));
      caret.style.left = '340px';   // 容器寬 300px
      b.dispatchEvent(new Event('scroll'));
      await waitFrames(3);
      expect(cmp().isOpen).toBeFalse();
    });

    it('觸控板放大（可見範圍變小、有位移），游標在可見範圍裡 → 不關', async () => {
      // 放大 2 倍、看右下角：visualViewport 只剩一半大、往右下位移。游標座標仍是版面座標
      const w = window.innerWidth, h = window.innerHeight;
      const fakeViewport = {
        width: w / 2, height: h / 2, offsetLeft: w / 2, offsetTop: h / 2, scale: 2,
        addEventListener: () => undefined, removeEventListener: () => undefined,
      } as unknown as VisualViewport;
      // 不用 spyOnProperty：別的 spec 可能把 visualViewport 換成一般屬性（沒有 getter），
      // 隨機順序排在前面時 spyOnProperty 會丟錯。這裡照原樣存下、測完照原樣放回
      const original = Object.getOwnPropertyDescriptor(window, 'visualViewport');
      Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => fakeViewport });
      try {
        expect(window.visualViewport).withContext('前提：可見範圍真的換成放大後的樣子').toBe(fakeViewport);
        Object.assign(caret.style, { top: `${h - 60}px`, left: `${w - 80}px` });
        await open(liveAnchor());
        document.dispatchEvent(new Event('scroll'));
        await waitFrames(3);
        expect(cmp().isOpen).toBeTrue();
      } finally {
        if (original) Object.defineProperty(window, 'visualViewport', original);
        else delete (window as { visualViewport?: unknown }).visualViewport;
      }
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

/**
 * 面板關閉時送出 closed（原因、關閉當下焦點在不在面板裡），讓 `%%` 的使用端把焦點還給編輯器。
 * 焦點在面板裡（情境下拉）時，`%%` 模式的 Esc 由面板關；焦點在編輯器時由使用端路由。
 */
describe('TemplateVarPanelComponent — closed 事件與焦點在面板裡時的 Esc', () => {
  let fixture: ComponentFixture<TemplateVarPanelComponent>;
  let cleanup: () => void;
  let caret: HTMLElement;
  let outside: HTMLButtonElement;
  let events: TemplateVarPanelClosed[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TemplateVarPanelComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(TemplateVarPanelComponent);
    fixture.componentInstance.varDefs = [{ key: 'DocumentTitle', label: '文件標題', group: 'basic' }];
    fixture.componentInstance.variables = { DocumentTitle: '文件A' };
    events = [];
    fixture.componentInstance.closed.subscribe((e) => events.push(e));
    cleanup = attachWithAutoDetect(fixture);
    caret = document.createElement('span');
    Object.assign(caret.style, { position: 'fixed', top: '40px', left: '200px', width: '1px', height: '18px' });
    document.body.appendChild(caret);
    outside = document.createElement('button');
    outside.textContent = '外面';
    document.body.appendChild(outside);
    await waitFrames(2);
  });

  afterEach(() => {
    fixture.componentInstance.closePanel('destroy');
    cleanup();
    caret.remove();
    outside.remove();
    document.querySelectorAll('app-select-panel[data-test-fake]').forEach((n) => n.remove());
  });

  const cmp = () => fixture.componentInstance;
  const panel = () => cmp().panelRef?.nativeElement ?? null;
  const chip = () => panel()!.querySelector('.tvp-chip') as HTMLButtonElement;
  async function open(): Promise<void> {
    TestBed.inject(NgZone).run(() => cmp().openAt({ rect: () => caret.getBoundingClientRect(), container: null }, ''));
    await waitFrames(4);
    expect(panel()?.parentNode).withContext('前提：面板搬到 body').toBe(document.body);
  }
  const esc = () => {
    const ev = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    (document.activeElement ?? document.body).dispatchEvent(ev);
  };

  it('焦點在面板裡時捲出關閉 → closed：anchorGone、focusInPanel 為 true', async () => {
    await open();
    chip().focus();
    expect(document.activeElement).withContext('前提：焦點在面板裡').toBe(chip());
    caret.style.top = '-60px';
    document.dispatchEvent(new Event('scroll'));
    await waitFrames(3);
    expect(cmp().isOpen).toBeFalse();
    expect(events).toEqual([{ reason: 'anchorGone', focusInPanel: true }]);
  });

  it('焦點不在面板裡時捲出關閉 → focusInPanel 為 false', async () => {
    await open();
    outside.focus();
    caret.style.top = '-60px';
    document.dispatchEvent(new Event('scroll'));
    await waitFrames(3);
    expect(events).toEqual([{ reason: 'anchorGone', focusInPanel: false }]);
  });

  it('%% 模式，焦點在面板裡按 Esc → 面板關閉（esc）', async () => {
    await open();
    chip().focus();
    esc();
    await waitFrames(2);
    expect(cmp().isOpen).toBeFalse();
    expect(events).toEqual([{ reason: 'esc', focusInPanel: true }]);
  });

  it('用輸入法選字時按 Esc → 面板不關；選完字再按才關', async () => {
    await open();
    chip().focus();
    for (const init of [{ isComposing: true }, { keyCode: 229 }]) {
      chip().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, ...init }));
    }
    await waitFrames(2);
    expect(cmp().isOpen).toBeTrue();
    expect(events).toEqual([]);
    esc();
    await waitFrames(2);
    expect(cmp().isOpen).toBeFalse();
  });

  it('%% 模式，焦點從面板掉到 body（沒有落到別的元素）→ 仍算在面板裡：Esc 關面板，focusInPanel 為 true', async () => {
    await open();
    chip().focus();
    chip().blur();
    expect(document.activeElement).withContext('前提：焦點在 body').toBe(document.body);
    esc();
    await waitFrames(2);
    expect(cmp().isOpen).toBeFalse();
    expect(events).toEqual([{ reason: 'esc', focusInPanel: true }]);
  });

  it('%% 模式，焦點從面板掉到 body 後又落到別的元素、再掉到 body → 不算在面板裡，Esc 不攔', async () => {
    await open();
    chip().focus();
    chip().blur();
    outside.focus();   // 例如使用者用 Tab 走到別的按鈕（面板還開著，例如酬金補充說明）
    outside.blur();
    expect(document.activeElement).withContext('前提：焦點在 body').toBe(document.body);
    esc();
    await waitFrames(2);
    expect(cmp().isOpen).toBeTrue();
    expect(events).toEqual([]);
  });

  it('%% 模式，焦點不在面板裡按 Esc → 面板不攔（由使用端的編輯器路由）', async () => {
    await open();
    outside.focus();
    esc();
    await waitFrames(2);
    expect(cmp().isOpen).toBeTrue();
  });

  it('%% 模式，情境下拉的選項清單開著時按 Esc → 先給下拉收起，面板不關', async () => {
    await open();
    chip().focus();
    const fake = document.createElement('app-select-panel');
    fake.setAttribute('data-test-fake', '');
    document.body.appendChild(fake);
    esc();
    await waitFrames(2);
    expect(cmp().isOpen).toBeTrue();
  });

  it('ⓘ 模式，在搜尋框用輸入法選字時按 Esc → 面板不關、也不往外傳；選完字再按才關', async () => {
    const trigger = (fixture.nativeElement as HTMLElement).querySelector('button') as HTMLButtonElement;
    trigger.click();
    await waitFrames(4);
    const search = panel()!.querySelector('input') as HTMLInputElement;
    search.focus();
    const outer = jasmine.createSpy('outer');
    document.addEventListener('keydown', outer);
    try {
      for (const init of [{ key: 'Escape', isComposing: true }, { key: 'Escape', keyCode: 229 }, { key: 'Process', code: 'Escape', keyCode: 229 }]) {
        search.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
      }
      await waitFrames(2);
      expect(cmp().isOpen).toBeTrue();
      expect(outer).not.toHaveBeenCalled();
      esc();
      await waitFrames(2);
      expect(cmp().isOpen).toBeFalse();
      expect(outer).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener('keydown', outer);
    }
  });

  it('ⓘ 模式：按鈕不見了（例如切換步驟）→ 捲動時關閉（anchorGone），畫面上的面板也拿掉', async () => {
    const trigger = (fixture.nativeElement as HTMLElement).querySelector('button') as HTMLButtonElement;
    trigger.click();
    await waitFrames(4);
    expect(cmp().isOpen).withContext('前提：ⓘ 面板打開').toBeTrue();
    expect(cmp().inline).toBeFalse();
    trigger.style.display = 'none';
    document.dispatchEvent(new Event('scroll'));
    await waitFrames(3);
    expect(cmp().isOpen).toBeFalse();
    expect(panel()).withContext('關閉後畫面有更新（回到 zone 關）').toBeNull();
    expect(events.map((e) => e.reason)).toEqual(['anchorGone']);
  });

  it('元件銷毀時不送 closed', async () => {
    await open();
    fixture.destroy();
    expect(events).toEqual([]);
  });
});
