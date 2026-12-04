import { ApplicationRef, Component, NgZone } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DialogComponent } from './dialog.component';

/**
 * 鍵盤監聽效能（2026-12-04）：app-dialog 只在打開時聽 document 的 keydown，聽在 Angular 的 zone 外，
 * 只有按 Esc 才回到 zone。關著的對話框、或打開時按一般的鍵，都不能讓整個 app 跑變更檢查（ApplicationRef.tick）。
 * 平台的大頁面底下掛著幾十個對話框，原本每按一個鍵就放大成幾十次變更檢查。
 */

/** 兩層對話框。upperFirst=true 時，上層在範本裡寫在前面（先建立），但較晚打開 */
@Component({
  standalone: true,
  imports: [DialogComponent],
  template: `
    @if (upperFirst) {
      <app-dialog class="upper" [isOpen]="upperOpen" header="上層" content="內容" (cancel)="upperOpen = false; log.push('upper')"></app-dialog>
      <app-dialog class="lower" [isOpen]="lowerOpen" header="下層" content="內容" (cancel)="lowerOpen = false; log.push('lower')"></app-dialog>
    } @else {
      <app-dialog class="lower" [isOpen]="lowerOpen" header="下層" content="內容" (cancel)="lowerOpen = false; log.push('lower')"></app-dialog>
      <app-dialog class="upper" [isOpen]="upperOpen" header="上層" content="內容" (cancel)="upperOpen = false; log.push('upper')"></app-dialog>
    }
  `,
})
class KeydownHostComponent {
  upperFirst = false;
  lowerOpen = false;
  upperOpen = false;
  log: string[] = [];
}

/**
 * 按 Esc 時「打開」確認對話框的頁面（例：平台的新增案件精靈，按 Esc 先問要不要放棄）。
 * 這裡故意不呼叫 stopImmediatePropagation，看同一顆 Esc 會不會傳到剛打開的對話框、讓它自己取消。
 */
@Component({
  standalone: true,
  imports: [DialogComponent],
  host: { '(document:keydown)': 'onKey($event)' },
  template: `<app-dialog [isOpen]="confirmOpen" header="要放棄嗎" content="內容" (cancel)="confirmOpen = false; log.push('cancel')"></app-dialog>`,
})
class EscOpensDialogHostComponent {
  confirmOpen = false;
  log: string[] = [];
  onKey(e: KeyboardEvent): void {
    if (e.key === 'Escape' && !this.confirmOpen) this.confirmOpen = true;
  }
}

/**
 * 把測試的畫面接到整個 app 的變更檢查（ApplicationRef）上，跟真的 app 一樣。
 * 沒接的話，同一次按鍵派發給好幾個監聽時，監聽之間不會更新畫面：上層關掉後下層還不知道自己變成最上層，
 * 「監聽在建立時就掛」的舊寫法也會綠，測試鎖不住監聽的順序。
 */
function attachToApp(fixture: ComponentFixture<unknown>): void {
  TestBed.inject(ApplicationRef).attachView(fixture.componentRef.hostView);
}

describe('DialogComponent — 被 Esc 打開的對話框，不會被同一顆 Esc 關掉', () => {
  it('頁面在 Esc 時打開對話框（沒有 stopImmediatePropagation）→ 對話框打開後留著、沒有送出 cancel', async () => {
    await TestBed.configureTestingModule({ imports: [EscOpensDialogHostComponent] }).compileComponents();
    const fixture = TestBed.createComponent(EscOpensDialogHostComponent);
    const appRef = TestBed.inject(ApplicationRef);
    attachToApp(fixture);
    document.body.appendChild(fixture.nativeElement);
    try {
      fixture.detectChanges();
      appRef.tick();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
      fixture.detectChanges();
      appRef.tick();
      await fixture.whenStable();
      expect(fixture.componentInstance.log).toEqual([]);
      expect(fixture.componentInstance.confirmOpen).toBeTrue();
    } finally {
      fixture.destroy();
      (fixture.nativeElement as HTMLElement).remove();
    }
  });
});

