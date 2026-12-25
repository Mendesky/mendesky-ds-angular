import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TemplateVarPanelComponent } from './template-var-panel.component';
import { COALESCING_PROVIDERS, attachWithAutoDetect, waitFrames } from '../../testing/coalescing';

/**
 * 使用端開了合併檢查（eventCoalescing）時點 ⓘ 打開變數面板：面板在 @if 裡，要等這次點擊的畫面更新後才存在。
 * 之前用單層 rAF 接手（搬到 body、掛點外面關閉的監聽、定位）：它比合併後的那次更新早跑，找不到面板就整段跳過，
 * 面板留在原位、沒有定位，點外面也不會關。
 */
describe('TemplateVarPanelComponent — 合併檢查下點 ⓘ 打開面板', () => {
  let fixture: ComponentFixture<TemplateVarPanelComponent>;
  let cleanup: () => void;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TemplateVarPanelComponent],
      providers: [...COALESCING_PROVIDERS],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(TemplateVarPanelComponent);
    fixture.componentInstance.varDefs = [
      { key: 'DefaultFromName', label: '寄件者', group: 'basic' },
      { key: 'DocumentTitle', label: '文件標題', group: 'basic' },
    ];
    fixture.componentInstance.variables = { DefaultFromName: '範例團隊', DocumentTitle: '文件A' };
    cleanup = attachWithAutoDetect(fixture);
    await waitFrames(2);
  });

  afterEach(() => {
    fixture.componentInstance.closePanel('destroy');
    cleanup();
  });

  const trigger = () => (fixture.nativeElement as HTMLElement).querySelector('button') as HTMLButtonElement;
  // 抓這個元件自己的面板：整包跑時別的 spec 可能在 body 留下 .tvp-panel
  const panel = () => fixture.componentInstance.panelRef?.nativeElement ?? null;

  it('點 ⓘ → 面板搬到 body、有定位；點面板外面 → 關閉', async () => {
    trigger().click();
    await waitFrames(4);

    expect(panel()).withContext('面板畫出來了').not.toBeNull();
    expect(panel()!.parentNode).withContext('面板搬到 body（不被祖先裁切）').toBe(document.body);
    expect(panel()!.style.top).withContext('面板有定位').not.toBe('');

    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    await waitFrames(2);
    expect(panel()).withContext('點外面關閉').toBeNull();
  });

  it('還沒搬到 body 定位前不顯示，不會在原地閃一幀', async () => {
    trigger().click();
    await waitFrames(1);
    expect(panel()).withContext('前提：面板已畫出來、還在元件裡').not.toBeNull();
    expect(panel()!.parentNode).withContext('前提：還沒搬到 body').not.toBe(document.body);
    expect(getComputedStyle(panel()!).visibility).toBe('hidden');

    await waitFrames(3);
    expect(panel()!.parentNode).withContext('前提：搬到 body 了').toBe(document.body);
    expect(getComputedStyle(panel()!).visibility).toBe('visible');
  });

  it('打開後兩幀內又關掉：面板不會被搬到 body、不留監聽', async () => {
    // 比較 body 底下面板的數量，不是找有沒有：整包跑時別的 spec 可能留下 .tvp-panel。
    // 不算正在播縮回的複本（ds-overlay-leaving）：前一條測試關掉的面板會留在 body 播完才移除，
    // 開頭數到、等的時候被移除，數目就少 1。這個元件沒開關閉動畫，自己不會產生複本
    const inBody = () => document.querySelectorAll('body > .tvp-panel:not(.ds-overlay-leaving)').length;
    const before = inBody();
    const docListen = spyOn(document, 'addEventListener').and.callThrough();
    const winListen = spyOn(window, 'addEventListener').and.callThrough();
    const panelEvents = ['mousedown', 'keydown', 'scroll', 'resize'];
    trigger().click();
    fixture.componentInstance.closePanel('destroy');
    await waitFrames(4);

    expect(panel()).toBeNull();
    expect(inBody()).withContext('沒有面板被搬到 body').toBe(before);
    const added = [...docListen.calls.allArgs(), ...winListen.calls.allArgs()]
      .map((a) => a[0] as string)
      .filter((type) => panelEvents.includes(type));
    expect(added).withContext('沒有掛上面板的監聽').toEqual([]);
  });
});

/**
 * 捲動、縮放時面板每一幀都跟著觸發點：面板是 fixed、搬到 body，觸發點一移動就要同一幀重新定位，晚一幀就會脫開。
 * 捲動不改面板內容，不用等畫面更新：用單層 rAF。合併檢查開或關都一樣，兩種都測。
 */
for (const coalescing of [true, false]) {
  describe(`TemplateVarPanelComponent — 捲動時每一幀都跟著觸發點（合併檢查${coalescing ? '開' : '關'}）`, () => {
    let fixture: ComponentFixture<TemplateVarPanelComponent>;
    let cleanup: () => void;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [TemplateVarPanelComponent],
        providers: coalescing ? [...COALESCING_PROVIDERS] : [],
        schemas: [NO_ERRORS_SCHEMA],
      }).compileComponents();
      fixture = TestBed.createComponent(TemplateVarPanelComponent);
      fixture.componentInstance.varDefs = [{ key: 'DocumentTitle', label: '文件標題', group: 'basic' }];
      fixture.componentInstance.variables = { DocumentTitle: '文件A' };
      cleanup = attachWithAutoDetect(fixture);
      const host = fixture.nativeElement as HTMLElement;
      host.style.position = 'fixed';
      host.style.top = '40px';
      host.style.left = '400px';
      await waitFrames(2);
    });

    afterEach(() => {
      fixture.componentInstance.closePanel('destroy');
      cleanup();
    });

    const trigger = () => (fixture.nativeElement as HTMLElement).querySelector('button') as HTMLButtonElement;
    const panel = () => fixture.componentInstance.panelRef?.nativeElement ?? null;

    it('觸發點連續 6 幀往下移、每次發 scroll → 每一幀面板上緣都在觸發點下緣 6px', async () => {
      trigger().click();
      await waitFrames(4);
      const p = panel()!;
      const gapNow = () => parseFloat(p.style.top) - trigger().getBoundingClientRect().bottom;
      expect(p.parentNode).withContext('前提：面板搬到 body').toBe(document.body);
      expect(gapNow()).withContext('前提：面板在觸發點下方、沒被夾住').toBeCloseTo(6, 0);

      const host = fixture.nativeElement as HTMLElement;
      for (let i = 1; i <= 6; i++) {
        host.style.top = `${40 + i * 7}px`;
        document.dispatchEvent(new Event('scroll'));
        await waitFrames(1);
        expect(gapNow()).withContext(`第 ${i} 幀`).toBeCloseTo(6, 0);
      }
    });
  });
}
