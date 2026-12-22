import { ApplicationRef, Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { SelectComponent, SelectOption } from './select.component';
import { TooltipDirective } from '../../directives/tooltip/tooltip.directive';

// 長名稱被切掉時顯示全名、裁中間（UX-11，2026-12-22）。用真的範本與 ngModel，不直接呼叫元件方法改狀態。
// 面板掛在 body 上、由 ApplicationRef 更新畫面，所以每次操作後都跑一次 appRef.tick()。

const SHORT_A = '短名稱';
const LONG_B = '示範國際貿易股份有限公司台北第一分公司';
const LONG_C = '示範國際貿易股份有限公司台中第二分公司';
const SHORT_D = '另一個短的';
const OPTS: SelectOption[] = [
  { value: 'a', label: SHORT_A },
  { value: 'b', label: LONG_B },
  { value: 'c', label: LONG_C },
  { value: 'd', label: SHORT_D },
];

@Component({
  standalone: true,
  imports: [SelectComponent, FormsModule],
  template: `
    <div [style.width.px]="width">
      <app-select [options]="options" [(ngModel)]="value" [truncate]="truncate" [clearable]="clearable"></app-select>
    </div>
  `,
})
class TruncateHostComponent {
  width = 240;
  options: SelectOption[] = OPTS;
  value: string | null = null;
  truncate: 'end' | 'middle' = 'end';
  clearable = false;
}

/** 靜態寫法（不綁定）：互動檢查清單第 11 條「固定屬性」 */
@Component({
  standalone: true,
  imports: [SelectComponent, FormsModule],
  template: `<div style="width:240px"><app-select [options]="options" [(ngModel)]="value" truncate="middle"></app-select></div>`,
})
class StaticMiddleHostComponent {
  options = OPTS;
  value: string | null = 'b';
}

const keyboard = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true }));
const pointer = () => document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true }));
const key = (el: HTMLElement, k: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
const portals = () => Array.from(document.querySelectorAll('app-tooltip-portal'));
const tipText = () => portals().map((p) => (p.textContent ?? '').trim());
const options = () => Array.from(document.querySelectorAll<HTMLButtonElement>('app-select-panel .panel-option'));
const labels = () => Array.from(document.querySelectorAll<HTMLElement>('app-select-panel .panel-option__label'));
const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
/** 報讀軟體讀得到的字：拿掉 aria-hidden 的部分 */
function spokenText(el: HTMLElement): string {
  const clone = el.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
  return (clone.textContent ?? '').replace(/\s+/g, '');
}
/** 畫面上看得到的字：拿掉看不見的報讀專用文字 */
function visibleText(el: HTMLElement): string {
  const clone = el.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.select-sr, .panel-sr').forEach((n) => n.remove());
  return (clone.textContent ?? '').replace(/\s+/g, '');
}
const overflows = (el: HTMLElement) => el.scrollWidth > el.clientWidth + 1;

describe('SelectComponent — 長名稱被切掉時顯示全名（UX-11）', () => {
  let fixture: ComponentFixture<TruncateHostComponent>;
  let appRef: ApplicationRef;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [TruncateHostComponent, StaticMiddleHostComponent] }).compileComponents();
    appRef = TestBed.inject(ApplicationRef);
  });

  afterEach(() => {
    fixture?.destroy();
    document.querySelectorAll('app-select-panel, app-tooltip-portal').forEach((n) => n.remove());
  });

  const setup = (patch: Partial<TruncateHostComponent> = {}) => {
    fixture = TestBed.createComponent(TruncateHostComponent);
    Object.assign(fixture.componentInstance, patch);
    document.body.appendChild(fixture.nativeElement);
    fixture.autoDetectChanges(true);
    fixture.detectChanges();
  };
  const select = () => fixture.debugElement.query(By.directive(SelectComponent)).componentInstance as SelectComponent;
  const trigger = () => fixture.nativeElement.querySelector('[role="combobox"]') as HTMLElement;
  const triggerTip = () =>
    fixture.debugElement.query(By.css('[role="combobox"]')).injector.get(TooltipDirective);
  const openByClick = () => {
    pointer();
    (fixture.nativeElement.querySelector('.select-wrap') as HTMLElement).click();
    appRef.tick();
  };

  describe('選項：刪節號、提示', () => {
    it('AC-4 選項被切掉時畫出「…」：字包在文字層、文字層溢出並設刪節號，按鈕本身不溢出', fakeAsync(() => {
      setup();
      openByClick();
      const lbl = labels();
      expect(lbl.length).toBe(4);
      expect(getComputedStyle(lbl[1]).textOverflow).toBe('ellipsis');
      expect(getComputedStyle(lbl[1]).whiteSpace).toBe('nowrap');
      expect(overflows(lbl[1])).withContext('長名稱的文字層').toBeTrue();
      expect(overflows(options()[1])).withContext('按鈕本身').toBeFalse();
      expect(overflows(lbl[0])).withContext('短名稱').toBeFalse();
      select().close();
      flush();
    }));

    it('AC-1 滑過被切掉的選項 0.3 秒後顯示全名；滑過沒被切的不顯示', fakeAsync(() => {
      setup();
      openByClick();
      labels()[1].dispatchEvent(new Event('mouseenter'));
      tick(300);
      appRef.tick();
      expect(tipText()).toEqual([LONG_B]);
      labels()[1].dispatchEvent(new Event('mouseleave'));
      tick();
      labels()[0].dispatchEvent(new Event('mouseenter'));
      tick(300);
      expect(portals().length).toBe(0);
      labels()[0].dispatchEvent(new Event('mouseleave'));
      select().close();
      flush();
    }));

    it('AC-2 方向鍵移到被切掉的選項顯示全名；移到沒被切的消失', fakeAsync(() => {
      setup();
      keyboard();
      trigger().focus();
      key(trigger(), 'ArrowDown'); // 打開，移到第 1 項（短）
      appRef.tick();
      tick(300);
      expect(portals().length).withContext('短名稱').toBe(0);
      key(trigger(), 'ArrowDown'); // 第 2 項（長）
      appRef.tick();
      tick(300);
      appRef.tick();
      expect(tipText()).toEqual([LONG_B]);
      key(trigger(), 'ArrowDown'); // 第 3 項（另一個長）
      appRef.tick();
      tick(300);
      appRef.tick();
      expect(tipText()).toEqual([LONG_C]);
      key(trigger(), 'ArrowDown'); // 第 4 項（短）
      appRef.tick();
      tick(300);
      expect(portals().length).toBe(0);
      select().close();
      flush();
    }));

    it('AC-5 滑鼠停在 C、再用方向鍵移到 B：畫面上只有一個提示，是 B 的', fakeAsync(() => {
      setup({ value: 'a' });
      tick(16);
      openByClick();
      labels()[2].dispatchEvent(new Event('mouseenter'));
      tick(300);
      appRef.tick();
      expect(tipText()).toEqual([LONG_C]);
      keyboard();
      key(trigger(), 'ArrowDown'); // 從目前的值（第 1 項）移到第 2 項
      appRef.tick();
      tick(300);
      appRef.tick();
      expect(tipText()).toEqual([LONG_B]);
      select().close();
      flush();
    }));

    it('AC-5 反過來：方向鍵移到 B（顯示 B）、再滑過 C：只留 C（選項提示互斥）', fakeAsync(() => {
      setup({ value: 'a' });
      tick(16);
      openByClick();
      keyboard();
      key(trigger(), 'ArrowDown'); // 移到第 2 項（B）
      appRef.tick();
      tick(300);
      appRef.tick();
      expect(tipText()).toEqual([LONG_B]);
      labels()[2].dispatchEvent(new Event('mouseenter'));
      tick(300);
      appRef.tick();
      expect(tipText()).toEqual([LONG_C]);
      labels()[2].dispatchEvent(new Event('mouseleave'));
      select().close();
      flush();
    }));

    it('用鍵盤打開、目前的值被切掉：馬上顯示它的全名；用滑鼠點開不顯示（對照）', fakeAsync(() => {
      setup({ value: 'b' });
      tick(16);
      keyboard();
      trigger().focus();
      tick(300);
      triggerTip().onHide(); // 框上的提示先關掉，只看選項的
      key(trigger(), 'ArrowDown'); // 打開，停在目前的值（第 2 項）
      appRef.tick();
      tick(300);
      appRef.tick();
      expect(tipText()).withContext('鍵盤').toEqual([LONG_B]);
      key(trigger(), 'Escape');
      appRef.tick();
      flush();
      trigger().blur();
      openByClick();
      tick(300);
      appRef.tick();
      expect(portals().length).withContext('滑鼠').toBe(0);
      select().close();
      flush();
    }));

    it('選項提示上方放不下（選取框貼齊視窗頂端、提示有好幾行）：改放下方，不蓋住選項', fakeAsync(() => {
      const TALL = '很長的名稱'.repeat(20);
      setup({ options: [{ value: 't', label: TALL }, ...OPTS] });
      (fixture.nativeElement as HTMLElement).style.cssText = 'position:fixed; top:0; left:0;';
      fixture.detectChanges();
      openByClick();
      const text = labels()[0].getBoundingClientRect(); // 提示對著選項的文字定位
      labels()[0].dispatchEvent(new Event('mouseenter'));
      tick(300);
      appRef.tick();
      tick(50); // 定位排在下一幀
      const portal = document.querySelector('app-tooltip-portal') as HTMLElement;
      expect(portal.style.top).withContext('已經定位').not.toBe('');
      const tip = portal.getBoundingClientRect();
      expect(tip.height).withContext('上方真的放不下').toBeGreaterThan(text.top);
      expect(tip.top).withContext('不蓋住選項的字').toBeGreaterThanOrEqual(text.bottom - 0.5);
      labels()[0].dispatchEvent(new Event('mouseleave'));
      select().close();
      flush();
    }));

    it('選取框提示上方放不下（選取框貼齊視窗頂端）：改放下方，不蓋住選取框', fakeAsync(() => {
      const TALL = '很長的名稱'.repeat(20);
      setup({ options: [{ value: 't', label: TALL }, ...OPTS], value: 't' });
      (fixture.nativeElement as HTMLElement).style.cssText = 'position:fixed; top:0; left:0;';
      fixture.detectChanges();
      tick(16);
      keyboard();
      trigger().focus();
      tick(300);
      appRef.tick();
      tick(50); // 定位排在下一幀
      const box = trigger().getBoundingClientRect();
      const portal = document.querySelector('app-tooltip-portal') as HTMLElement;
      expect(portal.style.top).withContext('已經定位').not.toBe('');
      const tip = portal.getBoundingClientRect();
      expect(tip.height).withContext('上方真的放不下').toBeGreaterThan(box.top);
      expect(tip.top).toBeGreaterThanOrEqual(box.bottom - 0.5);
      trigger().blur();
      flush();
    }));

    it('AC-18 選項按鈕與文字層都不進 Tab 順序（被切掉也不加 tabindex=0）', fakeAsync(() => {
      setup();
      openByClick();
      for (const b of options()) expect(b.getAttribute('tabindex')).toBe('-1');
      for (const l of labels()) expect(l.getAttribute('tabindex')).toBe('-1');
      select().close();
      flush();
    }));

    it('AC-9 清單開著時按 Tab：清單與選項的提示一起消失', fakeAsync(() => {
      setup();
      keyboard();
      trigger().focus();
      key(trigger(), 'ArrowDown');
      key(trigger(), 'ArrowDown');
      appRef.tick();
      tick(300);
      appRef.tick();
      expect(portals().length).toBe(1);
      key(trigger(), 'Tab');
      appRef.tick();
      expect(document.querySelector('app-select-panel .panel-option')).toBeNull();
      expect(portals().length).toBe(0);
      flush();
    }));

    it('AC-9 清單開著時按 Esc：清單與選項的提示一起消失', fakeAsync(() => {
      setup();
      keyboard();
      trigger().focus();
      key(trigger(), 'ArrowDown');
      key(trigger(), 'ArrowDown');
      appRef.tick();
      tick(300);
      appRef.tick();
      expect(portals().length).toBe(1);
      key(trigger(), 'Escape');
      appRef.tick();
      expect(portals().length).toBe(0);
      flush();
    }));
  });

  describe('框裡選好的字：提示', () => {
    it('AC-3 選好的值被切掉：滑過框顯示全名', fakeAsync(() => {
      setup({ value: 'b' });
      tick(16);
      trigger().dispatchEvent(new Event('mouseenter'));
      tick(300);
      appRef.tick();
      expect(tipText()).toEqual([LONG_B]);
      trigger().dispatchEvent(new Event('mouseleave'));
      flush();
    }));

    it('AC-3 用 Tab（鍵盤）移到框顯示全名；用滑鼠讓框拿到焦點不顯示', fakeAsync(() => {
      setup({ value: 'b' });
      tick(16);
      pointer();
      trigger().focus();
      tick(300);
      expect(portals().length).withContext('滑鼠').toBe(0);
      trigger().blur();
      keyboard();
      trigger().focus();
      tick(300);
      appRef.tick();
      expect(tipText()).withContext('鍵盤').toEqual([LONG_B]);
      trigger().blur();
      flush();
    }));

    it('沒被切掉的值：滑過框不顯示', fakeAsync(() => {
      setup({ value: 'a' });
      tick(16);
      trigger().dispatchEvent(new Event('mouseenter'));
      tick(300);
      expect(portals().length).toBe(0);
      trigger().dispatchEvent(new Event('mouseleave'));
      flush();
    }));

    it('AC-6 清單打開時框上的提示不出現；關上後再滑過才出現', fakeAsync(() => {
      setup({ value: 'b' });
      tick(16);
      openByClick();
      trigger().dispatchEvent(new Event('mouseenter'));
      tick(300);
      appRef.tick();
      expect(portals().length).withContext('打開時').toBe(0);
      trigger().dispatchEvent(new Event('mouseleave'));
      select().close();
      fixture.detectChanges(); // 測試直接呼叫 close()，不在 Angular 的事件裡，自己更新畫面
      trigger().dispatchEvent(new Event('mouseenter'));
      tick(300);
      appRef.tick();
      expect(tipText()).withContext('關上後').toEqual([LONG_B]);
      trigger().dispatchEvent(new Event('mouseleave'));
      flush();
    }));

    it('AC-8 框上的提示開著、清單關著按 Esc：只關提示，焦點留著、不往外傳；再按一次照原本', fakeAsync(() => {
      setup({ value: 'b' });
      tick(16);
      const outer = jasmine.createSpy('document keydown');
      document.addEventListener('keydown', outer);
      try {
        keyboard();
        trigger().focus();
        tick(300);
        appRef.tick();
        expect(triggerTip().isShown).toBeTrue();
        key(trigger(), 'Escape');
        tick();
        expect(portals().length).withContext('第一次 Esc 後的提示').toBe(0);
        expect(document.activeElement).withContext('焦點').toBe(trigger());
        expect(outer.calls.count()).withContext('外層收到幾次 keydown（Shift 那一下之後）').toBe(1);
        key(trigger(), 'Escape');
        tick();
        expect(outer.calls.count()).withContext('第二次 Esc 往外傳').toBe(2);
        expect(document.activeElement).not.toBe(trigger());
      } finally {
        document.removeEventListener('keydown', outer);
      }
      flush();
    }));

    it('提示沒開時按 Esc：照原本（往外傳、框失焦）', fakeAsync(() => {
      setup({ value: 'a' });
      tick(16);
      const outer = jasmine.createSpy('document keydown');
      keyboard();
      trigger().focus();
      tick(300);
      document.addEventListener('keydown', outer);
      try {
        key(trigger(), 'Escape');
        expect(outer).toHaveBeenCalledTimes(1);
        expect(document.activeElement).not.toBe(trigger());
      } finally {
        document.removeEventListener('keydown', outer);
      }
      flush();
    }));
  });

  describe('truncate="middle"：裁中間', () => {
    // 等重裁做完：畫好後那一幀重裁；尺寸監聽剛掛上時會回報一次目前大小，再排一次重裁（下一幀），所以等三幀
    const settle = async () => {
      await frame();
      await frame();
      await frame();
      appRef.tick();
      await fixture.whenStable();
    };
    const fitted = (el: HTMLElement) => el.querySelector<HTMLElement>('[aria-hidden="true"]:not(.select-status):not(.panel-status)');

    it('AC-10、13 框：只有一個「…」、開頭與結尾都在、不溢出；報讀念全名、不念兩次', async () => {
      setup({ value: 'b', truncate: 'middle' });
      await settle();
      const shown = visibleText(trigger());
      expect(shown.split('…').length - 1).toBe(1);
      expect(LONG_B.startsWith(shown.split('…')[0])).toBeTrue();
      expect(LONG_B.endsWith(shown.split('…')[1])).toBeTrue();
      expect(shown.split('…')[1].length).toBeGreaterThan(0);
      expect(overflows(trigger())).toBeFalse();
      expect(spokenText(trigger())).toBe(LONG_B);
    });

    it('AC-10 選項：被切掉的選項只有一個「…」、不溢出；報讀念全名', async () => {
      setup({ truncate: 'middle' });
      await settle();
      openByClick();
      await settle();
      const lbl = labels();
      for (const i of [1, 2]) {
        const shown = visibleText(lbl[i]);
        expect(shown.split('…').length - 1).withContext(`第 ${i + 1} 項`).toBe(1);
        expect(overflows(lbl[i])).withContext(`第 ${i + 1} 項`).toBeFalse();
        expect(spokenText(options()[i])).toBe(OPTS[i].label);
      }
      select().close();
    });

    it('AC-10 裁中間的選項滑過也顯示全名（字已裁好、文字層不溢出，靠「有被裁」判斷）', fakeAsync(() => {
      setup({ truncate: 'middle' });
      tick(16);
      openByClick();
      tick(16);
      appRef.tick();
      expect(overflows(labels()[1])).toBeFalse();
      labels()[1].dispatchEvent(new Event('mouseenter'));
      tick(300);
      appRef.tick();
      expect(tipText()).toEqual([LONG_B]);
      labels()[1].dispatchEvent(new Event('mouseleave'));
      select().close();
      flush();
    }));

    it('AC-14 放得下：middle 跟 end 一模一樣，沒有「…」，沒有另外的報讀文字', async () => {
      setup({ value: 'a', truncate: 'middle' });
      await settle();
      expect(visibleText(trigger())).toBe(SHORT_A);
      expect(fitted(trigger())).toBeNull();
      expect(trigger().querySelector('.select-sr')).toBeNull();
      openByClick();
      await settle();
      expect(fitted(labels()[0])).toBeNull();
      expect(visibleText(labels()[0])).toBe(SHORT_A);
      select().close();
    });

    it('AC-11 框寬從 240 改成 180：重裁、不溢出、留得比較少', async () => {
      setup({ value: 'b', truncate: 'middle' });
      await settle();
      const wide = visibleText(trigger());
      fixture.componentInstance.width = 180;
      fixture.detectChanges();
      await settle();
      await settle();
      const narrow = visibleText(trigger());
      expect(narrow.length).toBeLessThan(wide.length);
      expect(narrow.split('…').length - 1).toBe(1);
      expect(overflows(trigger())).toBeFalse();
    });

    it('AC-11 使用端換了值：框重裁成新值', async () => {
      setup({ value: 'b', truncate: 'middle' });
      await settle();
      fixture.componentInstance.value = 'c';
      fixture.detectChanges();
      await settle();
      expect(spokenText(trigger())).toBe(LONG_C);
      const shown = visibleText(trigger());
      expect(LONG_C.endsWith(shown.split('…')[1])).toBeTrue();
      expect(shown.endsWith('台中第二分公司'.slice(-2))).toBeTrue();
    });

    // 畫面外的框（文件網站嵌入的範例）：WebKit 把下一幀壓到約 10 秒一次，重裁靠 100ms 的計時器備援（after-next-frame.ts）
    const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
    it('下一幀一直不來（畫面外的框）：選取框照樣在 100ms 內裁中間', async () => {
      // spyOn 在測試結束時自動還原 window.requestAnimationFrame
      spyOn(window, 'requestAnimationFrame').and.returnValue(0);
      setup({ value: 'b', truncate: 'middle' });
      await wait(150);
      const shown = visibleText(trigger());
      expect(shown.split('…').length - 1).withContext(`畫面上是「${shown}」`).toBe(1);
      expect(spokenText(trigger())).toBe(LONG_B);
      expect(overflows(trigger())).toBeFalse();
    });

    it('下一幀一直不來（畫面外的框）：清單開著時換一組選項，選項照樣在 100ms 內重裁', async () => {
      setup({ truncate: 'middle' });
      await settle();
      openByClick();
      await settle();
      spyOn(window, 'requestAnimationFrame').and.returnValue(0);
      const NEW = '另一家示範有限公司桃園營業處第三辦公室';
      fixture.componentInstance.options = [{ value: 'x', label: NEW }, OPTS[0]];
      fixture.detectChanges();
      appRef.tick();
      await wait(150);
      const shown = visibleText(labels()[0]);
      expect(shown.split('…').length - 1).withContext(`畫面上是「${shown}」`).toBe(1);
      expect(overflows(labels()[0])).toBeFalse();
      select().close();
    });

    it('AC-11 清單開著時換一組選項：選項重裁', async () => {
      setup({ truncate: 'middle' });
      await settle();
      openByClick();
      await settle();
      const NEW = '另一家示範有限公司桃園營業處第三辦公室';
      fixture.componentInstance.options = [{ value: 'x', label: NEW }, OPTS[0]];
      fixture.detectChanges();
      appRef.tick();
      // 換選項的同一幀：舊選項裁好的字不會留在新選項上
      expect(visibleText(labels()[0])).withContext('換選項的同一幀').toBe(NEW);
      expect(visibleText(labels()[1])).withContext('換選項的同一幀').toBe(SHORT_A);
      await settle();
      const lbl = labels();
      expect(lbl.length).toBe(2);
      expect(spokenText(options()[0])).toBe(NEW);
      const shown = visibleText(lbl[0]);
      expect(shown.split('…').length - 1).toBe(1);
      expect(NEW.endsWith(shown.split('…')[1])).toBeTrue();
      expect(overflows(lbl[0])).toBeFalse();
      select().close();
    });

    it('AC-11 字型載入完：重裁（用字距模擬字型換了、框的大小不變）', async () => {
      setup({ value: 'b', truncate: 'middle' });
      await settle();
      expect(overflows(trigger())).toBeFalse();
      trigger().style.letterSpacing = '12px';
      await frame();
      expect(overflows(trigger())).withContext('字變寬、還沒重裁').toBeTrue();
      document.fonts.dispatchEvent(new Event('loadingdone'));
      await settle();
      expect(overflows(trigger())).withContext('字型載入完後').toBeFalse();
      expect(visibleText(trigger()).split('…').length - 1).toBe(1);
      trigger().style.letterSpacing = '';
    });

    it('AC-11 字型載入完：清單的選項也重裁；字變小時留更多字（先放回全名再量可用寬度）', async () => {
      setup({ truncate: 'middle' });
      await settle();
      openByClick();
      await settle();
      const before = visibleText(labels()[1]);
      // 用字級模擬換了字型（canvas 量字讀得到字級，讀不到字距）
      document.querySelector<HTMLElement>('app-select-panel')!.style.fontSize = '11px';
      document.fonts.dispatchEvent(new Event('loadingdone'));
      await settle();
      const after = visibleText(labels()[1]);
      expect(after.split('…').length - 1).toBe(1);
      expect(after.length).withContext(`前「${before}」後「${after}」`).toBeGreaterThan(before.length);
      expect(overflows(labels()[1])).toBeFalse();
      select().close();
    });

    it('AC-12 按清除鈕：框沒有值，裁好的字清掉，提示文字變空', async () => {
      setup({ value: 'b', truncate: 'middle', clearable: true });
      await settle();
      expect(fitted(trigger())).not.toBeNull();
      (fixture.nativeElement.querySelector('[data-testid="select-clear"]') as HTMLElement)
        .dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      fixture.detectChanges();
      // 同一幀就清掉，不留一幀「沒有值卻畫著裁過的字」
      expect(fitted(trigger())).withContext('清除的同一幀').toBeNull();
      expect(visibleText(trigger())).withContext('清除的同一幀').toBe('請選擇');
      await settle();
      expect(fixture.componentInstance.value).toBeNull();
      expect(fitted(trigger())).toBeNull();
      expect(visibleText(trigger())).toBe('請選擇');
      expect(triggerTip().text).toBe('');
    });

    it('選中項目的名稱換了（使用端換一組選項，值不變）：框重裁成新名稱', async () => {
      setup({ value: 'b', truncate: 'middle' });
      await settle();
      const RENAMED = '示範國際貿易股份有限公司新竹第四分公司';
      fixture.componentInstance.options = OPTS.map((o) => (o.value === 'b' ? { ...o, label: RENAMED } : o));
      fixture.detectChanges();
      await settle();
      expect(spokenText(trigger())).toBe(RENAMED);
      const shown = visibleText(trigger());
      expect(shown.split('…').length - 1).toBe(1);
      expect(RENAMED.endsWith(shown.split('…')[1])).toBeTrue();
    });

    it('中途把 truncate 從 end 改成 middle：開始裁中間、跟著寬度重裁；改回 end：還原', async () => {
      setup({ value: 'b' });
      await settle();
      expect(fitted(trigger())).toBeNull();
      fixture.componentInstance.truncate = 'middle';
      fixture.detectChanges();
      await settle();
      expect(visibleText(trigger()).split('…').length - 1).withContext('改成 middle').toBe(1);
      const wide = visibleText(trigger());
      fixture.componentInstance.width = 180;
      fixture.detectChanges();
      await settle();
      expect(visibleText(trigger()).length).withContext('改成 middle 後變窄').toBeLessThan(wide.length);
      fixture.componentInstance.truncate = 'end';
      fixture.detectChanges();
      await settle();
      expect(fitted(trigger())).withContext('改回 end').toBeNull();
      expect(visibleText(trigger())).toBe(LONG_B);
    });

    it('有狀態標記的值、框變寬：留更多字（文字那一格依內容寬度縮放，先放回全名才量得到可用寬度）', async () => {
      setup({
        options: OPTS.map((o) => (o.value === 'c' ? { ...o, status: { label: '需處理' } } : o)),
        value: 'c',
        truncate: 'middle',
        width: 180,
      });
      await settle();
      const narrow = visibleText(trigger());
      expect(narrow.split('…').length - 1).withContext(`窄：「${narrow}」`).toBe(1);
      fixture.componentInstance.width = 300;
      fixture.detectChanges();
      await settle();
      const wide = visibleText(trigger());
      expect(wide.length).withContext(`窄「${narrow}」寬「${wide}」`).toBeGreaterThan(narrow.length);
      expect(overflows(trigger().querySelector('.select-field__text') as HTMLElement)).toBeFalse();
    });

    it('可輸入模式（searchable）的選取框不裁中間', async () => {
      fixture = TestBed.createComponent(TruncateHostComponent);
      Object.assign(fixture.componentInstance, { value: 'b', truncate: 'middle', width: 160 });
      document.body.appendChild(fixture.nativeElement);
      fixture.debugElement.query(By.directive(SelectComponent)).componentInstance.searchable = true;
      fixture.autoDetectChanges(true);
      fixture.detectChanges();
      await settle();
      const input = fixture.nativeElement.querySelector('input.select-field') as HTMLInputElement;
      expect(input.value).toBe(LONG_B);
      expect(select().fittedLabel()).toBeNull();
    });

    it('互動檢查清單第 11 條：靜態寫法 truncate="middle" 也生效', async () => {
      const f = TestBed.createComponent(StaticMiddleHostComponent);
      document.body.appendChild(f.nativeElement);
      f.autoDetectChanges(true);
      f.detectChanges();
      await frame();
      await frame();
      await f.whenStable();
      const t = f.nativeElement.querySelector('[role="combobox"]') as HTMLElement;
      expect(visibleText(t).split('…').length - 1).toBe(1);
      expect(spokenText(t)).toBe(LONG_B);
      f.destroy();
    });

    it('AC-16 觸控裝置：選項不裁中間（換行顯示全名），框照樣裁中間', async () => {
      const real = window.matchMedia.bind(window);
      spyOn(window, 'matchMedia').and.callFake((q: string) =>
        q === '(hover: none) and (pointer: coarse)'
          ? ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} } as unknown as MediaQueryList)
          : real(q));
      setup({ value: 'b', truncate: 'middle' });
      await settle();
      expect(visibleText(trigger()).split('…').length - 1).withContext('框').toBe(1);
      openByClick();
      await settle();
      for (const l of labels()) expect(fitted(l)).withContext('選項').toBeNull();
      expect(visibleText(labels()[1])).toBe(LONG_B);
      select().close();
    });
  });

  it('預設是 end：沒設 truncate 時不裁中間', async () => {
    setup({ value: 'b' });
    await frame();
    await frame();
    expect(visibleText(trigger())).toBe(LONG_B);
    expect(trigger().querySelector('[aria-hidden="true"]')).toBeNull();
  });
});
