import { ApplicationRef, Component, NgZone } from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { ComponentFixture, TestBed, fakeAsync, flush, tick } from '@angular/core/testing';
import { SelectComponent, SelectOption } from './select.component';
import { TooltipDirective } from '../../directives/tooltip/tooltip.directive';
import { contentWidth as layoutContent, fontOf, measureWidth, truncateMiddle, visibleOverflow } from './truncate-middle';
import { finishAnimations } from '../../testing/animations';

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

/**
 * 停用的三種來源：
 * - input：只有元件的 disabled 輸入（不掛表單，值用 writeValue 放進去）
 * - control：表單控制項 disable()，走 setDisabledState
 * - ngmodel：ngModel 旁邊寫 [disabled]，ngModel 走 setDisabledState、元件的輸入也收到（平台最常見的寫法）
 */
@Component({
  standalone: true,
  imports: [SelectComponent, FormsModule, ReactiveFormsModule],
  template: `
    <div style="width:240px">
      @if (mode === 'input') {
        <app-select [options]="options" [disabled]="off"></app-select>
      } @else if (mode === 'control') {
        <app-select [options]="options" [formControl]="ctrl"></app-select>
      } @else {
        <app-select [options]="options" [(ngModel)]="value" [disabled]="off"></app-select>
      }
    </div>
  `,
})
class DisabledHostComponent {
  mode: 'input' | 'control' | 'ngmodel' = 'input';
  options = OPTS;
  value: string | null = 'b';
  off = false;
  ctrl = new FormControl<string | null>('b');
}

