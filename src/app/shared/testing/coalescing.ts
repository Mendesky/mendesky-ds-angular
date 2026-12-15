import { provideZoneChangeDetection } from '@angular/core';
import { ComponentFixture } from '@angular/core/testing';

/**
 * 開啟合併檢查（eventCoalescing）的測試設定：使用端的 app 可能開了它（主要的使用端有開），TestBed 預設沒開。
 *
 * 開了之後，事件處理完不會馬上更新畫面，而是在下一個 requestAnimationFrame 才更新。
 * 事件裡排的單層 rAF、setTimeout(0) 會比那次更新早跑、讀到舊畫面。不開的話這類時序問題測不出來。
 *
 * 用法：
 * 1. `providers` 加 `...COALESCING_PROVIDERS`。
 * 2. 元件建好後呼叫 `attachWithAutoDetect(fixture)`：放進 document，畫面檢查改由 zone 觸發（跟真的 app 一樣）。
 *    之後不要再手動 detectChanges，它會在事件之間多更新一次畫面，把時序問題蓋掉。
 * 3. 用真的 DOM 事件觸發（`button.click()`、`dispatchEvent`），不要直接呼叫元件方法。
 * 4. 等待用 `waitFrames(n)`（真的畫面幀），不要用 fakeAsync（它的 rAF 是假的計時器）。
 */
export const COALESCING_PROVIDERS = [provideZoneChangeDetection({ eventCoalescing: true })];

/** 等 n 個真的畫面幀 */
export function waitFrames(n: number): Promise<void> {
  return new Promise<void>((resolve) => {
    const step = (left: number): void => {
      if (left <= 0) resolve();
      else requestAnimationFrame(() => step(left - 1));
    };
    step(n);
  });
}

/** 放進 document 並讓 zone 自動觸發畫面檢查；回傳清理函式（afterEach 呼叫） */
export function attachWithAutoDetect<T>(fixture: ComponentFixture<T>): () => void {
  document.body.appendChild(fixture.nativeElement);
  fixture.autoDetectChanges(true);
  fixture.detectChanges();
  return () => {
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
  };
}
