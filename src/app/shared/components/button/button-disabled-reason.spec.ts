import { Component, NgZone } from '@angular/core';
import { ComponentFixture, ComponentFixtureAutoDetect, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ButtonComponent } from './button.component';
import { TOOLTIP_TAP_HIDE_MS } from '../../directives/tooltip/tooltip.directive';
import { lastInputModality } from '../action-menu/menu-context';

/**
 * 停用而且有原因（disabledReason，2026-12-16）。
 * 原生停用的按鈕 Tab 跳過、滑鼠滑過沒有事件，看不到原因；設了原因就改用 aria-disabled，
 * 滑過、用鍵盤移到時在上方顯示提示框，觸控點一下顯示，報讀軟體從 aria-describedby 念出原因。
 * 原生停用本來做掉的事（Enter、Space、點擊沒反應也不往外傳）由元件自己做，這裡逐項測（Pattern 46）。
 * 強制色彩、真的 Tab、真的滑鼠由 scripts/check-disabled-reason.mjs 在範例網站上用 Chromium、WebKit 量。
 */
@Component({
  standalone: true,
  imports: [ButtonComponent],
  template: `
    <div class="outer" (keydown)="outerKeys = outerKeys + 1">
      <app-button class="ctl" text="匯入" [disabled]="disabled" [disabledReason]="reason" [loading]="loading" loadingLabel="匯入中"
        [clickableWhenDisabled]="clickableWhenDisabled" [disabledMessage]="'紅色提示'"
        (btnClick)="clicks = clicks + 1" (disabledClick)="disabledClicks = disabledClicks + 1"
        (click)="hostClicks = hostClicks + 1"></app-button>
    </div>
    <button class="other" type="button">其他</button>
  `,
})
class HostComponent {
  disabled = true;
  reason = '請先選擇來源';
  loading = false;
  clickableWhenDisabled = false;
  clicks = 0;
  disabledClicks = 0;
  hostClicks = 0;
  outerKeys = 0;
}

