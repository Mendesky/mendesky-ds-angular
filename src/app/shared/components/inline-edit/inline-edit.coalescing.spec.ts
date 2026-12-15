import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { InlineEditComponent } from './inline-edit.component';
import { COALESCING_PROVIDERS, attachWithAutoDetect, waitFrames } from '../../testing/coalescing';

/**
 * 使用端開了合併檢查（eventCoalescing）時，在 (commit) 裡進入 saving 的用法（等伺服器成功才換值）。
 *
 * 送出後元件要判斷「使用端有沒有進入 saving」，沒有才清掉剛送出的文字。saving 是輸入，要等外層這次的畫面更新
 * 才帶進來。之前用 setTimeout(0) 判斷：它比合併後的那次更新早跑，看到的 saving 還是 false，把剛送出的文字清掉，
 * 存檔中就先跳回舊值。
 */
@Component({
  standalone: true,
  imports: [InlineEditComponent],
  template: `
    <app-inline-edit ariaLabel="名稱" [value]="value()" [saving]="saving()"
      (commit)="onCommit($event)"></app-inline-edit>
  `,
})
class SavingHostComponent {
  readonly value = signal('第一季');
  readonly saving = signal(false);
  onCommit(_next: string): void {
    this.saving.set(true); // 等伺服器成功才換值
  }
}

describe('InlineEditComponent — 合併檢查下送出後進入 saving', () => {
  let fixture: ComponentFixture<SavingHostComponent>;
  let cleanup: () => void;

  const el = () => fixture.nativeElement as HTMLElement;
  const display = () => el().querySelector<HTMLButtonElement>('.inline-edit__display');
  const input = () => el().querySelector<HTMLInputElement>('app-inline-edit input');

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SavingHostComponent],
      providers: [...COALESCING_PROVIDERS],
    }).compileComponents();
    fixture = TestBed.createComponent(SavingHostComponent);
    cleanup = attachWithAutoDetect(fixture);
    await waitFrames(2);
  });

  afterEach(() => {
    // 元件在 Enter 後吃掉同一個鍵的連發，直到放開；補一次放開
    document.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
    cleanup();
  });

  it('按 Enter 送出 → 存檔中顯示剛送出的文字與轉圈，不跳回舊值', async () => {
    display()!.click();
    await waitFrames(3);
    const field = input()!;
    expect(field).withContext('前提：進入編輯').not.toBeNull();
    field.value = '第二季';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await waitFrames(2);

    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await waitFrames(4);

    expect(fixture.componentInstance.saving()).withContext('前提：使用端進入 saving').toBeTrue();
    expect(el().querySelector('app-spinner')).withContext('轉圈').not.toBeNull();
    expect(display()!.textContent!.trim()).toBe('第二季');
  });
});
