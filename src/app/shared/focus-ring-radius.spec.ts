import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { CarouselDotComponent } from './components/carousel-dot/carousel-dot.component';
import { CollapsibleComponent } from './components/collapsible/collapsible.component';
import { DatePickerComponent } from './components/date-picker/date-picker.component';
import { NumberListComponent } from './components/number-list/number-list.component';
import { ProcessToastComponent } from './components/process-toast/process-toast.component';
import { RadioChipComponent } from './components/radio-chip/radio-chip.component';
import { StepperComponent } from './components/stepper/stepper.component';
import { TabsComponent } from './components/tabs/tabs.component';
import { TemplateVarPanelComponent } from './components/template-var-panel/template-var-panel.component';
import { UploadDropzoneComponent } from './components/upload-dropzone/upload-dropzone.component';
import { emulateStateCascade } from './testing/state-cascade';

/** 焦點外框都要有圓角（2026-12-31 使用者的要求）。外框跟著元素的 border-radius 走，所以驗有焦點時的圓角。 */
@Component({
  standalone: true,
  imports: [CarouselDotComponent, CollapsibleComponent, DatePickerComponent, FormsModule, NumberListComponent, RadioChipComponent, StepperComponent, TabsComponent, UploadDropzoneComponent],
  template: `
    <app-tabs data-testid="line" ariaLabel="分組" [items]="items" value="a"></app-tabs>
    <app-tabs data-testid="pill" ariaLabel="分組" [items]="items" value="a" appearance="pill"></app-tabs>
    <app-collapsible data-testid="section">標題</app-collapsible>
    <app-collapsible data-testid="card" appearance="card">標題</app-collapsible>
    <app-stepper data-testid="steps" [steps]="['一', '二', '三']" [currentStep]="1"></app-stepper>
    <app-stepper data-testid="nav" variant="nav" [navSections]="sections" activePage="a1" [expandedPageIds]="['a']"></app-stepper>
    <app-date-picker data-testid="date" mode="year" [clearable]="true" ngModel="115"></app-date-picker>
    <div style="width: 300px"><app-number-list data-testid="list" [label]="long" [text]="long" [actions]="['view', 'delete']"></app-number-list></div>
    <app-radio-chip data-testid="chip" text="已選" [showCancel]="true" [ngModel]="true"></app-radio-chip>
    <app-upload-dropzone data-testid="drop"></app-upload-dropzone>
    <app-carousel-dot data-testid="dot"></app-carousel-dot>
    <app-carousel-dot data-testid="bar" variant="Line" text="第一則"></app-carousel-dot>`,
})
class HostComponent {
  long = '很長的檔名'.repeat(20);
  items = [{ value: 'a', label: '甲' }, { value: 'b', label: '乙' }];
  sections = [{ pages: [{ id: 'a', num: '1', label: '基本資料', subItems: [{ id: 'a1', label: '參考文件' }, { id: 'a2', label: '個人資料' }] }] }];
}

