import { Component, ElementRef, ViewChild } from '@angular/core';
import { NgFor, NgTemplateOutlet } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActionMenuComponent } from './action-menu.component';
import { ButtonComponent } from '../button/button.component';
import { CheckChipComponent } from '../check-chip/check-chip.component';
import { MenuItemComponent } from '../menu-item/menu-item.component';
import { IconBtnComponent } from '../icon-btn/icon-btn.component';
import { SelectComponent } from '../select/select.component';
import { NumberInputComponent } from '../number-input/number-input.component';
import { UploadDropzoneComponent } from '../upload-dropzone/upload-dropzone.component';
import { DatePickerComponent } from '../date-picker/date-picker.component';
import { OPTION_COLORS, emulateStateCascade, systemColor } from '../../testing/state-cascade';
import { LabelComponent } from '../label/label.component';

/**
 * 重點：fixture 根元素本身就掛在 document.body，直接斷言根元素 parent 是恆真。
 * 必須用 wrapper host 把 <app-action-menu> 包進容器 div，才能驗證「有沒有從容器搬到 body」。
 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent],
  template: `
    <div class="container-with-backdrop-filter">
      <app-action-menu [fixedMode]="true" [fixedTop]="100" [fixedRight]="50">
        <button type="button">item</button>
      </app-action-menu>
    </div>
  `,
})
class FixedModeHostComponent {}

@Component({
  standalone: true,
  imports: [ActionMenuComponent],
  template: `
    <div class="anchor-container">
      <app-action-menu>
        <button type="button">item</button>
      </app-action-menu>
    </div>
  `,
})
class AnchoredHostComponent {}

/** 非同步內容：初始為 skeleton（無可聚焦），showButton=true 後才出現可聚焦按鈕（模擬下載 submenu 的 loading→內容）。 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent],
  template: `
    <div class="anchor-container">
      <app-action-menu>
        @if (showButton) {
          <button type="button" data-testid="async-btn">item</button>
        } @else {
          <div class="skeleton">loading…</div>
        }
      </app-action-menu>
    </div>
  `,
})
class AsyncContentHostComponent {
  showButton = false;
}

/** 搜尋框下拉情境：錨點是輸入框、打開選單時使用者還在打字。autoFocusFirst 控制要不要把焦點搶進選單。 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent],
  template: `
    <div class="anchor-container">
      <input #typingInput data-testid="typing-input">
      @if (open) {
        <app-action-menu [anchorEl]="typingInput" [autoFocusFirst]="autoFocusFirst">
          <button type="button" data-testid="menu-item">item</button>
        </app-action-menu>
      }
    </div>
  `,
})
class InputAnchoredHostComponent {
  open = false;
  autoFocusFirst = true;
}

/** 同上但完全不綁 autoFocusFirst——驗 DS 的預設值本身 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent],
  template: `
    <div class="anchor-container">
      <input #typingInput data-testid="typing-input">
      @if (open) {
        <app-action-menu [anchorEl]="typingInput">
          <button type="button" data-testid="menu-item">item</button>
        </app-action-menu>
      }
    </div>
  `,
})
class InputAnchoredDefaultHostComponent {
  open = false;
}

/** 選項還是 app-button 的動作選單（其餘 39 個選單的寫法）：不是選單模式 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, ButtonComponent],
  template: `
    <div class="anchor-container">
      <app-action-menu ariaLabel="更多" (closeMenu)="closeCount = closeCount + 1">
        <app-button variant="ghost" color="danger" size="S" text="刪除此規劃"></app-button>
        <div data-testid="plain-divider" style="height:1px;margin:4px 0"></div>
      </app-action-menu>
    </div>
  `,
})
class ButtonOnlyHostComponent {
  closeCount = 0;
}

/**
 * 選單模式：動作選單裡放了 app-menu-item。
 * 觸發鈕前後各放一顆按鈕，用來確認 Tab 不攔、焦點被別人拿走時不搶回來。
 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent],
  template: `
    <div class="sort-wrap" data-testid="wrap">
      <button type="button" data-testid="before">前一個元素</button>
      <button type="button" data-testid="trigger" aria-haspopup="menu" [attr.aria-expanded]="open">排序</button>
      @if (open) {
        <app-action-menu ariaLabel="排序" [autoCloseOnAction]="autoClose" (closeMenu)="onClose()">
          @for (o of options; track o) {
            <app-menu-item [label]="o" [selected]="radio ? o === current : null" [disabled]="o === disabledOption" (itemClick)="pick(o)"></app-menu-item>
          }
          <div data-testid="sep" role="separator" style="height:1px;margin:4px 0;background:#e7e7e7"></div>
          <app-menu-item label="還原預設" (itemClick)="pick('reset')"></app-menu-item>
        </app-action-menu>
      }
      <button type="button" data-testid="after">下一個元素</button>
    </div>
  `,
})
class MenuModeHostComponent {
  open = false;
  autoClose = true;
  radio = true;
  options = ['由新到舊', '由舊到新', '名稱 A→Z'];
  current = '由舊到新';
  disabledOption: string | null = null;
  stealFocus = false;
  picks: string[] = [];
  closeCount = 0;

  pick(o: string): void {
    this.picks.push(o);
    // 模擬「選項打開了對話框、焦點被對話框拿走」
    if (this.stealFocus) (document.querySelector('[data-testid="after"]') as HTMLElement).focus();
  }

  onClose(): void {
    this.closeCount++;
    this.open = false;
  }
}

/** 每頁筆數的寫法：觸發鈕是 app-button，靠 ariaHaspopup 讓 Safari 找得回它 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent, ButtonComponent],
  template: `
    <div class="page-size-wrap">
      <app-button data-testid="page-size-trigger" variant="outlined" color="neutral" size="XS" [text]="'' + size"
        ariaHaspopup="menu" [ariaExpanded]="open" [ariaLabel]="'每頁顯示筆數 ' + size"></app-button>
      @if (open) {
        <app-action-menu ariaLabel="每頁顯示筆數" (closeMenu)="open = false">
          @for (n of sizes; track n) {
            <app-menu-item [label]="'' + n" [selected]="n === size" (itemClick)="size = n"></app-menu-item>
          }
        </app-action-menu>
      }
    </div>
  `,
})
class PageSizeHostComponent {
  open = false;
  size = 10;
  sizes = [10, 20, 50, 100];
}

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
const tick = (ms = 0) => new Promise<void>((r) => setTimeout(r, ms));

function press(key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const target = (document.activeElement as HTMLElement) ?? document.body;
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

describe('ActionMenuComponent — portal 到 document.body', () => {
  afterEach(() => {
    // ngOnDestroy 會把搬到 body 的 host 移除；保險再清一次殘留
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  it('fixedMode：host 必須搬離容器、portal 到 document.body（position:fixed 在 transform/backdrop-filter 容器內會被 containing block 困住）', () => {
    const fixture = TestBed.createComponent(FixedModeHostComponent);

    fixture.detectChanges(); // 觸發 ngAfterViewInit → _attachFixed

    const menuEl = document.querySelector('app-action-menu');
    expect(menuEl).not.toBeNull();
    expect(menuEl!.parentElement).toBe(document.body);

    fixture.destroy();
    expect(document.querySelector('app-action-menu')).toBeNull(); // ngOnDestroy 自 body 移除
  });

  it('element-anchored（非 fixedMode）：host 同樣 portal 到 document.body（既有行為鎖定）', () => {
    const fixture = TestBed.createComponent(AnchoredHostComponent);

    fixture.detectChanges();

    const menuEl = document.querySelector('app-action-menu');
    expect(menuEl).not.toBeNull();
    expect(menuEl!.parentElement).toBe(document.body);

    fixture.destroy();
    expect(document.querySelector('app-action-menu')).toBeNull();
  });

  it('#1 非同步內容：skeleton→按鈕，內容出現後焦點自動進入第一個可聚焦項', async () => {
    const fixture = TestBed.createComponent(AsyncContentHostComponent);
    fixture.detectChanges(); // ngAfterViewInit → rAF focus-when-ready（此時只有 skeleton、無可聚焦）
    await new Promise<void>(r => requestAnimationFrame(() => r()));
    // 內容尚未出現 → 焦點不在 menu 內
    expect(document.querySelector('app-action-menu button')).toBeNull();

    // 模擬 API 回來、內容替換為可聚焦按鈕
    fixture.componentInstance.showButton = true;
    fixture.detectChanges();
    await new Promise<void>(r => setTimeout(r, 30)); // 等 MutationObserver 觸發 + focus

    const btn = document.querySelector('app-action-menu button');
    expect(btn).not.toBeNull();
    expect(document.activeElement).toBe(btn);

    fixture.destroy();
  });

  it('#2 Enter 啟動 menuitem 後 stopPropagation，不冒泡到 document（避免觸發外層快速鍵重開選單）', () => {
    const fixture = TestBed.createComponent(AnchoredHostComponent);
    fixture.detectChanges();
    const btn = document.querySelector('app-action-menu button') as HTMLButtonElement;
    btn.focus();

    let reachedDocument = false;
    const docListener = (): void => { reachedDocument = true; };
    document.addEventListener('keydown', docListener);
    btn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    document.removeEventListener('keydown', docListener);

    expect(reachedDocument).toBeFalse();
    fixture.destroy();
  });

  describe('#3 autoFocusFirst：打開時要不要把焦點移進選單', () => {
    /** autoFocusFirst = null → 用完全不綁 input 的 host，驗 DS 預設值 */
    async function openFromFocusedInput(autoFocusFirst: boolean | null) {
      const fixture = autoFocusFirst === null
        ? TestBed.createComponent(InputAnchoredDefaultHostComponent)
        : TestBed.createComponent(InputAnchoredHostComponent);
      fixture.detectChanges();
      const input = fixture.nativeElement.querySelector('[data-testid="typing-input"]') as HTMLInputElement;
      input.focus();
      if (autoFocusFirst !== null) (fixture.componentInstance as InputAnchoredHostComponent).autoFocusFirst = autoFocusFirst;
      fixture.componentInstance.open = true;
      fixture.detectChanges();
      await new Promise<void>(r => requestAnimationFrame(() => r()));
      await new Promise<void>(r => setTimeout(r, 0));
      return { fixture, input, item: document.querySelector('[data-testid="menu-item"]') };
    }

    it('預設（不設定）：焦點移到第一個選項（既有行為不變）', async () => {
      const { fixture, item } = await openFromFocusedInput(null);
      expect(item).not.toBeNull();
      expect(document.activeElement).toBe(item);
      fixture.destroy();
    });

    it('autoFocusFirst=false：焦點留在原本的輸入框，使用者可以繼續打字', async () => {
      const { fixture, input, item } = await openFromFocusedInput(false);
      expect(item).not.toBeNull();
      expect(document.activeElement).toBe(input);
      fixture.destroy();
    });
  });
});

