import { NgZone } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { watchFontLoads } from './font-loads';

/** 假的字型集合：可以自己發 loadingdone、決定 status、什麼時候 ready */
function fakeFonts(status: FontFaceSetLoadStatus) {
  const target = new EventTarget();
  let resolveReady!: () => void;
  const fonts = Object.assign(target, {
    status,
    ready: new Promise<void>((r) => { resolveReady = r; }),
  });
  return {
    fonts: fonts as unknown as FontFaceSet,
    finish: async () => { (fonts as { status: string }).status = 'loaded'; resolveReady(); await Promise.resolve(); await Promise.resolve(); },
    loadingdone: () => target.dispatchEvent(new Event('loadingdone')),
    setLoading: () => {
      (fonts as { status: string }).status = 'loading';
      (fonts as { ready: Promise<void> }).ready = new Promise<void>((r) => { resolveReady = r; });
    },
  };
}

describe('watchFontLoads：字型載入完就重量', () => {
  let zone: NgZone;
  beforeEach(() => { zone = TestBed.inject(NgZone); });

  it('發 loadingdone 就呼叫', () => {
    const f = fakeFonts('loaded');
    const spy = jasmine.createSpy('onLoaded');
    watchFontLoads(spy, zone, f.fonts);
    f.loadingdone();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('開始監聽時還有字型在載入：等全部載完呼叫一次（WebKit 用程式載入字型不發 loadingdone）', async () => {
    const f = fakeFonts('loading');
    const spy = jasmine.createSpy('onLoaded');
    watchFontLoads(spy, zone, f.fonts);
    expect(spy).not.toHaveBeenCalled();
    await f.finish();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('量完字時還在載入：recheck 等載完再呼叫一次；連叫幾次也只排一次', async () => {
    const f = fakeFonts('loaded');
    const spy = jasmine.createSpy('onLoaded');
    const w = watchFontLoads(spy, zone, f.fonts);
    f.setLoading();
    w.recheck();
    w.recheck();
    await f.finish();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('等完一輪之後又開始載入（第二輪）：recheck 照樣再等一次、再呼叫一次（第二批審查 J3）', async () => {
    const f = fakeFonts('loaded');
    const spy = jasmine.createSpy('onLoaded');
    const w = watchFontLoads(spy, zone, f.fonts);
    f.setLoading();
    w.recheck();
    await f.finish();
    expect(spy).toHaveBeenCalledTimes(1);
    f.setLoading();
    w.recheck();
    await f.finish();
    expect(spy).withContext('第二輪').toHaveBeenCalledTimes(2);
  });

  it('沒有字型在載入時 recheck 不呼叫', async () => {
    const f = fakeFonts('loaded');
    const spy = jasmine.createSpy('onLoaded');
    const w = watchFontLoads(spy, zone, f.fonts);
    w.recheck();
    await Promise.resolve();
    expect(spy).not.toHaveBeenCalled();
  });

  it('stop 之後不再呼叫（事件、等待中的 ready 都不算）', async () => {
    const f = fakeFonts('loading');
    const spy = jasmine.createSpy('onLoaded');
    const w = watchFontLoads(spy, zone, f.fonts);
    w.stop();
    f.loadingdone();
    await f.finish();
    expect(spy).not.toHaveBeenCalled();
  });

  it('沒有 document.fonts 的環境：不出錯、什麼都不做', () => {
    const w = watchFontLoads(() => fail('不該呼叫'), zone, null);
    expect(() => { w.recheck(); w.stop(); }).not.toThrow();
  });
});
