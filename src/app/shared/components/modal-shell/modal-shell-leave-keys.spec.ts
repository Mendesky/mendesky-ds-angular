import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalShellComponent } from './modal-shell.component';

/**
 * 淡出期間不接受鍵盤（2026-12-09）。
 *
 * Bug：關閉後卡片還要淡出 0.45 秒，內容停在關閉當下。退場 class 只有 pointer-events:none，
 * 擋得住滑鼠、擋不住鍵盤：焦點若還在卡片裡的輸入框，按 Esc 取消後馬上按 Enter，
 * 輸入框的 Enter 處理照樣跑，把剛取消的東西又送出（平台的分享視窗、拆分視窗都會）。
 *
 * 修法：關閉當下焦點若還在外殼裡就移出，淡出期間卡片設成 inert。
 */
@Component({
  standalone: true,
  imports: [ModalShellComponent],
  template: `
    <button class="outside" type="button">外面的按鈕</button>
    <app-modal-shell [isOpen]="open" ariaLabel="測試視窗" (escapePress)="open = false">
      <input class="field" (keydown.enter)="submits = submits + 1" />
      <button class="inside" type="button">裡面的按鈕</button>
    </app-modal-shell>
  `,
})
class LeaveKeysHostComponent {
  open = false;
  submits = 0;
}

describe('ModalShellComponent — 淡出期間不接受鍵盤', () => {
  let fixture: ComponentFixture<LeaveKeysHostComponent>;
  let host: LeaveKeysHostComponent;

  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const card = () => document.querySelector('.modal-card') as HTMLElement | null;
  const field = () => document.querySelector('.field') as HTMLInputElement;

  /** 對目前有焦點的元素按一個鍵（跟真的鍵盤一樣，送到 document.activeElement） */
  function pressOnFocused(key: string): void {
    const target = (document.activeElement ?? document.body) as HTMLElement;
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  }

  function setOpen(open: boolean): void {
    host.open = open;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [LeaveKeysHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(LeaveKeysHostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
    setOpen(true);
    field().focus();
  });

  afterEach(() => fixture.destroy());

  it('前提：開著時焦點在輸入框，按 Enter 會送出', () => {
    expect(document.activeElement).toBe(field());
    pressOnFocused('Enter');
    expect(host.submits).toBe(1);
    expect(card()!.hasAttribute('inert')).toBeFalse();
  });

  it('關閉後、淡出中：焦點已不在卡片裡，按 Enter 不會送出', () => {
    setOpen(false);
    // 前提：卡片還在、帶退場 class，不然這條在比對空畫面
    expect(card()).not.toBeNull();
    expect(card()!.classList).toContain('modal-card--leaving');

    expect(card()!.contains(document.activeElement)).toBeFalse();
    pressOnFocused('Enter');
    expect(host.submits).toBe(0);
  });

  it('按 Esc 取消後馬上按 Enter：不會送出', () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(host.open).toBeFalse();
    expect(card()!.classList).toContain('modal-card--leaving');

    pressOnFocused('Enter');
    expect(host.submits).toBe(0);
  });

  it('淡出中卡片是 inert：鍵盤、Tab 都進不去', () => {
    setOpen(false);
    expect(card()!.hasAttribute('inert')).toBeTrue();
    // 淡出中程式把焦點放回卡片裡的按鈕：inert 讓它拿不到焦點
    (document.querySelector('.inside') as HTMLButtonElement).focus();
    expect(card()!.contains(document.activeElement)).toBeFalse();
  });

  it('父層在關閉前已把焦點移到別處：不搶回來、也不丟到 body', () => {
    const outside = document.querySelector('.outside') as HTMLButtonElement;
    outside.focus();
    setOpen(false);
    expect(document.activeElement).toBe(outside);
  });

  it('淡出中又打開：卡片不再是 inert，輸入框可以重新聚焦、按 Enter 會送出', async () => {
    setOpen(false);
    await wait(100);
    setOpen(true);
    expect(card()!.hasAttribute('inert')).toBeFalse();
    field().focus();
    expect(document.activeElement).toBe(field());
    pressOnFocused('Enter');
    expect(host.submits).toBe(1);
  });
});