describe('焦點外框的圓角', () => {
  let fixture: ComponentFixture<HostComponent>;

  beforeEach(async () => {
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    await fixture.whenStable(); // ngModel 的值下一輪才寫進元件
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
    ['日期選擇器的清除鈕', 'date', '.dp-clear', '4px'],
    ['檔案清單的按鈕', 'list', '.nl-action-btn--grey', '4px'],
    ['檔案清單的刪除鈕', 'list', '.nl-action-btn--red', '4px'],
    ['單選晶片的取消鈕', 'chip', '.chip__cancel', '50%'],
    ['上傳區', 'drop', '.upload-dropzone', '8px'],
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

  it('頁籤列本身不是 Tab 停點（放不下時 Firefox 會多停一次，畫出直角外框）', () => {
    const list = el('line', '[role="tablist"]');
    expect(list.getAttribute('tabindex')).toBe('-1');
    expect(getComputedStyle(list).outlineStyle).toBe('none');
  });

  it('檔案清單：滑過的灰底上框線看得清楚，淺色用深一階的藍；單選晶片的取消鈕是白框', () => {
    const btn = el('list', '.nl-action-btn--grey');
    btn.focus();
    expect(getComputedStyle(btn).outlineColor).toBe('rgb(41, 128, 171)');
    const cancel = el('chip', '.chip__cancel');
    (cancel.closest('.chip') as HTMLElement).style.transition = 'none'; // 字色從灰變白有漸變
    cancel.focus();
    expect(getComputedStyle(cancel).outlineColor).toBe('rgb(255, 255, 255)');
  });

  it('檔案清單被截斷的標題和檔名：框畫在裡面、4px 圓角', () => {
    for (const sel of ['.nl-label', '.nl-text']) {
      const t = el('list', sel);
      t.tabIndex = 0; // 平常由提示元件在截斷時加上
      t.focus();
      const s = getComputedStyle(t);
      expect([s.outlineStyle, s.outlineOffset, s.borderTopLeftRadius, s.outlineColor]).withContext(sel).toEqual(['solid', '-2px', '4px', 'rgb(41, 128, 171)']);
    }
  });

  it('提示訊息的按鈕：框的四角都是圓的，按鈕自己的左邊維持直角（貼著分隔線）', () => {
    for (const [size, right] of [['M', '6px'], ['S', '4px']] as const) {
      const f = TestBed.createComponent(ProcessToastComponent);
      f.componentRef.setInput('type', 'success');
      f.componentRef.setInput('message', '已移除項目');
      f.componentRef.setInput('size', size);
      f.componentRef.setInput('stackMode', true);
      f.componentRef.setInput('duration', 999999);
      f.componentRef.setInput('action', { label: '復原', onClick: () => {} });
      f.detectChanges();
      document.body.appendChild(f.nativeElement);
      const btn = f.nativeElement.querySelector('.toast__action') as HTMLElement;
      btn.focus();
      const ring = getComputedStyle(btn, '::after');
      expect(ring.outlineStyle).withContext(size).toBe('solid');
      expect([ring.borderTopLeftRadius, ring.borderTopRightRadius, ring.borderBottomRightRadius, ring.borderBottomLeftRadius]).withContext(size).toEqual(['4px', right, right, '4px']);
      expect(getComputedStyle(btn).borderTopLeftRadius).withContext(size).toBe('0px');
      expect(getComputedStyle(btn).outlineStyle).withContext('不會有兩圈').toBe('none');
      f.nativeElement.remove();
      f.destroy();
    }
  });

  it('範本變數面板：觸發鈕、搜尋欄、選項和鍵盤選到的選項都是圓角外框', async () => {
    const f = TestBed.createComponent(TemplateVarPanelComponent);
    f.componentInstance.varDefs = [{ key: 'A', label: '甲', group: 'basic' }];
    f.detectChanges();
    document.body.appendChild(f.nativeElement);
    const trigger = f.nativeElement.querySelector('.tvp-trigger') as HTMLElement;
    trigger.focus();
    expect([getComputedStyle(trigger).outlineStyle, getComputedStyle(trigger).borderRadius]).toEqual(['solid', '200px']);
    trigger.click();
    f.detectChanges();
    // 面板搬到 body、定位完才顯示，在那之前聚焦不了
    for (let i = 0; i < 60 && !document.querySelector('body > .tvp-panel'); i++) await new Promise((done) => setTimeout(done, 16));
    await new Promise((done) => setTimeout(done, 50));
    const pick = (sel: string) => (document.querySelector(`.tvp-panel ${sel}`) as HTMLElement);
    const search = pick('.tvp-search');
    search.focus();
    expect(document.activeElement).toBe(search);
    expect([getComputedStyle(search).outlineStyle, getComputedStyle(search).outlineWidth, getComputedStyle(search).borderRadius]).toEqual(['solid', '2px', '4px']);
    const chip = pick('.tvp-chip');
    const look = () => { const s = getComputedStyle(chip); return [s.outlineStyle, s.outlineColor, s.borderRadius, s.outlineOffset]; };
    chip.focus();
    expect(look()).toEqual(['solid', 'rgb(41, 128, 171)', '4px', '-2px']);
    chip.blur();
    chip.classList.add('tvp-chip--active');
    expect(look()).withContext('用上下鍵選到的').toEqual(['solid', 'rgb(41, 128, 171)', '4px', '-2px']);
    f.nativeElement.remove();
    f.destroy();
  });
});
