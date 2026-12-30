import { Component, HostListener } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { waitFrames } from '../../testing/coalescing';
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
});
