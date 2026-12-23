import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { CheckChipGroupComponent } from './check-chip-group.component';
import { CheckChipComponent } from '../check-chip/check-chip.component';
import { FieldComponent } from '../field/field.component';
import { InlineAddComponent } from '../inline-add/inline-add.component';

@Component({
  standalone: true,
  imports: [CheckChipGroupComponent, CheckChipComponent, FieldComponent, InlineAddComponent, FormsModule],
  template: `
    <button id="before">before</button>
    <app-field [label]="fieldLabel">
      <app-check-chip-group [ariaLabel]="groupLabel">
        @for (o of options; track o) {
          <app-check-chip [text]="o" [disabled]="disabled.includes(o)" [(ngModel)]="checked[o]"></app-check-chip>
        }
        <app-inline-add ariaLabel="喜歡的水果" (add)="options = options.concat($event)"></app-inline-add>
      </app-check-chip-group>
    </app-field>
    <button id="after">after</button>
    <app-check-chip id="lone" text="單獨的標籤"></app-check-chip>
  `,
})
class FieldHostComponent {
  fieldLabel = '喜歡的水果';
  groupLabel = '';
  options = ['蘋果', '香蕉', '芭樂', '葡萄'];
  disabled: string[] = [];
  checked: Record<string, boolean> = {};
}

@Component({
  standalone: true,
  imports: [CheckChipGroupComponent, CheckChipComponent, ReactiveFormsModule],
  template: `
    <app-check-chip-group>
      <app-check-chip text="甲" [formControl]="a"></app-check-chip>
      <app-check-chip text="乙" [formControl]="b"></app-check-chip>
    </app-check-chip-group>
  `,
})
class FormHostComponent {
  a = new FormControl(false);
  b = new FormControl(false);
}

/** 自己的元件裡放一組標籤：群組不在 app-field 的同一個範本裡 */
@Component({
  selector: 'test-own-chips',
  standalone: true,
  imports: [CheckChipGroupComponent, CheckChipComponent],
  template: `
    <app-check-chip-group>
      <app-check-chip text="甲"></app-check-chip>
      <app-check-chip text="乙"></app-check-chip>
    </app-check-chip-group>
  `,
})
class OwnChipsComponent {}

@Component({
  standalone: true,
  imports: [CheckChipGroupComponent, CheckChipComponent],
  template: `
    <app-check-chip-group aria-label="直接寫的名稱">
      <app-check-chip text="甲"></app-check-chip>
    </app-check-chip-group>
  `,
})
class RawAriaHostComponent {}

@Component({
  standalone: true,
  imports: [FieldComponent, OwnChipsComponent],
  template: `<app-field label="外層欄位"><test-own-chips></test-own-chips></app-field>`,
})
class NestedHostComponent {}