describe('ActionMenuComponent — 沒放 app-menu-item 時維持一般浮層（其餘 39 個選單、篩選面板）', () => {
  afterEach(() => {
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  it('只放 app-button：外框沒有 role、aria-label、tabindex（ariaLabel 有設也不輸出）', () => {
    const fixture = TestBed.createComponent(ButtonOnlyHostComponent);
    fixture.detectChanges();
    const menu = document.querySelector('app-action-menu') as HTMLElement;
    expect(menu.hasAttribute('role')).toBeFalse();
    expect(menu.hasAttribute('aria-label')).toBeFalse();
    expect(menu.hasAttribute('tabindex')).toBeFalse();
    fixture.destroy();
  });

  it('點選單內任何地方（含分隔線）照舊發 closeMenu', () => {
    const fixture = TestBed.createComponent(ButtonOnlyHostComponent);
    fixture.detectChanges();
    (document.querySelector('[data-testid="plain-divider"]') as HTMLElement).click();
    expect(fixture.componentInstance.closeCount).toBe(1);
    (document.querySelector('app-action-menu') as HTMLElement).click();
    expect(fixture.componentInstance.closeCount).toBe(2);
    fixture.destroy();
  });
});

describe('ActionMenuComponent — 選單模式（放了 app-menu-item）', () => {
  let fixture: ComponentFixture<MenuModeHostComponent>;

  const q = (sel: string) => document.querySelector(sel) as HTMLElement;
  const menu = () => q('app-action-menu');
  /** 選單項目＝app-menu-item 內層的按鈕，依畫面順序：由新到舊、由舊到新、名稱 A→Z、還原預設 */
  const items = () => Array.from(menu().querySelectorAll<HTMLElement>('app-menu-item button'));
  const trigger = () => q('[data-testid="trigger"]');

  async function openMenu(patch: Partial<MenuModeHostComponent> = {}, focusTrigger = true): Promise<void> {
    fixture = TestBed.createComponent(MenuModeHostComponent);
    Object.assign(fixture.componentInstance, patch);
    fixture.detectChanges();
    if (focusTrigger) trigger().focus();
    else (document.activeElement as HTMLElement | null)?.blur();
    fixture.componentInstance.open = true;
    fixture.detectChanges();
    await nextFrame();
    await tick();
  }

  afterEach(() => {
    fixture?.destroy();
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  it('外框 role="menu"、aria-label 來自 ariaLabel、tabindex="-1"', async () => {
    await openMenu();
    expect(menu().getAttribute('role')).toBe('menu');
    expect(menu().getAttribute('aria-label')).toBe('排序');
    expect(menu().getAttribute('tabindex')).toBe('-1');
  });

  describe('打開時的焦點', () => {
    it('停在 aria-checked="true" 的那項', async () => {
      await openMenu();
      expect(items()[1].getAttribute('aria-checked')).toBe('true');
      expect(document.activeElement).toBe(items()[1]);
    });

    it('沒有選中項時停在第一項', async () => {
      await openMenu({ radio: false });
      expect(document.activeElement).toBe(items()[0]);
    });
  });

  describe('方向鍵、Home、End', () => {
    it('最後一項按 ↓ 回第一項；第一項按 ↑ 到最後一項', async () => {
      await openMenu();
      const list = items();
      list[list.length - 1].focus();
      press('ArrowDown');
      expect(document.activeElement).toBe(list[0]);
      press('ArrowUp');
      expect(document.activeElement).toBe(list[list.length - 1]);
    });

    it('Home 到第一項、End 到最後一項，而且攔下預設捲動', async () => {
      await openMenu();
      const list = items();
      const end = press('End');
      expect(document.activeElement).toBe(list[list.length - 1]);
      expect(end.defaultPrevented).toBeTrue();
      const home = press('Home');
      expect(document.activeElement).toBe(list[0]);
      expect(home.defaultPrevented).toBeTrue();
    });

    it('停用的項目方向鍵仍停得到；點它、按 Enter 都不發點擊事件也不關選單', async () => {
      await openMenu({ disabledOption: '名稱 A→Z' });
      const disabled = items()[2];
      expect(disabled.getAttribute('aria-disabled')).toBe('true');
      press('ArrowDown'); // 由舊到新 → 名稱 A→Z
      expect(document.activeElement).toBe(disabled);
      disabled.click();
      press('Enter');
      expect(fixture.componentInstance.picks).toEqual([]);
      expect(fixture.componentInstance.closeCount).toBe(0);
    });
  });

  describe('關閉與焦點去向', () => {
    it('Tab：closeMenu 發一次、觸發鈕取得焦點、事件沒有被 preventDefault（瀏覽器接著移到下一個元素）', async () => {
      await openMenu();
      const tab = press('Tab');
      expect(fixture.componentInstance.closeCount).toBe(1);
      expect(document.activeElement).toBe(trigger());
      expect(tab.defaultPrevented).toBeFalse();
    });

    it('Shift+Tab 也一樣關閉並把焦點交回觸發鈕', async () => {
      await openMenu();
      const tab = press('Tab', { shiftKey: true });
      expect(fixture.componentInstance.closeCount).toBe(1);
      expect(document.activeElement).toBe(trigger());
      expect(tab.defaultPrevented).toBeFalse();
    });

    it('Esc：closeMenu 發一次、焦點回觸發鈕', async () => {
      await openMenu();
      press('Escape');
      expect(fixture.componentInstance.closeCount).toBe(1);
      expect(document.activeElement).toBe(trigger());
    });

    it('點可用的選項：點擊事件一次、closeMenu 一次，選單移除後焦點在觸發鈕', async () => {
      await openMenu();
      items()[0].click();
      expect(fixture.componentInstance.picks).toEqual(['由新到舊']);
      expect(fixture.componentInstance.closeCount).toBe(1);
      fixture.detectChanges(); // open=false → 選單移除
      expect(document.querySelector('app-action-menu')).toBeNull();
      expect(document.activeElement).toBe(trigger());
    });

    it('Enter 執行目前這一項，關閉後焦點在觸發鈕', async () => {
      await openMenu();
      press('Enter'); // 焦點在「由舊到新」
      expect(fixture.componentInstance.picks).toEqual(['由舊到新']);
      expect(fixture.componentInstance.closeCount).toBe(1);
      fixture.detectChanges();
      expect(document.activeElement).toBe(trigger());
    });

    it('空白鍵也執行目前這一項、攔下預設捲動，關閉後焦點在觸發鈕', async () => {
      await openMenu();
      const space = press(' '); // 焦點在「由舊到新」
      expect(space.defaultPrevented).toBeTrue();
      expect(fixture.componentInstance.picks).toEqual(['由舊到新']);
      expect(fixture.componentInstance.closeCount).toBe(1);
      fixture.detectChanges();
      expect(document.activeElement).toBe(trigger());
    });

    it('選項把焦點交給別的元素（例如打開了對話框）時，關閉後不搶回來', async () => {
      await openMenu({ stealFocus: true });
      items()[3].click();
      expect(fixture.componentInstance.picks).toEqual(['reset']);
      fixture.detectChanges();
      expect(document.activeElement).toBe(q('[data-testid="after"]'));
    });

    it('autoCloseOnAction=false：點選項不發 closeMenu，選單留著', async () => {
      await openMenu({ autoClose: false });
      items()[0].click();
      expect(fixture.componentInstance.picks).toEqual(['由新到舊']);
      expect(fixture.componentInstance.closeCount).toBe(0);
      fixture.detectChanges();
      expect(document.querySelector('app-action-menu')).not.toBeNull();
    });

    // 頁面上常有掛在 document 的快速鍵（例如看板按 Enter 重開卡片選單），選單用掉的鍵不能再傳過去
    for (const [key, name] of [['Enter', 'Enter'], [' ', '空白鍵'], ['Escape', 'Esc']] as const) {
      it(`${name}：選單處理完就停下，document 上的鍵盤監聽收不到`, async () => {
        await openMenu();
        const reached: string[] = [];
        const listener = (e: KeyboardEvent) => reached.push(e.key);
        document.addEventListener('keydown', listener);
        try {
          press(key);
        } finally {
          document.removeEventListener('keydown', listener);
        }
        expect(fixture.componentInstance.closeCount).toBe(1);
        expect(reached).toEqual([]);
      });
    }
  });

  describe('點到分隔線或空白處', () => {
    it('點分隔線：不發 closeMenu，焦點留在選單外框（tabindex="-1"），接著按 ↓ 到第一項', async () => {
      await openMenu();
      q('[data-testid="sep"]').click();
      expect(fixture.componentInstance.closeCount).toBe(0);
      expect(document.activeElement).toBe(menu());
      expect(menu().getAttribute('tabindex')).toBe('-1');
      press('ArrowDown');
      expect(document.activeElement).toBe(items()[0]);
    });

    it('點選單空白處（外框本身）：不發 closeMenu，焦點留在選單外框', async () => {
      await openMenu();
      menu().click();
      expect(fixture.componentInstance.closeCount).toBe(0);
      expect(document.activeElement).toBe(menu());
    });
  });

  describe('記不到觸發鈕時（Safari 用滑鼠點按鈕不會給它焦點）', () => {
    it('打開時焦點在 body：按 Esc 後焦點落在外框裡標了 aria-haspopup 的按鈕', async () => {
      await openMenu({}, false);
      press('Escape');
      expect(fixture.componentInstance.closeCount).toBe(1);
      expect(document.activeElement).toBe(trigger());
    });

    it('打開時焦點在 body：點選項關閉後焦點也回到 aria-haspopup 的按鈕', async () => {
      await openMenu({}, false);
      items()[0].click();
      fixture.detectChanges();
      expect(document.activeElement).toBe(trigger());
    });

    it('觸發鈕是 app-button 時，找的是它裡面設了 ariaHaspopup 的 button', async () => {
      const f = TestBed.createComponent(PageSizeHostComponent);
      f.detectChanges();
      (document.activeElement as HTMLElement | null)?.blur();
      f.componentInstance.open = true;
      f.detectChanges();
      await nextFrame();
      await tick();
      const inner = f.nativeElement.querySelector('[data-testid="page-size-trigger"] button') as HTMLElement;
      expect(inner.getAttribute('aria-haspopup')).toBe('menu');
      expect(inner.getAttribute('aria-expanded')).toBe('true');
      expect(document.activeElement?.getAttribute('aria-checked')).toBe('true'); // 停在目前的 10
      press('Escape');
      f.detectChanges();
      expect(document.activeElement).toBe(inner);
      expect(inner.getAttribute('aria-expanded')).toBe('false');
      f.destroy();
    });
  });
});

/** 直接在外框寫 aria-label（沒用 ariaLabel）：選單模式不能把它拿掉 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent],
  template: `
    <div class="wrap">
      <app-action-menu aria-label="切換項目">
        <app-menu-item label="項目 A"></app-menu-item>
      </app-action-menu>
    </div>
  `,
})
class StaticAriaLabelHostComponent {}

describe('ActionMenuComponent — 選單模式：點選單外面關閉', () => {
  let fixture: ComponentFixture<MenuModeHostComponent>;
  let outside: HTMLElement | null = null;

  const trigger = () => document.querySelector('[data-testid="trigger"]') as HTMLElement;

  async function openAndClickOutside(outsideEl: HTMLElement): Promise<void> {
    fixture = TestBed.createComponent(MenuModeHostComponent);
    fixture.detectChanges();
    trigger().focus();
    fixture.componentInstance.open = true;
    fixture.detectChanges();
    await nextFrame();
    await tick();
    expect(document.activeElement?.getAttribute('aria-checked')).toBe('true');
    outside = outsideEl;
    document.body.appendChild(outsideEl);
    outsideEl.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    expect(fixture.componentInstance.closeCount).toBe(1);
    fixture.detectChanges(); // open=false → 選單移除
    expect(document.querySelector('app-action-menu')).toBeNull();
  }

  afterEach(() => {
    fixture?.destroy();
    outside?.remove();
    outside = null;
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  it('點到空白處：瀏覽器接著把焦點移回 body，等這次點擊處理完焦點還是回到觸發鈕', async () => {
    await openAndClickOutside(document.createElement('div'));
    expect(document.activeElement).toBe(trigger());
    // 模擬瀏覽器處理同一次滑鼠按下：點到不能聚焦的空白處，焦點移回 body
    trigger().blur();
    expect(document.activeElement).toBe(document.body);
    await tick();
    expect(document.activeElement).toBe(trigger());
  });

  it('點到外面另一個可聚焦的元素：焦點留給那個元素，不搶回來', async () => {
    const other = document.createElement('button');
    other.type = 'button';
    other.textContent = '外面的按鈕';
    await openAndClickOutside(other);
    other.focus(); // 模擬瀏覽器處理同一次滑鼠按下：按鈕取得焦點
    await tick();
    expect(document.activeElement).toBe(other);
  });

  it('外框直接寫的 aria-label（沒設 ariaLabel）在選單模式保留', () => {
    const f = TestBed.createComponent(StaticAriaLabelHostComponent);
    f.detectChanges();
    const menu = document.querySelector('app-action-menu') as HTMLElement;
    expect(menu.getAttribute('role')).toBe('menu');
    expect(menu.getAttribute('aria-label')).toBe('切換項目');
    f.destroy();
  });
});

/**
 * 同一頁有兩個選單和一個一般浮層，各自在自己的外層裡：排序的觸發鈕是原生 button，
 * 每頁筆數的觸發鈕是 app-button，篩選面板沒放 app-menu-item。
 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent, ButtonComponent],
  template: `
    <div class="sort-wrap">
      <button type="button" data-testid="sort-trigger" aria-haspopup="menu" [attr.aria-expanded]="sortOpen" (click)="sortOpen = !sortOpen">排序</button>
      @if (sortOpen) {
        <app-action-menu ariaLabel="排序" (closeMenu)="sortOpen = false">
          <app-menu-item label="由新到舊" [selected]="true"></app-menu-item>
          <app-menu-item label="由舊到新" [selected]="false"></app-menu-item>
        </app-action-menu>
      }
    </div>
    <div class="page-size-wrap">
      <app-button data-testid="size-trigger" variant="outlined" color="neutral" size="XS" [text]="'' + size"
        ariaHaspopup="menu" [ariaExpanded]="sizeOpen" [ariaLabel]="'每頁顯示筆數 ' + size"
        (btnClick)="sizeOpen = !sizeOpen"></app-button>
      @if (sizeOpen) {
        <app-action-menu ariaLabel="每頁顯示筆數" (closeMenu)="sizeOpen = false">
          @for (n of sizes; track n) {
            <app-menu-item [label]="'' + n" [selected]="n === size" (itemClick)="size = n"></app-menu-item>
          }
        </app-action-menu>
      }
    </div>
    <div class="panel-wrap">
      <button type="button" data-testid="panel-trigger" (click)="panelOpen = !panelOpen">篩選</button>
      @if (panelOpen) {
        <app-action-menu [autoCloseOnAction]="false" (closeMenu)="panelOpen = false">
          <app-button variant="elevated" size="S" text="清除篩選"></app-button>
        </app-action-menu>
      }
    </div>
  `,
})
class TwoMenusPageHostComponent {
  sortOpen = false;
  sizeOpen = false;
  panelOpen = false;
  size = 10;
  sizes = [10, 20, 50];
}

/** 同一個外層裡有兩顆觸發鈕，各自接著自己的選單 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent],
  template: `
    <div class="toolbar">
      <button type="button" data-testid="trig-a" aria-haspopup="menu" [attr.aria-expanded]="openA" (click)="openA = !openA">篩選</button>
      @if (openA) {
        <app-action-menu ariaLabel="篩選" (closeMenu)="openA = false">
          <app-menu-item label="項目 A"></app-menu-item>
        </app-action-menu>
      }
      <button type="button" data-testid="trig-b" aria-haspopup="menu" [attr.aria-expanded]="openB" (click)="openB = !openB">排序</button>
      @if (openB) {
        <app-action-menu ariaLabel="排序" (closeMenu)="openB = false">
          <app-menu-item label="由新到舊" [selected]="current === 'newest'" (itemClick)="current = 'newest'"></app-menu-item>
          <app-menu-item label="由舊到新" [selected]="current === 'oldest'" (itemClick)="current = 'oldest'"></app-menu-item>
        </app-action-menu>
      }
    </div>
  `,
})
class SharedWrapperHostComponent {
  openA = false;
  openB = false;
  current = 'newest';
}

/** 選單開著時選項清單會變（例如視窗寬度變了，重新算出放不下的項目） */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent],
  template: `
    <div class="wrap">
      <button type="button" data-testid="trigger" aria-haspopup="menu" [attr.aria-expanded]="open">更多</button>
      @if (open) {
        <app-action-menu ariaLabel="更多操作" (closeMenu)="open = false">
          @for (i of items; track i) {
            <app-menu-item [label]="i"></app-menu-item>
          }
        </app-action-menu>
      }
    </div>
  `,
})
class ChangingItemsHostComponent {
  open = false;
  items = ['項目一', '項目二', '項目三'];
}

describe('ActionMenuComponent — 選單模式：Safari 上從一個選單直接點到另一個觸發鈕', () => {
  const q = (sel: string) => document.querySelector(sel) as HTMLElement;
  const sortTrigger = () => q('[data-testid="sort-trigger"]');
  const sizeTrigger = () => q('[data-testid="size-trigger"] button');
  const blurActive = () => (document.activeElement as HTMLElement | null)?.blur();

  afterEach(() => {
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  /**
   * Safari 的滑鼠點擊：點按鈕不會給它焦點；按下別的按鈕時，瀏覽器把焦點清回 body。
   * 先用滑鼠打開排序選單，再直接按每頁筆數（或篩選面板）的觸發鈕。
   */
  async function openSortThenPress(fixture: ComponentFixture<TwoMenusPageHostComponent>, next: HTMLElement): Promise<void> {
    fixture.detectChanges();
    blurActive();
    sortTrigger().click();
    fixture.detectChanges();
    await nextFrame();
    await tick();
    expect(document.activeElement?.getAttribute('aria-checked')).toBe('true'); // 在排序選單裡
    next.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    fixture.detectChanges(); // 排序選單被點外面關掉
    expect(fixture.componentInstance.sortOpen).toBeFalse();
    blurActive(); // Safari 處理同一次按下：按鈕不拿焦點，焦點清回 body
    await tick(); // 排序選單「點外面關掉」後的延後檢查
    next.click();
    fixture.detectChanges();
    await nextFrame();
    await tick();
  }

  for (const closeWith of ['Escape', 'item-click', 'Tab'] as const) {
    it(`關掉每頁筆數選單（${closeWith}）後，焦點回到每頁筆數的觸發鈕，不是排序的觸發鈕`, async () => {
      const fixture = TestBed.createComponent(TwoMenusPageHostComponent);
      fixture.detectChanges();
      await openSortThenPress(fixture, sizeTrigger());
      expect(fixture.componentInstance.sizeOpen).toBeTrue();
      expect(document.activeElement?.getAttribute('aria-checked')).toBe('true'); // 停在目前的 10
      if (closeWith === 'Escape') press('Escape');
      else if (closeWith === 'Tab') expect(press('Tab').defaultPrevented).toBeFalse();
      else (document.querySelectorAll<HTMLElement>('app-action-menu app-menu-item button')[1]).click();
      fixture.detectChanges();
      expect(fixture.componentInstance.sizeOpen).toBeFalse();
      expect(document.activeElement).toBe(sizeTrigger());
      fixture.destroy();
    });
  }

  it('按下的是另一顆按鈕時，排序選單關掉後不會把焦點拉回排序的觸發鈕', async () => {
    const fixture = TestBed.createComponent(TwoMenusPageHostComponent);
    fixture.detectChanges();
    blurActive();
    sortTrigger().click();
    fixture.detectChanges();
    await nextFrame();
    await tick();
    sizeTrigger().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    blurActive();
    await tick();
    expect(document.activeElement).toBe(document.body);
    fixture.destroy();
  });

  it('接著打開的是一般浮層（沒放 app-menu-item）：按 Esc 不會把焦點丟到排序的觸發鈕', async () => {
    const fixture = TestBed.createComponent(TwoMenusPageHostComponent);
    fixture.detectChanges();
    await openSortThenPress(fixture, q('[data-testid="panel-trigger"]'));
    expect(fixture.componentInstance.panelOpen).toBeTrue();
    press('Escape');
    fixture.detectChanges();
    expect(fixture.componentInstance.panelOpen).toBeFalse();
    expect(document.activeElement).not.toBe(sortTrigger());
    fixture.destroy();
  });

  it('打開前焦點停在選單外層外面的元素（例如上一個選單的觸發鈕）：關閉後焦點回到這個選單外層裡的觸發鈕', async () => {
    const fixture = TestBed.createComponent(TwoMenusPageHostComponent);
    fixture.detectChanges();
    sortTrigger().focus();
    fixture.componentInstance.sizeOpen = true;
    fixture.detectChanges();
    await nextFrame();
    await tick();
    expect(document.activeElement?.getAttribute('aria-checked')).toBe('true');
    press('Escape');
    fixture.detectChanges();
    expect(document.activeElement).toBe(sizeTrigger());
    fixture.destroy();
  });
});

describe('ActionMenuComponent — 選單模式：同一個外層裡有好幾顆觸發鈕（Safari）', () => {
  const trigA = () => document.querySelector('[data-testid="trig-a"]') as HTMLElement;
  const trigB = () => document.querySelector('[data-testid="trig-b"]') as HTMLElement;
  let blank: HTMLElement | null = null;

  async function openB(): Promise<ComponentFixture<SharedWrapperHostComponent>> {
    const fixture = TestBed.createComponent(SharedWrapperHostComponent);
    fixture.detectChanges();
    (document.activeElement as HTMLElement | null)?.blur(); // Safari：點了觸發鈕，焦點還在 body
    fixture.componentInstance.openB = true;
    fixture.detectChanges();
    await nextFrame();
    await tick();
    expect(document.activeElement?.getAttribute('aria-checked')).toBe('true');
    return fixture;
  }

  afterEach(() => {
    blank?.remove();
    blank = null;
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  it('點選項關閉：焦點回到打開這個選單的那顆（aria-expanded 在關閉前已經變回 false）', async () => {
    const fixture = await openB();
    (document.querySelectorAll<HTMLElement>('app-action-menu app-menu-item button')[1]).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.openB).toBeFalse();
    expect(document.activeElement).toBe(trigB());
    expect(document.activeElement).not.toBe(trigA());
    fixture.destroy();
  });

  it('點外面空白處關閉：焦點回到打開這個選單的那顆', async () => {
    const fixture = await openB();
    blank = document.createElement('div');
    document.body.appendChild(blank);
    blank.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.openB).toBeFalse();
    expect(document.activeElement).toBe(trigB());
    (document.activeElement as HTMLElement | null)?.blur(); // 點到空白處，瀏覽器把焦點移回 body
    await tick();
    expect(document.activeElement).toBe(trigB());
    fixture.destroy();
  });

  it('按 Esc 關閉：焦點回到打開這個選單的那顆', async () => {
    const fixture = await openB();
    press('Escape');
    fixture.detectChanges();
    expect(document.activeElement).toBe(trigB());
    fixture.destroy();
  });

  for (const closeWith of ['Escape', 'item-click'] as const) {
    it(`Chrome：A 還開著時點 B，兩顆都標著 aria-expanded="true"：關掉 B（${closeWith}）後焦點回到 B 的觸發鈕`, async () => {
      const fixture = TestBed.createComponent(SharedWrapperHostComponent);
      fixture.detectChanges();
      trigA().focus();
      trigA().click();
      fixture.detectChanges();
      await nextFrame();
      await tick();
      // Chrome 按下 B 時就把焦點給它。B 在 A 的外層裡，A 不算點外面，照樣開著
      trigB().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      fixture.detectChanges();
      trigB().focus();
      trigB().click();
      fixture.detectChanges();
      await nextFrame();
      await tick();
      expect(fixture.componentInstance.openA).toBeTrue();
      expect(trigA().getAttribute('aria-expanded')).toBe('true');
      expect(document.activeElement?.getAttribute('aria-checked')).toBe('true'); // 在 B 裡
      if (closeWith === 'Escape') press('Escape');
      else (document.querySelectorAll<HTMLElement>('app-action-menu[aria-label="排序"] app-menu-item button')[1]).click();
      fixture.detectChanges();
      expect(fixture.componentInstance.openB).toBeFalse();
      expect(document.activeElement).toBe(trigB());
      fixture.destroy();
    });

    it(`Safari：A 還開著時點 B，焦點清回 body：關掉 B（${closeWith}）後焦點不會跑到還開著的 A 的觸發鈕`, async () => {
      const fixture = TestBed.createComponent(SharedWrapperHostComponent);
      fixture.detectChanges();
      (document.activeElement as HTMLElement | null)?.blur();
      trigA().click();
      fixture.detectChanges();
      await nextFrame();
      await tick();
      trigB().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      fixture.detectChanges();
      (document.activeElement as HTMLElement | null)?.blur(); // Safari 按按鈕不給它焦點
      trigB().click();
      fixture.detectChanges();
      await nextFrame();
      await tick();
      expect(fixture.componentInstance.openA).toBeTrue();
      expect(document.activeElement?.getAttribute('aria-checked')).toBe('true'); // 在 B 裡
      if (closeWith === 'Escape') press('Escape');
      else (document.querySelectorAll<HTMLElement>('app-action-menu[aria-label="排序"] app-menu-item button')[1]).click();
      fixture.detectChanges();
      expect(fixture.componentInstance.openB).toBeFalse();
      // 兩顆都標著、打開前的焦點又不在其中一顆上：不從裡面挑，焦點不還
      expect(document.activeElement).toBe(document.body);
      fixture.destroy();
    });
  }
});

describe('ActionMenuComponent — 選單模式：開著時焦點所在的項目被拿掉', () => {
  let fixture: ComponentFixture<ChangingItemsHostComponent>;
  const items = () => Array.from(document.querySelectorAll<HTMLElement>('app-action-menu app-menu-item button'));

  async function open(): Promise<void> {
    fixture = TestBed.createComponent(ChangingItemsHostComponent);
    fixture.detectChanges();
    (document.querySelector('[data-testid="trigger"]') as HTMLElement).focus();
    fixture.componentInstance.open = true;
    fixture.detectChanges();
    await nextFrame();
    await tick();
  }

  afterEach(() => {
    fixture?.destroy();
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  it('焦點移到原本同一個位置的下一項，方向鍵照樣能用', async () => {
    await open();
    items()[1].focus(); // 項目二
    fixture.componentInstance.items = ['項目一', '項目三'];
    fixture.detectChanges();
    await tick();
    expect(document.activeElement).toBe(items()[1]);
    expect(document.activeElement?.textContent?.trim()).toBe('項目三');
    const down = press('ArrowDown');
    expect(down.defaultPrevented).toBeTrue();
    expect(document.activeElement).toBe(items()[0]);
  });

  it('拿掉的是最後一項：焦點移到新的最後一項', async () => {
    await open();
    items()[2].focus(); // 項目三
    fixture.componentInstance.items = ['項目一', '項目二'];
    fixture.detectChanges();
    await tick();
    expect(document.activeElement?.textContent?.trim()).toBe('項目二');
  });

  it('拿掉的不是焦點所在的項目：焦點不動', async () => {
    await open();
    items()[0].focus(); // 項目一
    fixture.componentInstance.items = ['項目一', '項目二'];
    fixture.detectChanges();
    await tick();
    expect(document.activeElement).toBe(items()[0]);
  });

  it('項目全被拿掉：外框已經不是選單、接不住焦點，焦點還給觸發鈕', async () => {
    await open();
    items()[2].focus(); // 項目三
    fixture.componentInstance.items = [];
    fixture.detectChanges();
    await tick();
    expect(document.querySelector('app-action-menu')?.hasAttribute('role')).toBeFalse();
    expect(document.activeElement).toBe(document.querySelector('[data-testid="trigger"]'));
  });
});

/**
 * 搜尋框下的「最近開啟」做成選單：錨點是輸入框，打開時焦點留在輸入框讓人繼續打字。
 * 真實的使用端一拿到焦點就打開下拉，所以焦點回到輸入框的次數要算清楚
 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent],
  template: `
    <div class="search-wrap">
      <input #searchInput data-testid="search-input" (focus)="inputFocusCount = inputFocusCount + 1">
      @if (open) {
        <app-action-menu ariaLabel="最近開啟" [anchorEl]="searchInput" [autoFocusFirst]="false" (closeMenu)="open = false">
          <app-menu-item label="項目甲"></app-menu-item>
          <app-menu-item label="項目乙"></app-menu-item>
        </app-action-menu>
      }
    </div>
  `,
})
class SearchRecentHostComponent {
  open = false;
  inputFocusCount = 0;
}

describe('ActionMenuComponent — 選單模式：錨點是輸入框、autoFocusFirst=false，點外面關閉', () => {
  let fixture: ComponentFixture<SearchRecentHostComponent>;
  let outside: HTMLElement | null = null;

  const input = () => document.querySelector('[data-testid="search-input"]') as HTMLInputElement;

  async function openFromInput(): Promise<void> {
    fixture = TestBed.createComponent(SearchRecentHostComponent);
    fixture.detectChanges();
    input().focus();
    fixture.componentInstance.open = true;
    fixture.detectChanges();
    await nextFrame();
    await tick();
  }

  function pressBlankOutside(): void {
    outside = document.createElement('div');
    document.body.appendChild(outside);
    outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    fixture.detectChanges(); // open=false → 選單移除
    expect(document.querySelector('app-action-menu')).toBeNull();
  }

  afterEach(() => {
    fixture?.destroy();
    outside?.remove();
    outside = null;
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  it('打開時焦點留在輸入框；焦點一直沒進選單就點空白處，關閉後不會把焦點拉回輸入框', async () => {
    await openFromInput();
    expect(document.querySelector('app-action-menu')?.getAttribute('role')).toBe('menu');
    expect(document.activeElement).toBe(input());
    const focusCount = fixture.componentInstance.inputFocusCount;
    pressBlankOutside();
    // 模擬瀏覽器處理同一次滑鼠按下：點到不能聚焦的空白處，輸入框失焦、焦點移回 body
    input().blur();
    await tick();
    expect(document.activeElement).toBe(document.body);
    expect(fixture.componentInstance.inputFocusCount).toBe(focusCount);
  });

  it('焦點已經帶進選單才點空白處：也不把焦點還給輸入框（游標不跳回去，下拉也不會被輸入框的 focus 重新打開）', async () => {
    await openFromInput();
    (document.querySelector('app-action-menu app-menu-item button') as HTMLElement).focus(); // 呼叫端用 ↓ 把焦點帶進選單
    const focusCount = fixture.componentInstance.inputFocusCount;
    pressBlankOutside();
    await tick(); // 點外面關掉後的延後檢查
    expect(document.activeElement).toBe(document.body);
    expect(fixture.componentInstance.inputFocusCount).toBe(focusCount);
  });

  it('焦點在選單裡按 Esc：照樣把焦點還給輸入框（鍵盤操作要知道焦點回到哪）', async () => {
    await openFromInput();
    (document.querySelector('app-action-menu app-menu-item button') as HTMLElement).focus();
    press('Escape');
    expect(fixture.componentInstance.open).toBeFalse();
    expect(document.activeElement).toBe(input());
  });
});

/** 觸發鈕在頁面最上面，下面墊高讓頁面捲得動：選單開著時把頁面捲到觸發鈕看不到的地方 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent],
  template: `
    <div class="wrap">
      <button type="button" data-testid="trigger" aria-haspopup="menu" [attr.aria-expanded]="open">排序</button>
      @if (open) {
        <app-action-menu ariaLabel="排序" (closeMenu)="open = false">
          <app-menu-item label="由新到舊"></app-menu-item>
          <app-menu-item label="由舊到新"></app-menu-item>
        </app-action-menu>
      }
    </div>
    <div data-testid="spacer" style="height:4000px"></div>
  `,
})
class ScrolledAwayHostComponent {
  open = false;
}

describe('ActionMenuComponent — 選單模式：觸發鈕已經捲出畫面時把焦點還回去', () => {
  let fixture: ComponentFixture<ScrolledAwayHostComponent>;
  let outside: HTMLElement | null = null;

  const trigger = () => document.querySelector('[data-testid="trigger"]') as HTMLElement;
  const scrollTop = () => document.scrollingElement!.scrollTop;

  async function openThenScrollAway(): Promise<void> {
    fixture = TestBed.createComponent(ScrolledAwayHostComponent);
    fixture.detectChanges();
    trigger().focus();
    fixture.componentInstance.open = true;
    fixture.detectChanges();
    await nextFrame();
    await tick();
    expect(document.activeElement?.getAttribute('role')).toBe('menuitem');
    document.scrollingElement!.scrollTop = 2000;
    expect(scrollTop()).toBe(2000);
    expect(trigger().getBoundingClientRect().bottom).toBeLessThan(0);
  }

  afterEach(() => {
    fixture?.destroy();
    outside?.remove();
    outside = null;
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
    document.scrollingElement!.scrollTop = 0;
  });

  it('點外面空白處關閉：焦點回到觸發鈕，但頁面不會被捲回觸發鈕那裡（立即那次和延後那次都一樣）', async () => {
    await openThenScrollAway();
    outside = document.createElement('div');
    document.body.appendChild(outside);
    outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(document.activeElement).toBe(trigger());
    expect(scrollTop()).toBe(2000);
    trigger().blur(); // 瀏覽器處理同一次按下，焦點移回 body
    await tick();
    expect(document.activeElement).toBe(trigger());
    expect(scrollTop()).toBe(2000);
  });

  it('按 Esc 關閉：焦點回到觸發鈕，頁面照舊捲到看得到觸發鈕（用鍵盤的人要看得到焦點在哪）', async () => {
    await openThenScrollAway();
    press('Escape');
    fixture.detectChanges();
    expect(document.activeElement).toBe(trigger());
    expect(scrollTop()).toBeLessThan(2000);
    expect(trigger().getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
  });

  it('選完一項關閉：焦點回到觸發鈕，頁面照舊捲到看得到觸發鈕', async () => {
    await openThenScrollAway();
    press('Enter'); // 執行焦點所在的「由新到舊」
    fixture.detectChanges(); // 選單移除後才把焦點還給觸發鈕
    expect(document.activeElement).toBe(trigger());
    expect(scrollTop()).toBeLessThan(2000);
    expect(trigger().getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
  });
});

/** 用 *ngFor 產生選單項目（使用端還有不少 *ngFor 寫法） */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent, NgFor],
  template: `
    <div class="wrap">
      <app-action-menu ariaLabel="每頁顯示筆數" [autoFocusFirst]="false">
        <app-menu-item *ngFor="let n of sizes" [label]="'' + n" [selected]="n === 10"></app-menu-item>
      </app-action-menu>
    </div>
  `,
})
class NgForMenuHostComponent {
  sizes = [10, 20, 50];
}

/** 使用端自己做的排序區元件：裡面是一排選單外的 app-menu-item */
@Component({
  selector: 'test-sort-section',
  standalone: true,
  imports: [MenuItemComponent],
  template: `
    <div role="group" aria-label="排序">
      <app-menu-item label="由新到舊" [selected]="true"></app-menu-item>
      <app-menu-item label="由舊到新" [selected]="false"></app-menu-item>
    </div>
  `,
})
class SortSectionComponent {}

/** 一般浮層裡放了上面那個排序區元件，還有一個輸入框：驗「子元件範本裡的 app-menu-item 不登記」 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, SortSectionComponent],
  template: `
    <div class="panel-wrap">
      <app-action-menu [autoCloseOnAction]="false" [autoFocusFirst]="false" (closeMenu)="closeCount = closeCount + 1">
        <test-sort-section></test-sort-section>
        <input data-testid="amount" type="text">
      </app-action-menu>
    </div>
  `,
})
class PanelWithSortSectionHostComponent {
  closeCount = 0;
}

/** 規格不允許、但要防呆：選單模式的選單裡直接放了輸入框 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent],
  template: `
    <div class="wrap">
      <button type="button" data-testid="trigger" aria-haspopup="menu" [attr.aria-expanded]="open">更多</button>
      @if (open) {
        <app-action-menu ariaLabel="更多" [autoFocusFirst]="false" (closeMenu)="closeCount = closeCount + 1; open = false">
          @if (showItem) {
            <app-menu-item label="項目甲" (itemClick)="picks = picks + 1"></app-menu-item>
          }
          <input data-testid="note" type="text">
          <div data-testid="rich" contenteditable="true">備註</div>
        </app-action-menu>
      }
    </div>
  `,
})
class MixedFieldMenuHostComponent {
  open = true;
  showItem = true;
  closeCount = 0;
  picks = 0;
}

/**
 * 選單外面有一張對話框卡片：卡片是 tabindex="-1"，點它的空白處時瀏覽器會把焦點給卡片。
 * 卡片裡有一組 roving tabindex 的選項，選項也是 tabindex="-1"，但它是控制項
 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent],
  template: `
    <div class="wrap">
      <button type="button" data-testid="trigger" aria-haspopup="menu" [attr.aria-expanded]="open">更多</button>
      @if (open) {
        <app-action-menu ariaLabel="更多" (closeMenu)="open = false">
          <app-menu-item label="項目甲"></app-menu-item>
          <app-menu-item label="項目乙"></app-menu-item>
        </app-action-menu>
      }
    </div>
    <div data-testid="card" role="dialog" aria-label="設定" tabindex="-1">
      <p data-testid="card-text">說明文字</p>
      <div role="listbox" aria-label="顏色">
        <div data-testid="option" role="option" tabindex="-1" aria-selected="false">紅</div>
      </div>
    </div>
  `,
})
class DialogCardOutsideHostComponent {
  open = false;
}

/**
 * 觸發鈕旁邊還有別的「會打開東西」的按鈕。旁邊那顆是對話框按鈕時標著 aria-expanded="true"（對話框開著），
 * 「更多」有沒有綁 aria-expanded 由 bindExpanded 決定
 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent],
  template: `
    <div class="toolbar">
      @if (otherIsDialog) {
        <button type="button" data-testid="other" aria-haspopup="dialog" aria-expanded="true">設定</button>
      } @else {
        <button type="button" data-testid="other" aria-haspopup="menu">篩選</button>
      }
      <button type="button" data-testid="more" aria-haspopup="menu" [attr.aria-expanded]="bindExpanded ? open : null">更多</button>
      @if (open) {
        <app-action-menu ariaLabel="更多" (closeMenu)="open = false">
          <app-menu-item label="項目甲"></app-menu-item>
        </app-action-menu>
      }
    </div>
  `,
})
class UnboundTriggersHostComponent {
  open = false;
  otherIsDialog = true;
  bindExpanded = false;
}

describe('ActionMenuComponent — 哪些 app-menu-item 算進選單', () => {
  afterEach(() => {
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  it('同一個範本裡用 *ngFor 產生的 app-menu-item 照樣登記，外框是 role="menu"', () => {
    const f = TestBed.createComponent(NgForMenuHostComponent);
    f.detectChanges();
    const menu = document.querySelector('app-action-menu') as HTMLElement;
    expect(menu.getAttribute('role')).toBe('menu');
    const buttons = Array.from(menu.querySelectorAll('app-menu-item button'));
    expect(buttons.length).toBe(3);
    expect(buttons.every((b) => b.getAttribute('role') === 'menuitemradio')).toBeTrue();
    f.destroy();
  });

  describe('包在使用端子元件裡的 app-menu-item 不登記（外框維持一般浮層）', () => {
    let f: ComponentFixture<PanelWithSortSectionHostComponent>;
    const amount = () => document.querySelector('[data-testid="amount"]') as HTMLInputElement;

    beforeEach(() => {
      f = TestBed.createComponent(PanelWithSortSectionHostComponent);
      f.detectChanges();
    });

    afterEach(() => f.destroy());

    it('外框沒有 role="menu"；排序區的 app-menu-item 是選單外的單選按鈕（aria-pressed）', () => {
      const menu = document.querySelector('app-action-menu') as HTMLElement;
      expect(menu.hasAttribute('role')).toBeFalse();
      const buttons = Array.from(menu.querySelectorAll('app-menu-item button'));
      expect(buttons.length).toBe(2);
      expect(buttons.map((b) => b.getAttribute('role'))).toEqual([null, null]);
      expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    });

    it('輸入框照常打字：空白鍵、方向鍵不被攔下，點輸入框焦點留在輸入框，Tab 不關面板', () => {
      amount().focus();
      amount().click();
      expect(document.activeElement).toBe(amount());
      expect(press(' ').defaultPrevented).toBeFalse();
      expect(press('ArrowDown').defaultPrevented).toBeFalse();
      expect(press('Tab').defaultPrevented).toBeFalse();
      expect(f.componentInstance.closeCount).toBe(0);
      expect(document.activeElement).toBe(amount());
    });
  });

  describe('選單模式的選單裡直接放了輸入框（規格不允許，但鍵盤和點擊不能搶走輸入框）', () => {
    let f: ComponentFixture<MixedFieldMenuHostComponent>;
    const note = () => document.querySelector('[data-testid="note"]') as HTMLInputElement;
    const rich = () => document.querySelector('[data-testid="rich"]') as HTMLElement;

    beforeEach(() => {
      f = TestBed.createComponent(MixedFieldMenuHostComponent);
      f.detectChanges();
    });

    afterEach(() => f.destroy());

    it('前提：外框是 role="menu"', () => {
      expect(document.querySelector('app-action-menu')?.getAttribute('role')).toBe('menu');
    });

    it('點輸入框、可編輯區：焦點留在那裡，不會被搶回選單外框', () => {
      note().focus();
      note().click();
      expect(document.activeElement).toBe(note());
      rich().focus();
      rich().click();
      expect(document.activeElement).toBe(rich());
    });

    for (const key of [' ', 'Enter', 'ArrowDown', 'ArrowUp', 'Home', 'End']) {
      it(`焦點在輸入框按「${key === ' ' ? '空白鍵' : key}」：不攔下、焦點不動、不執行選項`, () => {
        note().focus();
        expect(press(key).defaultPrevented).toBeFalse();
        expect(document.activeElement).toBe(note());
        expect(f.componentInstance.picks).toBe(0);
        expect(f.componentInstance.closeCount).toBe(0);
      });
    }

    it('焦點在可編輯區按空白鍵、Home：不攔下', () => {
      rich().focus();
      expect(press(' ').defaultPrevented).toBeFalse();
      expect(press('Home').defaultPrevented).toBeFalse();
      expect(document.activeElement).toBe(rich());
    });

    it('焦點在輸入框按 Tab：不關選單，交給瀏覽器移焦點', () => {
      note().focus();
      expect(press('Tab').defaultPrevented).toBeFalse();
      expect(f.componentInstance.closeCount).toBe(0);
    });

    it('焦點在輸入框按 Esc：照樣關選單、焦點回觸發鈕', () => {
      note().focus();
      press('Escape');
      expect(f.componentInstance.closeCount).toBe(1);
      expect(document.activeElement).toBe(document.querySelector('[data-testid="trigger"]'));
    });

    it('焦點在輸入框、正在用輸入法選字時按 Esc：只是取消選字，不關選單', () => {
      note().focus();
      press('Escape', { isComposing: true });
      expect(f.componentInstance.closeCount).toBe(0);
      expect(document.activeElement).toBe(note());
    });
  });
});

describe('ActionMenuComponent — 選單模式：點外面關閉的其他情況', () => {
  const q = (sel: string) => document.querySelector(sel) as HTMLElement;
  const trigger = () => q('[data-testid="trigger"]');
  let blank: HTMLElement | null = null;

  function pressBlank(fixture: ComponentFixture<unknown>): void {
    blank = document.createElement('div');
    document.body.appendChild(blank);
    blank.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    fixture.detectChanges(); // 選單移除
    expect(document.querySelector('app-action-menu')).toBeNull();
  }

  afterEach(() => {
    blank?.remove();
    blank = null;
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  it('按下那一刻焦點不在選單裡（打開後焦點一直在 body）：關閉後不把焦點拉到觸發鈕，等點擊處理完也一樣', async () => {
    const f = TestBed.createComponent(MixedFieldMenuHostComponent);
    f.detectChanges();
    (document.activeElement as HTMLElement | null)?.blur();
    expect(document.activeElement).toBe(document.body);
    pressBlank(f);
    expect(document.activeElement).toBe(document.body);
    await tick();
    expect(document.activeElement).toBe(document.body);
    f.destroy();
  });

  it('項目全被拿掉後才點空白處：照樣當成點外面關閉，瀏覽器把焦點移回 body 後還給觸發鈕', async () => {
    const f = TestBed.createComponent(MixedFieldMenuHostComponent);
    f.detectChanges();
    const note = q('[data-testid="note"]');
    note.focus();
    f.componentInstance.showItem = false;
    f.detectChanges();
    await tick();
    expect(document.querySelector('app-action-menu')?.hasAttribute('role')).toBeFalse(); // 已經不是選單
    expect(document.activeElement).toBe(note);
    pressBlank(f);
    expect(document.activeElement).toBe(trigger());
    trigger().blur(); // 瀏覽器處理同一次按下，焦點移回 body
    await tick();
    expect(document.activeElement).toBe(trigger());
    f.destroy();
  });

  describe('點到外面對話框卡片裡', () => {
    let f: ComponentFixture<DialogCardOutsideHostComponent>;

    beforeEach(async () => {
      f = TestBed.createComponent(DialogCardOutsideHostComponent);
      f.detectChanges();
      trigger().focus();
      f.componentInstance.open = true;
      f.detectChanges();
      await nextFrame();
      await tick();
      expect(document.activeElement?.getAttribute('role')).toBe('menuitem');
    });

    afterEach(() => f.destroy());

    function pressOn(el: HTMLElement): void {
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      f.detectChanges();
      expect(document.querySelector('app-action-menu')).toBeNull();
    }

    it('點卡片裡的文字：等於點空白處，焦點回到觸發鈕；瀏覽器接著把焦點停在卡片上，點擊處理完還是回到觸發鈕', async () => {
      pressOn(q('[data-testid="card-text"]'));
      expect(document.activeElement).toBe(trigger());
      q('[data-testid="card"]').focus(); // 瀏覽器處理同一次按下：焦點給了 tabindex="-1" 的卡片
      await tick();
      expect(document.activeElement).toBe(trigger());
    });

    it('點卡片裡的選項（role="option"、tabindex="-1"）：它是控制項，焦點留給它', async () => {
      const option = q('[data-testid="option"]');
      pressOn(option);
      option.focus(); // 瀏覽器處理同一次按下：選項拿到焦點
      await tick();
      expect(document.activeElement).toBe(option);
    });
  });
});

describe('ActionMenuComponent — 選單模式：記不到觸發鈕時只認 aria-expanded="true"（Safari）', () => {
  const q = (sel: string) => document.querySelector(sel) as HTMLElement;

  async function openFromBody(otherIsDialog: boolean, bindExpanded = false): Promise<ComponentFixture<UnboundTriggersHostComponent>> {
    const f = TestBed.createComponent(UnboundTriggersHostComponent);
    f.componentInstance.otherIsDialog = otherIsDialog;
    f.componentInstance.bindExpanded = bindExpanded;
    f.detectChanges();
    (document.activeElement as HTMLElement | null)?.blur(); // Safari：點了觸發鈕，焦點還在 body
    f.componentInstance.open = true;
    f.detectChanges();
    await nextFrame();
    await tick();
    expect(document.activeElement?.getAttribute('role')).toBe('menuitem');
    return f;
  }

  afterEach(() => {
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  it('旁邊那顆打開的是對話框（aria-haspopup="dialog"），也標著 aria-expanded="true"：不算，焦點回到綁了 aria-expanded 的「更多」', async () => {
    const f = await openFromBody(true, true);
    press('Escape');
    f.detectChanges();
    expect(document.activeElement).toBe(q('[data-testid="more"]'));
    f.destroy();
  });

  it('外層裡只有「更多」一顆會打開選單，但它沒綁 aria-expanded：認不出來，不拿唯一的那顆來猜，焦點不還', async () => {
    const f = await openFromBody(true);
    press('Escape');
    f.detectChanges();
    expect(document.activeElement).not.toBe(q('[data-testid="more"]'));
    expect(document.activeElement).not.toBe(q('[data-testid="other"]'));
    f.destroy();
  });

  it('兩顆都會打開選單、認不出是哪顆：按 Esc 後不猜，焦點不跳到任何一顆', async () => {
    const f = await openFromBody(false);
    press('Escape');
    f.detectChanges();
    expect(document.activeElement).not.toBe(q('[data-testid="other"]'));
    expect(document.activeElement).not.toBe(q('[data-testid="more"]'));
    f.destroy();
  });
});

/** More 選單的觸發鈕是只有圖示的 app-icon-btn */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent, IconBtnComponent],
  template: `
    <div class="more-wrap">
      <app-icon-btn data-testid="more-trigger" ariaLabel="更多操作" ariaHaspopup="menu" [ariaExpanded]="open"
        (btnClick)="open = !open"></app-icon-btn>
      @if (open) {
        <app-action-menu ariaLabel="更多操作" (closeMenu)="open = false">
          <app-menu-item label="編輯此規劃"></app-menu-item>
          <app-menu-item label="刪除此規劃" tone="danger"></app-menu-item>
        </app-action-menu>
      }
    </div>
  `,
})
class IconBtnTriggerHostComponent {
  open = false;
}