const keyboard = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true }));
const pointer = () => document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true }));
const key = (el: HTMLElement, k: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
const portals = () => Array.from(document.querySelectorAll('app-tooltip-portal'));
const tipText = () => portals().map((p) => (p.textContent ?? '').trim());
const options = () => Array.from(document.querySelectorAll<HTMLButtonElement>('app-select-panel .panel-option'));
const labels = () => Array.from(document.querySelectorAll<HTMLElement>('app-select-panel .panel-option__label'));
const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
/** 選取框裡畫字的那一層：有狀態標記時是 .select-field__text，沒有時是選取框本身 */
const textLayerOf = (t: HTMLElement) => (t.querySelector('.select-field__text') as HTMLElement | null) ?? t;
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
  /** 選取框整格：滑過範圍（全名提示看這一格的滑進、滑出；2026-12-23 第一輪審查 D） */
  const wrap = () => fixture.nativeElement.querySelector('.select-wrap') as HTMLElement;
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
      options()[1].dispatchEvent(new Event('mouseenter'));
      tick(300);
      appRef.tick();
      expect(tipText()).toEqual([LONG_B]);
      options()[1].dispatchEvent(new Event('mouseleave'));
      tick();
      options()[0].dispatchEvent(new Event('mouseenter'));
      tick(300);
      expect(portals().length).toBe(0);
      options()[0].dispatchEvent(new Event('mouseleave'));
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
      options()[2].dispatchEvent(new Event('mouseenter'));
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
      options()[2].dispatchEvent(new Event('mouseenter'));
      tick(300);
      appRef.tick();
      expect(tipText()).toEqual([LONG_C]);
      options()[2].dispatchEvent(new Event('mouseleave'));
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
      options()[0].dispatchEvent(new Event('mouseenter'));
      tick(300);
      appRef.tick();
      tick(50); // 定位排在下一幀
      const portal = document.querySelector('app-tooltip-portal') as HTMLElement;
      expect(portal.style.top).withContext('已經定位').not.toBe('');
      const tip = portal.getBoundingClientRect();
      expect(tip.height).withContext('上方真的放不下').toBeGreaterThan(text.top);
      expect(tip.top).withContext('不蓋住選項的字').toBeGreaterThanOrEqual(text.bottom - 0.5);
      options()[0].dispatchEvent(new Event('mouseleave'));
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
      // 文字層不帶 tabindex：不進 Tab 順序，也不能被點進焦點（見選項的文字層不能聚焦那條）
      for (const l of labels()) expect(l.hasAttribute('tabindex')).toBeFalse();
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
      wrap().dispatchEvent(new Event('mouseenter'));
      tick(300);
      appRef.tick();
      expect(tipText()).toEqual([LONG_B]);
      wrap().dispatchEvent(new Event('mouseleave'));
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
      wrap().dispatchEvent(new Event('mouseenter'));
      tick(300);
      expect(portals().length).toBe(0);
      wrap().dispatchEvent(new Event('mouseleave'));
      flush();
    }));

    it('AC-6 清單打開時框上的提示不出現；關上後再滑過才出現', fakeAsync(() => {
      setup({ value: 'b' });
      tick(16);
      openByClick();
      wrap().dispatchEvent(new Event('mouseenter'));
      tick(300);
      appRef.tick();
      expect(portals().length).withContext('打開時').toBe(0);
      wrap().dispatchEvent(new Event('mouseleave'));
      select().close();
      fixture.detectChanges(); // 測試直接呼叫 close()，不在 Angular 的事件裡，自己更新畫面
      wrap().dispatchEvent(new Event('mouseenter'));
      tick(300);
      appRef.tick();
      expect(tipText()).withContext('關上後').toEqual([LONG_B]);
      wrap().dispatchEvent(new Event('mouseleave'));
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
      options()[1].dispatchEvent(new Event('mouseenter'));
      tick(300);
      appRef.tick();
      expect(tipText()).toEqual([LONG_B]);
      options()[1].dispatchEvent(new Event('mouseleave'));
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

    it('AC-11 字型載入完：清單的選項也重裁；字變小時留更多字（可用寬度跟現在畫的字無關）', async () => {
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

    it('有狀態標記的值、框變寬：留更多字（文字那一格依內容寬度縮放，量的時候要撐滿）', async () => {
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

  // ── 第一輪審查（2026-12-23）確認的問題：先寫會紅的測試，再修 ──
  describe('第一輪審查：量寬度、狀態標記、字型、滑過範圍、同時一個提示、看不到的提示', () => {
    const settle = async () => {
      await frame();
      await frame();
      await frame();
      appRef.tick();
      await fixture.whenStable();
    };
    const STATUS = { label: '需處理' };
    const LATIN_SHORT = ['Short', 'Hi', 'Wide', 'Mill', 'Ifl', 'Sample Co'];
    /** 文字層的內容寬度（小數）：外框減左右內距與框線 */
    const contentWidth = (el: HTMLElement) => {
      const cs = getComputedStyle(el);
      const px = (v: string) => parseFloat(v) || 0;
      return el.getBoundingClientRect().width - px(cs.paddingLeft) - px(cs.paddingRight) - px(cs.borderLeftWidth) - px(cs.borderRightWidth);
    };
    /** 看得到的字比文字層寬多少（小數）。大於 0 時 CSS 刪節號會再畫一個「…」、吃掉結尾 */
    const fracOver = (el: HTMLElement) => {
      const cut = el.querySelector<HTMLElement>(':scope > [aria-hidden="true"]:not(.select-status):not(.panel-status)');
      let w: number;
      if (cut) {
        w = cut.getBoundingClientRect().width;
      } else {
        const r = document.createRange();
        r.selectNodeContents(el);
        w = r.getBoundingClientRect().width;
      }
      return w - contentWidth(el);
    };
    const textLayer = () => (trigger().querySelector('.select-field__text') as HTMLElement | null) ?? trigger();

    it('A 英文短名稱放得下：清單裡、有狀態標記的選取框裡都原樣，不被裁', async () => {
      const opts = LATIN_SHORT.map((label, i) => ({ value: `l${i}`, label, status: STATUS }));
      setup({ options: opts, value: 'l0', truncate: 'middle' });
      await settle();
      expect(visibleText(textLayer())).withContext('選取框').toBe('Short');
      openByClick();
      await settle();
      expect(labels().map((l) => visibleText(l))).toEqual(LATIN_SHORT.map((x) => x.replace(/\s+/g, '')));
      select().close();
    });

    it('A 框寬帶小數：裁好的字不超出文字層（不會被 CSS 再畫第二個「…」）', async () => {
      setup({ value: 'b', truncate: 'middle' });
      await settle();
      for (const w of [200.3, 200.5, 217.7, 231.4, 239.6]) {
        fixture.componentInstance.width = w;
        fixture.detectChanges();
        await settle();
        expect(fracOver(textLayer())).withContext(`選取框 ${w}px：「${visibleText(textLayer())}」`).toBeLessThanOrEqual(0.01);
        openByClick();
        await settle();
        labels().forEach((l, i) => expect(fracOver(l)).withContext(`選項 ${i + 1}，${w}px：「${visibleText(l)}」`).toBeLessThanOrEqual(0.01));
        select().close();
        await settle();
      }
    });

    // 放得剛好：可用寬度只比字寬多零點幾 px。量整數（clientWidth）會少掉小數，放得下的字被當成放不下；
    // 量的時候沒撐滿，會量到現在畫的字（先前裁過的）的寬度。
    // 挑名稱：canvas 量的寬 c、畫面上的寬 d，可用寬度給 M = max(c, d) + 0.25；M 取整數（四捨五入或捨去）要小於 c，
    // 整數量法才一定把它當成放不下
    const WORDS = ['Sample', 'Wide', 'Mill', 'Quiet', 'Lake', 'Brown', 'Fox', 'Jumpy', 'Mega', 'Corp', 'Tiny', 'Shop', 'Blue', 'Sky', 'North', 'Star'];
    const CANDIDATES = WORDS.flatMap((a) => WORDS.filter((b) => b !== a).map((b) => `${a} ${b}`));
    const textWidth = (el: HTMLElement) => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().width; };
    const frac = (x: number) => x - Math.floor(x);
    const intCuts = (c: number, d: number) => { const m = Math.max(c, d) + 0.25; return Math.round(m) < c && Math.floor(m) < c ? m : null; };

    it('A 選取框（有狀態標記）放得剛好：先被裁、框再變寬到剛好放得下，原樣顯示', async () => {
      setup({ options: CANDIDATES.map((label, i) => ({ value: `c${i}`, label, status: STATUS })), value: 'c0', truncate: 'middle', width: 400 });
      await settle();
      const font = fontOf(textLayer());
      let pick = -1;
      let M = 0;
      for (let i = 0; i < CANDIDATES.length && pick < 0; i++) {
        const c = measureWidth(CANDIDATES[i], font)!;
        if (frac(c) < 0.03 || frac(c) > 0.2) continue;
        fixture.componentInstance.value = `c${i}`;
        fixture.detectChanges();
        await settle();
        const m = intCuts(c, textWidth(textLayer()));
        if (m !== null) { pick = i; M = m; }
      }
      expect(pick).withContext('要有一個名稱：可用寬度取整數就放不下').toBeGreaterThanOrEqual(0);
      trigger().classList.add('select-field--measuring');
      const offset = 400 - contentWidth(textLayer());
      trigger().classList.remove('select-field--measuring');
      fixture.componentInstance.width = 120;
      fixture.detectChanges();
      await settle();
      expect(visibleText(textLayer()).split('…').length - 1).withContext('先被裁').toBe(1);
      fixture.componentInstance.width = M + offset;
      fixture.detectChanges();
      await settle();
      expect(visibleText(textLayer())).withContext(`可用 ${M}`).toBe(CANDIDATES[pick].replace(/\s+/g, ''));
    });

    // 清單打開時有 150ms 的放大動畫（0.9 倍到 1 倍）。這條用畫面上的大小量（字寬、可用寬度），播的時候量到的是縮小後的寬：
    // 縮多少看量的時候播到哪裡，電腦忙、畫面更新慢一點就不一樣，調寬度的迴圈收斂不了（2026-12-24 整包測試 10 個種子紅 3 次）；
    // 沒紅的時候，實際可用寬度也比量到的多 4px 左右，測不到「剛好放得下」。所以把動畫跳到結尾再量
    const openSettled = async () => {
      openByClick();
      await settle();
      finishAnimations();
      await settle();
      const host = document.querySelector('app-select-panel') as HTMLElement;
      expect(host.getAnimations().length).withContext('量之前清單的進場動畫已經播完').toBe(0);
    };

    it('A 清單的選項放得剛好：原樣顯示', async () => {
      setup({ options: CANDIDATES.map((label, i) => ({ value: `c${i}`, label })), truncate: 'middle', width: 400 });
      await settle();
      await openSettled();
      const font = fontOf(labels()[0]);
      let pick = -1;
      let M = 0;
      let need = 0;
      let canvasW = 0;
      for (let i = 0; i < CANDIDATES.length && pick < 0; i++) {
        const c = measureWidth(CANDIDATES[i], font)!;
        const d = textWidth(labels()[i]);
        const m = intCuts(c, d);
        if (m !== null) { pick = i; M = m; need = Math.max(c, d); canvasW = c; }
      }
      expect(pick).withContext('要有一個名稱：可用寬度取整數就放不下').toBeGreaterThanOrEqual(0);
      // 清單的寬度跟選取框，文字層的寬度跟清單都不是固定差：逐次調整框寬，直到文字層撐滿時剛好是 M
      const room = () => {
        const host = document.querySelector('app-select-panel') as HTMLElement;
        host.classList.add('select-panel--measuring');
        const w = contentWidth(labels()[pick]);
        host.classList.remove('select-panel--measuring');
        return w;
      };
      let width = 400;
      let got = room();
      for (let k = 0; k < 6 && Math.abs(got - M) > 0.01; k++) {
        select().close();
        await settle();
        width += M - got;
        fixture.componentInstance.width = width;
        fixture.detectChanges();
        await settle();
        await openSettled();
        got = room();
      }
      // 排版以 1/64px 為單位，調不到剛好 M；只要「放得下」而且「取整數就放不下」，這條測的東西就成立
      expect(got).withContext(`文字層可用 ${got}，字寬 ${need}`).toBeGreaterThanOrEqual(need + 0.02);
      expect(Math.round(got)).withContext(`文字層可用 ${got}，canvas 字寬 ${canvasW}`).toBeLessThan(canvasW);
      expect(visibleText(labels()[pick])).withContext(`可用 ${got}`).toBe(CANDIDATES[pick].replace(/\s+/g, ''));
      select().close();
    });

    it('B 選中項目的狀態標記出現、消失（名稱沒變）：選取框重裁，不超出', async () => {
      setup({ value: 'b', truncate: 'middle' });
      await settle();
      const before = visibleText(trigger());
      fixture.componentInstance.options = OPTS.map((o) => (o.value === 'b' ? { ...o, status: STATUS } : o));
      fixture.detectChanges();
      await settle();
      expect(fracOver(textLayer())).withContext(`標記出現後「${visibleText(textLayer())}」`).toBeLessThanOrEqual(0.01);
      expect(visibleText(textLayer()).length).withContext('標記佔了位置，留的字變少').toBeLessThan(before.length);
      fixture.componentInstance.options = OPTS;
      fixture.detectChanges();
      await settle();
      expect(visibleText(trigger())).withContext('標記消失後放回原本的長度').toBe(before);
    });

    it('C 祖先設了 font-variant-numeric（font 簡寫是空字串）：照樣用畫面上的字型量，跟沒設時裁得一樣', async () => {
      setup({ value: 'b', truncate: 'middle' });
      await settle();
      const control = visibleText(trigger());
      fixture.destroy();
      // 共用的 canvas 先被別的字型用過（大字）：沒設成功時會沿用這個字型量
      truncateMiddle('x', '40px serif', 1);
      fixture = TestBed.createComponent(TruncateHostComponent);
      Object.assign(fixture.componentInstance, { value: 'b', truncate: 'middle' });
      (fixture.nativeElement as HTMLElement).style.fontVariantNumeric = 'tabular-nums';
      document.body.appendChild(fixture.nativeElement);
      fixture.autoDetectChanges(true);
      fixture.detectChanges();
      await settle();
      expect(getComputedStyle(trigger()).font).withContext('這個情境下 font 簡寫確實是空的').toBe('');
      expect(visibleText(trigger())).toBe(control);
    });

    it('D 滑過選項整列（文字以外的留白）與選取框整格（箭頭、外框留白）也顯示全名', fakeAsync(() => {
      setup({ value: 'b' });
      tick(16);
      (fixture.nativeElement.querySelector('.select-wrap') as HTMLElement).dispatchEvent(new Event('mouseenter'));
      tick(300);
      appRef.tick();
      expect(tipText()).withContext('選取框整格').toEqual([LONG_B]);
      (fixture.nativeElement.querySelector('.select-wrap') as HTMLElement).dispatchEvent(new Event('mouseleave'));
      tick();
      expect(portals().length).withContext('移出選取框').toBe(0);
      openByClick();
      options()[1].dispatchEvent(new Event('mouseenter'));
      tick(300);
      appRef.tick();
      expect(tipText()).withContext('選項整列').toEqual([LONG_B]);
      options()[1].dispatchEvent(new Event('mouseleave'));
      tick();
      expect(portals().length).withContext('移出選項').toBe(0);
      select().close();
      flush();
    }));

    it('E 有狀態標記的選取框：滑到驚嘆號時只留標記的提示（畫面上同時最多一個）；清單裡的選項也一樣', fakeAsync(() => {
      setup({ options: OPTS.map((o) => (o.value === 'b' ? { ...o, status: STATUS } : o)), value: 'b' });
      tick(16);
      const wrap = fixture.nativeElement.querySelector('.select-wrap') as HTMLElement;
      wrap.dispatchEvent(new Event('mouseenter'));
      trigger().dispatchEvent(new Event('mouseenter'));
      tick(300);
      appRef.tick();
      expect(tipText()).withContext('滑過選取框').toEqual([LONG_B]);
      (trigger().querySelector('.select-status') as HTMLElement).dispatchEvent(new Event('mouseenter'));
      tick(300);
      appRef.tick();
      expect(tipText()).withContext('滑到驚嘆號').toEqual([STATUS.label]);
      (trigger().querySelector('.select-status') as HTMLElement).dispatchEvent(new Event('mouseleave'));
      wrap.dispatchEvent(new Event('mouseleave'));
      trigger().dispatchEvent(new Event('mouseleave'));
      tick();
      openByClick();
      const row = options()[1];
      row.dispatchEvent(new Event('mouseenter'));
      labels()[1].dispatchEvent(new Event('mouseenter'));
      tick(300);
      appRef.tick();
      expect(tipText()).withContext('滑過選項').toEqual([LONG_B]);
      (row.querySelector('.panel-status') as HTMLElement).dispatchEvent(new Event('mouseenter'));
      tick(300);
      appRef.tick();
      expect(tipText()).withContext('滑到選項的驚嘆號').toEqual([STATUS.label]);
      select().close();
      flush();
    }));

    it('G 全名提示建立了但被樣式藏起來（觸控裝置）：第一次 Esc 不被吃掉，照常往外傳', fakeAsync(() => {
      const hide = document.createElement('style');
      hide.textContent = 'app-tooltip-portal { display: none !important; }';
      document.head.appendChild(hide);
      let outside = 0;
      const onDoc = (e: KeyboardEvent) => { if (e.key === 'Escape') outside++; };
      document.addEventListener('keydown', onDoc);
      try {
        setup({ value: 'b' });
        tick(16);
        keyboard();
        trigger().focus();
        tick(300);
        appRef.tick();
        expect(portals().length).withContext('提示建立了（只是看不到）').toBe(1);
        expect(triggerTip().isShown).withContext('看不到的不算開著').toBeFalse();
        key(trigger(), 'Escape');
        expect(outside).withContext('第一次 Esc 往外傳').toBe(1);
      } finally {
        document.removeEventListener('keydown', onDoc);
        hide.remove();
        trigger()?.blur();
        flush();
      }
    }));
  });

  // ── 第二批審查（2026-12-23）I：停用時不給全名提示 ──
  describe('第二批審查 I：停用的下拉不顯示全名提示（停用原因由外層的提示說明）', () => {
    let host: ComponentFixture<DisabledHostComponent>;
    const box = () => host.nativeElement.querySelector('.select-wrap') as HTMLElement;
    const hover = () => { box().dispatchEvent(new Event('mouseleave')); box().dispatchEvent(new Event('mouseenter')); tick(400); host.detectChanges(); };
    const make = (mode: DisabledHostComponent['mode']) => {
      host = TestBed.createComponent(DisabledHostComponent);
      host.componentInstance.mode = mode;
      host.detectChanges();
      if (mode === 'input') host.debugElement.query(By.directive(SelectComponent)).componentInstance.writeValue('b');
      host.detectChanges();
      tick(16);
      host.detectChanges();
    };
    const setOff = (off: boolean) => {
      const c = host.componentInstance;
      if (c.mode === 'control') { if (off) c.ctrl.disable(); else c.ctrl.enable(); } else c.off = off;
      host.detectChanges();
      tick();
      host.detectChanges();
    };

    for (const mode of ['input', 'control', 'ngmodel'] as const) {
      it(`停用來源 ${mode}：停用時滑過不顯示全名；恢復可用後照常顯示（對照）`, fakeAsync(() => {
        make(mode);
        hover();
        expect(tipText()).withContext('可用時有全名（對照）').toContain(OPTS[1].label);
        box().dispatchEvent(new Event('mouseleave'));
        tick(16);
        setOff(true);
        hover();
        expect(tipText()).withContext('停用時').not.toContain(OPTS[1].label);
        box().dispatchEvent(new Event('mouseleave'));
        tick(16);
        setOff(false);
        hover();
        expect(tipText()).withContext('恢復可用後').toContain(OPTS[1].label);
        box().dispatchEvent(new Event('mouseleave'));
        flush();
        host.destroy();
      }));
    }

    it('全名提示開著時變成停用：提示關掉', fakeAsync(() => {
      make('input');
      hover();
      expect(tipText()).toContain(OPTS[1].label);
      setOff(true);
      tick(50);
      expect(tipText()).not.toContain(OPTS[1].label);
      flush();
      host.destroy();
    }));
  });

  // ── 第二批審查（2026-12-23）：H 效能、G 捲出畫面、J 三道保險 ──
  describe('第二批審查：不回到 zone、捲出畫面的提示、畫好再量、連續重裁、字型第二輪', () => {
    const settle = async () => {
      await frame();
      await frame();
      await frame();
      appRef.tick();
      await fixture.whenStable();
    };

    it('H 沒被切掉的選項、選取框：滑進滑出不回到 Angular zone（不跑整頁變更偵測）；被切掉的才回到 zone', fakeAsync(() => {
      setup({ value: 'a' });
      tick(16);
      const zone = TestBed.inject(NgZone);
      const run = spyOn(zone, 'run').and.callThrough();
      wrap().dispatchEvent(new Event('mouseenter'));
      wrap().dispatchEvent(new Event('mouseleave'));
      expect(run).withContext('沒被切掉的選取框').not.toHaveBeenCalled();
      openByClick();
      run.calls.reset();
      options()[0].dispatchEvent(new Event('mouseenter'));
      options()[0].dispatchEvent(new Event('mouseleave'));
      expect(run).withContext('沒被切掉的選項').not.toHaveBeenCalled();
      options()[1].dispatchEvent(new Event('mouseenter'));
      expect(run).withContext('對照：被切掉的選項會回到 zone 排顯示').toHaveBeenCalled();
      options()[1].dispatchEvent(new Event('mouseleave'));
      select().close();
      flush();
    }));

    it('G 選取框捲出可捲動區塊：提示被定位服務藏起來，不算開著，第一次 Esc 照常往外傳', fakeAsync(() => {
      const scroller = document.createElement('div');
      scroller.style.cssText = 'height: 80px; overflow: auto';
      const spacer = document.createElement('div');
      spacer.style.height = '400px';
      let outside = 0;
      const onDoc = (e: KeyboardEvent) => { if (e.key === 'Escape') outside++; };
      try {
        setup({ value: 'b' });
        scroller.append(fixture.nativeElement, spacer);
        document.body.appendChild(scroller);
        tick(16);
        keyboard();
        trigger().focus();
        tick(300);
        appRef.tick();
        expect(triggerTip().isShown).withContext('捲動之前看得到').toBeTrue();
        scroller.scrollTop = 300;
        scroller.dispatchEvent(new Event('scroll'));
        tick(50);
        expect(portals().length).withContext('提示框還在（只是藏起來）').toBe(1);
        expect(getComputedStyle(portals()[0]).display).withContext('定位服務藏起來').toBe('none');
        expect(triggerTip().isShown).withContext('看不到的不算開著').toBeFalse();
        document.addEventListener('keydown', onDoc);
        key(trigger(), 'Escape');
        expect(outside).withContext('第一次 Esc 往外傳').toBe(1);
      } finally {
        document.removeEventListener('keydown', onDoc);
        trigger()?.blur();
        scroller.remove();
        flush();
      }
    }));

    it('J1 清單打開時字比 canvas 量的寬（字距）：畫好再量的保險修到不超出、只有一個「…」', async () => {
      const wide = document.createElement('style');
      wide.textContent = 'app-select-panel .panel-option__label { letter-spacing: 3px; }';
      document.head.appendChild(wide);
      try {
        setup({ truncate: 'middle' });
        await settle();
        openByClick();
        await settle();
        labels().forEach((l, i) => {
          const shown = visibleText(l);
          if (shown.includes('…')) expect(shown.split('…').length - 1).withContext(`第 ${i + 1} 項「${shown}」`).toBe(1);
          expect(overflows(l)).withContext(`第 ${i + 1} 項「${shown}」溢出`).toBeFalse();
        });
        expect(visibleText(labels()[1]).split('…').length - 1).withContext('長名稱有裁').toBe(1);
        select().close();
      } finally {
        wide.remove();
      }
    });

    it('選項的文字層不能聚焦：點停用選項的字，焦點不會落進清單、提示框不會黏住', async () => {
      setup({ options: [{ value: 'x', label: OPTS[1].label, disabled: true }, OPTS[0]] });
      await settle();
      openByClick();
      await settle();
      const before = document.activeElement;
      labels()[0].focus();
      expect(document.activeElement).withContext('文字層拿不到焦點').toBe(before);
      expect(labels().every((l) => !l.hasAttribute('tabindex'))).withContext('提示框也沒有自己加 tabindex').toBeTrue();
      select().close();
    });

    // 超出不到 1px：可用寬度只比裁好的字多 0.1px，再用字距讓畫面上的字多出約 0.5px（canvas 量不到字距）。
    // 只看「超出 1px 以上」的保險修不到，CSS 刪節號會在結尾再畫一個「…」（2026-12-23 故障注入 E2 在範例網站量不出來，改在這裡量）
    const SUB_PX_SPACING = 0.05;

    it('J4 選取框：畫好後超出不到 1px，照樣修到不超出', async () => {
      setup({ value: 'b', truncate: 'middle' });
      await settle();
      const el = textLayerOf(trigger());
      const w = measureWidth(visibleText(el), fontOf(el))!;
      // 逐次調整框寬，讓文字那一格撐滿時剛好是 w + 0.1
      let width = 240;
      const roomT = () => {
        trigger().classList.add('select-field--measuring');
        const v = layoutContent(el);
        trigger().classList.remove('select-field--measuring');
        return v;
      };
      let got = roomT();
      for (let k = 0; k < 6 && Math.abs(got - (w + 0.1)) > 0.01; k++) {
        width += w + 0.1 - got;
        fixture.componentInstance.width = width;
        fixture.detectChanges();
        await settle();
        got = roomT();
      }
      // 排版以 1/64px 為單位，調不到剛好：只要放得下、多出來的字距超過剩下的空間又不到 1px，這條測的東西就成立
      const n = visibleText(el).length;
      expect(got - w).withContext('前提：放得下').toBeGreaterThan(0);
      expect(n * SUB_PX_SPACING - (got - w)).withContext('前提：會超出 0.05～1px').toBeGreaterThan(0.05);
      expect(n * SUB_PX_SPACING - (got - w)).withContext('前提：會超出 0.05～1px').toBeLessThan(1);
      el.style.letterSpacing = `${SUB_PX_SPACING}px`;
      document.fonts.dispatchEvent(new Event('loadingdone'));
      await settle();
      expect(visibleOverflow(el)).withContext(`「${visibleText(el)}」`).toBeLessThanOrEqual(0.01);
      el.style.letterSpacing = '';
    });

    it('J4 清單：畫好後超出不到 1px，照樣修到不超出', async () => {
      setup({ truncate: 'middle' });
      await settle();
      openByClick();
      await settle();
      const room = () => {
        const host = document.querySelector('app-select-panel') as HTMLElement;
        host.classList.add('select-panel--measuring');
        const v = layoutContent(labels()[1]);
        host.classList.remove('select-panel--measuring');
        return v;
      };
      const w = measureWidth(visibleText(labels()[1]), fontOf(labels()[1]))!;
      let width = 240;
      let got = room();
      for (let k = 0; k < 6 && Math.abs(got - (w + 0.1)) > 0.01; k++) {
        select().close();
        await settle();
        width += w + 0.1 - got;
        fixture.componentInstance.width = width;
        fixture.detectChanges();
        await settle();
        openByClick();
        await settle();
        got = room();
      }
      // 排版以 1/64px 為單位，調不到剛好：只要放得下、多出來的字距超過剩下的空間又不到 1px，這條測的東西就成立
      const n = visibleText(labels()[1]).length;
      expect(got - w).withContext('前提：放得下').toBeGreaterThan(0);
      expect(n * SUB_PX_SPACING - (got - w)).withContext('前提：會超出 0.05～1px').toBeGreaterThan(0.05);
      expect(n * SUB_PX_SPACING - (got - w)).withContext('前提：會超出 0.05～1px').toBeLessThan(1);
      const sheet = document.createElement('style');
      sheet.textContent = `app-select-panel .panel-option__label { letter-spacing: ${SUB_PX_SPACING}px; }`;
      document.head.appendChild(sheet);
      try {
        document.fonts.dispatchEvent(new Event('loadingdone'));
        await settle();
        expect(visibleOverflow(labels()[1])).withContext(`「${visibleText(labels()[1])}」`).toBeLessThanOrEqual(0.01);
        select().close();
      } finally {
        sheet.remove();
      }
    });

    it('J2 清單開著時連續換兩次選項：兩次都重裁', async () => {
      setup({ truncate: 'middle' });
      await settle();
      openByClick();
      await settle();
      const NEW = ['另一家示範有限公司桃園營業處第三辦公室', '第三家示範股份有限公司新竹營業處第四辦公室'];
      for (const label of NEW) {
        fixture.componentInstance.options = [{ value: label, label }, OPTS[0]];
        fixture.detectChanges();
        appRef.tick();
        await settle();
        const shown = visibleText(labels()[0]);
        expect(spokenText(options()[0])).toBe(label);
        expect(shown.split('…').length - 1).withContext(`換成「${label}」後是「${shown}」`).toBe(1);
        expect(overflows(labels()[0])).toBeFalse();
      }
      select().close();
    });

    /** 讓 document.fonts 停在「還在載入」，回傳放行的函式（放行後 status 變 loaded、ready 完成） */
    const holdFonts = () => {
      let release!: () => void;
      const ready = new Promise<FontFaceSet>((r) => { release = () => r(document.fonts); });
      const status = spyOnProperty(document.fonts, 'status', 'get').and.returnValue('loading');
      spyOnProperty(document.fonts, 'ready', 'get').and.returnValue(ready);
      return async () => {
        status.and.returnValue('loaded');
        release();
        await ready;
      };
    };

    it('J3 選取框重裁完字型還在載入：載完再重裁一次', async () => {
      setup({ value: 'b', truncate: 'middle' });
      await settle();
      const done = holdFonts();
      fixture.componentInstance.width = 260;
      fixture.detectChanges();
      await settle();
      // 字型換了（用字距模擬；框的大小不變、不發 loadingdone）
      trigger().style.letterSpacing = '6px';
      await frame();
      expect(overflows(trigger())).withContext('字變寬、還沒重裁').toBeTrue();
      await done();
      await settle();
      expect(overflows(trigger())).withContext('載完之後').toBeFalse();
      trigger().style.letterSpacing = '';
    });

    it('J3 清單重裁完字型還在載入：載完再重裁一次', async () => {
      setup({ truncate: 'middle' });
      await settle();
      openByClick();
      await settle();
      const done = holdFonts();
      const NEW = '另一家示範有限公司桃園營業處第三辦公室';
      fixture.componentInstance.options = [{ value: 'x', label: NEW }, OPTS[0]];
      fixture.detectChanges();
      appRef.tick();
      await settle();
      // 字距直接加在選項的文字層：按鈕的瀏覽器預設樣式把 letter-spacing 設回 normal，加在面板上傳不進來
      const wide = document.createElement('style');
      wide.textContent = 'app-select-panel .panel-option__label { letter-spacing: 6px; }';
      document.head.appendChild(wide);
      try {
        await frame();
        expect(overflows(labels()[0])).withContext('字變寬、還沒重裁').toBeTrue();
        await done();
        await settle();
        expect(overflows(labels()[0])).withContext('載完之後').toBeFalse();
        select().close();
      } finally {
        wide.remove();
      }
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
