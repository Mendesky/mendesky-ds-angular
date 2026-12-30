import { NgZone } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { REMOVE_STYLES_ON_COMPONENT_DESTROY } from '@angular/platform-browser';
import { OVERLAY_LEAVE_FALLBACK_MS, OVERLAY_LEAVING_CLASS, injectOverlayLeave, playOverlayLeave } from './overlay-leave';

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const flush = async () => { await Promise.resolve(); await Promise.resolve(); };

describe('overlay-leave', () => {
  afterEach(() => document.querySelectorAll('.t-panel').forEach((e) => e.remove()));

  it('injectOverlayLeave：只有使用端把 REMOVE_STYLES_ON_COMPONENT_DESTROY 設成 false 才拿得到；播放在 Angular zone 外', async () => {
    expect(TestBed.runInInjectionContext(injectOverlayLeave)).toBeNull();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: REMOVE_STYLES_ON_COMPONENT_DESTROY, useValue: false }] });
    const play = TestBed.runInInjectionContext(injectOverlayLeave);
    expect(play).not.toBeNull();
    const el = document.createElement('div');
    el.className = 't-panel';
    let inZone: boolean | null = null;
    TestBed.inject(NgZone).run(() => play!(el, () => { inZone = NgZone.isInAngularZone(); }));
    await flush();
    expect(inZone).withContext('監聽與計時不觸發整頁變更偵測').toBeFalse();
  });

  it('已經被拿掉的面板：放回 body 播縮回，拿掉 id 與 data-testid；沒有動畫（樣式不見）時最晚 300ms 移除', async () => {
    jasmine.clock().install();
    const el = document.createElement('div');
    el.className = 't-panel';
    el.id = 'p';
    el.setAttribute('data-testid', 'p');
    el.innerHTML = '<span id="inner" data-testid="inner">內容</span>';
    const prepared: boolean[] = [];
    playOverlayLeave(el, (e) => prepared.push(e.isConnected && e.classList.contains(OVERLAY_LEAVING_CLASS)));
    expect(el.isConnected).toBeFalse();
    await flush();
    expect(el.parentNode).toBe(document.body);
    expect(el.classList).toContain(OVERLAY_LEAVING_CLASS);
    expect(el.hasAttribute('inert')).toBeTrue();
    expect(el.getAttribute('aria-hidden')).toBe('true');
    expect(el.id).toBe('');
    expect(el.querySelector('#inner')).toBeNull();
    expect(el.hasAttribute('data-testid')).toBeFalse();
    expect(el.querySelectorAll('[data-testid]').length).toBe(0);
    expect(prepared).withContext('放回頁面、加上 class 之後才呼叫補狀態的函式').toEqual([true]);
    jasmine.clock().tick(OVERLAY_LEAVE_FALLBACK_MS - 1);
    expect(el.isConnected).withContext('還沒到期限').toBeTrue();
    jasmine.clock().tick(1);
    expect(el.isConnected).withContext('過了期限').toBeFalse();
    jasmine.clock().uninstall();
  });

  it('呼叫端給了更久的保底時間：照它的時間才移除', async () => {
    jasmine.clock().install();
    const el = document.createElement('div');
    el.className = 't-panel';
    playOverlayLeave(el, undefined, 400);
    await flush();
    jasmine.clock().tick(399);
    expect(el.isConnected).toBeTrue();
    jasmine.clock().tick(1);
    expect(el.isConnected).toBeFalse();
    jasmine.clock().uninstall();
  });

  it('動畫播完（animationend）就移除，不等期限；子元素的 animationend 不算', async () => {
    const el = document.createElement('div');
    el.className = 't-panel';
    const child = document.createElement('span');
    el.appendChild(child);
    playOverlayLeave(el);
    await flush();
    child.dispatchEvent(new AnimationEvent('animationend', { bubbles: true }));
    expect(el.isConnected).withContext('子元素的動畫結束不算').toBeTrue();
    el.dispatchEvent(new AnimationEvent('animationend'));
    expect(el.isConnected).toBeFalse();
  });

  it('還在別的父層（不是搬到 body 的面板）：不碰，交給 Angular', async () => {
    const parent = document.createElement('div');
    parent.className = 't-panel';
    document.body.appendChild(parent);
    const el = document.createElement('div');
    parent.appendChild(el);
    playOverlayLeave(el);
    await flush();
    expect(el.parentNode).toBe(parent);
    expect(el.classList).not.toContain(OVERLAY_LEAVING_CLASS);
    await wait(OVERLAY_LEAVE_FALLBACK_MS + 50);
    expect(el.parentNode).toBe(parent);
    parent.remove();
  });

  it('還在 body 上（Angular 還沒拿掉）：原地播，不重複插入', async () => {
    const el = document.createElement('div');
    el.className = 't-panel';
    document.body.appendChild(el);
    const next = document.createElement('div');
    next.className = 't-panel';
    document.body.appendChild(next);
    playOverlayLeave(el);
    await flush();
    expect(el.nextSibling).withContext('位置沒變').toBe(next);
    expect(el.classList).toContain(OVERLAY_LEAVING_CLASS);
  });
});