/** 對目前焦點所在的元素送一個按鍵；回傳按鍵事件，看有沒有被擋下預設動作 */
function press(key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const target = (document.activeElement as HTMLElement) ?? document.body;
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

describe('CheckChipGroupComponent', () => {
  let fixture: ComponentFixture<FieldHostComponent>;
  let host: FieldHostComponent;

  const group = (): HTMLElement => fixture.nativeElement.querySelector('app-check-chip-group');
  const chips = (): HTMLButtonElement[] =>
    Array.from(group().querySelectorAll<HTMLButtonElement>('app-check-chip button.chip'));
  const tabIndexes = (): (string | null)[] => chips().map(c => c.getAttribute('tabindex'));
  const focusedText = (): string | undefined =>
    (document.activeElement as HTMLElement | null)?.closest('app-check-chip')?.querySelector('.chip__text')?.textContent?.trim();

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [FieldHostComponent, FormHostComponent, NestedHostComponent, RawAriaHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(FieldHostComponent);
    host = fixture.componentInstance;
    // 焦點要真的移動，元件必須在文件裡
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.nativeElement.remove();
  });

  describe('名稱', () => {
    it('放在欄位裡時用欄位標題當群組名稱', () => {
      const el = group();
      expect(el.getAttribute('role')).toBe('group');
      const labelledBy = el.getAttribute('aria-labelledby');
      expect(labelledBy).toBeTruthy();
      expect(document.getElementById(labelledBy!)?.textContent?.trim()).toBe('喜歡的水果');
      expect(el.hasAttribute('aria-label')).toBeFalse();
    });

    it('設了 ariaLabel 就以它為準，不再指向欄位標題', () => {
      host.groupLabel = '水果';
      fixture.detectChanges();
      expect(group().getAttribute('aria-label')).toBe('水果');
      expect(group().hasAttribute('aria-labelledby')).toBeFalse();
    });

    it('欄位沒有標題時不指向不存在的元素', () => {
      host.fieldLabel = '';
      fixture.detectChanges();
      expect(group().hasAttribute('aria-labelledby')).toBeFalse();
      expect(group().hasAttribute('aria-label')).toBeFalse();
    });

    it('群組在別的元件裡、那個元件才放在欄位裡時，不拿外層欄位的標題當名稱（跟 app-input 一樣只認同一個範本的欄位）', () => {
      const nested = TestBed.createComponent(NestedHostComponent);
      nested.detectChanges();
      const el: HTMLElement = nested.nativeElement.querySelector('app-check-chip-group');
      expect(el.hasAttribute('aria-labelledby')).toBeFalse();
    });

    it('直接寫 aria-label 會被清掉（說明檔寫明要用 ariaLabel）', () => {
      const raw = TestBed.createComponent(RawAriaHostComponent);
      raw.detectChanges();
      const el: HTMLElement = raw.nativeElement.querySelector('app-check-chip-group');
      expect(el.hasAttribute('aria-label')).toBeFalse();
    });

    it('不在欄位裡、也沒設 ariaLabel 時不輸出名稱', () => {
      const formFixture = TestBed.createComponent(FormHostComponent);
      formFixture.detectChanges();
      const el: HTMLElement = formFixture.nativeElement.querySelector('app-check-chip-group');
      expect(el.getAttribute('role')).toBe('group');
      expect(el.hasAttribute('aria-labelledby')).toBeFalse();
      expect(el.hasAttribute('aria-label')).toBeFalse();
    });
  });

  describe('Tab 停點', () => {
    it('一開始只有第一個標籤是 Tab 停點', () => {
      expect(tabIndexes()).toEqual(['0', '-1', '-1', '-1']);
    });

    it('第一個標籤停用時，停點是第一個可用的標籤', () => {
      host.disabled = ['蘋果'];
      fixture.detectChanges();
      expect(tabIndexes()).toEqual(['-1', '0', '-1', '-1']);
    });

    it('移到第 3 個標籤後離開這組，停點留在第 3 個', () => {
      chips()[0].focus();
      press('ArrowRight');
      press('ArrowRight');
      (fixture.nativeElement.querySelector('#after') as HTMLElement).focus();
      expect(tabIndexes()).toEqual(['-1', '-1', '0', '-1']);
    });

    it('瀏覽器沒發 focusin 時，按方向鍵停點照樣移（視窗沒焦點時 focus() 不發焦點事件，例如 CI）', () => {
      // 在 window 的捕捉階段攔下 focusin，群組收不到，等於視窗沒焦點時的情況
      const swallow = (e: Event) => e.stopImmediatePropagation();
      chips()[0].focus();
      window.addEventListener('focusin', swallow, true);
      try {
        press('ArrowRight');
        expect(document.activeElement).withContext('焦點有移過去').toBe(chips()[1]);
        expect(tabIndexes()).toEqual(['-1', '0', '-1', '-1']);
        press('End');
        expect(tabIndexes()).toEqual(['-1', '-1', '-1', '0']);
      } finally {
        window.removeEventListener('focusin', swallow, true);
      }
    });

    it('焦點移到新增鈕時，停點留在剛才那個標籤', () => {
      chips()[2].focus();
      (group().querySelector('app-inline-add button') as HTMLButtonElement).focus();
      expect(tabIndexes()).toEqual(['-1', '-1', '0', '-1']);
    });

    it('點到（拿到焦點的）標籤成為停點', () => {
      chips()[3].focus();
      expect(tabIndexes()).toEqual(['-1', '-1', '-1', '0']);
    });

    it('停點那個標籤被停用時，改停第一個可用的', () => {
      chips()[2].focus();
      host.disabled = ['芭樂'];
      fixture.detectChanges();
      expect(tabIndexes()).toEqual(['0', '-1', '-1', '-1']);
    });

    it('全部停用時沒有停點；恢復後回到一個停點', () => {
      host.disabled = [...host.options];
      fixture.detectChanges();
      expect(tabIndexes()).not.toContain('0');
      host.disabled = [];
      fixture.detectChanges();
      expect(tabIndexes()).toEqual(['0', '-1', '-1', '-1']);
    });

    it('停點那個標籤被移除時，改停第一個可用的', () => {
      chips()[3].focus();
      host.options = host.options.slice(0, 3);
      fixture.detectChanges();
      expect(tabIndexes()).toEqual(['0', '-1', '-1']);
    });

    it('新增一個標籤後，停點數不變，End 到得了新標籤', () => {
      host.options = [...host.options, '芒果'];
      fixture.detectChanges();
      expect(tabIndexes()).toEqual(['0', '-1', '-1', '-1', '-1']);
      chips()[0].focus();
      press('End');
      expect(focusedText()).toBe('芒果');
    });

    it('表單後來才把標籤停用、再恢復時，停點與按鈕的停用狀態都跟著換', () => {
      const formFixture = TestBed.createComponent(FormHostComponent);
      formFixture.detectChanges();
      const buttons = (): HTMLButtonElement[] =>
        Array.from((formFixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button.chip'));
      expect(buttons().map(b => b.getAttribute('tabindex'))).toEqual(['0', '-1']);
      expect(buttons().map(b => b.disabled)).toEqual([false, false]);
      formFixture.componentInstance.a.disable();
      formFixture.detectChanges();
      expect(buttons().map(b => b.getAttribute('tabindex'))).toEqual(['-1', '0']);
      expect(buttons().map(b => b.disabled)).toEqual([true, false]);
      expect(buttons()[0].classList).toContain('chip--disabled');
      formFixture.componentInstance.a.enable();
      formFixture.detectChanges();
      // 停點「乙」還可用，恢復「甲」不搶停點
      expect(buttons().map(b => b.getAttribute('tabindex'))).toEqual(['-1', '0']);
      expect(buttons().map(b => b.disabled)).toEqual([false, false]);
      expect(buttons()[0].classList).not.toContain('chip--disabled');
    });

    describe('停點移到第 3 個標籤後，別的標籤有變動，停點仍留在第 3 個', () => {
      beforeEach(() => {
        chips()[0].focus();
        press('ArrowRight');
        press('ArrowRight');
        (fixture.nativeElement.querySelector('#after') as HTMLElement).focus();
        expect(tabIndexes()).toEqual(['-1', '-1', '0', '-1']);
      });

      it('新增一個標籤（新增自訂項）', () => {
        host.options = [...host.options, '芒果'];
        fixture.detectChanges();
        expect(tabIndexes()).toEqual(['-1', '-1', '0', '-1', '-1']);
      });

      it('移除別的標籤', () => {
        host.options = host.options.filter(o => o !== '葡萄');
        fixture.detectChanges();
        expect(tabIndexes()).toEqual(['-1', '-1', '0']);
      });

      it('停用、再恢復別的標籤', () => {
        host.disabled = ['蘋果'];
        fixture.detectChanges();
        expect(tabIndexes()).toEqual(['-1', '-1', '0', '-1']);
        host.disabled = [];
        fixture.detectChanges();
        expect(tabIndexes()).toEqual(['-1', '-1', '0', '-1']);
      });
    });

    it('不在群組裡的標籤不受影響', () => {
      const lone: HTMLButtonElement = fixture.nativeElement.querySelector('#lone button.chip');
      expect(lone.hasAttribute('tabindex')).toBeFalse();
    });
  });

  describe('方向鍵', () => {
    it('→ 與 ↓ 到下一個，← 與 ↑ 到上一個，並擋下捲動', () => {
      chips()[0].focus();
      expect(press('ArrowRight').defaultPrevented).toBeTrue();
      expect(focusedText()).toBe('香蕉');
      expect(press('ArrowDown').defaultPrevented).toBeTrue();
      expect(focusedText()).toBe('芭樂');
      expect(press('ArrowLeft').defaultPrevented).toBeTrue();
      expect(focusedText()).toBe('香蕉');
      expect(press('ArrowUp').defaultPrevented).toBeTrue();
      expect(focusedText()).toBe('蘋果');
      expect(tabIndexes()).toEqual(['0', '-1', '-1', '-1']);
    });

    it('到頭尾會繞回', () => {
      chips()[0].focus();
      press('ArrowLeft');
      expect(focusedText()).toBe('葡萄');
      press('ArrowRight');
      expect(focusedText()).toBe('蘋果');
    });

    it('Home 到第一個、End 到最後一個可用的標籤', () => {
      host.disabled = ['蘋果', '葡萄'];
      fixture.detectChanges();
      chips()[1].focus();
      expect(press('End').defaultPrevented).toBeTrue();
      expect(focusedText()).toBe('芭樂');
      expect(press('Home').defaultPrevented).toBeTrue();
      expect(focusedText()).toBe('香蕉');
    });

    it('跳過停用的標籤', () => {
      host.disabled = ['香蕉'];
      fixture.detectChanges();
      chips()[0].focus();
      press('ArrowRight');
      expect(focusedText()).toBe('芭樂');
      press('ArrowLeft');
      expect(focusedText()).toBe('蘋果');
    });

    it('按著 Alt、Ctrl 或 Cmd 時不處理，留給瀏覽器', () => {
      chips()[1].focus();
      for (const mod of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }]) {
        expect(press('ArrowRight', mod).defaultPrevented).toBeFalse();
        expect(press('Home', mod).defaultPrevented).toBeFalse();
        expect(focusedText()).toBe('香蕉');
      }
    });

    it('按鍵來自停用的標籤時不處理', () => {
      host.disabled = ['香蕉'];
      fixture.detectChanges();
      chips()[0].focus();
      const event = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true });
      chips()[1].dispatchEvent(event);
      expect(event.defaultPrevented).toBeFalse();
      expect(focusedText()).toBe('蘋果');
    });

    it('空白鍵與 Enter 照原生按鈕，不擋', () => {
      chips()[0].focus();
      expect(press('Enter').defaultPrevented).toBeFalse();
      expect(press(' ').defaultPrevented).toBeFalse();
    });

    it('焦點在新增鈕上時方向鍵照原樣', () => {
      const trigger: HTMLButtonElement = group().querySelector('app-inline-add button')!;
      trigger.focus();
      expect(press('ArrowRight').defaultPrevented).toBeFalse();
      expect(document.activeElement).toBe(trigger);
    });

    it('焦點在新增輸入框時方向鍵留在輸入框', async () => {
      const trigger: HTMLButtonElement = group().querySelector('app-inline-add button')!;
      trigger.click();
      fixture.detectChanges();
      await fixture.whenStable();
      const input: HTMLInputElement = group().querySelector('app-inline-add input')!;
      expect(document.activeElement).toBe(input);
      expect(press('ArrowLeft').defaultPrevented).toBeFalse();
      expect(press('Home').defaultPrevented).toBeFalse();
      expect(document.activeElement).toBe(input);
    });
  });

  it('排法：換行、間距 8px、垂直置中', () => {
    const style = getComputedStyle(group());
    expect(style.display).toBe('flex');
    expect(style.flexWrap).toBe('wrap');
    expect(style.rowGap).toBe('8px');
    expect(style.columnGap).toBe('8px');
    expect(style.alignItems).toBe('center');
  });
});
