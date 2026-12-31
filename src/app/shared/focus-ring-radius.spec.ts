import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CarouselDotComponent } from './components/carousel-dot/carousel-dot.component';
import { CollapsibleComponent } from './components/collapsible/collapsible.component';
import { StepperComponent } from './components/stepper/stepper.component';
import { TabsComponent } from './components/tabs/tabs.component';
import { emulateStateCascade } from './testing/state-cascade';

/** 焦點外框都要有圓角（2026-12-31 使用者的要求）。外框跟著元素的 border-radius 走，所以驗有焦點時的圓角。 */
@Component({
  standalone: true,
  imports: [CarouselDotComponent, CollapsibleComponent, StepperComponent, TabsComponent],
  template: `
    <app-tabs data-testid="line" ariaLabel="分組" [items]="items" value="a"></app-tabs>
    <app-tabs data-testid="pill" ariaLabel="分組" [items]="items" value="a" appearance="pill"></app-tabs>
    <app-collapsible data-testid="section">標題</app-collapsible>
    <app-collapsible data-testid="card" appearance="card">標題</app-collapsible>
    <app-stepper data-testid="steps" [steps]="['一', '二', '三']" [currentStep]="1"></app-stepper>
    <app-stepper data-testid="nav" variant="nav" [navSections]="sections" activePage="a1" [expandedPageIds]="['a']"></app-stepper>
    <app-carousel-dot data-testid="dot"></app-carousel-dot>
    <app-carousel-dot data-testid="bar" variant="Line" text="第一則"></app-carousel-dot>`,
})
class HostComponent {
  items = [{ value: 'a', label: '甲' }, { value: 'b', label: '乙' }];
  sections = [{ pages: [{ id: 'a', num: '1', label: '基本資料', subItems: [{ id: 'a1', label: '參考文件' }, { id: 'a2', label: '個人資料' }] }] }];
}

describe('焦點外框的圓角', () => {
  let fixture: ComponentFixture<HostComponent>;

  beforeEach(() => {
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
  });

  const el = (id: string, sel: string) => fixture.nativeElement.querySelector(`[data-testid="${id}"] ${sel}`) as HTMLElement;

  const cases: Array<[string, string, string, string]> = [
    ['底線頁籤', 'line', '[role="tab"]', '4px'],
    ['膠囊頁籤', 'pill', '[role="tab"]', '99px'],
    ['收合區塊（區段）', 'section', '.collapsible__trigger', '4px'],
    ['收合區塊（卡片）', 'card', '.collapsible__trigger', '7px'],
    ['步驟條完成的步驟', 'steps', 'button.step-item--done', '4px'],
    ['步驟條左側導覽的項目', 'nav', '.sn-pill', '99px'],
    ['步驟條左側導覽的子項目', 'nav', '.sn-sub-item', '99px'],
    ['輪播圓點', 'dot', 'button', '99px'],
    ['輪播長條', 'bar', 'button', '99px'],
  ];

  for (const [name, id, sel, radius] of cases) {
    it(`${name}：${radius}`, () => {
      const target = el(id, sel);
      expect(target).withContext('找得到可以聚焦的元素').toBeTruthy();
      target.focus();
      expect(target.matches(':focus-visible')).withContext('程式聚焦算鍵盤焦點').toBeTrue();
      const s = getComputedStyle(target);
      expect(s.outlineStyle).withContext('外框').toBe('solid');
      for (const corner of [s.borderTopLeftRadius, s.borderTopRightRadius]) expect(corner).toBe(radius);
    });
  }

  it('步驟條左側導覽的子項目：平常、滑過是藍框，有焦點又按住時是白框（目前的和其他的都是，深淺都是）', () => {
    const restore = emulateStateCascade('.sn-sub-item');
    try {
      const items = Array.from(fixture.nativeElement.querySelectorAll('[data-testid="nav"] .sn-sub-item')) as HTMLElement[];
      expect(items.map((e) => e.classList.contains('sn-sub-item--active'))).withContext('一個目前的、一個其他的').toEqual([true, false]);
      const outline = (e: HTMLElement, states: string[]) => {
        e.classList.remove('st-focus', 'st-hover', 'st-active');
        e.classList.add('st-focus', ...states);
        return getComputedStyle(e).outlineColor;
      };
      for (const theme of ['light', 'dark']) {
        document.documentElement.dataset['theme'] = theme;
        for (const e of items) {
          const white = 'rgb(255, 255, 255)';
          // 淺色 #2980ab（一般的焦點藍 #3a9ccd 在滑過的淺灰上只有 2.49:1）、深色 #4fbaef
          const blue = theme === 'dark' ? 'rgb(79, 186, 239)' : 'rgb(41, 128, 171)';
          expect(outline(e, [])).withContext(theme).toBe(blue);
          expect(outline(e, ['st-hover'])).withContext(theme).toBe(blue);
          expect(outline(e, ['st-active'])).withContext(theme).toBe(white);
          expect(outline(e, ['st-hover', 'st-active'])).withContext(theme).toBe(white);
          expect(getComputedStyle(e).outlineOffset).withContext('畫在裡面，不會被切掉').toBe('-2px');
        }
      }
    } finally {
      delete document.documentElement.dataset['theme'];
      restore();
    }
  });

  it('輪播圓點：淺色用深一階的藍，深色用一般的焦點藍', () => {
    const dot = el('dot', 'button');
    dot.focus();
    expect(getComputedStyle(dot).outlineColor).toBe('rgb(41, 128, 171)');
    document.documentElement.dataset['theme'] = 'dark';
    const dark = getComputedStyle(dot).outlineColor;
    delete document.documentElement.dataset['theme'];
    expect(dark).toBe('rgb(79, 186, 239)');
    expect(getComputedStyle(dot).outlineOffset).withContext('畫在裡面，貼著邊時不會被切掉').toBe('-2px');
  });

  it('底線頁籤沒有焦點時是直角，選中的底線兩端不會彎', () => {
    expect(getComputedStyle(el('line', '[role="tab"]')).borderRadius).toBe('0px');
  });

  it('輪播圓點沒有焦點時是直角，點擊區的四個角都點得到', () => {
    expect(getComputedStyle(el('dot', 'button')).borderRadius).toBe('0px');
  });

  it('步驟條左側導覽：沒有區段標題時，第一項的焦點框上緣還在捲動區裡，不會被裁掉；導覽的位置不變', () => {
    const nav = el('nav', '.sn-nav');
    const pill = el('nav', '.sn-pill');
    pill.focus();
    const s = getComputedStyle(pill);
    const reach = parseFloat(s.outlineWidth) + parseFloat(s.outlineOffset);
    expect(pill.getBoundingClientRect().top - nav.getBoundingClientRect().top).toBeGreaterThanOrEqual(reach);
    const n = getComputedStyle(nav);
    expect(parseFloat(n.paddingTop) + parseFloat(n.marginTop)).withContext('多留的空間用外距收回').toBe(0);
    expect(parseFloat(n.paddingBottom) + parseFloat(n.marginBottom)).toBe(0);
  });
});
