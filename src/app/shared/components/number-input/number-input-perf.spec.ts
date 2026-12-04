import { ApplicationRef, Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NumberInputComponent } from './number-input.component';

/**
 * 打字效能（2026-12-04）：
 * - 打字後修游標的計時器只改輸入框的值和游標，不改 Angular 的狀態，排在 zone 外，計時器到時不再多跑一次整個 app 的變更檢查。
 * - 千分位格式器（Intl.NumberFormat）重複使用，不是每打一個字建一個；小數位數改了才重建。
 */
@Component({
  standalone: true,
  imports: [NumberInputComponent],
  template: `<app-number-input [decimalPlaces]="decimalPlaces" [initialValue]="initialValue"></app-number-input>`,
})
class PerfHostComponent {
  decimalPlaces = 0;
  initialValue: number | null = null;
}

describe('NumberInputComponent — 打字效能', () => {
  let fixture: ComponentFixture<PerfHostComponent>;
  let appRef: ApplicationRef;

  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const input = () => fixture.nativeElement.querySelector('input') as HTMLInputElement;
  const display = () => (fixture.debugElement.children[0].componentInstance as NumberInputComponent).displayValue;

  /** 模擬打字：瀏覽器先把字放進去、游標移到最後，再送出 input 事件 */
  function type(value: string): void {
    const el = input();
    el.value = value;
    el.setSelectionRange(value.length, value.length);
    el.dispatchEvent(new Event('input'));
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [PerfHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(PerfHostComponent);
    appRef = TestBed.inject(ApplicationRef);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
  });

  it('打字後修游標的計時器不觸發變更檢查；游標照樣放回去', async () => {
    const tickSpy = spyOn(appRef, 'tick').and.callThrough();
    type('1234');
    // input 事件本身在 zone 裡，會跑一次變更檢查；從這裡開始只數計時器造成的
    tickSpy.calls.reset();
    await wait(20);
    expect(tickSpy).not.toHaveBeenCalled();
    expect(input().value).toBe('1,234');
    expect(input().selectionStart).toBe(5);
  });

  it('刪空後修游標的計時器也不觸發變更檢查', async () => {
    type('12');
    await wait(20);
    const tickSpy = spyOn(appRef, 'tick').and.callThrough();
    type('');
    tickSpy.calls.reset();
    // type('') 自己就把值清空、游標放到 0；從這裡開始只記計時器做的
    const select = spyOn(input(), 'setSelectionRange').and.callThrough();
    await wait(20);
    expect(tickSpy).not.toHaveBeenCalled();
    expect(select).toHaveBeenCalledWith(0, 0);
    expect(input().value).toBe('');
  });

  it('連打五個字只建一個千分位格式器', () => {
    const ctor = spyOn(Intl, 'NumberFormat').and.callThrough();
    for (const v of ['1', '12', '123', '1234', '12345']) type(v);
    expect(ctor.calls.count()).toBeLessThanOrEqual(1);
    expect(display()).toBe('12,345');
  });

  it('小數位數改了，格式器跟著換：同一個數字照新的位數顯示', () => {
    fixture.componentInstance.decimalPlaces = 1;
    fixture.componentInstance.initialValue = 1234.567;
    fixture.detectChanges();
    expect(display()).toBe('1,234.6');
    fixture.componentInstance.decimalPlaces = 2;
    fixture.componentInstance.initialValue = 1234.5671;
    fixture.detectChanges();
    expect(display()).toBe('1,234.57');
  });
});
