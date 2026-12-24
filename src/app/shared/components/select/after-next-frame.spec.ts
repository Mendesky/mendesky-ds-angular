import { fakeAsync, tick } from '@angular/core/testing';
import { FRAME_FALLBACK_MS, afterNextFrame } from './after-next-frame';

// 畫面更新之後做一件事：下一幀與 100ms 計時器哪個先到就由哪個做（WebKit 畫面外的框 requestAnimationFrame 會停）
describe('afterNextFrame', () => {
  it('下一幀先到：做一次，計時器取消（之後不會再做一次）', fakeAsync(() => {
    let runs = 0;
    afterNextFrame(() => runs++);
    tick(16);
    expect(runs).toBe(1);
    tick(FRAME_FALLBACK_MS);
    expect(runs).toBe(1);
  }));

  it('下一幀一直不來（畫面外的框）：計時器到了照樣做一次', fakeAsync(() => {
    // spyOn 在測試結束時自動還原 window.requestAnimationFrame
    spyOn(window, 'requestAnimationFrame').and.returnValue(0);
    let runs = 0;
    afterNextFrame(() => runs++);
    tick(FRAME_FALLBACK_MS - 1);
    expect(runs).toBe(0);
    tick(1);
    expect(runs).toBe(1);
  }));

  it('取消之後兩個都不做', fakeAsync(() => {
    let runs = 0;
    const cancel = afterNextFrame(() => runs++);
    cancel();
    tick(FRAME_FALLBACK_MS * 2);
    expect(runs).toBe(0);
  }));
});
