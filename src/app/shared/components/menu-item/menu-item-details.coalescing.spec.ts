import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActionMenuComponent } from '../action-menu/action-menu.component';
import { MenuItemComponent } from './menu-item.component';
import { COALESCING_PROVIDERS, attachWithAutoDetect, waitFrames } from '../../testing/coalescing';

/**
 * 使用端開了合併檢查（eventCoalescing）時，補充說明面板在下面放不下要往上移。
 *
 * 面板的高度要等這次滑過的畫面更新後才量得到。之前「下一幀再量一次」用單層 rAF：它比合併後的那次更新早跑，
 * 第一次出現時量不到面板（高度當 0），換項目時量到上一項的高度。結果跟第一次放的位置一樣就不再修正，
 * 面板超出視窗底部。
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
    // 等選單打開的縮放動畫跑完，量到的列位置才是最終位置
    await Promise.all(document.getAnimations().map((a) => a.finished));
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
});