describe('DialogComponent — 鍵盤監聽效能（只在打開時聽、在 zone 外）', () => {
  let fixture: ComponentFixture<KeydownHostComponent>;
  let host: KeydownHostComponent;
  let appRef: ApplicationRef;
  let tickSpy: jasmine.Spy;

  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const press = (key: string, init: KeyboardEventInit = {}): KeyboardEvent => {
    const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
    document.dispatchEvent(e);
    return e;
  };

  async function settle(): Promise<void> {
    fixture.detectChanges();
    appRef.tick();
    await wait(0);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  async function render(patch: Partial<KeydownHostComponent> = {}): Promise<void> {
    fixture = TestBed.createComponent(KeydownHostComponent);
    host = fixture.componentInstance;
    Object.assign(host, patch);
    document.body.appendChild(fixture.nativeElement);
    await settle();
  }

  /** 從這裡開始數變更檢查次數 */
  function countTicks(): void {
    tickSpy.calls.reset();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [KeydownHostComponent] }).compileComponents();
    appRef = TestBed.inject(ApplicationRef);
    tickSpy = spyOn(appRef, 'tick').and.callThrough();
  });

  afterEach(() => {
    fixture?.destroy();
    (fixture?.nativeElement as HTMLElement | undefined)?.remove();
  });

  it('量法對照：在 Angular 的 zone 裡掛 document keydown，按 a 會觸發變更檢查（證明這個量法量得到）', async () => {
    await render();
    const zone = TestBed.inject(NgZone);
    const noop = (): void => undefined;
    zone.run(() => document.addEventListener('keydown', noop));
    try {
      countTicks();
      press('a');
      expect(tickSpy).toHaveBeenCalled();
    } finally {
      document.removeEventListener('keydown', noop);
    }
  });

  it('關著：在 document 按 a 不觸發變更檢查', async () => {
    await render();
    countTicks();
    press('a');
    press('Enter');
    expect(tickSpy).not.toHaveBeenCalled();
  });

  it('打開過又關掉：按 a、按 Esc 都不觸發變更檢查（關閉時監聽已經拿掉）', async () => {
    await render({ lowerOpen: true });
    host.lowerOpen = false;
    await settle();
    await wait(300);
    countTicks();
    press('a');
    press('Escape');
    expect(tickSpy).not.toHaveBeenCalled();
    expect(host.log).toEqual([]);
  });

  it('打開：按 a 也不觸發變更檢查（監聽在 zone 外，不是 Esc 不回 zone）', async () => {
    await render({ lowerOpen: true });
    countTicks();
    press('a');
    expect(tickSpy).not.toHaveBeenCalled();
  });

  it('打開時按 Esc：送出 cancel 一次、擋掉瀏覽器預設行為，並回到 zone 跑變更檢查', async () => {
    await render({ lowerOpen: true });
    countTicks();
    const e = press('Escape');
    expect(host.log).toEqual(['lower']);
    expect(e.defaultPrevented).toBeTrue();
    expect(tickSpy).toHaveBeenCalled();
  });

  it('關著時按 Esc：沒有反應', async () => {
    await render();
    const e = press('Escape');
    expect(host.log).toEqual([]);
    expect(e.defaultPrevented).toBeFalse();
  });

  it('退場動畫中（關閉後 250ms 內）按 Esc：不會再送出 cancel', async () => {
    await render({ lowerOpen: true });
    host.lowerOpen = false;
    await settle();
    expect(document.querySelector('app-dialog.lower .dialog-card')).withContext('前提：還在退場動畫中').not.toBeNull();
    press('Escape');
    expect(host.log).toEqual([]);
    await wait(300);
  });

  it('退場中又打開：監聽重新掛上，按 Esc 送出一次 cancel', async () => {
    await render({ lowerOpen: true });
    host.lowerOpen = false;
    await settle();
    host.lowerOpen = true;
    await settle();
    press('Escape');
    expect(host.log).toEqual(['lower']);
  });

  it('兩層都開，按一次 Esc 只跑一次變更檢查（下層不是最上層，不回 zone）', async () => {
    await render({ lowerOpen: true, upperOpen: true });
    countTicks();
    press('Escape');
    expect(host.log).toEqual(['upper']);
    expect(tickSpy.calls.count()).toBe(1);
  });

  // 注音、拼音選字中按 Esc 是取消選字：真的 KeyboardEvent 帶 isComposing，或 Safari 的 keyCode 229
  for (const [what, init] of [
    ['isComposing', { isComposing: true }],
    ['keyCode 229，Safari', { keyCode: 229 } as KeyboardEventInit],
  ] as Array<[string, KeyboardEventInit]>) {
    it(`注音選字中按 Esc（${what}）：不送出 cancel、不擋預設、不跑變更檢查；選完字再按 Esc 才關`, async () => {
      await render({ lowerOpen: true });
      attachToApp(fixture);
      await settle();
      countTicks();
      const e = press('Escape', init);
      expect(e.isComposing || e.keyCode === 229).withContext('前提：事件真的帶著選字中的標記').toBeTrue();
      expect(tickSpy).withContext('選字中的 Esc 不回 zone').not.toHaveBeenCalled();
      expect(e.defaultPrevented).toBeFalse();
      await settle();
      expect(host.log).toEqual([]);
      expect(host.lowerOpen).toBeTrue();
      press('Escape');
      await settle();
      expect(host.log).toEqual(['lower']);
    });
  }

  for (const upperFirst of [false, true]) {
    it(`兩層都開，按一次 Esc 只關最上層（上層${upperFirst ? '先' : '後'}建立、後打開）`, async () => {
      await render({ upperFirst, lowerOpen: true });
      attachToApp(fixture);
      host.upperOpen = true;
      await settle();
      press('Escape');
      await settle();
      expect(host.log).toEqual(['upper']);
      expect(host.lowerOpen).toBeTrue();
      // 再按一次才關下層
      press('Escape');
      await settle();
      expect(host.log).toEqual(['upper', 'lower']);
    });
  }

  it('關閉當下：打開時掛上的 keydown 監聽就拿掉了（不用等到銷毀）', async () => {
    // 只記冒泡階段的 keydown：這個元件聽冒泡階段；CDK 的輸入方式偵測一直掛在捕獲階段，不算在內
    const capture = (opts?: boolean | EventListenerOptions) => (typeof opts === 'boolean' ? opts : !!opts?.capture);
    const added: EventListenerOrEventListenerObject[] = [];
    const removed: EventListenerOrEventListenerObject[] = [];
    const origAdd = document.addEventListener.bind(document);
    const origRemove = document.removeEventListener.bind(document);
    spyOn(document, 'addEventListener').and.callFake(((type: string, fn: EventListenerOrEventListenerObject, opts?: boolean | AddEventListenerOptions) => {
      if (type === 'keydown' && !capture(opts)) added.push(fn);
      origAdd(type, fn, opts);
    }) as typeof document.addEventListener);
    spyOn(document, 'removeEventListener').and.callFake(((type: string, fn: EventListenerOrEventListenerObject, opts?: boolean | EventListenerOptions) => {
      if (type === 'keydown' && !capture(opts)) removed.push(fn);
      origRemove(type, fn, opts);
    }) as typeof document.removeEventListener);

    await render({ lowerOpen: true });
    expect(added.length).withContext('打開時有掛監聽').toBe(1);
    host.lowerOpen = false;
    await settle();
    expect(removed).withContext('關閉時拿掉的是打開時掛的那一個').toEqual(added);
  });

  it('銷毀後：按 Esc 沒有反應，掛上去的 keydown 監聽都拿掉了', async () => {
    // 只記冒泡階段的 keydown：對話框聽冒泡階段；CDK 的輸入方式偵測一直掛在捕獲階段，不算在內
    const capture = (opts?: boolean | EventListenerOptions) => (typeof opts === 'boolean' ? opts : !!opts?.capture);
    const added: EventListenerOrEventListenerObject[] = [];
    const removed: EventListenerOrEventListenerObject[] = [];
    const origAdd = document.addEventListener.bind(document);
    const origRemove = document.removeEventListener.bind(document);
    spyOn(document, 'addEventListener').and.callFake(((type: string, fn: EventListenerOrEventListenerObject, opts?: boolean | AddEventListenerOptions) => {
      if (type === 'keydown' && !capture(opts)) added.push(fn);
      origAdd(type, fn, opts);
    }) as typeof document.addEventListener);
    spyOn(document, 'removeEventListener').and.callFake(((type: string, fn: EventListenerOrEventListenerObject, opts?: boolean | EventListenerOptions) => {
      if (type === 'keydown' && !capture(opts)) removed.push(fn);
      origRemove(type, fn, opts);
    }) as typeof document.removeEventListener);

    await render({ lowerOpen: true, upperOpen: true });
    fixture.destroy();
    press('Escape');
    expect(host.log).toEqual([]);
    expect(added.length).withContext('打開時有掛監聽').toBeGreaterThan(0);
    expect(added.filter((fn) => !removed.includes(fn)).length).withContext('每個掛上去的都拿掉').toBe(0);
  });
});
