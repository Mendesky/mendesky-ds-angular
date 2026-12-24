import { TestBed } from '@angular/core/testing';
import { TooltipsComponent } from './components/tooltips/tooltips.component';
import { TooltipPortalComponent } from './directives/tooltip/tooltip-portal.component';
import { NumberListComponent } from './components/number-list/number-list.component';
import { ActionMenuComponent } from './components/action-menu/action-menu.component';
import { MenuItemComponent } from './components/menu-item/menu-item.component';
import { ApplicationRef, Component } from '@angular/core';
import { SelectComponent } from './components/select/select.component';
import { TOUCH_QUERY } from './components/select/select-panel.component';

// 提示框只在觸控裝置（沒有滑鼠）隱藏，不看視窗寬度（2026-11-04 使用者拍板）。
// 原本用寬度小於 1024px 判斷：電腦視窗拉窄就看不到提示，iPad 橫放（寬度超過 1024）反而沒藏。
// 觸控條件跟 mendesky-web 的 TouchDeviceService 一樣：(hover: none) and (pointer: coarse)。
//
// Number List 的截斷跟提示框綁在一起：提示框不出現的地方就不能截斷，否則「截斷又看不到全文」。
// 所以它在窄畫面和觸控裝置都要換行。
//
// Karma 跑在桌機的 Chrome，沒辦法切成觸控裝置，所以這裡直接讀元件樣式裡的 @media 條件。
// 實際在觸控裝置上藏不藏，另外用 Playwright 模擬 iPad、iPhone 驗過。

const TOUCH = '(hover: none) and (pointer: coarse)';

/** 回傳所有「裡面有符合條件的規則」的 @media 條件文字 */
function mediaTextsOf(match: (rule: CSSStyleRule) => boolean): string[] {
  const out: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of Array.from(rules)) {
      if (!(rule instanceof CSSMediaRule)) continue;
      for (const inner of Array.from(rule.cssRules)) {
        if (inner instanceof CSSStyleRule && match(inner)) out.push(rule.media.mediaText);
      }
    }
  }
  return out;
}

/** 元件樣式封裝用的屬性名，例如 _ngcontent-ng-c123 */
function encapsulationAttr(el: Element, prefix: '_nghost' | '_ngcontent'): string {
  const attr = Array.from(el.attributes).find((a) => a.name.startsWith(prefix));
  if (!attr) throw new Error(`找不到 ${prefix} 屬性`);
  return attr.name;
}

@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent],
  template: `
    <app-action-menu ariaLabel="選單" [autoFocusFirst]="false">
      <app-menu-item label="項目" [details]="['說明']"></app-menu-item>
    </app-action-menu>
  `,
})
class MenuDetailsHostComponent {}

