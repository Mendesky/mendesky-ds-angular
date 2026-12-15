import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActionMenuComponent } from '../action-menu/action-menu.component';
import { MenuItemComponent } from './menu-item.component';
import { COALESCING_PROVIDERS, attachWithAutoDetect, waitFrames } from '../../testing/coalescing';

/**
 * 使用端開了合併檢查（eventCoalescing）時，補充說明面板在下面放不下要往上移。
 *
 * 面板的高度要等這次滑過的畫面更新後才量得到。之前只有「下一幀再量一次」（單層 rAF）：它比合併後的那次更新早跑，
 * 換項目時量到上一項的高度，結果跟第一次放的位置一樣就不再修正，面板超出視窗底部。
 * 「第一次滑過」那條在舊程式也會過，留著防止退步。
 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent],
  template: `
    <app-action-menu ariaLabel="新增" [autoFocusFirst]="false"
      [fixedMode]="true" [fixedTop]="fixedTop" [fixedLeft]="40">
      <app-menu-item data-testid="short" label="短的" [details]="['一條說明']"></app-menu-item>
      <app-menu-item data-testid="tall" label="長的" [details]="tall"></app-menu-item>
    </app-action-menu>
  `,
})
class CoalescingDetailsHostComponent {
  fixedTop = window.innerHeight - 260;
  tall = Array.from({ length: 12 }, (_, i) => `說明第 ${i + 1} 條`);
}

/** 選單（含裡面的元素）自己的動畫 */
function menuAnimations(): Animation[] {
  return document.querySelector('app-action-menu')?.getAnimations({ subtree: true }) ?? [];
}

describe('MenuItemComponent 補充說明面板 — 合併檢查下放不下往上移', () => {
  let fixture: ComponentFixture<CoalescingDetailsHostComponent>;
  let cleanup: () => void;

  const panel = () => document.body.querySelector<HTMLElement>('.am-details');
  const button = (testId: string) => document.querySelector<HTMLButtonElement>(`[data-testid="${testId}"] button`)!;
  const hover = (testId: string) => button(testId).dispatchEvent(new MouseEvent('mouseenter'));

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CoalescingDetailsHostComponent],
      providers: [...COALESCING_PROVIDERS],
    }).compileComponents();
    fixture = TestBed.createComponent(CoalescingDetailsHostComponent);
    cleanup = attachWithAutoDetect(fixture);
    await waitFrames(2);
    // 等選單打開的縮放動畫跑完，量到的列位置才是最終位置。只等選單自己的動畫：
    // 整頁的動畫可能有別的 spec 留下的無限循環動畫，等它會卡到逾時
    await Promise.all(menuAnimations().map((a) => a.finished));
    await waitFrames(1);
  });

  afterEach(() => {
    cleanup();
    document.querySelectorAll('.am-details').forEach((el) => el.remove());
  });

  it('第一次滑過說明很長的項目：面板往上移，底部離視窗底邊 8px', async () => {
    const row = document.querySelector('[data-testid="tall"]')!.getBoundingClientRect();
    hover('tall');
    await waitFrames(4);

    const p = panel()!.getBoundingClientRect();
    expect(row.top + p.height).withContext('前提：照列對齊的話底部會超出視窗').toBeGreaterThan(window.innerHeight - 8);
    expect(p.bottom).toBeCloseTo(window.innerHeight - 8, 0);
  });

  it('從說明短的項目換到說明很長的項目：面板照新內容的高度往上移', async () => {
    hover('short');
    await waitFrames(4);
    expect(panel()).withContext('前提：短的說明出現').not.toBeNull();

    hover('tall');
    await waitFrames(4);

    const p = panel()!.getBoundingClientRect();
    expect(p.bottom).toBeCloseTo(window.innerHeight - 8, 0);
  });

  /**
   * 短的說明出現後隔一幀就換到長的：短的那次「等畫面更新再量」還沒跑完。
   * 那一筆會在長的說明畫出來之前跑、量到短的高度，所以換項目時要取消重排，不能沿用
   */
  it('短的說明出現後隔一幀就換到長的：面板照長的高度往上移', async () => {
    hover('short');
    await waitFrames(1);
    hover('tall');
    await waitFrames(4);

    expect(panel()!.textContent).withContext('前提：顯示的是長的說明').toContain('說明第 12 條');
    const p = panel()!.getBoundingClientRect();
    expect(p.bottom).toBeCloseTo(window.innerHeight - 8, 0);
  });
});

