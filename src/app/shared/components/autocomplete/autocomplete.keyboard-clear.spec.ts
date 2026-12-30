import { Component, HostListener } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { COALESCING_PROVIDERS, attachWithAutoDetect, waitFrames } from '../../testing/coalescing';
import { AutocompleteComponent, AutocompleteOption } from './autocomplete.component';

@Component({
  standalone: true,
  imports: [AutocompleteComponent],
  // 767px 以下移除鈕是隱藏的（iOS 的問題，見元件 scss），測試視窗可能比它窄，這裡一律顯示
  styles: [':host ::ng-deep .autocomplete-chip__remove { display: flex !important; }'],
  template: `
    <app-autocomplete [options]="options" [value]="value" [disabled]="disabled"
      (selectionChange)="value = $event; changes = changes + 1"></app-autocomplete>
    <button class="after">後面的按鈕</button>
  `,
})
class HostComponent {
  options: AutocompleteOption[] = ['甲', '乙', '丙', '丁'].map((label) => ({ label, value: label }));
  value = this.options.slice(0, 3);
  disabled = false;
  changes = 0;
  outerEnters = 0;
  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent): void {
    if (e.key === 'Enter') this.outerEnters++;
  }
}

describe('AutocompleteComponent — 用鍵盤、報讀軟體按「移除」和「清除全部」', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  const q = <T extends HTMLElement>(sel: string) => (fixture.nativeElement as HTMLElement).querySelector<T>(sel);
  const input = () => q<HTMLInputElement>('.autocomplete-input')!;
  const clear = () => q<HTMLButtonElement>('.autocomplete-clear');
  const remove = (label: string) => q<HTMLButtonElement>(`[aria-label="移除 ${label}"]`);
  const labels = () => host.value.map((o) => o.label).join('');
  const panel = () => document.querySelector('app-autocomplete-panel');
  const wait = async (ms: number) => { await new Promise((r) => setTimeout(r, ms)); fixture.detectChanges(); };
  const settle = async () => { fixture.detectChanges(); await waitFrames(3); fixture.detectChanges(); };
  /** 鍵盤和報讀軟體按按鈕：只有 click、沒有 mousedown，detail 是 0（HTMLElement.click() 就是這樣） */
  const pressButton = async (el: HTMLElement) => { el.click(); await settle(); };
  const mouse = async (el: HTMLElement) => {
    el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, detail: 1 }));
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    await settle();
  };

  beforeEach(() => {
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  });

  afterEach(() => {
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
  });

  it('移除：拿掉那一項，焦點移到下一項的移除鈕；拿掉最後一項時移到前一項；都拿完移到輸入框', async () => {
    remove('乙')!.focus();
    await pressButton(remove('乙')!);
    expect(labels()).toBe('甲丙');
    expect(document.activeElement).toBe(remove('丙'));
    expect(panel()).withContext('不會順便打開下拉').toBeNull();
    await pressButton(remove('丙')!);
    expect(document.activeElement).toBe(remove('甲'));
    await pressButton(remove('甲')!);
    expect(labels()).toBe('');
    expect(document.activeElement).toBe(input());
  });

  it('清除全部：從輸入框移過去後不會消失、下拉收起；按下後全部清掉，焦點回輸入框', async () => {
    input().focus();
    fixture.detectChanges();
    expect(panel()).withContext('前提：聚焦會打開下拉').not.toBeNull();
    clear()!.focus();
    await wait(200);
    expect(clear()).withContext('還在').not.toBeNull();
    expect(document.activeElement).toBe(clear());
    expect(panel()).withContext('下拉收起').toBeNull();
    await pressButton(clear()!);
    expect(labels()).toBe('');
    expect(host.changes).toBe(1);
    expect(document.activeElement).toBe(input());
    await wait(200);
    expect(panel()).withContext('焦點回輸入框，下拉照常打開').not.toBeNull();
  });

  it('移到清除全部後馬上按下：前一次失焦的計時不會把剛打開的下拉關掉', async () => {
    input().focus();
    fixture.detectChanges();
    clear()!.focus();
    await pressButton(clear()!);
    await wait(200);
    expect(document.activeElement).toBe(input());
    expect(panel()).not.toBeNull();
  });

  it('從清除全部移到元件外面：清除全部收起', async () => {
    input().focus();
    fixture.detectChanges();
    clear()!.focus();
    await wait(200);
    q('.after')!.focus();
    await wait(200);
    expect(clear()).toBeNull();
  });

  it('按住 Enter 不放：只移除一項，連發不往下刪、也不傳到外層；放開後恢復', async () => {
    const enter = (repeat: boolean) => document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', repeat, bubbles: true, cancelable: true }));
    remove('甲')!.focus();
    await pressButton(remove('甲')!);
    expect(enter(true)).withContext('連發的預設動作取消').toBeFalse();
    expect(host.outerEnters).toBe(0);
    expect(labels()).toBe('乙丙');
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
    expect(enter(false)).toBeTrue();
    expect(host.outerEnters).toBe(1);
  });

  it('滑鼠照舊：按一下只處理一次', async () => {
    await mouse(remove('甲')!);
    expect(labels()).toBe('乙丙');
    expect(host.changes).toBe(1);
    input().focus();
    fixture.detectChanges();
    await mouse(clear()!);
    expect(labels()).toBe('');
    expect(host.changes).toBe(2);
  });

  it('停用時：移除鈕不能按，Tab 也移不過去', async () => {
    host.disabled = true;
    fixture.detectChanges();
    expect(remove('甲')!.disabled).toBeTrue();
    await pressButton(remove('甲')!);
    await mouse(remove('甲')!);
    expect(labels()).toBe('甲乙丙');
  });

  it('清除全部顯示時欄位變成停用：清除全部收起，按下去也不會清', async () => {
    input().focus();
    fixture.detectChanges();
    const btn = clear()!;
    host.disabled = true;
    fixture.detectChanges();
    expect(clear()).toBeNull();
    await pressButton(btn);
    expect(labels()).toBe('甲乙丙');
  });

  it('停用時直接呼叫 clearAll：不清、不通知（按鈕已經收起，這裡守的是方法本身）', () => {
    host.disabled = true;
    fixture.detectChanges();
    const component = fixture.debugElement.query(By.directive(AutocompleteComponent)).componentInstance as AutocompleteComponent;
    component.clearAll(new MouseEvent('mousedown', { cancelable: true }));
    fixture.detectChanges();
    expect(labels()).toBe('甲乙丙');
    expect(host.changes).toBe(0);
  });

  it('停用的移除鈕：游標是禁止', () => {
    host.disabled = true;
    fixture.detectChanges();
    expect(getComputedStyle(remove('甲')!).cursor).toBe('not-allowed');
  });
});

