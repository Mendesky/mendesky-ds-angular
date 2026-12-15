import { Component, NgZone, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { injectRunAfterRender, runAfterRender } from './run-after-render';
import { COALESCING_PROVIDERS, attachWithAutoDetect, waitFrames } from '../testing/coalescing';

/**
 * 使用端開了 eventCoalescing（平台的 app.config.ts）：事件處理完不會馬上更新畫面，改在下一個 rAF 才更新。
 * 事件裡「改狀態 → 等畫面出來 → 聚焦／捲動／量尺寸」的程式，等待方式必須撐過那一次 rAF。
 * 這裡用跟平台相同的設定（eventCoalescing: true、真的點擊、自動偵測變更）驗證。
 */
@Component({
  standalone: true,
  template: `<button id="trigger" (click)="onClick()">x</button>
    @if (shown()) { <button id="target">新出現的按鈕</button> }`,
})
class HostComponent {
  private readonly afterRender = injectRunAfterRender();
  shown = signal(false);
  sawTarget: boolean | null = null;
  cancel: (() => void) | null = null;
  cancelImmediately = false;
  onClick(): void {
    this.shown.set(true);
    this.cancel = this.afterRender(() => {
      this.sawTarget = !!document.getElementById('target');
    });
    if (this.cancelImmediately) this.cancel();
  }
}

describe('runAfterRender（eventCoalescing 下等畫面更新完才執行）', () => {
  let fixture: ComponentFixture<HostComponent>;
  let cleanup: () => void;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [...COALESCING_PROVIDERS],
    });
    fixture = TestBed.createComponent(HostComponent);
    cleanup = attachWithAutoDetect(fixture);
  });

  afterEach(() => cleanup());

  it('點擊裡改狀態後排的 callback，執行時看得到這次點擊新渲染出來的元素', async () => {
    (fixture.nativeElement.querySelector('#trigger') as HTMLButtonElement).click();
    await waitFrames(4);
    expect(fixture.componentInstance.sawTarget)
      .withContext('callback 有執行，而且當時新按鈕已經在畫面上')
      .toBeTrue();
  });

  it('回傳的函式可以取消：取消後 callback 不執行', async () => {
    fixture.componentInstance.cancelImmediately = true;
    (fixture.nativeElement.querySelector('#trigger') as HTMLButtonElement).click();
    await waitFrames(4);
    expect(fixture.componentInstance.sawTarget).toBeNull();
  });

  it('元件在兩幀內被銷毀：還沒執行的 callback 一律取消（不去碰已銷毀的元素）', async () => {
    (fixture.nativeElement.querySelector('#trigger') as HTMLButtonElement).click();
    fixture.destroy();
    await waitFrames(4);
    expect(fixture.componentInstance.sawTarget).toBeNull();
  });

  it('等待期間不觸發畫面檢查：兩層 rAF 在 zone 外，只有 callback 回到 zone 內（多一次檢查）', async () => {
    const zone = TestBed.inject(NgZone);
    await waitFrames(2);
    let ran = false;
    let ranInZone: boolean | null = null;
    // 跟元件一樣從 Angular zone 內排程；zone.run 離開時自己那一次檢查在訂閱之前，不算
    zone.run(() => runAfterRender(() => {
      ran = true;
      ranInZone = NgZone.isInAngularZone();
    }, zone));
    let checks = 0;
    const sub = zone.onMicrotaskEmpty.subscribe(() => checks++);
    await waitFrames(4);
    sub.unsubscribe();
    expect(ran).toBeTrue();
    expect(ranInZone).withContext('callback 在 Angular zone 內執行（改了狀態畫面會更新）').toBeTrue();
    expect(checks).withContext('只有 callback 那一次（兩層 rAF 排在 zone 內時，每一層各多一次）').toBe(1);
  });
});