describe('ActionMenuComponent — 選單模式：觸發鈕是 app-icon-btn（Safari 用滑鼠點按鈕不會給它焦點）', () => {
  afterEach(() => {
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  it('打開時焦點在 body：按 Esc 後焦點落在 app-icon-btn 裡設了 ariaHaspopup 的 button，aria-expanded 變回 false', async () => {
    const f = TestBed.createComponent(IconBtnTriggerHostComponent);
    f.detectChanges();
    (document.activeElement as HTMLElement | null)?.blur();
    f.componentInstance.open = true;
    f.detectChanges();
    await nextFrame();
    await tick();
    const inner = f.nativeElement.querySelector('[data-testid="more-trigger"] button') as HTMLElement;
    expect(inner.getAttribute('aria-haspopup')).toBe('menu');
    expect(inner.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement?.getAttribute('role')).toBe('menuitem');
    press('Escape');
    f.detectChanges();
    expect(document.activeElement).toBe(inner);
    expect(inner.getAttribute('aria-expanded')).toBe('false');
    f.destroy();
  });
});

/**
 * 一般浮層（沒放 app-menu-item）的鍵盤與焦點。外層照 dashboard 單一客戶選單的寫法：
 * 打開它的按鈕標 aria-haspopup="menu"、aria-expanded 跟著開關變，浮層用 fixedMode
 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, ButtonComponent],
  template: `
    <div class="backdrop">
      <button type="button" data-testid="before">打開前的焦點</button>
      <button type="button" data-testid="client-btn" aria-haspopup="menu" [attr.aria-expanded]="open">客戶甲</button>
      @if (open) {
        <app-action-menu [fixedMode]="true" [fixedTop]="40" [fixedLeft]="40" (closeMenu)="open = false; closeCount = closeCount + 1">
          <app-button variant="ghost" size="S" text="客戶甲"></app-button>
          <app-button variant="ghost" size="S" text="客戶乙"></app-button>
          <app-button variant="ghost" size="S" text="客戶丙"></app-button>
        </app-action-menu>
      }
    </div>
  `,
})
class GeneralOverlayHostComponent {
  open = false;
  closeCount = 0;
}

describe('ActionMenuComponent — 一般浮層（沒放 app-menu-item）的鍵盤與焦點', () => {
  let f: ComponentFixture<GeneralOverlayHostComponent>;
  const q = (sel: string) => document.querySelector(sel) as HTMLElement;
  const options = () => Array.from(document.querySelectorAll<HTMLElement>('app-action-menu app-button button'));

  /** focusBefore：打開前焦點在哪；null＝Safari 用滑鼠點按鈕，焦點在 body */
  async function openOverlay(focusBefore: string | null): Promise<void> {
    f = TestBed.createComponent(GeneralOverlayHostComponent);
    f.detectChanges();
    if (focusBefore) q(focusBefore).focus();
    else (document.activeElement as HTMLElement | null)?.blur();
    f.componentInstance.open = true;
    f.detectChanges();
    await nextFrame();
    await tick();
    expect(document.activeElement).toBe(options()[0]);
  }

  function release(key: string): KeyboardEvent {
    const up = new KeyboardEvent('keyup', { key, bubbles: true, cancelable: true });
    ((document.activeElement as HTMLElement | null) ?? document.body).dispatchEvent(up);
    return up;
  }

  // 別的測試按了 Enter／空白鍵沒放開時，吃連發的監聽會留到這裡；先放開，每一條都從沒有監聽的狀態開始
  beforeEach(() => {
    release('Enter');
    release(' ');
  });

  afterEach(() => {
    release('Enter');
    release(' ');
    f?.destroy();
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  it('上下方向鍵在選項（app-button）之間移動，頭尾循環', async () => {
    await openOverlay('[data-testid="before"]');
    expect(press('ArrowDown').defaultPrevented).toBeTrue();
    expect(document.activeElement).toBe(options()[1]);
    press('ArrowUp');
    press('ArrowUp');
    expect(document.activeElement).toBe(options()[2]);
  });

  it('Home、End 沒有作用：不攔、焦點不動', async () => {
    await openOverlay('[data-testid="before"]');
    expect(press('End').defaultPrevented).toBeFalse();
    expect(document.activeElement).toBe(options()[0]);
    expect(press('Home').defaultPrevented).toBeFalse();
    expect(document.activeElement).toBe(options()[0]);
  });

  it('Tab 不關閉浮層、不攔', async () => {
    await openOverlay('[data-testid="before"]');
    expect(press('Tab').defaultPrevented).toBeFalse();
    f.detectChanges();
    expect(f.componentInstance.open).toBeTrue();
    expect(f.componentInstance.closeCount).toBe(0);
  });

  it('Esc 關閉，焦點還給打開前有焦點的元素', async () => {
    await openOverlay('[data-testid="before"]');
    press('Escape');
    f.detectChanges();
    expect(f.componentInstance.open).toBeFalse();
    expect(document.activeElement).toBe(q('[data-testid="before"]'));
  });

  it('點選項關閉：焦點不會被拉到外層裡標著 aria-haspopup="menu"、aria-expanded="true" 的按鈕', async () => {
    await openOverlay(null);
    expect(q('[data-testid="client-btn"]').getAttribute('aria-expanded')).toBe('true');
    options()[1].click();
    f.detectChanges();
    expect(f.componentInstance.open).toBeFalse();
    expect(document.activeElement).not.toBe(q('[data-testid="client-btn"]'));
    await tick();
    expect(document.activeElement).not.toBe(q('[data-testid="client-btn"]'));
  });

  for (const [key, name] of [['Enter', 'Enter'], [' ', '空白鍵']] as const) {
    it(`${name}：連發的按鍵（按住快捷鍵打開浮層後落進浮層）不執行選項`, async () => {
      await openOverlay(null); // dashboard 看板用快捷鍵打開卡片選單前會先移開焦點
      expect(press(key, { repeat: true }).defaultPrevented).toBeTrue();
      f.detectChanges();
      expect(f.componentInstance.closeCount).toBe(0);
      expect(f.componentInstance.open).toBeTrue();
    });

    it(`${name}：執行一項、浮層關掉後，到放開之前的連發都被吃掉，document 收不到`, async () => {
      await openOverlay(null);
      press(key);
      f.detectChanges();
      expect(f.componentInstance.closeCount).toBe(1);
      expect(f.componentInstance.open).toBeFalse();
      const seen: string[] = [];
      const onKey = (e: KeyboardEvent) => seen.push(`${e.type}:${e.repeat ? 'repeat' : 'first'}`);
      document.addEventListener('keydown', onKey);
      try {
        expect(press(key, { repeat: true }).defaultPrevented).toBeTrue();
        expect(seen).toEqual([]);
        expect(release(key).defaultPrevented).toBeTrue();
        expect(press(key).defaultPrevented).toBeFalse();
        expect(seen).toEqual(['keydown:first']);
      } finally {
        document.removeEventListener('keydown', onKey);
      }
    });
  }
});

/** 同一個外層裡兩個選單和一個一般浮層，用同一個狀態切換：打開一個，另一個就關掉 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent, ButtonComponent],
  template: `
    <div class="toolbar">
      <button type="button" data-testid="sw-a" aria-haspopup="menu" [attr.aria-expanded]="which === 'A'" (click)="toggle('A')"><span class="lbl">篩選</span></button>
      <button type="button" data-testid="sw-b" aria-haspopup="menu" [attr.aria-expanded]="which === 'B'" (click)="toggle('B')"><span class="lbl">排序</span></button>
      <button type="button" data-testid="sw-panel" (click)="toggle('panel')">欄位</button>
      @if (which === 'A') {
        <app-action-menu ariaLabel="篩選" (closeMenu)="which = null">
          <app-menu-item label="項目 A1"></app-menu-item>
          <app-menu-item label="項目 A2"></app-menu-item>
        </app-action-menu>
      }
      @if (which === 'B') {
        <app-action-menu ariaLabel="排序" (closeMenu)="which = null">
          <app-menu-item label="由新到舊" [selected]="true"></app-menu-item>
          <app-menu-item label="由舊到新" [selected]="false"></app-menu-item>
        </app-action-menu>
      }
      @if (which === 'panel') {
        <app-action-menu [autoCloseOnAction]="false" (closeMenu)="which = null">
          <app-button variant="elevated" size="S" text="清除"></app-button>
        </app-action-menu>
      }
    </div>
  `,
})
class SwitchingWrapperHostComponent {
  which: 'A' | 'B' | 'panel' | null = null;

  toggle(menu: 'A' | 'B' | 'panel'): void {
    this.which = this.which === menu ? null : menu;
  }
}

describe('ActionMenuComponent — 選單模式：同一個外層裡從一個選單直接點到另一顆按鈕（Safari）', () => {
  let f: ComponentFixture<SwitchingWrapperHostComponent>;
  const q = (sel: string) => document.querySelector(sel) as HTMLElement;
  const trigA = () => q('[data-testid="sw-a"]');
  const trigB = () => q('[data-testid="sw-b"]');
  const blurActive = () => (document.activeElement as HTMLElement | null)?.blur();

  /**
   * Safari 的滑鼠點擊：點按鈕不給它焦點，焦點落到最近一層點得到焦點的祖先，沒有就清回 body。
   * 先打開 A，再按同一個外層裡的另一顆按鈕：它在 A 的外層裡，定位服務不算點外面，A 是被使用端的狀態切換關掉的。
   * 按的是按鈕裡的文字（滑鼠實際點到的是它），不是按鈕本身。
   * focusableToolbar 為 true 時外層點得到焦點（例如 tabindex="-1" 的對話框卡片），焦點落在外層。
   * 回傳 A 剛關掉、下一個浮層還沒把焦點移進去的那一刻，焦點在哪
   */
  async function openAThenPress(nextSelector: string, focusableToolbar = false): Promise<Element | null> {
    f = TestBed.createComponent(SwitchingWrapperHostComponent);
    f.detectChanges();
    const toolbar = q('.toolbar');
    if (focusableToolbar) toolbar.tabIndex = -1;
    const parkFocus = () => (focusableToolbar ? toolbar.focus() : blurActive());
    parkFocus();
    trigA().click();
    f.detectChanges();
    await nextFrame();
    await tick();
    expect(document.activeElement?.getAttribute('role')).toBe('menuitem'); // 在 A 裡
    const next = q(nextSelector);
    const target = (next.querySelector('.lbl') as HTMLElement | null) ?? next;
    target.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    f.detectChanges();
    expect(f.componentInstance.which).toBe('A'); // 不算點外面
    parkFocus();
    target.click();
    f.detectChanges();
    const atSwitch = document.activeElement;
    await nextFrame();
    await tick();
    return atSwitch;
  }

  afterEach(() => {
    f?.destroy();
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  it('A 被切掉的那一刻，焦點不會被拉回 A 的觸發鈕', async () => {
    const atSwitch = await openAThenPress('[data-testid="sw-b"]');
    expect(atSwitch).not.toBe(trigA());
    expect(f.componentInstance.which).toBe('B');
    expect(document.activeElement?.getAttribute('aria-checked')).toBe('true'); // 在 B 裡
  });

  it('Safari 點按鈕時焦點落到點得到焦點的外層：關掉 B 後焦點回到 B 的觸發鈕，不是外層', async () => {
    f = TestBed.createComponent(SwitchingWrapperHostComponent);
    f.detectChanges();
    const toolbar = q('.toolbar');
    toolbar.tabIndex = -1;
    toolbar.focus(); // WebKit 點按鈕時往上找第一個點得到焦點的祖先，焦點落在外層
    trigB().click();
    f.detectChanges();
    await nextFrame();
    await tick();
    expect(document.activeElement?.getAttribute('aria-checked')).toBe('true');
    press('Escape');
    f.detectChanges();
    expect(document.activeElement).toBe(trigB());
  });

  for (const closeWith of ['Escape', 'item-click', 'Tab'] as const) {
    it(`關掉 B（${closeWith}）後，焦點回到 B 的觸發鈕，不是 A 的`, async () => {
      await openAThenPress('[data-testid="sw-b"]');
      if (closeWith === 'Escape') press('Escape');
      else if (closeWith === 'Tab') expect(press('Tab').defaultPrevented).toBeFalse();
      else (document.querySelectorAll<HTMLElement>('app-action-menu app-menu-item button')[1]).click();
      f.detectChanges();
      expect(f.componentInstance.which).toBeNull();
      expect(document.activeElement).toBe(trigB());
    });
  }

  it('接著打開的是一般浮層：按 Esc 不會把焦點丟到 A 的觸發鈕', async () => {
    await openAThenPress('[data-testid="sw-panel"]');
    expect(f.componentInstance.which).toBe('panel');
    press('Escape');
    f.detectChanges();
    expect(f.componentInstance.which).toBeNull();
    expect(document.activeElement).not.toBe(trigA());
  });

  it('再按一次 A 自己的觸發鈕關掉 A：焦點回到 A 的觸發鈕（跟 Chrome 按下就給它焦點的結果一樣）', async () => {
    const atClose = await openAThenPress('[data-testid="sw-a"]');
    expect(f.componentInstance.which).toBeNull();
    expect(atClose).toBe(trigA());
  });

  it('外層點得到焦點時，再按一次 A 自己的觸發鈕關掉 A：焦點回到 A 的觸發鈕，不停在外層', async () => {
    const atClose = await openAThenPress('[data-testid="sw-a"]', true);
    expect(f.componentInstance.which).toBeNull();
    expect(atClose).toBe(trigA());
  });

  it('外層點得到焦點時，點 B 切過去：A 被切掉的那一刻，焦點不會被拉回 A 的觸發鈕', async () => {
    const atSwitch = await openAThenPress('[data-testid="sw-b"]', true);
    expect(atSwitch).not.toBe(trigA());
    expect(f.componentInstance.which).toBe('B');
  });
});

/**
 * 由鍵盤快捷鍵或右鍵打開、用 fixedMode 定位的選單（dashboard 的卡片選單）：打開前焦點先被移開，記不到觸發鈕。
 * 選單放在元件範本最外層，同一層剛好有一顆不相干、沒開著的選單按鈕
 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent],
  template: `
    <div class="page">
      <button type="button" data-testid="toolbar-more" aria-haspopup="menu" aria-expanded="false">工具列的更多</button>
      @if (open) {
        <app-action-menu ariaLabel="卡片操作" [fixedMode]="true" [fixedTop]="200" [fixedLeft]="200" (closeMenu)="open = false">
          <app-menu-item label="開啟"></app-menu-item>
          <app-menu-item label="複製連結"></app-menu-item>
        </app-action-menu>
      }
    </div>
  `,
})
class KeyboardOpenedFixedHostComponent {
  open = false;
}

describe('ActionMenuComponent — 選單模式：沒有觸發鈕的選單（鍵盤快捷鍵、右鍵打開）', () => {
  afterEach(() => {
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  for (const closeWith of ['Escape', 'item-click', 'Tab'] as const) {
    it(`關掉（${closeWith}）後，焦點不會跳到外層裡唯一一顆不相干的選單按鈕`, async () => {
      const f = TestBed.createComponent(KeyboardOpenedFixedHostComponent);
      f.detectChanges();
      (document.activeElement as HTMLElement | null)?.blur(); // 快捷鍵打開前先 blur
      f.componentInstance.open = true;
      f.detectChanges();
      await nextFrame();
      await tick();
      expect(document.activeElement?.getAttribute('role')).toBe('menuitem');
      if (closeWith === 'Escape') press('Escape');
      else if (closeWith === 'Tab') press('Tab');
      else (document.querySelectorAll<HTMLElement>('app-action-menu app-menu-item button')[0]).click();
      f.detectChanges();
      expect(f.componentInstance.open).toBeFalse();
      expect(document.activeElement).not.toBe(document.querySelector('[data-testid="toolbar-more"]'));
      f.destroy();
    });
  }
});

/** 選項自己的 itemClick 會改到自己：變停用、被 @for 重建（每次都是新物件）、換圖示 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent],
  template: `
    <div class="wrap">
      <button type="button" data-testid="trigger" aria-haspopup="menu" [attr.aria-expanded]="open">更多</button>
      @if (open) {
        <app-action-menu ariaLabel="更多操作" [autoCloseOnAction]="autoClose" (closeMenu)="open = false; closeCount = closeCount + 1">
          <app-menu-item data-testid="pin" label="釘選" [disabled]="pinned" (itemClick)="pinned = true"></app-menu-item>
          @for (o of options; track o) {
            <app-menu-item [label]="o.label" (itemClick)="rebuild()"></app-menu-item>
          }
          <app-menu-item data-testid="dir" label="排序方向" [icon]="asc ? 'UpArrow' : 'DownArrow'" (itemClick)="asc = !asc"></app-menu-item>
        </app-action-menu>
      }
    </div>
  `,
})
class SelfChangingItemsHostComponent {
  open = false;
  autoClose = true;
  closeCount = 0;
  pinned = false;
  asc = true;
  options = [{ label: '選項甲' }, { label: '選項乙' }];

  rebuild(): void {
    this.options = this.options.map((o) => ({ ...o }));
  }
}

describe('ActionMenuComponent — 選單模式：用滑鼠點的選項，自己的 itemClick 改到了自己', () => {
  let f: ComponentFixture<SelfChangingItemsHostComponent>;
  const menu = () => document.querySelector('app-action-menu') as HTMLElement | null;

  /** 跟正式環境一樣自動更新畫面：選項按鈕的點擊監聽跑完、外框的點擊監聽還沒跑之前，畫面就先更新了 */
  async function openMenu(autoClose = true): Promise<void> {
    f = TestBed.createComponent(SelfChangingItemsHostComponent);
    f.componentInstance.autoClose = autoClose;
    f.autoDetectChanges(true);
    (document.querySelector('[data-testid="trigger"]') as HTMLElement).focus();
    f.componentInstance.open = true;
    f.detectChanges();
    await nextFrame();
    await tick();
    expect(document.activeElement?.getAttribute('role')).toBe('menuitem');
  }

  afterEach(() => {
    f?.destroy();
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  /** 滑鼠點一下：先按下（選單在這時記下按的是哪裡），再點擊 */
  function mouseClick(el: Element): void {
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  }
  const trigger = () => document.querySelector('[data-testid="trigger"]') as HTMLElement;

  it('點了之後這一項變成停用：選單照樣關閉，焦點回到觸發鈕', async () => {
    await openMenu();
    mouseClick(document.querySelector('[data-testid="pin"] button') as HTMLElement);
    await tick();
    expect(f.componentInstance.pinned).toBeTrue();
    expect(f.componentInstance.closeCount).toBe(1);
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it('點了之後選項清單被重建（這一項換成新的元素）：選單照樣關閉，焦點回到觸發鈕', async () => {
    await openMenu();
    const target = document.querySelectorAll<HTMLElement>('app-action-menu app-menu-item button')[1];
    mouseClick(target);
    await tick();
    expect(target.isConnected).toBeFalse();
    expect(f.componentInstance.closeCount).toBe(1);
    expect(menu()).toBeNull();
    // 按到的那一項關閉時已經不在畫面上，也還是選單裡面，不能當成按了選單外面的控制項
    expect(document.activeElement).toBe(trigger());
  });

  it('點到圖示、點了之後這一項換了圖示（按到的線條被換掉）：選單照樣關閉，焦點回到觸發鈕', async () => {
    await openMenu();
    const path = document.querySelector('[data-testid="dir"] app-icon svg path') as Element;
    mouseClick(path);
    await tick();
    expect(path.isConnected).toBeFalse();
    expect(f.componentInstance.asc).toBeFalse();
    expect(f.componentInstance.closeCount).toBe(1);
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(trigger());
  });

  it('autoCloseOnAction=false（手機排序）：點圖示換了圖示，選單不關，焦點也不會被拉到選單外框', async () => {
    await openMenu(false);
    const path = document.querySelector('[data-testid="dir"] app-icon svg path') as Element;
    mouseClick(path);
    await tick();
    expect(f.componentInstance.asc).toBeFalse();
    expect(f.componentInstance.closeCount).toBe(0);
    expect(menu()).not.toBeNull();
    expect(document.activeElement).not.toBe(menu());
  });
});

describe('ActionMenuComponent — 選單模式：按住 Enter 或空白鍵不放', () => {
  let fixture: ComponentFixture<MenuModeHostComponent>;
  const trigger = () => document.querySelector('[data-testid="trigger"]') as HTMLElement;

  async function openMenu(): Promise<void> {
    fixture = TestBed.createComponent(MenuModeHostComponent);
    fixture.detectChanges();
    trigger().focus();
    fixture.componentInstance.open = true;
    fixture.detectChanges();
    await nextFrame();
    await tick();
    expect(document.activeElement?.getAttribute('aria-checked')).toBe('true'); // 停在「由舊到新」
  }

  function release(key: string): KeyboardEvent {
    const up = new KeyboardEvent('keyup', { key, bubbles: true, cancelable: true });
    ((document.activeElement as HTMLElement | null) ?? document.body).dispatchEvent(up);
    return up;
  }

  // 別的測試按了 Enter／空白鍵沒放開時，吃連發的監聽會留到這裡；先放開，每一條都從沒有監聽的狀態開始
  beforeEach(() => {
    release('Enter');
    release(' ');
  });

  afterEach(() => {
    release('Enter');
    release(' ');
    fixture?.destroy();
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  for (const [key, name] of [['Enter', 'Enter'], [' ', '空白鍵']] as const) {
    it(`${name}：連發的按鍵（按住觸發鈕打開選單後落進選單）不執行選項`, async () => {
      await openMenu();
      expect(press(key, { repeat: true }).defaultPrevented).toBeTrue();
      fixture.detectChanges();
      expect(fixture.componentInstance.picks).toEqual([]);
      expect(fixture.componentInstance.open).toBeTrue();
    });

    it(`${name}：執行一項、選單關掉後，到放開之前的連發都被吃掉，觸發鈕和 document 都收不到`, async () => {
      await openMenu();
      press(key);
      fixture.detectChanges();
      expect(fixture.componentInstance.picks).toEqual(['由舊到新']);
      expect(fixture.componentInstance.open).toBeFalse();
      expect(document.activeElement).toBe(trigger());
      const seen: string[] = [];
      const onKey = (e: KeyboardEvent) => seen.push(`${e.type}:${e.repeat ? 'repeat' : 'first'}`);
      trigger().addEventListener('keydown', onKey);
      document.addEventListener('keydown', onKey);
      try {
        expect(press(key, { repeat: true }).defaultPrevented).toBeTrue();
        expect(seen).toEqual([]);
        // 空白鍵在按鈕上是放開時才按下去：放開這一下也不能按到觸發鈕
        expect(release(key).defaultPrevented).toBeTrue();
        // 放開後重新按：照常
        expect(press(key).defaultPrevented).toBeFalse();
        expect(seen).toEqual(['keydown:first', 'keydown:first']);
      } finally {
        trigger().removeEventListener('keydown', onKey);
        document.removeEventListener('keydown', onKey);
      }
    });
  }

  it('焦點離開視窗、收不到放開：之後的連發不再被吃掉', async () => {
    await openMenu();
    press('Enter');
    fixture.detectChanges();
    window.dispatchEvent(new Event('blur'));
    expect(press('Enter', { repeat: true }).defaultPrevented).toBeFalse();
  });

  it('放開之後，在 window 掛的攔截都拿掉，同一個鍵的連發不再被吃掉', async () => {
    await openMenu();
    const live: { type: string; fn: unknown }[] = [];
    const add = window.addEventListener.bind(window);
    const remove = window.removeEventListener.bind(window);
    const tracked = (type: string) => ['keydown', 'keyup', 'blur'].includes(type);
    spyOn(window, 'addEventListener').and.callFake((type: string, fn: EventListenerOrEventListenerObject, opt?: boolean | AddEventListenerOptions) => {
      if (tracked(type)) live.push({ type, fn });
      add(type, fn, opt);
    });
    spyOn(window, 'removeEventListener').and.callFake((type: string, fn: EventListenerOrEventListenerObject, opt?: boolean | EventListenerOptions) => {
      const i = live.findIndex((e) => e.type === type && e.fn === fn);
      if (i >= 0) live.splice(i, 1);
      remove(type, fn, opt);
    });
    press('Enter');
    fixture.detectChanges();
    expect(live.map((e) => e.type).sort()).withContext('前提：還按著時有掛攔截').toEqual(['blur', 'keydown', 'keyup']);
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
    expect(live.map((e) => e.type)).withContext('放開之後').toEqual([]);
    expect(press('Enter', { repeat: true }).defaultPrevented).toBeFalse();
  });

  it('收不到放開、又真的按了一次同一個鍵：這一下照常傳下去，之後的連發也不再被吃掉', async () => {
    await openMenu();
    press('Enter');
    fixture.detectChanges();
    expect(document.activeElement).toBe(trigger());
    expect(press('Enter').defaultPrevented).toBeFalse();
    expect(press('Enter', { repeat: true }).defaultPrevented).toBeFalse();
  });
});

describe('ActionMenuComponent — 選單模式：先按過外層裡別的控制項，之後用鍵盤選一項', () => {
  let fixture: ComponentFixture<MenuModeHostComponent>;
  const q = (sel: string) => document.querySelector(sel) as HTMLElement;

  afterEach(() => {
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
    fixture?.destroy();
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  it('按下時不拿走焦點的控制項按過之後，用 Enter 選一項：焦點回到觸發鈕', async () => {
    fixture = TestBed.createComponent(MenuModeHostComponent);
    fixture.detectChanges();
    q('[data-testid="trigger"]').focus();
    fixture.componentInstance.open = true;
    fixture.detectChanges();
    await nextFrame();
    await tick();
    const item = document.activeElement;
    expect(item?.getAttribute('aria-checked')).toBe('true');
    // 例如編輯器工具列寫了 mousedown 取消預設的按鈕：按下去不拿走焦點；它在選單的外層裡，不算點外面，選單照樣開著
    q('[data-testid="before"]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.open).toBeTrue();
    expect(document.activeElement).toBe(item);
    press('Enter');
    fixture.detectChanges();
    expect(fixture.componentInstance.picks).toEqual(['由舊到新']);
    expect(fixture.componentInstance.open).toBeFalse();
    expect(document.activeElement).toBe(q('[data-testid="trigger"]'));
  });
});

/** 同一個外層裡兩顆 app-button 觸發鈕共用一個狀態，B 沒綁 aria-expanded（例如改寫到一半） */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent, ButtonComponent],
  template: `
    <div class="toolbar">
      <app-button data-testid="hb-a" variant="outlined" color="neutral" size="XS" text="篩選"
        ariaHaspopup="menu" [ariaExpanded]="which === 'A'" (btnClick)="toggle('A')"></app-button>
      <app-button data-testid="hb-b" variant="outlined" color="neutral" size="XS" text="排序"
        ariaHaspopup="menu" (btnClick)="toggle('B')"></app-button>
      @if (which === 'A') {
        <app-action-menu ariaLabel="篩選" (closeMenu)="which = null">
          <app-menu-item label="項目 A1"></app-menu-item>
        </app-action-menu>
      }
      @if (which === 'B') {
        <app-action-menu ariaLabel="排序" (closeMenu)="which = null">
          <app-menu-item label="由新到舊"></app-menu-item>
          <app-menu-item label="由舊到新"></app-menu-item>
        </app-action-menu>
      }
    </div>
  `,
})
class HalfBoundSwitchHostComponent {
  which: 'A' | 'B' | null = null;

  toggle(menu: 'A' | 'B'): void {
    this.which = this.which === menu ? null : menu;
  }
}

describe('ActionMenuComponent — 選單模式：從開著的選單直接切到沒綁 aria-expanded 的觸發鈕', () => {
  let f: ComponentFixture<HalfBoundSwitchHostComponent>;
  const inner = (id: string) => document.querySelector(`[data-testid="${id}"] button`) as HTMLElement;

  afterEach(() => {
    f?.destroy();
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  it('A 開著時點 B：關掉 B 後焦點回到 B（打開前有焦點的元素），不是剛關掉的 A', async () => {
    f = TestBed.createComponent(HalfBoundSwitchHostComponent);
    f.detectChanges();
    inner('hb-a').focus();
    inner('hb-a').click();
    f.detectChanges();
    await nextFrame();
    await tick();
    expect(f.componentInstance.which).toBe('A');
    // Chrome 按下 B 時就把焦點給它
    inner('hb-b').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    f.detectChanges();
    inner('hb-b').focus();
    inner('hb-b').click();
    f.detectChanges();
    await nextFrame();
    await tick();
    expect(f.componentInstance.which).toBe('B');
    expect(inner('hb-a').getAttribute('aria-expanded')).toBe('false');
    press('Escape');
    f.detectChanges();
    expect(f.componentInstance.which).toBeNull();
    expect(document.activeElement).toBe(inner('hb-b'));
  });

  it('Safari：A 開著時點 B（焦點清回 body）：關掉 B 後焦點不會跑到 A 的觸發鈕', async () => {
    f = TestBed.createComponent(HalfBoundSwitchHostComponent);
    f.detectChanges();
    (document.activeElement as HTMLElement | null)?.blur();
    inner('hb-a').click();
    f.detectChanges();
    await nextFrame();
    await tick();
    inner('hb-b').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    f.detectChanges();
    (document.activeElement as HTMLElement | null)?.blur(); // Safari 按按鈕不給它焦點
    inner('hb-b').click();
    f.detectChanges();
    await nextFrame();
    await tick();
    expect(f.componentInstance.which).toBe('B');
    press('Escape');
    f.detectChanges();
    expect(f.componentInstance.which).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });
});

/** 每列一顆觸發鈕、共用一份選單；資料重新載入時清單依物件重建，觸發鈕換成新的元素 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent],
  template: `
    <div class="rows">
      @for (r of rows; track r) {
        <button type="button" [attr.data-testid]="'row-' + r.id" aria-haspopup="menu"
          [attr.aria-expanded]="openId === r.id" (click)="openId = openId === r.id ? null : r.id">{{ r.name }}</button>
      }
      @if (openId !== null) {
        <app-action-menu ariaLabel="列操作" [fixedMode]="fixed" [fixedTop]="fixed ? 100 : null" [fixedLeft]="fixed ? 100 : null"
          (closeMenu)="openId = null">
          <app-menu-item label="開啟"></app-menu-item>
          <app-menu-item label="刪除"></app-menu-item>
        </app-action-menu>
      }
    </div>
  `,
})
class RebuiltRowTriggerHostComponent {
  rows = [{ id: 1, name: 'A' }, { id: 2, name: 'B' }, { id: 3, name: 'C' }];
  openId: number | null = null;
  fixed = false;
  reload(): void {
    this.rows = this.rows.map(r => ({ ...r }));
  }
}

/** 版面變窄時觸發鈕從 app-button 換成原生按鈕，選單是同一份 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent, ButtonComponent],
  template: `
    <div class="wrap">
      @if (compact) {
        <button type="button" data-testid="narrow" aria-haspopup="menu" [attr.aria-expanded]="open" (click)="open = !open">更多</button>
      } @else {
        <app-button data-testid="wide" variant="outlined" color="neutral" size="XS" text="更多"
          ariaHaspopup="menu" [ariaExpanded]="open" (btnClick)="open = !open"></app-button>
      }
      @if (open) {
        <app-action-menu ariaLabel="更多" (closeMenu)="open = false">
          <app-menu-item label="一"></app-menu-item>
          <app-menu-item label="二"></app-menu-item>
        </app-action-menu>
      }
    </div>
  `,
})
class SwappedTriggerHostComponent {
  open = false;
  compact = false;
}

describe('ActionMenuComponent — 選單模式：選單開著時觸發鈕被重建', () => {
  afterEach(() => {
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  for (const fixed of [false, true]) {
    for (const browser of ['Chrome', 'Safari'] as const) {
      for (const closeWith of ['Escape', 'Tab', 'item-click'] as const) {
        it(`清單重新載入（fixedMode ${fixed}、${browser}、${closeWith} 關掉）：焦點回到重建後的那顆觸發鈕`, async () => {
          const f = TestBed.createComponent(RebuiltRowTriggerHostComponent);
          f.componentInstance.fixed = fixed;
          f.detectChanges();
          const row2 = () => document.querySelector('[data-testid="row-2"]') as HTMLElement;
          // Chrome 點按鈕會給它焦點；Safari 不給，焦點留在 body
          if (browser === 'Chrome') row2().focus();
          else (document.activeElement as HTMLElement | null)?.blur();
          row2().click();
          f.detectChanges();
          await nextFrame();
          await tick();
          expect(document.activeElement?.getAttribute('role')).toBe('menuitem');
          const before = row2();
          f.componentInstance.reload();
          f.detectChanges();
          expect(row2()).not.toBe(before);
          if (closeWith === 'Escape') press('Escape');
          else if (closeWith === 'Tab') press('Tab');
          else document.querySelectorAll<HTMLElement>('app-action-menu app-menu-item button')[0].click();
          f.detectChanges();
          expect(f.componentInstance.openId).toBeNull();
          expect(document.activeElement).toBe(row2());
          f.destroy();
        });
      }
    }
  }

  for (const browser of ['Chrome', 'Safari'] as const) {
    it(`版面變窄、觸發鈕從 app-button 換成原生按鈕（${browser}）：Esc 關掉後焦點回到換上來的那顆`, async () => {
      const f = TestBed.createComponent(SwappedTriggerHostComponent);
      f.detectChanges();
      const wide = () => document.querySelector('[data-testid="wide"] button') as HTMLElement;
      if (browser === 'Chrome') wide().focus();
      else (document.activeElement as HTMLElement | null)?.blur();
      wide().click();
      f.detectChanges();
      await nextFrame();
      await tick();
      expect(document.activeElement?.getAttribute('role')).toBe('menuitem');
      f.componentInstance.compact = true;
      f.detectChanges();
      const narrow = document.querySelector('[data-testid="narrow"]') as HTMLElement;
      expect(narrow.getAttribute('aria-expanded')).toBe('true');
      press('Escape');
      f.detectChanges();
      expect(f.componentInstance.open).toBeFalse();
      expect(document.activeElement).toBe(narrow);
      f.destroy();
    });
  }
});

/**
 * 上一層的浮層一直開著（打開它的按鈕標著 aria-expanded="true"），浮層裡每列的「更多」打開第二層選單。
 * 「更多」預設是 role="button"、tabindex="0" 的 span，沒有 aria-haspopup：點它、按它都會取得焦點。
 * nativeOpener 為 true 時改成照規格標了 aria-haspopup、aria-expanded 的原生按鈕
 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent],
  template: `
    <div class="backdrop">
      <button type="button" data-testid="picker" aria-haspopup="menu" [attr.aria-expanded]="panelOpen" (click)="panelOpen = !panelOpen">篩選</button>
      @if (panelOpen) {
        <div class="panel">
          @for (r of rows; track r) {
            <div class="row">
              {{ r.name }}
              @if (nativeOpener) {
                <button type="button" aria-haspopup="menu" [attr.aria-expanded]="menuFor === r.id"
                  [attr.data-testid]="'more-' + r.id" (click)="menuFor = r.id">更多</button>
              } @else {
                <span role="button" tabindex="0" [attr.data-testid]="'more-' + r.id" (click)="menuFor = r.id">更多</span>
              }
            </div>
          }
        </div>
      }
      @if (menuFor !== null) {
        <app-action-menu ariaLabel="列操作" [fixedMode]="true" [fixedTop]="100" [fixedLeft]="100" (closeMenu)="menuFor = null">
          <app-menu-item label="項目一"></app-menu-item>
          <app-menu-item label="項目二"></app-menu-item>
        </app-action-menu>
      }
    </div>
  `,
})
class OpenPanelRowMenuHostComponent {
  nativeOpener = false;
  panelOpen = true;
  rows = [{ id: 1, name: 'A' }, { id: 2, name: 'B' }];
  menuFor: number | null = null;
  reload(): void {
    this.rows = this.rows.map(r => ({ ...r }));
  }
}

describe('ActionMenuComponent — 選單模式：上一層的選單按鈕一直標著 aria-expanded="true"', () => {
  let f: ComponentFixture<OpenPanelRowMenuHostComponent>;
  const picker = () => document.querySelector('[data-testid="picker"]') as HTMLElement;
  const more2 = () => document.querySelector('[data-testid="more-2"]') as HTMLElement;

  async function openFromMore2(): Promise<void> {
    f = TestBed.createComponent(OpenPanelRowMenuHostComponent);
    f.detectChanges();
    expect(picker().getAttribute('aria-expanded')).toBe('true');
    more2().focus(); // Chrome、Safari 點 tabindex="0" 的元素都會給它焦點，用鍵盤按也是
    more2().click();
    f.detectChanges();
    await nextFrame();
    await tick();
    expect(document.activeElement?.getAttribute('role')).toBe('menuitem');
  }

  afterEach(() => {
    f?.destroy();
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  for (const closeWith of ['Escape', 'Tab', 'item-click'] as const) {
    it(`從面板裡的「更多」打開、${closeWith} 關掉：焦點回到「更多」，不會跳到上一層標著的按鈕`, async () => {
      await openFromMore2();
      if (closeWith === 'Escape') press('Escape');
      else if (closeWith === 'Tab') press('Tab');
      else document.querySelectorAll<HTMLElement>('app-action-menu app-menu-item button')[0].click();
      f.detectChanges();
      expect(f.componentInstance.menuFor).toBeNull();
      expect(document.activeElement).toBe(more2());
    });
  }

  it('選單開著時面板重新載入、「更多」換成新的元素：認不出是哪顆，焦點不還，也不會跳到上一層標著的按鈕', async () => {
    await openFromMore2();
    f.componentInstance.reload();
    f.detectChanges();
    press('Escape');
    f.detectChanges();
    expect(f.componentInstance.menuFor).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });

  it('Safari 點浮層裡照規格標了 aria-expanded 的原生按鈕（焦點清回 body）：兩顆都標著、認不出是哪顆，焦點不還，不會跳到上一層標著的按鈕', async () => {
    f = TestBed.createComponent(OpenPanelRowMenuHostComponent);
    f.componentInstance.nativeOpener = true;
    f.detectChanges();
    (document.activeElement as HTMLElement | null)?.blur(); // Safari 點按鈕不給它焦點
    more2().click();
    f.detectChanges();
    await nextFrame();
    await tick();
    expect(more2().getAttribute('aria-expanded')).toBe('true');
    expect(picker().getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement?.getAttribute('role')).toBe('menuitem');
    press('Escape');
    f.detectChanges();
    expect(f.componentInstance.menuFor).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });
});

/**
 * 觸發鈕放在可聚焦的格子裡（role="gridcell"、tabindex="-1"，格子本身也算控制項）。
 * menuAtRow 為 true 時選單放在列這層，格子就成了選單上一層元素裡面的一層外框
 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent],
  template: `
    <div role="grid">
      <div role="row">
        <div role="gridcell" tabindex="-1" data-testid="cell">
          <button type="button" data-testid="cell-trigger" aria-haspopup="menu" [attr.aria-expanded]="open" (click)="open = !open">更多</button>
          @if (open && !menuAtRow) {
            <app-action-menu ariaLabel="列操作" (closeMenu)="open = false">
              <app-menu-item label="項目一"></app-menu-item>
            </app-action-menu>
          }
        </div>
        @if (open && menuAtRow) {
          <app-action-menu ariaLabel="列操作" (closeMenu)="open = false">
            <app-menu-item label="項目一"></app-menu-item>
          </app-action-menu>
        }
      </div>
    </div>
  `,
})
class TriggerInFocusableCellHostComponent {
  menuAtRow = false;
  open = false;
}

describe('ActionMenuComponent — 選單模式：觸發鈕放在可聚焦的格子裡（Safari）', () => {
  for (const menuAtRow of [false, true]) {
    it(`Safari 點按鈕時焦點停在外面的格子（選單放在${menuAtRow ? '列' : '格子'}這層）：Esc 關掉後焦點回到格子裡的觸發鈕，不是格子`, async () => {
      const f = TestBed.createComponent(TriggerInFocusableCellHostComponent);
      f.componentInstance.menuAtRow = menuAtRow;
      f.detectChanges();
      const cell = document.querySelector('[data-testid="cell"]') as HTMLElement;
      const trigger = document.querySelector('[data-testid="cell-trigger"]') as HTMLElement;
      cell.focus(); // Safari 點按鈕不給它焦點，焦點落到最近一層點得到焦點的祖先
      trigger.click();
      f.detectChanges();
      await nextFrame();
      await tick();
      expect(document.activeElement?.getAttribute('role')).toBe('menuitem');
      press('Escape');
      f.detectChanges();
      expect(f.componentInstance.open).toBeFalse();
      expect(document.activeElement).toBe(trigger);
      f.destroy();
      document.querySelectorAll('app-action-menu').forEach(el => el.remove());
    });
  }
});

/**
 * 會在旁邊打開面板的選項（app-menu-item 設了 opensPanel）。面板由使用端自己做，這裡只用 panelOpen 模擬它的開關。
 * 另外放一個用 ng-template 宣告在選單裡、再用 ngTemplateOutlet 畫出來的選項（使用端在兩個位置共用同一項的寫法）
 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent, NgTemplateOutlet],
  template: `
    <div class="wrap">
      <button type="button" data-testid="trigger" aria-haspopup="menu" [attr.aria-expanded]="open">更多</button>
      @if (open) {
        <app-action-menu ariaLabel="更多" (closeMenu)="onClose()">
          <app-menu-item data-testid="plain" label="項目 A" (itemClick)="picks.push('plain')"></app-menu-item>
          <app-menu-item data-testid="panel" label="更多設定" opensPanel="dialog" [panelOpen]="panelOpen"
            [disabled]="panelDisabled" (itemClick)="togglePanel()"></app-menu-item>
          <ng-template #shared>
            <app-menu-item data-testid="from-template" label="項目 C" (itemClick)="picks.push('template')"></app-menu-item>
          </ng-template>
          <ng-container [ngTemplateOutlet]="shared"></ng-container>
        </app-action-menu>
      }
    </div>
  `,
})
class OpensPanelHostComponent {
  open = false;
  panelOpen = false;
  panelDisabled = false;
  picks: string[] = [];
  closeCount = 0;

  togglePanel(): void {
    this.picks.push('panel');
    this.panelOpen = !this.panelOpen;
  }

  onClose(): void {
    this.closeCount++;
    this.open = false;
  }
}

describe('ActionMenuComponent — 選單模式：會在旁邊打開面板的選項（opensPanel）', () => {
  let fixture: ComponentFixture<OpensPanelHostComponent>;
  const btn = (id: string) => document.querySelector(`app-menu-item[data-testid="${id}"] button`) as HTMLElement;

  async function openMenu(patch: Partial<OpensPanelHostComponent> = {}): Promise<void> {
    fixture = TestBed.createComponent(OpensPanelHostComponent);
    Object.assign(fixture.componentInstance, patch);
    fixture.detectChanges();
    (document.querySelector('[data-testid="trigger"]') as HTMLElement).focus();
    fixture.componentInstance.open = true;
    fixture.detectChanges();
    await nextFrame();
    await tick();
  }

  afterEach(() => {
    fixture?.destroy();
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  it('點它：itemClick 發一次、選單不關、焦點停在它上面；再點一次關掉面板、選單還是不關', async () => {
    await openMenu();
    btn('panel').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.picks).toEqual(['panel']);
    expect(fixture.componentInstance.closeCount).toBe(0);
    expect(document.activeElement).toBe(btn('panel'));
    expect(btn('panel').getAttribute('aria-expanded')).toBe('true');
    btn('panel').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.picks).toEqual(['panel', 'panel']);
    expect(fixture.componentInstance.closeCount).toBe(0);
    expect(btn('panel').getAttribute('aria-expanded')).toBe('false');
  });

  it('對照：點一般選項照樣關選單', async () => {
    await openMenu();
    btn('plain').click();
    expect(fixture.componentInstance.picks).toEqual(['plain']);
    expect(fixture.componentInstance.closeCount).toBe(1);
  });

  it('焦點在它上面按右方向鍵：跟 Enter 一樣發一次 itemClick、攔下預設動作、選單不關', async () => {
    await openMenu();
    btn('panel').focus();
    const right = press('ArrowRight');
    expect(right.defaultPrevented).toBeTrue();
    expect(fixture.componentInstance.picks).toEqual(['panel']);
    expect(fixture.componentInstance.closeCount).toBe(0);
  });

  it('按住右方向鍵不放：連發不會再發 itemClick（不會一開一關）', async () => {
    await openMenu();
    btn('panel').focus();
    press('ArrowRight');
    press('ArrowRight', { repeat: true });
    press('ArrowRight', { repeat: true });
    expect(fixture.componentInstance.picks).toEqual(['panel']);
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight' }));
  });

  it('面板已經開著（aria-expanded="true"）時按右方向鍵沒有反應，不會把面板關掉', async () => {
    await openMenu({ panelOpen: true });
    btn('panel').focus();
    press('ArrowRight');
    expect(fixture.componentInstance.picks).toEqual([]);
    expect(fixture.componentInstance.closeCount).toBe(0);
  });

  it('一般選項按右方向鍵、左方向鍵都沒有反應', async () => {
    await openMenu();
    btn('plain').focus();
    const right = press('ArrowRight');
    const left = press('ArrowLeft');
    expect(fixture.componentInstance.picks).toEqual([]);
    expect(fixture.componentInstance.closeCount).toBe(0);
    expect(right.defaultPrevented).toBeFalse();
    expect(left.defaultPrevented).toBeFalse();
    expect(document.activeElement).toBe(btn('plain'));
  });

  it('停用時：點它、按 Enter、按右方向鍵都不發 itemClick，選單也不關', async () => {
    await openMenu({ panelDisabled: true });
    btn('panel').focus();
    btn('panel').click();
    press('Enter');
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
    const right = press('ArrowRight');
    // 選單自己就不處理停用項目的右方向鍵（不攔預設動作、不去點它），不是靠選項擋下 itemClick
    expect(right.defaultPrevented).toBeFalse();
    expect(fixture.componentInstance.picks).toEqual([]);
    expect(fixture.componentInstance.closeCount).toBe(0);
  });

  it('用 ng-template 宣告在選單裡、ngTemplateOutlet 畫出來的選項照樣是 menuitem，方向鍵走得到、點了關選單', async () => {
    await openMenu();
    const item = btn('from-template');
    expect(item.getAttribute('role')).toBe('menuitem');
    btn('panel').focus();
    press('ArrowDown');
    expect(document.activeElement).toBe(item);
    item.click();
    expect(fixture.componentInstance.picks).toEqual(['template']);
    expect(fixture.componentInstance.closeCount).toBe(1);
  });
});

/**
 * 選項＋旁邊的面板，兩個都是真的 app-action-menu：選單裡放設了 opensPanel 的 app-menu-item，
 * 面板是另一個 fixedMode 的 app-action-menu，ancestorAnchorEl 指回那一項的元素（使用端的標準寫法）。
 * 面板內容可以先是載入中（沒有可以按的東西）、之後才出現；內容可以是按鈕、輸入框、DS 的欄位，或只有隱藏的檔案輸入框。
 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent, ButtonComponent, SelectComponent, NumberInputComponent, UploadDropzoneComponent, DatePickerComponent],
  template: `
    <div class="wrap">
      <button type="button" data-testid="trigger" aria-haspopup="menu" [attr.aria-expanded]="open">更多</button>
      @if (open) {
        <app-action-menu ariaLabel="更多" (closeMenu)="closeAll()">
          <app-menu-item #panelItem data-testid="panel" label="匯出" opensPanel="dialog" [panelOpen]="panelOpen"
            (itemClick)="togglePanel()"></app-menu-item>
          <app-menu-item data-testid="plain" label="項目 A" (itemClick)="picks.push('plain')"></app-menu-item>
        </app-action-menu>
      }
      @if (open && panelOpen) {
        <app-action-menu data-testid="side-panel" role="dialog" aria-label="匯出" [autoCloseOnAction]="panelAutoClose"
          [autoFocusFirst]="panelAutoFocus" [fixedMode]="true" [fixedTop]="40" [fixedLeft]="240"
          [ancestorAnchorEl]="panelItemRef?.nativeElement ?? null" (closeMenu)="panelOpen = false">
          @if (!panelReady) {
            <div class="skeleton">loading…</div>
          } @else {
            @switch (panelContent) {
              @case ('input') { <input data-testid="panel-input" aria-label="檔名"> }
              @case ('select') { <app-select data-testid="panel-select" [options]="selectOptions"></app-select> }
              @case ('number') { <app-number-input data-testid="panel-number"></app-number-input> }
              @case ('dropzone') { <app-upload-dropzone data-testid="panel-dropzone"></app-upload-dropzone> }
              @case ('hiddenFile') { <input data-testid="panel-file" type="file" hidden> }
              @case ('datePicker') { <app-date-picker data-testid="panel-date"></app-date-picker> }
              @case ('selectThenButton') {
                <app-select data-testid="panel-select" [options]="selectOptions"></app-select>
                <button type="button" data-testid="panel-btn">套用</button>
              }
              @case ('numberThenButton') {
                <app-number-input data-testid="panel-number"></app-number-input>
                <button type="button" data-testid="panel-btn">套用</button>
              }
              @case ('ariaDisabledThenInput') {
                <button type="button" data-testid="panel-off-btn" aria-disabled="true">停用的按鈕</button>
                <input data-testid="panel-input" aria-label="檔名">
              }
              @case ('clickableDisabledOnly') {
                <app-button data-testid="panel-ds-btn" text="下載" [disabled]="panelButtonOff" [clickableWhenDisabled]="true"></app-button>
              }
              @case ('editableThenButton') {
                <div data-testid="panel-editable" contenteditable="true" role="textbox" aria-label="備註">備註</div>
                <button type="button" data-testid="panel-btn" (click)="picks.push('panel-btn')">套用</button>
              }
              @case ('notShownButtons') {
                <button type="button" data-testid="panel-first">第一顆</button>
                <button type="button" data-testid="panel-invisible" style="visibility: hidden">看不到的按鈕</button>
                <div inert><button type="button" data-testid="panel-inert">被擋住的按鈕</button></div>
                <button type="button" data-testid="panel-last">最後一顆</button>
              }
              @case ('textThenInput') {
                <span data-testid="panel-text" tabindex="0">說明文字</span>
                <input data-testid="panel-input" aria-label="檔名">
              }
              @case ('hiddenButton') { <button type="button" data-testid="panel-btn" [hidden]="!panelButtonShown">下載</button> }
              @default { <button type="button" data-testid="panel-btn" (click)="picks.push('panel-btn')">下載</button> }
            }
          }
        </app-action-menu>
      }
    </div>
  `,
})
class SidePanelHostComponent {
  @ViewChild('panelItem', { read: ElementRef }) panelItemRef?: ElementRef<HTMLElement>;
  open = false;
  panelOpen = false;
  panelReady = true;
  panelContent: 'button' | 'input' | 'select' | 'number' | 'dropzone' | 'hiddenFile' | 'hiddenButton' | 'datePicker'
    | 'selectThenButton' | 'numberThenButton' | 'ariaDisabledThenInput' | 'textThenInput'
    | 'clickableDisabledOnly' | 'editableThenButton' | 'notShownButtons' = 'button';
  panelButtonShown = false;
  panelButtonOff = true;
  panelAutoClose = false;
  selectOptions = [{ value: 'a', label: '選項 A' }, { value: 'b', label: '選項 B' }];
  panelAutoFocus = true;
  picks: string[] = [];
  closeCount = 0;

  togglePanel(): void {
    this.picks.push('panel');
    this.panelOpen = !this.panelOpen;
  }

  closeAll(): void {
    this.closeCount++;
    this.open = false;
    this.panelOpen = false;
  }
}

describe('ActionMenuComponent — 選項＋旁邊的面板（兩個真的 app-action-menu）', () => {
  let fixture: ComponentFixture<SidePanelHostComponent>;
  const item = () => document.querySelector('app-menu-item[data-testid="panel"] button') as HTMLElement;
  const panel = () => document.querySelector('app-action-menu[data-testid="side-panel"]') as HTMLElement | null;
  const outerMenu = () => document.querySelector('app-action-menu[role="menu"]') as HTMLElement | null;
  const host = () => fixture.componentInstance;

  /** 真的使用者按一下：先按下（定位服務在這時判斷點外面），再點擊 */
  function pressAndClick(el: HTMLElement): void {
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    el.click();
    fixture.detectChanges();
  }

  async function openMenu(patch: Partial<SidePanelHostComponent> = {}): Promise<void> {
    fixture = TestBed.createComponent(SidePanelHostComponent);
    Object.assign(fixture.componentInstance, patch);
    fixture.detectChanges();
    (document.querySelector('[data-testid="trigger"]') as HTMLElement).focus();
    host().open = true;
    fixture.detectChanges();
    await nextFrame();
    await tick();
  }

  /** 點那一項打開面板，等面板搬到 body、種完初始焦點 */
  async function openPanel(): Promise<void> {
    pressAndClick(item());
    await nextFrame();
    await nextFrame();
    await tick();
  }

  afterEach(() => {
    fixture?.destroy();
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  it('按下再點那一項：面板打開、選單不關；點面板裡的按鈕，選單和面板都不關', async () => {
    await openMenu();
    await openPanel();
    expect(panel()).not.toBeNull();
    expect(outerMenu()).not.toBeNull();
    expect(host().closeCount).toBe(0);
    expect(item().getAttribute('aria-expanded')).toBe('true');
    // 面板裡沒放 app-menu-item：元件不加角色、不輸出 ariaLabel，使用端寫在外框上的 role、aria-label 照樣在
    expect(panel()!.getAttribute('role')).toBe('dialog');
    expect(panel()!.getAttribute('aria-label')).toBe('匯出');

    pressAndClick(panel()!.querySelector('[data-testid="panel-btn"]') as HTMLElement);
    await tick();
    expect(host().picks).toEqual(['panel', 'panel-btn']);
    expect(host().closeCount).toBe(0);
    expect(host().panelOpen).toBeTrue();
    expect(outerMenu()).not.toBeNull();
  });

  it('再按一次那一項：按下時面板不先關，點擊切換後面板關、選單不關', async () => {
    await openMenu();
    await openPanel();
    item().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    // 按下那一刻：面板不能被當成點外面關掉，不然放開時切換開關又會把它打開
    expect(host().panelOpen).toBeTrue();
    item().click();
    fixture.detectChanges();
    await tick();
    expect(host().picks).toEqual(['panel', 'panel']);
    expect(host().panelOpen).toBeFalse();
    expect(panel()).toBeNull();
    expect(host().closeCount).toBe(0);
    expect(outerMenu()).not.toBeNull();
  });

  it('按選單和面板以外的地方：兩個都關', async () => {
    await openMenu();
    await openPanel();
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    fixture.detectChanges();
    await tick();
    expect(host().closeCount).toBe(1);
    expect(panel()).toBeNull();
    expect(outerMenu()).toBeNull();
  });

  it('面板打開時焦點移進面板裡第一個按鈕', async () => {
    await openMenu();
    await openPanel();
    expect(document.activeElement).toBe(panel()!.querySelector('[data-testid="panel-btn"]'));
  });

  it('面板內容超過 1 秒才出來：出來時焦點照樣移進面板', async () => {
    await openMenu({ panelReady: false });
    await openPanel();
    expect(document.activeElement).toBe(item());
    await tick(1200);
    host().panelReady = true;
    fixture.detectChanges();
    await tick(30);
    expect(document.activeElement).toBe(panel()!.querySelector('[data-testid="panel-btn"]'));
  });

  it('內容出來之前使用者把焦點移到別的選項：內容出來時不搶焦點', async () => {
    await openMenu({ panelReady: false });
    await openPanel();
    item().focus();
    press('ArrowDown');
    const plain = document.querySelector('app-menu-item[data-testid="plain"] button');
    expect(document.activeElement).toBe(plain);
    host().panelReady = true;
    fixture.detectChanges();
    await tick(30);
    expect(document.activeElement).toBe(plain);
  });

  it('面板裡按住 Esc 不放：第一下只關面板、焦點回到那一項，連發不會接著關掉選單', async () => {
    await openMenu();
    await openPanel();
    press('Escape');
    fixture.detectChanges();
    await tick();
    expect(host().panelOpen).toBeFalse();
    expect(document.activeElement).toBe(item());
    press('Escape', { repeat: true });
    press('Escape', { repeat: true });
    fixture.detectChanges();
    expect(host().closeCount).toBe(0);
    expect(outerMenu()).not.toBeNull();
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape' }));
  });

  /** 數傳到 document 的 Esc（外層對話框多半在 document 上聽 Esc 關閉） */
  function countEscapeAtDocument(): { count: () => number; stop: () => void } {
    let n = 0;
    const listener = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.code === 'Escape') n++; };
    document.addEventListener('keydown', listener);
    return { count: () => n, stop: () => document.removeEventListener('keydown', listener) };
  }

  it('面板的輸入框用輸入法選字時按 Esc：是取消選字，面板不關，也不往外傳（外層對話框不會跟著關）', async () => {
    await openMenu({ panelContent: 'input' });
    await openPanel();
    expect(document.activeElement).toBe(panel()!.querySelector('[data-testid="panel-input"]'));
    const atDocument = countEscapeAtDocument();
    try {
      press('Escape', { isComposing: true });
      press('Escape', { keyCode: 229 } as KeyboardEventInit);
      press('Process', { code: 'Escape', keyCode: 229 } as KeyboardEventInit);
      fixture.detectChanges();
      expect(host().panelOpen).toBeTrue();
      expect(host().closeCount).toBe(0);
      expect(atDocument.count()).toBe(0);
    } finally {
      atDocument.stop();
    }
  });

  it('選單裡收到輸入法的 Esc：選單不關，也不往外傳', async () => {
    await openMenu();
    item().focus();
    const atDocument = countEscapeAtDocument();
    try {
      press('Escape', { isComposing: true });
      fixture.detectChanges();
      expect(host().closeCount).toBe(0);
      expect(outerMenu()).not.toBeNull();
      expect(atDocument.count()).toBe(0);
    } finally {
      atDocument.stop();
    }
  });

  it('面板裡只有 DS 的下拉（role="combobox" 的 div）：焦點移到下拉', async () => {
    await openMenu({ panelContent: 'select' });
    await openPanel();
    const combobox = panel()!.querySelector('app-select [role="combobox"]');
    expect(combobox).not.toBeNull();
    expect(document.activeElement).toBe(combobox);
  });

  it('面板裡只有數字輸入框：焦點移到輸入框，不是 Tab 停不到的增減鈕', async () => {
    await openMenu({ panelContent: 'number' });
    await openPanel();
    expect(document.activeElement).toBe(panel()!.querySelector('app-number-input input'));
  });

  it('面板裡只有上傳區：焦點移到上傳區本身，不是裡面隱藏的檔案輸入框', async () => {
    await openMenu({ panelContent: 'dropzone' });
    await openPanel();
    const zone = panel()!.querySelector('app-upload-dropzone [role="button"]');
    expect(zone).not.toBeNull();
    expect(document.activeElement).toBe(zone);
  });

  it('面板裡只有隱藏的檔案輸入框：不算移進去，右方向鍵沒有反應；之後出現按鈕時焦點照樣移進去', async () => {
    await openMenu({ panelContent: 'hiddenFile' });
    await openPanel();
    expect(document.activeElement).toBe(item());
    const right = press('ArrowRight');
    expect(right.defaultPrevented).toBeFalse();
    expect(document.activeElement).toBe(item());
    host().panelContent = 'button';
    fixture.detectChanges();
    await tick(30);
    expect(document.activeElement).toBe(panel()!.querySelector('[data-testid="panel-btn"]'));
  });

  it('面板裡第一顆按鈕標了 aria-disabled="true"（停用但可點）：Tab 停得到，焦點移到它，不跳過', async () => {
    await openMenu({ panelContent: 'ariaDisabledThenInput' });
    await openPanel();
    expect(document.activeElement).toBe(panel()!.querySelector('[data-testid="panel-off-btn"]'));
  });

  it('面板裡只有「停用但可點」的 app-button：焦點移到它；恢復可用後焦點還在它上面', async () => {
    await openMenu({ panelContent: 'clickableDisabledOnly' });
    await openPanel();
    const btn = panel()!.querySelector('app-button[data-testid="panel-ds-btn"] button') as HTMLElement;
    expect(btn.getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(btn);
    host().panelButtonOff = false;
    fixture.detectChanges();
    await tick(30);
    expect(btn.hasAttribute('aria-disabled')).toBeFalse();
    expect(document.activeElement).toBe(btn);
  });

  it('焦點在面板的可編輯區：空白鍵、Enter 照常輸入，不會被當成點擊，面板不關（autoCloseOnAction=true）；上下方向鍵不會把焦點搶到按鈕', async () => {
    await openMenu({ panelContent: 'editableThenButton', panelAutoClose: true });
    await openPanel();
    const editable = panel()!.querySelector('[data-testid="panel-editable"]') as HTMLElement;
    editable.focus();
    expect(document.activeElement).toBe(editable);
    for (const key of [' ', 'Enter', 'ArrowDown', 'ArrowUp']) {
      const event = press(key);
      fixture.detectChanges();
      expect(event.defaultPrevented).withContext(key).toBeFalse();
      expect(document.activeElement).withContext(key).toBe(editable);
      expect(host().panelOpen).withContext(key).toBeTrue();
    }
    expect(host().picks).toEqual(['panel']);
    window.dispatchEvent(new KeyboardEvent('keyup', { key: ' ' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
  });

  it('上下方向鍵跳過看不到的按鈕（visibility: hidden）和被 inert 擋住的按鈕', async () => {
    await openMenu({ panelContent: 'notShownButtons' });
    await openPanel();
    const first = panel()!.querySelector('[data-testid="panel-first"]');
    const last = panel()!.querySelector('[data-testid="panel-last"]');
    expect(document.activeElement).toBe(first);
    press('ArrowDown');
    expect(document.activeElement).toBe(last);
    press('ArrowUp');
    expect(document.activeElement).toBe(first);
    press('ArrowUp');
    expect(document.activeElement).toBe(last);
  });

  it('面板裡有 tabindex="0" 但不能操作的文字：不算欄位，焦點移到後面的輸入框', async () => {
    await openMenu({ panelContent: 'textThenInput' });
    await openPanel();
    expect(document.activeElement).toBe(panel()!.querySelector('[data-testid="panel-input"]'));
  });

  it('面板裡只有 DS 的日期欄位：焦點移到欄位；按 Enter 打開日期選單後，選單維持打開（浮層不再點一次把它關掉）', async () => {
    await openMenu({ panelContent: 'datePicker' });
    await openPanel();
    const field = panel()!.querySelector('app-date-picker [role="combobox"]') as HTMLElement;
    expect(document.activeElement).toBe(field);
    press('Enter');
    fixture.detectChanges();
    await tick();
    expect(field.getAttribute('aria-expanded')).toBe('true');
    expect(host().panelOpen).toBeTrue();
  });

  it('焦點在 DS 的下拉上按下方向鍵：下拉自己打開清單，焦點留在下拉，不會被浮層移到後面的按鈕', async () => {
    await openMenu({ panelContent: 'selectThenButton' });
    await openPanel();
    const combobox = panel()!.querySelector('app-select [role="combobox"]') as HTMLElement;
    combobox.focus();
    press('ArrowDown');
    fixture.detectChanges();
    await tick();
    expect(document.activeElement).toBe(combobox);
    expect(combobox.getAttribute('aria-expanded')).toBe('true');
  });

  it('面板有數字輸入框和按鈕：初始焦點在按鈕；上下方向鍵不會停到 Tab 停不到的增減鈕', async () => {
    await openMenu({ panelContent: 'numberThenButton' });
    await openPanel();
    const apply = panel()!.querySelector('[data-testid="panel-btn"]');
    expect(document.activeElement).toBe(apply);
    press('ArrowUp');
    expect(document.activeElement).toBe(apply);
    press('ArrowDown');
    expect(document.activeElement).toBe(apply);
  });

  it('面板裡的按鈕先藏著（hidden 屬性）、之後才顯示：顯示時焦點移進去（不是新增元素也要再試）', async () => {
    await openMenu({ panelContent: 'hiddenButton' });
    await openPanel();
    expect(document.activeElement).toBe(item());
    host().panelButtonShown = true;
    fixture.detectChanges();
    await tick(30);
    expect(document.activeElement).toBe(panel()!.querySelector('[data-testid="panel-btn"]'));
  });

  it('面板裡只有輸入框：焦點移到輸入框', async () => {
    await openMenu({ panelContent: 'input' });
    await openPanel();
    expect(document.activeElement).toBe(panel()!.querySelector('[data-testid="panel-input"]'));
  });

  it('面板開著、焦點還在那一項（面板設 autoFocusFirst=false）：按右方向鍵把焦點移進面板，不會把面板關掉', async () => {
    await openMenu({ panelAutoFocus: false });
    await openPanel();
    expect(document.activeElement).toBe(item());
    const right = press('ArrowRight');
    fixture.detectChanges();
    expect(right.defaultPrevented).toBeTrue();
    expect(document.activeElement).toBe(panel()!.querySelector('[data-testid="panel-btn"]'));
    expect(host().picks).toEqual(['panel']);
    expect(host().panelOpen).toBeTrue();
  });

  it('面板開著但還在載入、沒有可以按的東西：按右方向鍵沒有反應，內容出來後焦點移進去', async () => {
    await openMenu({ panelReady: false });
    await openPanel();
    const right = press('ArrowRight');
    expect(right.defaultPrevented).toBeFalse();
    expect(document.activeElement).toBe(item());
    expect(host().picks).toEqual(['panel']);
    host().panelReady = true;
    fixture.detectChanges();
    await tick(30);
    expect(document.activeElement).toBe(panel()!.querySelector('[data-testid="panel-btn"]'));
  });
});

/**
 * 本體規格 action-menu.ts 的「部位」「可以這樣做」「不要這樣做」寫明的畫面。
 * 外層 400px 寬、按鈕靠右：沒設 anchorEl 時選單貼外層，設了才貼按鈕。
 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, ButtonComponent, CheckChipComponent, MenuItemComponent],
  template: `
    <div class="am-spec-outer" style="position: fixed; left: 100px; top: 100px; width: 400px; display: flex; justify-content: flex-end">
      <button #btn type="button" style="width: 60px; height: 30px">更多</button>
      @if (open) {
        <app-action-menu [align]="align" [anchorEl]="useAnchor ? btn : null" [autoCloseOnAction]="autoClose"
          [ariaLabel]="label" [autoFocusFirst]="false" (closeMenu)="closes = closes + 1">
          @if (menuMode) {
            <app-menu-item label="項目甲"></app-menu-item>
          } @else {
            <app-button text="清除"></app-button>
            <app-check-chip text="選項"></app-check-chip>
          }
        </app-action-menu>
      }
    </div>
  `,
})
class SpecLayoutHostComponent {
  open = true;
  align: 'left' | 'right' | 'center' = 'left';
  useAnchor = true;
  autoClose = true;
  label = '';
  menuMode = false;
  closes = 0;
}

describe('ActionMenuComponent — 規格寫明的部位與可行／不可行', () => {
  let f: ComponentFixture<SpecLayoutHostComponent>;
  const menu = () => document.querySelector('app-action-menu') as HTMLElement;
  const rect = (el: Element) => el.getBoundingClientRect();
  const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));

  async function render(patch: Partial<SpecLayoutHostComponent> = {}) {
    f = TestBed.createComponent(SpecLayoutHostComponent);
    Object.assign(f.componentInstance, patch);
    document.body.appendChild(f.nativeElement);
    f.detectChanges();
    await frame();
    await frame();
    menu().getAnimations().forEach((a) => a.finish());
    return {
      outer: f.nativeElement.querySelector('.am-spec-outer') as HTMLElement,
      btn: f.nativeElement.querySelector('.am-spec-outer > button') as HTMLButtonElement,
    };
  }

  afterEach(() => {
    f?.destroy();
    (f?.nativeElement as HTMLElement | undefined)?.remove();
    document.querySelectorAll('app-action-menu').forEach((el) => el.remove());
  });

  it('外框：搬到頁面最外層、固定定位，最窄 200px', async () => {
    await render();
    expect(menu().parentElement).toBe(document.body);
    expect(getComputedStyle(menu()).position).toBe('fixed');
    expect(getComputedStyle(menu()).minWidth).toBe('200px');
    expect(rect(menu()).width).toBeGreaterThanOrEqual(200);
  });

  it('外框：半透明白底加模糊，數值照視覺規格表（白 45%、blur 15px）', async () => {
    await render();
    expect(getComputedStyle(menu()).backgroundColor).toBe('rgba(255, 255, 255, 0.45)');
    expect(getComputedStyle(menu()).backdropFilter).toBe('blur(15px)');
  });

  it('外框：貼在錨點下方 6px；align 左緣對齊（預設）、右緣對齊、置中', async () => {
    for (const [align, check] of [
      ['left', (m: DOMRect, a: DOMRect) => m.left - a.left],
      ['right', (m: DOMRect, a: DOMRect) => m.right - a.right],
      ['center', (m: DOMRect, a: DOMRect) => (m.left + m.width / 2) - (a.left + a.width / 2)],
    ] as const) {
      const { btn } = await render({ align });
      const m = rect(menu());
      const a = rect(btn);
      expect(Math.round(m.top - a.bottom)).withContext(align).toBe(6);
      expect(Math.abs(check(m, a))).withContext(align).toBeLessThanOrEqual(1);
      f.destroy();
      f.nativeElement.remove();
      document.querySelectorAll('app-action-menu').forEach((el) => el.remove());
    }
  });

  it('內容：app-button、app-check-chip 撐滿外框的寬，文字靠左', async () => {
    await render();
    const inner = rect(menu()).width - 2 * 5 - 2 * 1; // 外框 5px 內距、1px 框線
    const btn = menu().querySelector('app-button .btn') as HTMLElement;
    const chip = menu().querySelector('app-check-chip .chip') as HTMLElement;
    expect(Math.abs(rect(btn).width - inner)).toBeLessThanOrEqual(1);
    expect(Math.abs(rect(chip).width - inner)).toBeLessThanOrEqual(1);
    // 文字靠左：文字左緣離按鈕左緣，比置中時近得多
    const text = btn.querySelector('.btn__text') as HTMLElement;
    const gapLeft = rect(text).left - rect(btn).left;
    const centeredGap = (rect(btn).width - rect(text).width) / 2;
    expect(gapLeft).withContext(`gapLeft ${gapLeft}, centered ${centeredGap}`).toBeLessThan(centeredGap / 2);
  });

  it('一般浮層 autoCloseOnAction=false：點裡面的按鈕、勾選項不發 closeMenu', async () => {
    await render({ autoClose: false });
    (menu().querySelector('app-button button') as HTMLElement).click();
    (menu().querySelector('app-check-chip .chip') as HTMLElement).click();
    expect(f.componentInstance.closes).toBe(0);
    expect(menu().isConnected).toBeTrue();
  });

  it('選單沒設 ariaLabel：外框是 role="menu"，但沒有 aria-label', async () => {
    await render({ menuMode: true });
    expect(menu().getAttribute('role')).toBe('menu');
    expect(menu().hasAttribute('aria-label')).toBeFalse();
    expect(menu().hasAttribute('aria-labelledby')).toBeFalse();
  });

  it('沒設 anchorEl、外層比按鈕寬：選單貼的是外層（左緣對齊外層，不是按鈕）', async () => {
    const { outer, btn } = await render({ useAnchor: false });
    const m = rect(menu());
    expect(Math.abs(m.left - rect(outer).left)).toBeLessThanOrEqual(1);
    expect(rect(btn).left - m.left).toBeGreaterThan(100);
    expect(Math.round(m.top - rect(outer).bottom)).toBe(6);
  });
});

/** 選單裡的 ghost 按鈕（2026-12-14 提案 C，使用者選「DS 在動作選單裡處理」）；選單外的同款按鈕當對照組 */
@Component({
  standalone: true,
  imports: [ActionMenuComponent, ButtonComponent, LabelComponent],
  template: `
    <app-button data-testid="outside" variant="ghost" size="S" text="選單外的按鈕"></app-button>
    <app-button data-testid="outside-danger" variant="ghost" color="danger" size="S" text="選單外的刪除"></app-button>
    <app-button data-testid="outside-neutral" variant="ghost" color="neutral" size="S" text="選單外的編輯"></app-button>
    <app-action-menu ariaLabel="更多">
      <app-button data-testid="primary" variant="ghost" size="S" text="新增項目"></app-button>
      <app-button data-testid="primary-desc" variant="ghost" size="S" text="新增組合" description="把幾個項目放在一起"></app-button>
      <app-button data-testid="danger" variant="ghost" color="danger" size="S" text="刪除此項目" description="刪除後無法復原"></app-button>
      <app-button data-testid="off" variant="ghost" size="S" text="停用的動作" [disabled]="true"></app-button>
      <app-button data-testid="neutral" variant="ghost" color="neutral" size="S" text="編輯項目"></app-button>
      <app-button data-testid="neutral-desc" variant="ghost" color="neutral" size="S" text="複製項目" description="建立一份內容相同的新項目"></app-button>
      <app-button data-testid="neutral-off" variant="ghost" color="neutral" size="S" text="封存項目" [disabled]="true"></app-button>
      <!-- 包在 @if、@for、ng-container 裡：這些不產生元素，按鈕還是外框的直接子元素，算選單的選項 -->
      @if (shown) {
        <app-button data-testid="in-if" variant="ghost" size="S" text="條件顯示的動作"></app-button>
      }
      @for (n of names; track n) {
        <app-button [attr.data-testid]="'in-for-' + n" variant="ghost" color="neutral" size="S" [text]="n"></app-button>
      }
      <ng-container>
        <app-button data-testid="in-container" variant="ghost" color="danger" size="S" text="容器裡的刪除"></app-button>
      </ng-container>
      <!-- 投影內容裡的標籤：透明底的字跟著按鈕變白，有自己底色的不變 -->
      <app-button data-testid="with-labels" variant="ghost" color="neutral" size="M">
        <span>
          <app-label data-testid="lb-white" color="White" size="S" text="A01"></app-label>
          <app-label data-testid="lb-grey16" color="Grey16" size="S" text="草稿"></app-label>
          <app-label data-testid="lb-lightwhite" color="LightWhite" size="S" text="補充"></app-label>
          <app-label data-testid="lb-greyoutline" color="GreyOutline" size="S" text="分類"></app-label>
          <app-label data-testid="lb-transparent" color="Transparent" size="S" text="備註"></app-label>
          名稱
        </span>
      </app-button>
      <!-- 使用端自己的版面（例如把動作選單當面板外框的通知面板）：包在 div 裡的按鈕是面板內容，不換色 -->
      <div class="panel-row">
        <app-button data-testid="nested" variant="ghost" size="S" text="全部已讀"></app-button>
        <app-button data-testid="nested-danger" variant="ghost" color="danger" size="S" text="退回分組"></app-button>
        <app-button data-testid="nested-neutral" variant="ghost" color="neutral" size="S" text="開啟桌面通知"></app-button>
      </div>
    </app-action-menu>
  `,
})
class GhostInMenuHostComponent {
  shown = true;
  names = ['甲', '乙'];
}

describe('ActionMenuComponent — 選單裡的 ghost 按鈕跟選單項目同一組顏色（提案 C）', () => {
  let fixture: ComponentFixture<GhostInMenuHostComponent>;
  let restore: () => void;
  const btn = (id: string) => document.querySelector(`app-button[data-testid="${id}"] button`) as HTMLButtonElement;
  const set = (id: string, states: string[]) => {
    const b = btn(id);
    b.classList.remove('st-hover', 'st-active', 'st-focus');
    b.classList.add(...states);
    return getComputedStyle(b);
  };

  beforeEach(() => {
    fixture = TestBed.createComponent(GhostInMenuHostComponent);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    restore = emulateStateCascade('.btn--ghost');
  });

  afterEach(() => {
    restore();
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  it('藍色款：滑過、鍵盤焦點中藍白字；按下（含滑過又按下）calmblue/80 白字', () => {
    for (const st of [['st-hover'], ['st-focus']]) {
      const c = set('primary', st);
      expect(c.backgroundColor).withContext(st.join()).toBe(OPTION_COLORS.hover);
      expect(c.color).withContext(st.join()).toBe(OPTION_COLORS.textOnFill);
    }
    for (const st of [['st-active'], ['st-hover', 'st-active']]) {
      const c = set('primary', st);
      expect(c.backgroundColor).withContext(st.join('+')).toBe(OPTION_COLORS.pressed);
      expect(c.color).withContext(st.join('+')).toBe(OPTION_COLORS.textOnFill);
    }
  });

  it('紅色款：平常紅字；滑過、鍵盤焦點 red/90 白字；按下 red/100 白字', () => {
    expect(set('danger', []).color).toBe(OPTION_COLORS.danger);
    for (const st of [['st-hover'], ['st-focus']]) {
      const c = set('danger', st);
      expect(c.backgroundColor).withContext(st.join()).toBe(OPTION_COLORS.dangerHover);
      expect(c.color).withContext(st.join()).toBe(OPTION_COLORS.textOnFill);
    }
    for (const st of [['st-active'], ['st-hover', 'st-active']]) {
      const c = set('danger', st);
      expect(c.backgroundColor).withContext(st.join('+')).toBe(OPTION_COLORS.dangerPressed);
      expect(c.color).withContext(st.join('+')).toBe(OPTION_COLORS.textOnFill);
    }
  });

  it('有說明的按鈕：平常說明字是 --text/body 灰；滑過、鍵盤焦點、按下時標題與說明都是白', () => {
    const desc = (id: string) => btn(id).querySelector('.btn__desc') as HTMLElement;
    const title = (id: string) => btn(id).querySelector('.btn__text') as HTMLElement;
    for (const id of ['primary-desc', 'danger']) {
      set(id, []);
      expect(getComputedStyle(desc(id)).color).withContext(`${id} 平常說明`).toBe(OPTION_COLORS.body);
      for (const st of [['st-hover'], ['st-focus'], ['st-active']]) {
        set(id, st);
        expect(getComputedStyle(title(id)).color).withContext(`${id} ${st} 標題`).toBe(OPTION_COLORS.textOnFill);
        expect(getComputedStyle(desc(id)).color).withContext(`${id} ${st} 說明`).toBe(OPTION_COLORS.textOnFill);
      }
    }
  });

  it('灰色款（2026-12-14 使用者選方案一）：平常灰字；滑過、鍵盤焦點深灰 #686868 白字；按下 #535353 白字', () => {
    expect(set('neutral', []).color).toBe(OPTION_COLORS.body);
    for (const st of [['st-hover'], ['st-focus']]) {
      const c = set('neutral', st);
      expect(c.backgroundColor).withContext(st.join()).toBe('rgb(104, 104, 104)');
      expect(c.color).withContext(st.join()).toBe(OPTION_COLORS.textOnFill);
    }
    for (const st of [['st-active'], ['st-hover', 'st-active'], ['st-focus', 'st-active']]) {
      const c = set('neutral', st);
      expect(c.backgroundColor).withContext(st.join('+')).toBe('rgb(83, 83, 83)');
      expect(c.color).withContext(st.join('+')).toBe(OPTION_COLORS.textOnFill);
    }
  });

  it('灰色款有說明：平常說明字 --text/body 灰；滑過、鍵盤焦點、按下時標題與說明都是白', () => {
    const desc = btn('neutral-desc').querySelector('.btn__desc') as HTMLElement;
    const title = btn('neutral-desc').querySelector('.btn__text') as HTMLElement;
    set('neutral-desc', []);
    expect(getComputedStyle(desc).color).toBe(OPTION_COLORS.body);
    for (const st of [['st-hover'], ['st-focus'], ['st-active']]) {
      set('neutral-desc', st);
      expect(getComputedStyle(title).color).withContext(`${st} 標題`).toBe(OPTION_COLORS.textOnFill);
      expect(getComputedStyle(desc).color).withContext(`${st} 說明`).toBe(OPTION_COLORS.textOnFill);
    }
  });

  it('停用的灰色款：滑過、按下維持停用的樣子', () => {
    const rest = set('neutral-off', []);
    const bg = rest.backgroundColor;
    const fg = rest.color;
    for (const st of [['st-hover'], ['st-active'], ['st-focus']]) {
      const c = set('neutral-off', st);
      expect(c.backgroundColor).withContext(st.join()).toBe(bg);
      expect(c.color).withContext(st.join()).toBe(fg);
    }
  });

  it('停用的按鈕：滑過、按下維持停用的灰底，不變成藍底', () => {
    const rest = set('off', []).backgroundColor;
    expect(rest).not.toBe(OPTION_COLORS.hover);
    for (const st of [['st-hover'], ['st-active']]) {
      expect(set('off', st).backgroundColor).withContext(st.join()).toBe(rest);
    }
  });

  it('包在 @if、@for、ng-container 裡的按鈕還是外框的直接子元素：照選單的顏色換', () => {
    const cases: Array<[string, string, string]> = [
      ['in-if', OPTION_COLORS.hover, OPTION_COLORS.pressed],
      ['in-for-甲', 'rgb(104, 104, 104)', 'rgb(83, 83, 83)'],
      ['in-for-乙', 'rgb(104, 104, 104)', 'rgb(83, 83, 83)'],
      ['in-container', OPTION_COLORS.dangerHover, OPTION_COLORS.dangerPressed],
    ];
    for (const [id, hover, pressed] of cases) {
      expect(btn(id)).withContext(`${id} 有畫出來`).toBeTruthy();
      expect(set(id, ['st-hover']).backgroundColor).withContext(`${id} 滑過`).toBe(hover);
      expect(set(id, ['st-focus']).backgroundColor).withContext(`${id} 鍵盤焦點`).toBe(hover);
      expect(set(id, ['st-active']).backgroundColor).withContext(`${id} 按下`).toBe(pressed);
      expect(set(id, ['st-hover']).color).withContext(`${id} 字`).toBe(OPTION_COLORS.textOnFill);
    }
  });

  it('包在使用端自己版面（div）裡的按鈕是面板內容：每個狀態都跟選單外的同款按鈕一樣，不換成選單的顏色', () => {
    const pairs: Array<[string, string]> = [['nested', 'outside'], ['nested-danger', 'outside-danger'], ['nested-neutral', 'outside-neutral']];
    for (const [inside, outside] of pairs) {
      for (const st of [[], ['st-hover'], ['st-focus'], ['st-active'], ['st-hover', 'st-active']]) {
        const a = set(inside, st);
        const b = set(outside, st);
        const ctx = `${inside} ${st.join('+') || '平常'}`;
        expect(a.backgroundColor).withContext(`${ctx} 底色`).toBe(b.backgroundColor);
        expect(a.color).withContext(`${ctx} 字色`).toBe(b.color);
      }
    }
    // 對照組本身要跟選單的顏色不同，上面的比對才有意義
    expect(set('nested', ['st-active']).backgroundColor).not.toBe(OPTION_COLORS.pressed);
    // 紅色款滑過的底色（2026-12-28 起 #a53b3b）剛好跟選單的一樣，分不出來；改比鍵盤移到：選單裡的會上紅底，選單外的按鈕只有焦點框、沒有底色
    expect(set('in-container', ['st-focus']).backgroundColor).toBe(OPTION_COLORS.dangerHover);
    expect(set('nested-danger', ['st-focus']).backgroundColor).not.toBe(OPTION_COLORS.dangerHover);
    expect(set('nested-neutral', ['st-hover']).backgroundColor).not.toBe('rgb(104, 104, 104)');
  });

  it('按鈕裡的標籤：平常照標籤自己的字色；滑過、鍵盤焦點、按下時透明底的標籤字變白，有自己底色的標籤字不變', () => {
    const text = (id: string) => getComputedStyle(document.querySelector(`app-label[data-testid="${id}"] .label__text`) as HTMLElement).color;
    const bg = (id: string) => getComputedStyle(document.querySelector(`app-label[data-testid="${id}"] .label`) as HTMLElement).backgroundColor;
    set('with-labels', []);
    const rest = Object.fromEntries(['lb-white', 'lb-grey16', 'lb-lightwhite', 'lb-greyoutline', 'lb-transparent'].map(id => [id, text(id)]));
    expect(rest['lb-white']).toBe(OPTION_COLORS.body);
    expect(rest['lb-grey16']).toBe(OPTION_COLORS.body);
    expect(rest['lb-lightwhite']).toBe('rgb(147, 147, 147)');
    expect(rest['lb-greyoutline']).toBe(OPTION_COLORS.body);
    expect(rest['lb-transparent']).toBe(OPTION_COLORS.body);
    for (const st of [['st-hover'], ['st-focus'], ['st-active']]) {
      set('with-labels', st);
      for (const id of ['lb-white', 'lb-grey16']) {
        expect(text(id)).withContext(`${st} ${id} 字`).toBe(OPTION_COLORS.body);
        expect(bg(id)).withContext(`${st} ${id} 底`).not.toBe(OPTION_COLORS.transparent);
      }
      for (const id of ['lb-lightwhite', 'lb-greyoutline', 'lb-transparent']) {
        expect(text(id)).withContext(`${st} ${id} 字`).toBe(OPTION_COLORS.textOnFill);
      }
    }
  });

  it('選單外的同款按鈕不受影響：藍色款按下維持 #0f4a67、紅色款滑過是按鈕自己的 #a53b3b、灰色款滑過維持 #939393', () => {
    expect(set('outside', ['st-active']).backgroundColor).toBe('rgb(15, 74, 103)');
    expect(set('outside-danger', ['st-hover']).backgroundColor).toBe('rgb(165, 59, 59)');
    expect(set('outside-neutral', ['st-hover']).backgroundColor).toBe('rgb(147, 147, 147)');
    expect(set('outside-neutral', ['st-active']).backgroundColor).toBe('rgb(104, 104, 104)');
  });
});

describe('ActionMenuComponent — 強制色彩模式：選單裡的 ghost 按鈕滑過、按下畫內框', () => {
  it('滑過、鍵盤焦點、按下：2px 系統醒目色內框（底色會被系統換掉）', () => {
    const fixture = TestBed.createComponent(GhostInMenuHostComponent);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    const restore = emulateStateCascade('.btn--ghost', { forcedColors: true });
    try {
      const highlight = systemColor('Highlight');
      for (const id of ['primary', 'danger', 'neutral']) {
        for (const st of ['st-hover', 'st-focus', 'st-active']) {
          const b = document.querySelector(`app-button[data-testid="${id}"] button`) as HTMLButtonElement;
          b.classList.remove('st-hover', 'st-focus', 'st-active');
          b.classList.add(st);
          const c = getComputedStyle(b);
          expect(c.outlineStyle).withContext(`${id} ${st}`).toBe('solid');
          expect(c.outlineOffset).withContext(`${id} ${st}`).toBe('-2px');
          expect(c.outlineColor).withContext(`${id} ${st}`).toBe(highlight);
        }
      }
      // 包在使用端版面裡的按鈕不是選單的選項：不畫選單的內框，跟選單外的同款一樣
      for (const [inside, outside] of [['nested', 'outside'], ['nested-danger', 'outside-danger'], ['nested-neutral', 'outside-neutral']]) {
        for (const st of ['st-hover', 'st-focus', 'st-active']) {
          const pick = (id: string) => {
            const b = document.querySelector(`app-button[data-testid="${id}"] button`) as HTMLButtonElement;
            b.classList.remove('st-hover', 'st-focus', 'st-active');
            b.classList.add(st);
            const c = getComputedStyle(b);
            return `${c.outlineStyle} ${c.outlineColor} ${c.outlineOffset}`;
          };
          expect(pick(inside)).withContext(`${inside} ${st}`).toBe(pick(outside));
        }
      }
    } finally {
      restore();
      fixture.destroy();
      (fixture.nativeElement as HTMLElement).remove();
      document.querySelectorAll('app-action-menu').forEach(el => el.remove());
    }
  });
});

// ── 焦點跟著滑鼠、只有最後一次操作是鍵盤時才塗鍵盤焦點色（2026-12-14 使用者選選項 A） ──
// 「最後一次操作」由 menu-context 在 document 上聽 keydown、pointerdown、pointermove 記下；這裡發同樣的事件。
// 滑鼠移動用每次不同的座標：同一個位置的移動事件（捲動時滑鼠停著，瀏覽器補發的）不算動了

let pointerSeq = 0;
/** 滑鼠真的移到元素上：先到旁邊一點，再到另一個位置（兩次座標都跟之前不同） */
function mouseMoveTo(el: Element): { x: number; y: number } {
  let at = { x: 0, y: 0 };
  for (let i = 0; i < 2; i++) {
    pointerSeq++;
    at = { x: 3000 + pointerSeq, y: 3000 + pointerSeq };
    el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: at.x, clientY: at.y, pointerType: 'mouse' }));
  }
  return at;
}
/** 滑鼠停著不動：在同一個位置再發一次移動事件 */
function mouseStillAt(el: Element, at: { x: number; y: number }): void {
  el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: at.x, clientY: at.y, pointerType: 'mouse' }));
}
function mouseDownOn(el: Element): void {
  pointerSeq++;
  el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 3000 + pointerSeq, clientY: 3000 + pointerSeq, pointerType: 'mouse' }));
}
const TRANSPARENT = 'rgba(0, 0, 0, 0)';

@Component({
  standalone: true,
  imports: [ActionMenuComponent, MenuItemComponent],
  template: `
    <button type="button" data-testid="d-trigger" aria-haspopup="menu" [attr.aria-expanded]="open">匯出</button>
    @if (open) {
      <app-action-menu ariaLabel="匯出" (closeMenu)="open = false">
        <app-menu-item label="試算表" [details]="['欄位照畫面']"></app-menu-item>
        <app-menu-item label="文字檔" [details]="['逗號分隔']"></app-menu-item>
      </app-action-menu>
    }
  `,
})
class DetailsFollowHostComponent {
  open = false;
}

describe('ActionMenuComponent — 選單模式：焦點跟著滑鼠、只有用鍵盤時才塗鍵盤焦點色（選項 A）', () => {
  let fixture: ComponentFixture<MenuModeHostComponent>;
  let noTransition: HTMLStyleElement;
  const q = (sel: string) => document.querySelector(sel) as HTMLElement;
  const menu = () => q('app-action-menu');
  /** 由新到舊、由舊到新、名稱 A→Z、還原預設 */
  const items = () => Array.from(menu().querySelectorAll<HTMLElement>('app-menu-item button'));
  const trigger = () => q('[data-testid="trigger"]');
  const bg = (el: Element) => getComputedStyle(el).backgroundColor;
  const marked = (el: Element) => el.hasAttribute('data-kb-focus');

  /** 用鍵盤或滑鼠打開（沒有選中項，焦點停在第一項） */
  async function openWith(input: 'keyboard' | 'pointer', patch: Partial<MenuModeHostComponent> = {}): Promise<void> {
    fixture = TestBed.createComponent(MenuModeHostComponent);
    Object.assign(fixture.componentInstance, { radio: false, ...patch });
    fixture.detectChanges();
    trigger().focus();
    if (input === 'keyboard') press('Enter');
    else mouseDownOn(trigger());
    fixture.componentInstance.open = true;
    fixture.detectChanges();
    await nextFrame();
    await tick();
  }

  beforeEach(() => {
    noTransition = document.createElement('style');
    noTransition.textContent = '* { transition: none !important; }';
    document.head.append(noTransition);
  });

  afterEach(() => {
    fixture?.destroy();
    noTransition.remove();
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  it('滑鼠點開：焦點在第一項，但第一項不塗色、不畫外側焦點框（Safari 也一樣：不看 :focus-visible）', async () => {
    await openWith('pointer');
    const first = items()[0];
    expect(document.activeElement).toBe(first);
    expect(marked(first)).toBeFalse();
    expect(bg(first)).toBe(TRANSPARENT);
    expect(getComputedStyle(first).outlineStyle).toBe('none');
  });

  it('鍵盤打開：焦點所在的第一項塗中藍底白字，外側畫焦點框', async () => {
    await openWith('keyboard');
    const first = items()[0];
    expect(document.activeElement).toBe(first);
    expect(marked(first)).toBeTrue();
    expect(bg(first)).toBe(OPTION_COLORS.hover);
    expect(getComputedStyle(first).color).toBe(OPTION_COLORS.textOnFill);
    expect(getComputedStyle(first).outlineStyle).toBe('solid');
  });

  it('鍵盤焦點在第一項，滑鼠移到第三項：焦點跟過去，第一項的底色拿掉，選單裡沒有別的鍵盤焦點色', async () => {
    await openWith('keyboard');
    const [a, , c] = items();
    mouseMoveTo(c);
    expect(document.activeElement).toBe(c);
    expect(marked(a)).toBeFalse();
    expect(bg(a)).toBe(TRANSPARENT);
    expect(items().filter(marked)).toEqual([]);
  });

  it('滑鼠停在第二項時改按 ↓：焦點到第三項並塗色；滑鼠下的第二項不算滑過，選單裡只有一列有底色；滑鼠一動就恢復', async () => {
    await openWith('pointer');
    const restore = emulateStateCascade('.mi');
    try {
      const [, b, c] = items();
      mouseMoveTo(b);
      expect(document.activeElement).toBe(b);
      b.classList.add('st-hover');
      expect(bg(b)).withContext('滑鼠在第二項上').toBe(OPTION_COLORS.hover);
      press('ArrowDown');
      expect(document.activeElement).toBe(c);
      expect(marked(c)).toBeTrue();
      expect(bg(c)).withContext('鍵盤移到的第三項').toBe(OPTION_COLORS.hover);
      expect(bg(b)).withContext('滑鼠停著的第二項').toBe(TRANSPARENT);
      expect(items().filter((el) => bg(el) !== TRANSPARENT)).toEqual([c]);
      mouseMoveTo(b);
      expect(document.activeElement).toBe(b);
      expect(bg(b)).withContext('滑鼠又動了').toBe(OPTION_COLORS.hover);
      expect(marked(c)).toBeFalse();
    } finally {
      restore();
    }
  });

  it('滑鼠停著不動（捲動時瀏覽器補發的移動事件，位置跟上一次一樣）：焦點不跟過去', async () => {
    await openWith('pointer');
    const [, b, c] = items();
    const at = mouseMoveTo(b);
    expect(document.activeElement).toBe(b);
    press('ArrowDown');
    expect(document.activeElement).toBe(c);
    mouseStillAt(b, at);
    expect(document.activeElement).toBe(c);
    expect(marked(c)).toBeTrue();
  });

  it('滑鼠移到停用的項目：焦點不移過去', async () => {
    await openWith('keyboard', { disabledOption: '名稱 A→Z' });
    const [a, , off] = items();
    expect(off.getAttribute('aria-disabled')).toBe('true');
    mouseMoveTo(off);
    expect(document.activeElement).toBe(a);
  });

  it('滑鼠移出選單：焦點留在最後移到的那一項，不拉回', async () => {
    await openWith('pointer');
    const c = items()[2];
    mouseMoveTo(c);
    mouseMoveTo(document.body);
    expect(document.activeElement).toBe(c);
  });

  for (const key of ['Escape', 'Tab'] as const) {
    it(`焦點跟著滑鼠移過之後按 ${key === 'Escape' ? 'Esc' : 'Tab'} 關閉：焦點照樣回到觸發鈕`, async () => {
      await openWith('pointer');
      mouseMoveTo(items()[2]);
      expect(document.activeElement).toBe(items()[2]);
      press(key);
      fixture.detectChanges();
      expect(fixture.componentInstance.closeCount).toBe(1);
      expect(document.activeElement).toBe(trigger());
    });
  }
});

describe('ActionMenuComponent — 選單模式：焦點不在選單裡時，滑鼠移過選項不搶焦點', () => {
  let fixture: ComponentFixture<SearchRecentHostComponent>;
  afterEach(() => {
    fixture?.destroy();
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  it('autoFocusFirst=false、焦點在錨點輸入框：滑鼠移到選項上，焦點留在輸入框', async () => {
    fixture = TestBed.createComponent(SearchRecentHostComponent);
    fixture.detectChanges();
    const input = document.querySelector('[data-testid="search-input"]') as HTMLInputElement;
    input.focus();
    fixture.componentInstance.open = true;
    fixture.detectChanges();
    await nextFrame();
    await tick();
    mouseMoveTo(document.querySelectorAll('app-action-menu app-menu-item button')[1]);
    expect(document.activeElement).toBe(input);
  });
});

describe('ActionMenuComponent — 選單模式：焦點跟著滑鼠時，補充說明面板不多換一次', () => {
  let fixture: ComponentFixture<DetailsFollowHostComponent>;
  afterEach(() => {
    fixture?.destroy();
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  it('從鍵盤改用滑鼠移到第二項：面板只為第二項換一次（滑過那次），焦點跟過去時不再換', async () => {
    fixture = TestBed.createComponent(DetailsFollowHostComponent);
    fixture.detectChanges();
    const trig = document.querySelector('[data-testid="d-trigger"]') as HTMLElement;
    trig.focus();
    press('Enter');
    fixture.componentInstance.open = true;
    fixture.detectChanges();
    await nextFrame();
    await tick();
    const menuCmp = fixture.debugElement.query((d) => d.componentInstance instanceof ActionMenuComponent)
      .componentInstance as ActionMenuComponent;
    const spy = spyOn(menuCmp, 'showDetails').and.callThrough();
    const second = document.querySelectorAll<HTMLElement>('app-action-menu app-menu-item button')[1];
    // 真的滑鼠移進一個元素時，mouseenter 先到、pointermove 後到
    second.dispatchEvent(new MouseEvent('mouseenter'));
    mouseMoveTo(second);
    expect(document.activeElement).toBe(second);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe('ActionMenuComponent — 選單裡的 ghost 按鈕：焦點跟著滑鼠、只有用鍵盤時才塗鍵盤焦點色（選項 A）', () => {
  let fixture: ComponentFixture<GhostInMenuHostComponent>;
  let noTransition: HTMLStyleElement;
  const btn = (id: string) => document.querySelector(`app-button[data-testid="${id}"] button`) as HTMLButtonElement;
  const bg = (el: Element) => getComputedStyle(el).backgroundColor;

  beforeEach(async () => {
    noTransition = document.createElement('style');
    noTransition.textContent = '* { transition: none !important; }';
    document.head.append(noTransition);
    fixture = TestBed.createComponent(GhostInMenuHostComponent);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    await nextFrame();
    await tick();
  });

  afterEach(() => {
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
    noTransition.remove();
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  /** 用鍵盤把焦點放到某一顆（先按一個鍵，記成最後一次操作是鍵盤） */
  function keyboardFocus(id: string): HTMLButtonElement {
    press('Shift');
    btn(id).focus();
    return btn(id);
  }

  it('用鍵盤移到的那顆塗色；滑鼠點開時程式放的焦點不塗色、不畫外側焦點框', () => {
    const p = keyboardFocus('primary');
    expect(p.hasAttribute('data-kb-focus')).toBeTrue();
    expect(bg(p)).toBe(OPTION_COLORS.hover);
    mouseDownOn(btn('neutral'));
    btn('neutral').focus();
    expect(btn('neutral').hasAttribute('data-kb-focus')).toBeFalse();
    expect(bg(btn('neutral'))).toBe(TRANSPARENT);
    expect(getComputedStyle(btn('neutral')).outlineStyle).toBe('none');
  });

  it('滑鼠移到直接放在選單裡的 ghost 按鈕（含 @if、@for、ng-container 裡的）：焦點跟過去', () => {
    keyboardFocus('primary');
    for (const id of ['neutral', 'danger', 'in-if', 'in-for-甲', 'in-container']) {
      mouseMoveTo(btn(id));
      expect(document.activeElement).withContext(id).toBe(btn(id));
    }
  });

  it('停用的按鈕、包在使用端版面裡的按鈕（面板內容）：焦點不跟過去', () => {
    keyboardFocus('primary');
    for (const id of ['off', 'neutral-off', 'nested', 'nested-danger']) {
      mouseMoveTo(btn(id));
      expect(document.activeElement).withContext(id).toBe(btn('primary'));
    }
  });

  it('最後一次操作是鍵盤時，滑鼠停著的那顆不算滑過（連按鈕自己的滑過底色也不塗）；滑鼠一動就恢復', () => {
    const restore = emulateStateCascade('.btn--ghost');
    try {
      keyboardFocus('primary');
      for (const id of ['neutral', 'danger', 'primary-desc']) {
        btn(id).classList.add('st-hover');
        expect(bg(btn(id))).withContext(id).toBe(TRANSPARENT);
      }
      expect(getComputedStyle(btn('danger')).color).toBe('rgb(201, 72, 72)');
      expect(getComputedStyle(btn('neutral')).color).toBe('rgb(104, 104, 104)');
      expect(getComputedStyle(btn('primary-desc').querySelector('.btn__desc')!).color).toBe('rgb(104, 104, 104)');
      expect(bg(btn('primary'))).toBe(OPTION_COLORS.hover);
      mouseMoveTo(btn('neutral'));
      expect(bg(btn('neutral'))).toBe('rgb(104, 104, 104)');
      expect(bg(btn('danger'))).toBe(OPTION_COLORS.dangerHover);
    } finally {
      restore();
    }
  });
});

// ── 焦點在浮層裡的欄位時，滑鼠移過 ghost 按鈕不搶焦點 ──
@Component({
  standalone: true,
  imports: [ActionMenuComponent, ButtonComponent, SelectComponent, DatePickerComponent],
  template: `
    <app-action-menu [autoCloseOnAction]="false" [autoFocusFirst]="false">
      <input data-testid="f-input" type="text" />
      <textarea data-testid="f-textarea"></textarea>
      <div data-testid="f-editable" contenteditable="true" tabindex="0"></div>
      <select data-testid="f-native-select"><option>甲</option></select>
      <app-select data-testid="f-select" [options]="options"></app-select>
      <app-date-picker data-testid="f-date"></app-date-picker>
      <input data-testid="f-checkbox" type="checkbox" />
      <app-button data-testid="f-ghost" variant="ghost" size="S" text="清除"></app-button>
      <app-button data-testid="f-ghost-2" variant="ghost" size="S" text="還原"></app-button>
    </app-action-menu>
  `,
})
class FieldsWithGhostHostComponent {
  options = [{ value: 'a', label: '甲' }, { value: 'b', label: '乙' }];
}

describe('ActionMenuComponent — 面板裡有輸入框和 ghost 按鈕：打字時滑鼠移過按鈕，焦點留在欄位', () => {
  let fixture: ComponentFixture<FieldsWithGhostHostComponent>;
  const q = (id: string) => document.querySelector(`[data-testid="${id}"]`) as HTMLElement;
  const btn = (id: string) => q(id).querySelector('button') as HTMLButtonElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(FieldsWithGhostHostComponent);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    await nextFrame();
    await tick();
  });

  afterEach(() => {
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  for (const id of ['f-input', 'f-textarea', 'f-editable', 'f-native-select']) {
    it(`焦點在 ${id}：滑鼠移過 ghost 按鈕不搶`, () => {
      q(id).focus();
      expect(document.activeElement).toBe(q(id));
      mouseMoveTo(btn('f-ghost'));
      expect(document.activeElement).toBe(q(id));
    });
  }

  for (const id of ['f-select', 'f-date']) {
    it(`焦點在 ${id} 的觸發區：滑鼠移過 ghost 按鈕不搶`, () => {
      const trigger = q(id).querySelector('[role="combobox"]') as HTMLElement;
      trigger.focus();
      expect(document.activeElement).toBe(trigger);
      mouseMoveTo(btn('f-ghost'));
      expect(document.activeElement).toBe(trigger);
    });
  }

  it('app-select 的清單開著，滑鼠移過 ghost 按鈕：焦點和清單都留著，Enter 選定清單裡的選項，不會按到按鈕', () => {
    const trigger = q('f-select').querySelector('[role="combobox"]') as HTMLElement;
    const clicked = jasmine.createSpy('clicked');
    btn('f-ghost').addEventListener('click', clicked);
    trigger.focus();
    const press = (k: string) => {
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
      fixture.detectChanges();
    };
    press('ArrowDown');
    expect(document.querySelector('app-select-panel')).not.toBeNull();
    mouseMoveTo(btn('f-ghost'));
    expect(document.activeElement).toBe(trigger);
    press('Enter');
    expect(clicked).not.toHaveBeenCalled();
    expect(trigger.textContent!.trim()).toBe('甲');
  });

  it('焦點在勾選框時照舊跟著滑鼠（不打字）', () => {
    q('f-checkbox').focus();
    mouseMoveTo(btn('f-ghost'));
    expect(document.activeElement).toBe(btn('f-ghost'));
  });

  it('焦點在按鈕上時照舊跟著滑鼠', () => {
    btn('f-ghost').focus();
    mouseMoveTo(btn('f-ghost-2'));
    expect(document.activeElement).toBe(btn('f-ghost-2'));
  });
});