/** 使用端每次畫面更新都給新的物件（例如在 getter 裡 map），內容一樣 */
@Component({
  standalone: true,
  imports: [AutocompleteComponent],
  styles: [':host ::ng-deep .autocomplete-chip__remove { display: flex !important; }'],
  template: `<app-autocomplete [options]="[]" [value]="value" (selectionChange)="onChange($event)"></app-autocomplete>`,
})
class FreshValueHostComponent {
  labels = ['甲', '乙', '丙'];
  changes = 0;
  /** true：不接受修改（例如存檔失敗），畫面上的項目不變 */
  refuse = false;
  get value(): AutocompleteOption[] { return this.labels.map((label) => ({ label, value: label })); }
  onChange(v: AutocompleteOption[]): void {
    this.changes++;
    if (!this.refuse) this.labels = v.map((o) => o.label);
  }
}

describe('AutocompleteComponent — 報讀軟體按按鈕、合併檢查、每次給新資料', () => {
  let fixture: ComponentFixture<FreshValueHostComponent>;
  let host: FreshValueHostComponent;
  let cleanup: () => void;
  const q = <T extends HTMLElement>(sel: string) => (fixture.nativeElement as HTMLElement).querySelector<T>(sel);
  const remove = (label: string) => q<HTMLButtonElement>(`[aria-label="移除 ${label}"]`);
  const clear = () => q<HTMLButtonElement>('.autocomplete-clear');
  const input = () => q<HTMLInputElement>('.autocomplete-input')!;
  /**
   * 報讀軟體按按鈕：瀏覽器在同一個工作裡連續送出 mousedown、mouseup、click。
   * detail：舊版 Safari 是 0，Chrome、Edge、新版 Safari 是 1（跟真的滑鼠一樣，分不出來）
   */
  const pressByScreenReader = async (el: HTMLElement, detail: number) => {
    for (const type of ['mousedown', 'mouseup', 'click']) {
      el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, detail }));
    }
    await waitFrames(4);
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [...COALESCING_PROVIDERS] });
    fixture = TestBed.createComponent(FreshValueHostComponent);
    // 每次都給新物件，開發模式的二次檢查會報錯；正式環境沒有這道檢查
    fixture.componentRef.changeDetectorRef.checkNoChanges = () => {};
    host = fixture.componentInstance;
    cleanup = attachWithAutoDetect(fixture);
  });

  afterEach(() => {
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
    cleanup();
  });

  it('畫面更新、資料換成新物件時，移除鈕上的焦點還在', async () => {
    const btn = remove('乙')!;
    btn.focus();
    fixture.detectChanges();
    await waitFrames(3);
    expect(document.activeElement).toBe(btn);
  });

  it('鍵盤（只有 click）：移除一次，焦點移到下一個', async () => {
    remove('甲')!.focus();
    remove('甲')!.click();
    await waitFrames(4);
    expect(host.labels.join('')).toBe('乙丙');
    expect(host.changes).toBe(1);
    expect(document.activeElement).toBe(remove('乙'));
  });

  it('真的滑鼠：按下和放開隔一段時間，使用端又不接受修改（按鈕還在）時，也只通知一次', async () => {
    host.refuse = true;
    const press = async (btn: HTMLElement) => {
      btn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, detail: 1 }));
      await new Promise((r) => setTimeout(r, 50));
      expect(btn.isConnected).withContext('前提：按鈕還在').toBeTrue();
      btn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
      await waitFrames(3);
    };
    await press(remove('甲')!);
    expect(host.changes).toBe(1);
  });

  for (const detail of [0, 1]) {
    it(`報讀軟體按移除（detail ${detail}）：只處理一次，焦點移到下一個，不打開下拉`, async () => {
      remove('甲')!.focus();
      await pressByScreenReader(remove('甲')!, detail);
      expect(host.labels.join('')).toBe('乙丙');
      expect(host.changes).toBe(1);
      expect(document.activeElement).toBe(remove('乙'));
      expect(document.querySelector('app-autocomplete-panel')).toBeNull();
    });

    it(`報讀軟體按清除全部（detail ${detail}）：只處理一次，焦點回輸入框`, async () => {
      input().focus();
      await waitFrames(2);
      clear()!.focus();
      await pressByScreenReader(clear()!, detail);
      expect(host.labels).toEqual([]);
      expect(host.changes).toBe(1);
      expect(document.activeElement).toBe(input());
    });

    it(`使用端不接受修改（detail ${detail}）：一樣只通知一次`, async () => {
      host.refuse = true;
      remove('甲')!.focus();
      await pressByScreenReader(remove('甲')!, detail);
      expect(host.changes).toBe(1);
    });
  }
});