describe('ButtonComponent — disabledReason（停用原因）', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [{ provide: ComponentFixtureAutoDetect, useValue: true }],
    }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
    document.querySelectorAll('app-tooltip-portal').forEach((n) => n.remove());
  });

  const btn = () => (fixture.nativeElement as HTMLElement).querySelector('app-button button.btn') as HTMLButtonElement;
  const portal = () => document.querySelector('app-tooltip-portal') as HTMLElement | null;
  /** 讓「最後一次操作」變成鍵盤或滑鼠（menu-context 在 document 捕獲階段聽） */
  const lastInput = (kind: 'keyboard' | 'pointer') => {
    if (kind === 'keyboard') document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true }));
    else document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true }));
  };
  const set = (patch: Partial<HostComponent>) => {
    Object.assign(host, patch);
    fixture.detectChanges();
  };

  it('B1 停用＋原因：不設原生 disabled，改用 aria-disabled，Tab 停得到', () => {
    expect(btn().disabled).toBeFalse();
    expect(btn().getAttribute('aria-disabled')).toBe('true');
    expect(btn().tabIndex).toBe(0);
    expect(btn().classList.contains('btn--reason')).toBeTrue();
  });

  it('B2 滑過 300ms 後顯示原因，移開就關', fakeAsync(() => {
    btn().dispatchEvent(new MouseEvent('mouseenter'));
    tick(299);
    expect(portal()).toBeNull();
    tick(1);
    expect(portal()?.textContent?.trim()).toBe('請先選擇來源');
    btn().dispatchEvent(new MouseEvent('mouseleave'));
    tick();
    expect(portal()).toBeNull();
  }));

  it('B3 最後一次操作是鍵盤時拿到焦點：顯示原因；失焦就關', fakeAsync(() => {
    lastInput('keyboard');
    btn().focus();
    tick(300);
    expect(portal()?.textContent?.trim()).toBe('請先選擇來源');
    btn().blur();
    tick();
    expect(portal()).toBeNull();
  }));

  it('B4 最後一次操作是滑鼠時程式把焦點放上來：不顯示（沒滑過不跳）', fakeAsync(() => {
    lastInput('pointer');
    btn().focus();
    tick(300);
    expect(portal()).toBeNull();
    expect(document.activeElement).toBe(btn());
  }));

  it('B6 aria-describedby 指向原因文字，名稱不變', () => {
    const id = btn().getAttribute('aria-describedby');
    expect(id).toBeTruthy();
    const desc = document.getElementById(id!)!;
    expect(desc.textContent?.trim()).toBe('請先選擇來源');
    expect(desc.getAttribute('aria-hidden')).toBe('true');
    // 原因放在按鈕外面，不算進按鈕名稱
    expect(btn().contains(desc)).toBeFalse();
    expect(btn().textContent?.trim()).toBe('匯入');
  });

  it('B7 點擊：不送 btnClick、不送 disabledClick，寫在 app-button 上的 (click) 也收不到', () => {
    btn().click();
    expect(host.clicks).toBe(0);
    expect(host.disabledClicks).toBe(0);
    expect(host.hostClicks).toBe(0);
  });

  it('B8 Enter、Space、按住的連發：不送 btnClick，也不往外層傳；預設動作擋掉', () => {
    for (const init of [{ key: 'Enter' }, { key: ' ' }, { key: 'Enter', repeat: true }]) {
      const ev = new KeyboardEvent('keydown', { ...init, bubbles: true, cancelable: true });
      btn().dispatchEvent(ev);
      expect(ev.defaultPrevented).withContext(init.key).toBeTrue();
    }
    expect(host.outerKeys).toBe(0);
    expect(host.clicks).toBe(0);
  });

  it('B8b 其他按鍵（Tab、Esc）照常往外傳', () => {
    btn().dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    btn().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(host.outerKeys).toBe(2);
  });

  it('B5 提示框開著按 Esc：提示框關掉，焦點留在按鈕上', fakeAsync(() => {
    lastInput('keyboard');
    btn().focus();
    tick(300);
    expect(portal()).not.toBeNull();
    btn().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    tick();
    expect(portal()).toBeNull();
    expect(document.activeElement).toBe(btn());
  }));

  it('B10 提示框開著時改成啟用：提示框關掉、describedby 拿掉，點了會送 btnClick', fakeAsync(() => {
    btn().dispatchEvent(new MouseEvent('mouseenter'));
    tick(300);
    expect(portal()).not.toBeNull();
    set({ disabled: false });
    tick();
    expect(portal()).toBeNull();
    expect(btn().hasAttribute('aria-describedby')).toBeFalse();
    expect(btn().hasAttribute('aria-disabled')).toBeFalse();
    btn().click();
    expect(host.clicks).toBe(1);
  }));

  it('B11 焦點在按鈕上時由啟用變停用：焦點留在按鈕上，不掉到 body', async () => {
    set({ disabled: false });
    btn().focus();
    set({ disabled: true });
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    expect(document.activeElement).toBe(btn());
  });

  it('B12 只設原因、沒停用：一般按鈕，沒有提示框也沒有 describedby', fakeAsync(() => {
    set({ disabled: false });
    expect(btn().hasAttribute('aria-describedby')).toBeFalse();
    btn().dispatchEvent(new MouseEvent('mouseenter'));
    tick(300);
    expect(portal()).toBeNull();
    btn().click();
    expect(host.clicks).toBe(1);
  }));

  it('B13 只停用、沒原因：照舊原生停用（Tab 跳過），行為不變', fakeAsync(() => {
    set({ reason: '' });
    expect(btn().disabled).toBeTrue();
    expect(btn().hasAttribute('aria-disabled')).toBeFalse();
    expect(btn().hasAttribute('aria-describedby')).toBeFalse();
    expect(btn().classList.contains('btn--reason')).toBeFalse();
  }));

  it('B14 同時設了 clickableWhenDisabled：以原因為準，點了不跳紅色提示、不送 disabledClick，開發模式警告', () => {
    const warn = spyOn(console, 'warn');
    set({ clickableWhenDisabled: true });
    expect(warn).toHaveBeenCalledWith(jasmine.stringMatching('disabledReason 與 clickableWhenDisabled'));
    btn().click();
    fixture.detectChanges();
    expect(host.disabledClicks).toBe(0);
    expect(document.querySelector('app-form-error-portal')).toBeNull();
    expect(btn().getAttribute('aria-disabled')).toBe('true');
  });

  it('B14b 開發模式警告只出一次：之後改原因、改停用都不再警告', () => {
    const warn = spyOn(console, 'warn');
    set({ clickableWhenDisabled: true });
    set({ reason: '請先選擇日期' });
    set({ disabled: false });
    set({ disabled: true });
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('B14 對照組：沒有原因的「停用但可點」點了照舊跳紅色提示（證明上一條量得到紅色提示）', () => {
    set({ reason: '', clickableWhenDisabled: true });
    btn().click();
    fixture.detectChanges();
    expect(host.disabledClicks).toBe(1);
    expect(document.querySelector('app-form-error-portal')).not.toBeNull();
    document.querySelectorAll('app-form-error-portal').forEach((n) => n.remove());
  });

  it('B14c 「停用但可點」點過跳出紅色提示後，使用端補上原因：紅色提示收掉，改成滑過顯示原因', () => {
    set({ reason: '', clickableWhenDisabled: true });
    btn().click();
    fixture.detectChanges();
    expect(document.querySelector('app-form-error-portal')).not.toBeNull();
    spyOn(console, 'warn');
    set({ reason: '請先選擇來源' });
    expect(document.querySelector('app-form-error-portal')).toBeNull();
    document.querySelectorAll('app-form-error-portal').forEach((n) => n.remove());
  });

  it('B15 停用＋原因＋處理中：不顯示原因，焦點照樣停得到；照處理中（aria-busy、念 loadingLabel），點擊、Enter、Space 沒反應', fakeAsync(() => {
    set({ loading: true });
    expect(btn().disabled).toBeFalse();
    expect(btn().getAttribute('aria-disabled')).toBe('true');
    expect(btn().getAttribute('aria-busy')).toBe('true');
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="status"]')!.textContent!.trim()).toBe('匯入中');
    btn().click();
    for (const k of ['Enter', ' ']) btn().dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(host.clicks).toBe(0);
    expect(host.disabledClicks).toBe(0);
    expect(btn().hasAttribute('aria-describedby')).toBeFalse();
    // 報讀用的原因文字也不放（沒有 describedby 指它，留著只是多一個空元素）
    expect((fixture.nativeElement as HTMLElement).querySelector('[id^="app-button-reason-"]')).toBeNull();
    btn().dispatchEvent(new MouseEvent('mouseenter'));
    tick(300);
    expect(portal()).toBeNull();
  }));

  it('B17 沒設原因的一般按鈕：滑過、拿到焦點、點一下都不回到 Angular（不跑變更偵測）', fakeAsync(() => {
    set({ disabled: false, reason: '' });
    const zone = TestBed.inject(NgZone);
    let unstable = 0;
    const sub = zone.onUnstable.subscribe(() => unstable++);
    btn().dispatchEvent(new MouseEvent('mouseenter'));
    btn().dispatchEvent(new MouseEvent('mouseleave'));
    btn().dispatchEvent(new FocusEvent('focus'));
    btn().dispatchEvent(new PointerEvent('pointerup', { pointerType: 'touch', bubbles: true }));
    sub.unsubscribe();
    expect(unstable).toBe(0);
  }));

  it('B18 焦點（鍵盤）在按鈕上時才變成停用＋原因：不用移走再回來，接著顯示原因', fakeAsync(() => {
    set({ disabled: false });
    lastInput('keyboard');
    btn().focus();
    tick(300);
    expect(portal()).toBeNull();
    set({ disabled: true });
    tick(300);
    expect(portal()?.textContent?.trim()).toBe('請先選擇來源');
    btn().blur();
    tick();
  }));

  it('B19 停用＋原因＋處理中、焦點在按鈕上：處理結束時接著顯示原因', fakeAsync(() => {
    set({ loading: true });
    lastInput('keyboard');
    btn().focus();
    tick(300);
    expect(portal()).toBeNull();
    set({ loading: false });
    tick(300);
    expect(portal()?.textContent?.trim()).toBe('請先選擇來源');
    btn().blur();
    tick();
  }));

  it('B20 提示框開著按 Esc：只關提示框，這次按鍵不往外傳（外層對話框不會跟著關）；再按一次才往外傳', fakeAsync(() => {
    let outer = 0;
    const onDoc = (e: KeyboardEvent) => { if (e.key === 'Escape') outer++; };
    document.addEventListener('keydown', onDoc);
    try {
      lastInput('keyboard');
      btn().focus();
      tick(300);
      expect(portal()).not.toBeNull();
      btn().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      tick();
      expect(portal()).toBeNull();
      expect(outer).toBe(0);
      btn().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(outer).toBe(1);
    } finally {
      document.removeEventListener('keydown', onDoc);
    }
  }));

  it('B21 停用＋原因時按住 Space，改成啟用後才放開：放開不算點一下（擋掉預設動作）；沒按住的放開照常（對照）', () => {
    btn().focus();
    btn().dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    set({ disabled: false });
    const up = new KeyboardEvent('keyup', { key: ' ', bubbles: true, cancelable: true });
    btn().dispatchEvent(up);
    expect(up.defaultPrevented).toBeTrue();
    const again = new KeyboardEvent('keyup', { key: ' ', bubbles: true, cancelable: true });
    btn().dispatchEvent(again);
    expect(again.defaultPrevented).toBeFalse();
    expect(host.clicks).toBe(0);
  });

  describe('B22 手指點過按鈕、之後才變成停用＋原因（2026-12-17 第 3 輪，使用者選甲：不自己跳出來，再點一下才顯示）', () => {
    const touchOn = (el: Element) => {
      el.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
      el.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'touch', bubbles: true }));
    };
    /** 手指點過：:hover 會黏在最後點的地方（觸控沒有「移開」） */
    const tapped = () => {
      touchOn(btn());
      const real = btn().matches.bind(btn());
      spyOn(btn(), 'matches').and.callFake((sel: string) => sel === ':hover' || real(sel));
    };

    it('啟用時點過、按下後變成停用＋原因：不自己跳出來；再點一下才顯示，點別處就關', fakeAsync(() => {
      set({ disabled: false });
      tapped();
      set({ disabled: true });
      tick(300);
      expect(portal()).toBeNull();
      touchOn(btn());
      expect(portal()?.textContent?.trim()).toBe('請先選擇來源');
      touchOn((fixture.nativeElement as HTMLElement).querySelector('.other')!);
      tick();
      expect(portal()).toBeNull();
    }));

    it('點過之後按了鍵（iPad 外接鍵盤、焦點移到輸入框打字）才變成停用：一樣不跳出來', fakeAsync(() => {
      set({ disabled: false });
      tapped();
      lastInput('keyboard');
      set({ disabled: true });
      tick(300);
      expect(portal()).toBeNull();
    }));

    it('停用＋原因＋處理中時點過、處理結束：一樣不跳出來；再點一下才顯示，4 秒後關', fakeAsync(() => {
      set({ loading: true });
      tapped();
      set({ loading: false });
      tick(300);
      expect(portal()).toBeNull();
      touchOn(btn());
      expect(portal()).not.toBeNull();
      tick(4000);
      expect(portal()).toBeNull();
    }));
  });

  it('B23 滑鼠點了按鈕、停著不動時才變成停用＋原因（電腦）：照滑過接著顯示，移開就關', fakeAsync(() => {
    set({ disabled: false });
    lastInput('pointer');
    const real = btn().matches.bind(btn());
    spyOn(btn(), 'matches').and.callFake((sel: string) => sel === ':hover' || real(sel));
    set({ disabled: true });
    tick(300);
    expect(portal()?.textContent?.trim()).toBe('請先選擇來源');
    btn().dispatchEvent(new MouseEvent('mouseleave'));
    tick();
    expect(portal()).toBeNull();
  }));

  describe('B16 觸控（2026-12-16 使用者選 A：點一下顯示）', () => {
    const tap = (el: Element) => {
      el.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
      el.dispatchEvent(new PointerEvent('pointerup', { pointerType: 'touch', bubbles: true }));
    };

    it('點一下立刻顯示（不等 300ms），標成觸控也要顯示；4 秒後自動關', fakeAsync(() => {
      tap(btn());
      expect(portal()).not.toBeNull();
      expect(portal()!.classList.contains('tooltip-portal--touch')).toBeTrue();
      tick(TOOLTIP_TAP_HIDE_MS - 1);
      expect(portal()).not.toBeNull();
      tick(1);
      expect(portal()).toBeNull();
    }));

    it('點到別的地方就關', fakeAsync(() => {
      tap(btn());
      expect(portal()).not.toBeNull();
      tap((fixture.nativeElement as HTMLElement).querySelector('.other')!);
      tick();
      expect(portal()).toBeNull();
      tick(TOOLTIP_TAP_HIDE_MS);
    }));

    it('再點一次同一顆：重新計時，提示框不會先關再開', fakeAsync(() => {
      tap(btn());
      const first = portal();
      tick(3000);
      tap(btn());
      expect(portal()).toBe(first);
      expect(document.querySelectorAll('app-tooltip-portal').length).toBe(1);
      tick(3000);
      expect(portal()).not.toBeNull();
      tick(1000);
      expect(portal()).toBeNull();
    }));

    it('「點到別的地方」的監聽：點幾次都只加一個，關掉後拿掉', fakeAsync(() => {
      // 「最後一次操作」的整頁監聽在 menu-context 載入時就裝好了（不會在這裡加）；
      // 定位服務的整頁監聽用物件參數（{ capture: true }），這裡只算提示框自己用 true 加的
      lastInputModality();
      const added: EventListenerOrEventListenerObject[] = [];
      const removed: EventListenerOrEventListenerObject[] = [];
      const add = document.addEventListener.bind(document);
      const remove = document.removeEventListener.bind(document);
      spyOn(document, 'addEventListener').and.callFake(((type: string, fn: EventListenerOrEventListenerObject, opts?: boolean | AddEventListenerOptions) => {
        if (type === 'pointerdown' && opts === true) added.push(fn);
        add(type, fn, opts);
      }) as typeof document.addEventListener);
      spyOn(document, 'removeEventListener').and.callFake(((type: string, fn: EventListenerOrEventListenerObject, opts?: boolean | EventListenerOptions) => {
        if (type === 'pointerdown' && opts === true) removed.push(fn);
        remove(type, fn, opts);
      }) as typeof document.removeEventListener);
      tap(btn());
      const afterFirst = added.length;
      expect(afterFirst).toBe(1);
      tap(btn());
      tap(btn());
      expect(added.length).toBe(afterFirst);
      tap((fixture.nativeElement as HTMLElement).querySelector('.other')!);
      tick();
      expect(portal()).toBeNull();
      expect(added.filter((fn) => !removed.includes(fn))).toEqual([]);
      tick(TOOLTIP_TAP_HIDE_MS);
    }));

    it('點開後按 Esc 關掉，再滑過打開：原本 4 秒的計時不會把滑過的提示框關掉', fakeAsync(() => {
      tap(btn());
      tick(1000);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      tick();
      expect(portal()).toBeNull();
      btn().dispatchEvent(new MouseEvent('mouseenter'));
      tick(300);
      expect(portal()).not.toBeNull();
      tick(TOOLTIP_TAP_HIDE_MS);
      expect(portal()).not.toBeNull();
      btn().dispatchEvent(new MouseEvent('mouseleave'));
      tick();
    }));

    it('滑鼠的 pointerup 不算點一下（照舊等 300ms 滑過）', fakeAsync(() => {
      btn().dispatchEvent(new PointerEvent('pointerup', { pointerType: 'mouse', bubbles: true }));
      expect(portal()).toBeNull();
    }));

    it('沒停用時點一下不顯示', fakeAsync(() => {
      set({ disabled: false });
      tap(btn());
      expect(portal()).toBeNull();
    }));
  });
});
