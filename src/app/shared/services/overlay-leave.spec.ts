import { TestBed } from '@angular/core/testing';
import { REMOVE_STYLES_ON_COMPONENT_DESTROY } from '@angular/platform-browser';
import { OVERLAY_LEAVE_FALLBACK_MS, OVERLAY_LEAVING_CLASS, overlayLeaveEnabled, playOverlayLeave } from './overlay-leave';

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const flush = async () => { await Promise.resolve(); await Promise.resolve(); };

describe('overlay-leave', () => {
  afterEach(() => document.querySelectorAll('.t-panel').forEach((e) => e.remove()));

  it('overlayLeaveEnabled：只有使用端把 REMOVE_STYLES_ON_COMPONENT_DESTROY 設成 false 才是 true', () => {
    expect(TestBed.runInInjectionContext(overlayLeaveEnabled)).toBeFalse();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: REMOVE_STYLES_ON_COMPONENT_DESTROY, useValue: false }] });
    expect(TestBed.runInInjectionContext(overlayLeaveEnabled)).toBeTrue();
  });

  it('已經被拿掉的面板：放回 body 播縮回；沒有動畫（樣式不見）時最晚 300ms 移除', async () => {
    const el = document.createElement('div');
    el.className = 't-panel';
    el.id = 'p';
    el.innerHTML = '<span id="inner">內容</span>';
    playOverlayLeave(el);
    expect(el.isConnected).toBeFalse();
    await flush();
    expect(el.parentNode).toBe(document.body);
    expect(el.classList).toContain(OVERLAY_LEAVING_CLASS);
    expect(el.hasAttribute('inert')).toBeTrue();
    expect(el.getAttribute('aria-hidden')).toBe('true');
    expect(el.id).toBe('');
    expect(el.querySelector('#inner')).toBeNull();
    await wait(OVERLAY_LEAVE_FALLBACK_MS - 100);
    expect(el.isConnected).withContext('還沒到期限').toBeTrue();
    await wait(150);
    expect(el.isConnected).withContext('過了期限').toBeFalse();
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