describe('觸控裝置的隱藏與換行規則', () => {
  it('Tooltips 元件只在觸控裝置隱藏，不看視窗寬度', async () => {
    await TestBed.configureTestingModule({ imports: [TooltipsComponent] }).compileComponents();
    const fixture = TestBed.createComponent(TooltipsComponent);
    fixture.componentRef.setInput('text', '說明文字');
    fixture.detectChanges();
    const box = (fixture.nativeElement as HTMLElement).querySelector('.tooltip')!;
    const attr = encapsulationAttr(box, '_ngcontent');

    const hiding = mediaTextsOf(
      (r) => r.selectorText === `.tooltip[${attr}]` && r.style.display === 'none',
    );
    expect(hiding).toEqual([TOUCH]);
  });

  it('滑過提示（appTooltip）的浮層只在觸控裝置隱藏，不看視窗寬度；觸控點一下打開的（showOnTouch）不藏', async () => {
    await TestBed.configureTestingModule({ imports: [TooltipPortalComponent] }).compileComponents();
    const fixture = TestBed.createComponent(TooltipPortalComponent);
    fixture.componentRef.setInput('text', '說明文字');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const attr = encapsulationAttr(host, '_nghost');

    // 2026-12-16 使用者選 A：停用原因在觸控裝置點一下就顯示，所以藏的規則排除了 .tooltip-portal--touch。
    // 藏浮層的規則（不論選擇器有沒有排除）全部收進來：有人再加一條看視窗寬度的，這裡會多出一個條件
    const hiding = mediaTextsOf((r) => r.selectorText.startsWith(`[${attr}]`) && r.style.display === 'none');
    expect(hiding).toEqual([TOUCH]);
    const exempt = mediaTextsOf(
      (r) => r.selectorText === `[${attr}]:not(.tooltip-portal--touch)` && r.style.display === 'none',
    );
    expect(exempt).toEqual([TOUCH]);
    expect(host.classList.contains('tooltip-portal--touch')).toBeFalse();
    fixture.componentRef.setInput('showOnTouch', true);
    fixture.detectChanges();
    expect(host.classList.contains('tooltip-portal--touch')).toBeTrue();
  });

  it('選單選項的補充說明面板（details）只在觸控裝置隱藏，不看視窗寬度', async () => {
    await TestBed.configureTestingModule({ imports: [MenuDetailsHostComponent] }).compileComponents();
    const fixture = TestBed.createComponent(MenuDetailsHostComponent);
    fixture.detectChanges();
    document.querySelector('app-action-menu app-menu-item button')!.dispatchEvent(new MouseEvent('mouseenter'));
    fixture.detectChanges();
    const panel = document.body.querySelector('.am-details')!;
    const attr = encapsulationAttr(panel, '_ngcontent');

    const hiding = mediaTextsOf((r) => r.selectorText === `.am-details[${attr}]` && r.style.display === 'none');
    expect(hiding).toEqual([TOUCH]);
    fixture.destroy();
  });

  it('下拉選項只在觸控裝置換行（跟提示框藏起來的條件一樣，看不到全名提示的裝置就換行）；程式判斷用同一段條件', async () => {
    await TestBed.configureTestingModule({ imports: [SelectComponent] }).compileComponents();
    const fixture = TestBed.createComponent(SelectComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.componentRef.setInput('options', [{ value: 'a', label: '名稱' }]);
    fixture.detectChanges();
    fixture.componentInstance.open();
    TestBed.inject(ApplicationRef).tick();
    const label = document.body.querySelector('app-select-panel .panel-option__label')!;
    const option = document.body.querySelector('app-select-panel .panel-option')!;
    const attr = encapsulationAttr(label, '_ngcontent');

    const labelWrap = mediaTextsOf((r) => r.selectorText === `.panel-option__label[${attr}]` && r.style.whiteSpace === 'normal');
    expect(labelWrap).toEqual([TOUCH]);
    const optionGrow = mediaTextsOf((r) => r.selectorText === `.panel-option[${attr}]` && r.style.height === 'auto');
    expect(optionGrow).toEqual([TOUCH]);
    expect(TOUCH_QUERY).toBe(TOUCH);
    expect(option).not.toBeNull();
    fixture.componentInstance.close();
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
    document.body.querySelectorAll('app-select-panel').forEach((n) => n.remove());
  });

  it('Number List 在窄畫面和觸控裝置都換行，不截斷', async () => {
    await TestBed.configureTestingModule({ imports: [NumberListComponent] }).compileComponents();
    const fixture = TestBed.createComponent(NumberListComponent);
    fixture.componentRef.setInput('label', '標題');
    fixture.componentRef.setInput('text', '檔名.pdf');
    fixture.detectChanges();
    const label = (fixture.nativeElement as HTMLElement).querySelector('.nl-label')!;
    const attr = encapsulationAttr(label, '_ngcontent');

    const wrapping = mediaTextsOf(
      (r) => r.selectorText.split(',').some((s) => s.trim() === `.nl-label[${attr}]`) && r.style.whiteSpace === 'normal',
    );
    expect(wrapping.length).withContext('找不到換行規則').toBe(1);
    const conditions = wrapping[0].split(',').map((s) => s.trim());
    expect(conditions).toContain('(max-width: 1023px)');
    expect(conditions).toContain(TOUCH);
  });
});