/**
 * 每一幀都跟上的兩件事，合併檢查開或關都要成立：
 * 1. 沒開合併檢查時，畫面在滑過的事件裡就更新了：下一幀就量到新內容的高度，第一次繪製前就放對位置。
 * 2. 捲動時選單移動，面板每一幀都貼著那一列（面板是 fixed，晚一幀就會跟那一列脫開）。
 */
for (const coalescing of [true, false]) {
  describe(`MenuItemComponent 補充說明面板 — 每一幀都跟上（合併檢查${coalescing ? '開' : '關'}）`, () => {
    let fixture: ComponentFixture<CoalescingDetailsHostComponent>;
    let cleanup: () => void;
    let shiftStyle: HTMLStyleElement;

    const panel = () => document.body.querySelector<HTMLElement>('.am-details');
    const row = (testId: string) => document.querySelector(`[data-testid="${testId}"]`)!.getBoundingClientRect();
    const hover = (testId: string) =>
      document.querySelector<HTMLButtonElement>(`[data-testid="${testId}"] button`)!.dispatchEvent(new MouseEvent('mouseenter'));

    beforeEach(async () => {
      // 用 class 加位移來移動選單，不改選單的 style 屬性：改 style 會走「選單被移動」那條路，這裡要測捲動那條
      shiftStyle = document.createElement('style');
      shiftStyle.textContent = 'app-action-menu.tst-shift { translate: 0 var(--tst-shift, 0px); }';
      document.head.appendChild(shiftStyle);
      await TestBed.configureTestingModule({
        imports: [CoalescingDetailsHostComponent],
        providers: coalescing ? [...COALESCING_PROVIDERS] : [],
      }).compileComponents();
      fixture = TestBed.createComponent(CoalescingDetailsHostComponent);
      cleanup = attachWithAutoDetect(fixture);
      await waitFrames(2);
      await Promise.all(menuAnimations().map((a) => a.finished));
      await waitFrames(1);
    });

    afterEach(() => {
      cleanup();
      document.querySelectorAll('.am-details').forEach((el) => el.remove());
      shiftStyle.remove();
      document.documentElement.style.removeProperty('--tst-shift');
    });

    if (!coalescing) {
      it('第一次滑過說明很長的項目：下一幀就往上移，底部離視窗底邊 8px', async () => {
        hover('tall');
        await waitFrames(1);

        const p = panel()!.getBoundingClientRect();
        expect(p.bottom).toBeCloseTo(window.innerHeight - 8, 0);
      });
    }

    it('選單連續 6 幀往上移、每次發 scroll：每一幀面板都貼著那一列', async () => {
      hover('short');
      await waitFrames(4);
      const gap = () => panel()!.getBoundingClientRect().top - row('short').top;
      const start = gap();
      expect(panel()!.getBoundingClientRect().bottom).withContext('前提：面板沒被視窗底邊夾住').toBeLessThan(window.innerHeight - 8);

      const menu = document.querySelector('app-action-menu') as HTMLElement;
      menu.classList.add('tst-shift');
      for (let i = 1; i <= 6; i++) {
        document.documentElement.style.setProperty('--tst-shift', `${-i * 7}px`);
        window.dispatchEvent(new Event('scroll'));
        await waitFrames(1);
        expect(gap()).withContext(`第 ${i} 幀`).toBeCloseTo(start, 0);
      }
    });
  });
}
