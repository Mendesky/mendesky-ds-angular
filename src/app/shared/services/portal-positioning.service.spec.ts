import { TestBed, fakeAsync } from '@angular/core/testing';
import { ElementRef, ErrorHandler, NgZone, signal } from '@angular/core';
import {
  AttachOptions,
  CloseReason,
  Placement,
  PortalOverlayRef,
  PortalPositioningService,
} from './portal-positioning.service';
import { ModalStackService } from '../../core/services/modal-stack.service';

// ── Fake browser observer APIs (JSDOM does not include these) ─────────────────

const resizeCbMap = new Map<Element, ResizeObserverCallback>();
const intersectCbMap = new Map<Element, IntersectionObserverCallback>();

// beforeEach 會把 window 上的 ResizeObserver / IntersectionObserver 換成 fake；afterEach 必須還原，
// 否則整包隨機順序跑到後面、依賴真 observer 的 spec（例 priority-overflow）會靜默收不到 callback。
const REAL_RESIZE_OBSERVER = window.ResizeObserver;
const REAL_INTERSECTION_OBSERVER = window.IntersectionObserver;

/** 每個 fake ResizeObserver 建立當下是不是在 Angular zone 裡（Pattern 39：觀察器要建在 zone 外） */
const resizeObserverCreatedInZone: boolean[] = [];

class FakeResizeObserver {
  private observed: Element[] = [];
  constructor(private cb: ResizeObserverCallback) { resizeObserverCreatedInZone.push(NgZone.isInAngularZone()); }
  observe(el: Element): void { this.observed.push(el); resizeCbMap.set(el, this.cb); }
  unobserve(el: Element): void {
    this.observed = this.observed.filter(x => x !== el);
    resizeCbMap.delete(el);
  }
  disconnect(): void {
    this.observed.forEach(el => resizeCbMap.delete(el));
    this.observed = [];
  }
}

class FakeIntersectionObserver {
  private watched: Element[] = [];
  constructor(private cb: IntersectionObserverCallback) {}
  observe(el: Element): void { this.watched.push(el); intersectCbMap.set(el, this.cb); }
  unobserve(el: Element): void {
    this.watched = this.watched.filter(x => x !== el);
    intersectCbMap.delete(el);
  }
  disconnect(): void {
    this.watched.forEach(el => intersectCbMap.delete(el));
    this.watched = [];
  }
}

function fireResize(el: Element): void {
  resizeCbMap.get(el)?.(
    [{ target: el, contentRect: el.getBoundingClientRect() } as ResizeObserverEntry],
    {} as ResizeObserver,
  );
}

function fireIntersection(
  el: Element,
  opts: { isIntersecting: boolean; ratio: number; width: number; height: number },
): void {
  intersectCbMap.get(el)?.(
    [{
      target: el,
      isIntersecting: opts.isIntersecting,
      intersectionRatio: opts.ratio,
      boundingClientRect: {
        width: opts.width, height: opts.height,
        top: 0, left: 0, bottom: 0, right: 0,
      } as DOMRectReadOnly,
    } as IntersectionObserverEntry],
    {} as IntersectionObserver,
  );
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeTriggerEl(
  rect: Partial<Pick<DOMRect, 'top' | 'left' | 'right' | 'bottom' | 'width' | 'height'>> = {},
): HTMLElement {
  const div = document.createElement('div');
  document.body.appendChild(div);
  spyOn(div, 'getBoundingClientRect').and.returnValue({
    top: rect.top ?? 100,
    left: rect.left ?? 50,
    right: rect.right ?? 250,
    bottom: rect.bottom ?? 120,
    width: rect.width ?? 200,
    height: rect.height ?? 20,
    x: 0, y: 0,
    toJSON: () => ({}),
  } as DOMRect);
  return div;
}

function makePanelEl(): HTMLElement {
  const div = document.createElement('div');
  document.body.appendChild(div);
  return div;
}

// ── Suite ─────────────────────────────────────────────────────────────────────

describe('PortalPositioningService', () => {
  let service: PortalPositioningService;
  let modalStack: ModalStackService;
  let rafQueue: FrameRequestCallback[];
  const cleanupEls: HTMLElement[] = [];
  let capturedPointerdown: EventListener | null;
  let capturedKeydown: EventListener | null;
  let openedRefs: PortalOverlayRef[] = [];
  // 掛到 document 的 scroll 監聽，與掛上當下是否在 Angular zone 裡
  let scrollListeners: { fn: EventListenerOrEventListenerObject; inAngularZone: boolean }[] = [];

  // Flush all pending requestAnimationFrame callbacks synchronously
  function flushRaf(): void {
    const pending = [...rafQueue];
    rafQueue = [];
    pending.forEach(fn => fn(0));
  }

  function track<T extends HTMLElement>(el: T): T {
    cleanupEls.push(el);
    return el;
  }

  function tRef(
    rect?: Parameters<typeof makeTriggerEl>[0],
  ): ElementRef<HTMLElement> {
    return new ElementRef(track(makeTriggerEl(rect)));
  }

  function pRef(): ElementRef<HTMLElement> {
    return new ElementRef(track(makePanelEl()));
  }

  function attach(opts?: AttachOptions): { ref: PortalOverlayRef; panel: HTMLElement } {
    const p = track(makePanelEl());
    return { ref: service.attach(tRef(), new ElementRef(p), opts), panel: p };
  }

  beforeEach(() => {
    resizeCbMap.clear();
    intersectCbMap.clear();
    resizeObserverCreatedInZone.length = 0;
    rafQueue = [];
    capturedPointerdown = null;
    capturedKeydown = null;
    scrollListeners = [];

    (window as any).ResizeObserver = FakeResizeObserver;
    (window as any).IntersectionObserver = FakeIntersectionObserver;

    spyOn(window, 'requestAnimationFrame').and.callFake((fn: FrameRequestCallback): number => {
      rafQueue.push(fn);
      return rafQueue.length;
    });
    spyOn(window, 'cancelAnimationFrame').and.callFake((id: number) => {
      if (id >= 1 && id <= rafQueue.length) rafQueue[id - 1] = () => {};
    });

    // Intercept document.addEventListener so we can remove listeners in afterEach
    const origAdd = document.addEventListener.bind(document);
    spyOn(document, 'addEventListener').and.callFake(
      (type: string, fn: EventListenerOrEventListenerObject, opts?: AddEventListenerOptions | boolean) => {
        if (type === 'pointerdown') capturedPointerdown = fn as EventListener;
        if (type === 'keydown') capturedKeydown = fn as EventListener;
        if (type === 'scroll') scrollListeners.push({ fn, inAngularZone: NgZone.isInAngularZone() });
        origAdd(type, fn, opts);
      },
    );

    TestBed.configureTestingModule({
      providers: [PortalPositioningService, ModalStackService],
    });

    service = TestBed.inject(PortalPositioningService);
    modalStack = TestBed.inject(ModalStackService);

    // 記下每條測試開的浮層，afterEach 一律關掉。浮層的 scroll 監聽掛在 document 上、不隨 TestBed 重建消失；
    // 沒關的浮層會在後面的測試被 scroll 叫醒、往當下的 rafQueue 塞東西（隨機順序才現形）。
    openedRefs = [];
    const realAttach = service.attach.bind(service);
    const realAttachAtPoint = service.attachAtPoint.bind(service);
    spyOn(service, 'attach').and.callFake((t, p, o) => {
      const r = realAttach(t, p, o);
      openedRefs.push(r);
      return r;
    });
    spyOn(service, 'attachAtPoint').and.callFake((x, y, p, o) => {
      const r = realAttachAtPoint(x, y, p, o);
      openedRefs.push(r);
      return r;
    });
  });

  afterEach(() => {
    openedRefs.forEach(r => r.detach());
    openedRefs = [];
    window.ResizeObserver = REAL_RESIZE_OBSERVER;
    window.IntersectionObserver = REAL_INTERSECTION_OBSERVER;
    cleanupEls.forEach(el => el.parentElement?.removeChild(el));
    cleanupEls.length = 0;
    if (capturedPointerdown) {
      document.removeEventListener('pointerdown', capturedPointerdown, { capture: true });
      capturedPointerdown = null;
    }
    if (capturedKeydown) {
      document.removeEventListener('keydown', capturedKeydown);
      capturedKeydown = null;
    }
  });

  // ── originAtAnchor：縮放原點放在觸發點那一側 ─────────────────────────────────

  describe('originAtAnchor', () => {
    // 觸發點 (150,150)–(190,170)，面板 100×50，間距 6
    function originFor(placement: Placement | undefined, originAtAnchor = true): string {
      const panel = track(makePanelEl());
      panel.style.cssText = 'position: fixed; width: 100px; height: 50px;';
      const ref = service.attach(
        tRef({ top: 150, left: 150, right: 190, bottom: 170, width: 40, height: 20 }),
        new ElementRef(panel),
        { placement, gap: 6, originAtAnchor },
      );
      ref.reposition();
      return panel.style.transformOrigin;
    }

    it('往下開：原點在面板上緣外、觸發點中線', () => {
      expect(originFor('bottom-start')).toBe('20px -6px');
    });

    it('往上開：原點在面板下緣外', () => {
      expect(originFor('top-start')).toBe('20px calc(100% + 6px)');
    });

    it('往左開：原點在面板右緣外、觸發點中線', () => {
      expect(originFor('left')).toBe('calc(100% + 6px) 25px');
    });

    it('往右開：原點在面板左緣外', () => {
      expect(originFor('right')).toBe('-6px 25px');
    });

    it('沒開這個選項：不設原點', () => {
      expect(originFor('bottom-start', false)).toBe('');
    });
  });

  describe('fallbackPlacements（2026-12-16 選單停用原因：兩側都放不下改放下方、上方）', () => {
    // 觸發元素 (100,150)–(300,182)；面板寬等於視窗寬：左右都放不下
    function place(fallbackPlacements: readonly Placement[] | undefined, anchorTop = 150, panelW = window.innerWidth) {
      const panel = track(makePanelEl());
      panel.style.cssText = `position: fixed; width: ${panelW}px; height: 40px;`;
      let placement: Placement | null = null;
      const anchor = { top: anchorTop, left: 100, right: 300, bottom: anchorTop + 32, width: 200, height: 32 };
      const ref = service.attach(tRef(anchor), new ElementRef(panel), {
        placement: 'right', gap: 8, fallbackPlacements, onPlacementChange: (p) => (placement = p),
      });
      ref.reposition();
      return { placement: placement as Placement | null, top: parseFloat(panel.style.top), anchor };
    }

    it('左右都放不下：放到觸發元素下方，不蓋住它', () => {
      const r = place(['bottom', 'top']);
      expect(r.placement).toBe('bottom');
      expect(r.top).toBeGreaterThanOrEqual(r.anchor.bottom + 8);
    });

    it('下方也放不下：放到上方，不蓋住它', () => {
      const r = place(['bottom', 'top'], window.innerHeight - 40);
      expect(r.placement).toBe('top');
      expect(r.top + 40).toBeLessThanOrEqual(r.anchor.top - 8);
    });

    it('右側放得下：照舊放右側（改試的方向用不到）', () => {
      expect(place(['bottom', 'top'], 150, 50).placement).toBe('right');
    });

    it('沒給改試的方向：跟原本一樣留在右側（對照）', () => {
      expect(place(undefined).placement).toBe('right');
    });
  });

  // ── API surface ──────────────────────────────────────────────────────────────

  describe('API surface', () => {
    it('attach() returns PortalOverlayRef with updatePlacement / reposition / detach', () => {
      const { ref } = attach();
      expect(typeof ref.updatePlacement).toBe('function');
      expect(typeof ref.reposition).toBe('function');
      expect(typeof ref.detach).toBe('function');
      ref.detach();
    });

    it('attachAtPoint() returns PortalOverlayRef', () => {
      const ref = service.attachAtPoint(100, 200, pRef());
      expect(typeof ref.detach).toBe('function');
      ref.detach();
    });
  });

  // ── Lifecycle ────────────────────────────────────────────────────────────────

  describe('lifecycle', () => {
    it('single attach + detach completes without error', () => {
      const { ref } = attach();
      expect(() => ref.detach()).not.toThrow();
    });

    it('detach() is idempotent — second call does not throw or re-trigger onClose', () => {
      const onClose = jasmine.createSpy<(r: CloseReason) => void>();
      const { ref } = attach({ onClose });
      ref.detach();
      ref.detach();
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('detach() calls onClose with reason "manual"', () => {
      const onClose = jasmine.createSpy<(r: CloseReason) => void>();
      const { ref } = attach({ onClose });
      ref.detach();
      expect(onClose).toHaveBeenCalledOnceWith('manual');
    });
  });

  // ── N=10 concurrent refs ─────────────────────────────────────────────────────

  describe('concurrent refs', () => {
    it('N=10 refs: detaching ref[4] does not affect any other ref', () => {
      const spies: jasmine.Spy[] = [];
      const refs: PortalOverlayRef[] = [];

      for (let i = 0; i < 10; i++) {
        const spy = jasmine.createSpy(`onClose_${i}`);
        spies.push(spy);
        refs.push(attach({ onClose: spy }).ref);
      }

      refs[4].detach();
      expect(spies[4]).toHaveBeenCalledOnceWith('manual');
      for (let i = 0; i < 10; i++) {
        if (i !== 4) expect(spies[i]).not.toHaveBeenCalled();
      }

      for (let i = 0; i < 10; i++) {
        if (i !== 4) refs[i].detach();
      }
    });
  });

  // ── closeOnModalOpen ─────────────────────────────────────────────────────────

  describe('closeOnModalOpen', () => {
    it('auto-detaches with "modal-open" when ModalStackService stackSize increases', fakeAsync(() => {
      const onClose = jasmine.createSpy<(r: CloseReason) => void>();
      attach({ closeOnModalOpen: true, onClose });

      modalStack.register('test-modal-a');
      TestBed.flushEffects();

      expect(onClose).toHaveBeenCalledOnceWith('modal-open');
      modalStack.unregister('test-modal-a');
    }));

    it('does NOT detach when closeOnModalOpen=false (default)', fakeAsync(() => {
      const onClose = jasmine.createSpy<(r: CloseReason) => void>();
      const { ref } = attach({ onClose });

      modalStack.register('test-modal-b');
      TestBed.flushEffects();

      expect(onClose).not.toHaveBeenCalled();
      ref.detach();
      modalStack.unregister('test-modal-b');
    }));

    it('all closeOnModalOpen=true refs close; closeOnModalOpen=false ref stays open', fakeAsync(() => {
      const spyClose = jasmine.createSpy('onClose_close');
      const spyStay = jasmine.createSpy('onClose_stay');

      attach({ closeOnModalOpen: true, onClose: spyClose });
      const { ref: stayRef } = attach({ closeOnModalOpen: false, onClose: spyStay });

      modalStack.register('test-modal-c');
      TestBed.flushEffects();

      expect(spyClose).toHaveBeenCalledOnceWith('modal-open');
      expect(spyStay).not.toHaveBeenCalled();
      stayRef.detach();
      modalStack.unregister('test-modal-c');
    }));

    // 2026-11-09：改成視窗登記當下同步關閉。app-dialog 一畫出來就記下「關掉後焦點還給誰」，
    // 浮層要在那之前關好、把焦點還給觸發元素，dialog 記到的才不是即將被移除的元素。
    it('register() 回傳時就已關閉，不必等 effect', () => {
      const onClose = jasmine.createSpy<(r: CloseReason) => void>();
      attach({ closeOnModalOpen: true, onClose });

      modalStack.register('test-modal-sync');

      expect(onClose).withContext('register 一回傳就關了').toHaveBeenCalledOnceWith('modal-open');
      modalStack.unregister('test-modal-sync');
    });

    it('關閉回呼裡寫 signal → 不丟 NG0600，值有寫進去', () => {
      const errorHandler = TestBed.inject(ErrorHandler);
      spyOn(errorHandler, 'handleError');
      const closedBy = signal<CloseReason | null>(null);
      attach({ closeOnModalOpen: true, onClose: (r) => closedBy.set(r) });

      modalStack.register('test-modal-write');
      TestBed.flushEffects();

      expect(closedBy()).toBe('modal-open');
      expect(errorHandler.handleError).not.toHaveBeenCalled();
      modalStack.unregister('test-modal-write');
    });

    it('第一個浮層的關閉回呼出錯 → 後面的浮層照樣關、register 不丟錯、錯誤交給 ErrorHandler', () => {
      const errorHandler = TestBed.inject(ErrorHandler);
      spyOn(errorHandler, 'handleError');
      const boom = new Error('關閉回呼出錯');
      const second = jasmine.createSpy<(r: CloseReason) => void>();
      attach({ closeOnModalOpen: true, onClose: () => { throw boom; } });
      attach({ closeOnModalOpen: true, onClose: second });

      expect(() => modalStack.register('test-modal-throw')).not.toThrow();
      TestBed.flushEffects();

      expect(second).withContext('後面的浮層照樣關').toHaveBeenCalledOnceWith('modal-open');
      expect(errorHandler.handleError).toHaveBeenCalledWith(boom);
      modalStack.unregister('test-modal-throw');
    });
  });

  // ── closeOnClickOutside ──────────────────────────────────────────────────────

  describe('closeOnClickOutside', () => {
    function pointerdownOn(el: HTMLElement): void {
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    }

    it('pointerdown on outside element closes ref with "click-outside"', () => {
      const onClose = jasmine.createSpy<(r: CloseReason) => void>();
      attach({ closeOnClickOutside: true, onClose });

      const outside = track(document.createElement('div'));
      document.body.appendChild(outside);
      pointerdownOn(outside);

      expect(onClose).toHaveBeenCalledOnceWith('click-outside');
    });

    it('pointerdown on panel does NOT close ref', () => {
      const onClose = jasmine.createSpy<(r: CloseReason) => void>();
      const { ref, panel } = attach({ closeOnClickOutside: true, onClose });

      pointerdownOn(panel);

      expect(onClose).not.toHaveBeenCalled();
      ref.detach();
    });

    it('closeOnClickOutside=false: outside pointerdown does NOT close ref', () => {
      const onClose = jasmine.createSpy<(r: CloseReason) => void>();
      const { ref } = attach({ closeOnClickOutside: false, onClose });

      const outside = track(document.createElement('div'));
      document.body.appendChild(outside);
      pointerdownOn(outside);

      expect(onClose).not.toHaveBeenCalled();
      ref.detach();
    });

    it('stacked overlays: clicking inside child panel does NOT close ancestor panel', () => {
      // Panel A (ancestor) contains child-trigger inside its DOM content
      const panelA = track(makePanelEl());
      const triggerA = track(makeTriggerEl());
      const onCloseA = jasmine.createSpy('onCloseA');
      const refA = service.attach(
        new ElementRef(triggerA),
        new ElementRef(panelA),
        { closeOnClickOutside: true, onClose: onCloseA },
      );

      // Child trigger physically lives inside panel A
      const childTrigger = track(document.createElement('div'));
      panelA.appendChild(childTrigger); // nested inside panel A

      // Panel B (child) is teleported to body — DOM sibling of panel A
      const panelB = track(makePanelEl());
      const triggerB = new ElementRef(childTrigger);
      spyOn(childTrigger, 'getBoundingClientRect').and.returnValue({
        top: 200, left: 100, right: 300, bottom: 220, width: 200, height: 20,
        x: 0, y: 0, toJSON: () => ({}),
      } as DOMRect);
      const onCloseB = jasmine.createSpy('onCloseB');
      const refB = service.attach(
        triggerB,
        new ElementRef(panelB),
        { closeOnClickOutside: true, onClose: onCloseB },
      );

      // Click inside panel B (a body-level sibling of panel A)
      pointerdownOn(panelB);

      // Neither A nor B should close — click was inside B which is a logical child of A
      expect(onCloseA).not.toHaveBeenCalled();
      expect(onCloseB).not.toHaveBeenCalled();

      refA.detach();
      refB.detach();
    });

    it('stacked overlays (point-anchored child + ancestorAnchorEl): clicking inside child panel does NOT close ancestor', () => {
      // 父選單 A，內含巢狀 flyout 的觸發鈕（如卡片選單的「下載檔案」row）
      const panelA = track(makePanelEl());
      const onCloseA = jasmine.createSpy('onCloseA');
      const refA = service.attach(tRef(), new ElementRef(panelA), { closeOnClickOutside: true, onClose: onCloseA });

      const childTrigger = track(document.createElement('div'));
      panelA.appendChild(childTrigger); // 觸發鈕實際位於 panel A 內

      // 子 flyout B 是 point-anchored（attachAtPoint，無 trigger element）→ 帶 ancestorAnchorEl=childTrigger
      const panelB = track(makePanelEl());
      const onCloseB = jasmine.createSpy('onCloseB');
      const refB = service.attachAtPoint(100, 200, new ElementRef(panelB), {
        closeOnClickOutside: true, onClose: onCloseB, ancestorAnchorEl: childTrigger,
      });

      pointerdownOn(panelB); // 點子 flyout 內容（含下載確認鈕）

      // B 安全（點在自己 panel）；A 因 B 的 ancestorAnchorEl 位於 A panel 內 → 被 ancestor-protection 保護
      expect(onCloseB).not.toHaveBeenCalled();
      expect(onCloseA).not.toHaveBeenCalled();

      refA.detach();
      refB.detach();
    });

    it('stacked overlays (point-anchored child WITHOUT ancestorAnchorEl): 父選單被誤關（Fix H 前的 bug；對照組）', () => {
      const panelA = track(makePanelEl());
      const onCloseA = jasmine.createSpy('onCloseA');
      const refA = service.attach(tRef(), new ElementRef(panelA), { closeOnClickOutside: true, onClose: onCloseA });

      // point-anchored 子 flyout 不帶 ancestorAnchorEl → 無 trigger 可供 ancestor-protection
      const panelB = track(makePanelEl());
      const onCloseB = jasmine.createSpy('onCloseB');
      const refB = service.attachAtPoint(100, 200, new ElementRef(panelB), { closeOnClickOutside: true, onClose: onCloseB });

      pointerdownOn(panelB);

      expect(onCloseB).not.toHaveBeenCalled();              // B 自己 panel 內＝安全
      expect(onCloseA).toHaveBeenCalledOnceWith('click-outside'); // A 無保護 → 被誤關（正是下載 submenu 原 bug）
      refA.detach();
    });

    // 會打開旁邊面板的選單選項（app-menu-item opensPanel）：再按一次那一項要能關掉面板。
    // 按下時面板若先被當成點外面關掉，放開後那一項的點擊又把面板打開，看起來像沒反應
    it('stacked overlays (point-anchored child + ancestorAnchorEl)：按子 flyout 的上層錨點那一項，子 flyout 與父選單都不關', () => {
      const panelA = track(makePanelEl());
      const onCloseA = jasmine.createSpy('onCloseA');
      const refA = service.attach(tRef(), new ElementRef(panelA), { closeOnClickOutside: true, onClose: onCloseA });

      const childTrigger = track(document.createElement('div'));
      const childTriggerLabel = document.createElement('span');
      childTrigger.appendChild(childTriggerLabel);
      panelA.appendChild(childTrigger);

      const panelB = track(makePanelEl());
      const onCloseB = jasmine.createSpy('onCloseB');
      const refB = service.attachAtPoint(100, 200, new ElementRef(panelB), {
        closeOnClickOutside: true, onClose: onCloseB, ancestorAnchorEl: childTrigger,
      });

      pointerdownOn(childTriggerLabel); // 按到那一項裡面的文字也算

      expect(onCloseB).not.toHaveBeenCalled();
      expect(onCloseA).not.toHaveBeenCalled();

      refA.detach();
      refB.detach();
    });

    it('stacked overlays (point-anchored child + ancestorAnchorEl)：按父選單裡別的項目，子 flyout 照樣當成點外面關掉、父選單不關', () => {
      const panelA = track(makePanelEl());
      const onCloseA = jasmine.createSpy('onCloseA');
      const refA = service.attach(tRef(), new ElementRef(panelA), { closeOnClickOutside: true, onClose: onCloseA });

      const childTrigger = track(document.createElement('div'));
      const otherItem = track(document.createElement('div'));
      panelA.appendChild(childTrigger);
      panelA.appendChild(otherItem);

      const panelB = track(makePanelEl());
      const onCloseB = jasmine.createSpy('onCloseB');
      service.attachAtPoint(100, 200, new ElementRef(panelB), {
        closeOnClickOutside: true, onClose: onCloseB, ancestorAnchorEl: childTrigger,
      });

      pointerdownOn(otherItem);

      expect(onCloseB).toHaveBeenCalledOnceWith('click-outside');
      expect(onCloseA).not.toHaveBeenCalled();

      refA.detach();
    });

    it('stacked overlays: clicking outside all panels closes both A and B', () => {
      const panelA = track(makePanelEl());
      const onCloseA = jasmine.createSpy('onCloseA');
      const refA = service.attach(tRef(), new ElementRef(panelA), {
        closeOnClickOutside: true, onClose: onCloseA,
      });

      const panelB = track(makePanelEl());
      const onCloseB = jasmine.createSpy('onCloseB');
      const refB = service.attach(tRef(), new ElementRef(panelB), {
        closeOnClickOutside: true, onClose: onCloseB,
      });

      const outside = track(document.createElement('div'));
      document.body.appendChild(outside);
      pointerdownOn(outside);

      expect(onCloseA).toHaveBeenCalledOnceWith('click-outside');
      expect(onCloseB).toHaveBeenCalledOnceWith('click-outside');
    });
  });

  // ── closeOnEscape ────────────────────────────────────────────────────────────

  describe('closeOnEscape', () => {
    function pressEscape(): void {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    }

    it('Esc closes ref with reason "escape" (closeOnEscape=true is default)', () => {
      const onClose = jasmine.createSpy<(r: CloseReason) => void>();
      attach({ onClose });

      pressEscape();

      expect(onClose).toHaveBeenCalledOnceWith('escape');
    });

    it('用輸入法選字時按 Esc 不關（isComposing、或只有 keyCode 229）', () => {
      const onClose = jasmine.createSpy<(r: CloseReason) => void>();
      const { ref } = attach({ onClose });

      for (const init of [{ isComposing: true }, { keyCode: 229 }]) {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, ...init }));
      }

      expect(onClose).not.toHaveBeenCalled();
      ref.detach();
    });

    it('closeOnEscape=false: Esc does NOT close ref', () => {
      const onClose = jasmine.createSpy<(r: CloseReason) => void>();
      const { ref } = attach({ closeOnEscape: false, onClose });

      pressEscape();

      expect(onClose).not.toHaveBeenCalled();
      ref.detach();
    });

    it('multiple refs: Esc closes only the topmost (last attached)', () => {
      const spy1 = jasmine.createSpy('onClose1');
      const spy2 = jasmine.createSpy('onClose2');
      const spy3 = jasmine.createSpy('onClose3');

      const { ref: ref1 } = attach({ onClose: spy1 });
      const { ref: ref2 } = attach({ onClose: spy2 });
      attach({ onClose: spy3 }); // topmost

      pressEscape();

      expect(spy3).toHaveBeenCalledOnceWith('escape');
      expect(spy1).not.toHaveBeenCalled();
      expect(spy2).not.toHaveBeenCalled();

      ref1.detach();
      ref2.detach();
    });

    it('second Esc closes the new topmost after the first one is gone', () => {
      const spy1 = jasmine.createSpy('onClose1');
      const spy2 = jasmine.createSpy('onClose2');

      const { ref: ref1 } = attach({ onClose: spy1 });
      attach({ onClose: spy2 });

      pressEscape(); // closes ref2 (topmost)
      pressEscape(); // closes ref1 (now topmost)

      expect(spy2).toHaveBeenCalledOnceWith('escape');
      expect(spy1).toHaveBeenCalledOnceWith('escape');
    });
  });

  // ── onClose reason values ────────────────────────────────────────────────────

  describe('onClose reasons', () => {
    it('"escape" — from Esc keydown', () => {
      const onClose = jasmine.createSpy<(r: CloseReason) => void>();
      attach({ onClose });
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(onClose).toHaveBeenCalledWith('escape');
    });

    it('"click-outside" — from outside pointerdown', () => {
      const onClose = jasmine.createSpy<(r: CloseReason) => void>();
      attach({ closeOnClickOutside: true, onClose });
      const outside = track(document.createElement('div'));
      document.body.appendChild(outside);
      outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      expect(onClose).toHaveBeenCalledWith('click-outside');
    });

    it('"modal-open" — from ModalStackService register', fakeAsync(() => {
      const onClose = jasmine.createSpy<(r: CloseReason) => void>();
      attach({ closeOnModalOpen: true, onClose });
      modalStack.register('reason-modal');
      TestBed.flushEffects();
      expect(onClose).toHaveBeenCalledWith('modal-open');
      modalStack.unregister('reason-modal');
    }));

    it('"trigger-removed" — from IntersectionObserver (trigger DOM-removed)', () => {
      const onClose = jasmine.createSpy<(r: CloseReason) => void>();
      const triggerEl = track(makeTriggerEl());
      const panelEl = track(makePanelEl());
      service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { onClose });

      fireIntersection(triggerEl, { isIntersecting: false, ratio: 0, width: 0, height: 0 });

      expect(onClose).toHaveBeenCalledWith('trigger-removed');
    });

    it('"manual" — from explicit detach()', () => {
      const onClose = jasmine.createSpy<(r: CloseReason) => void>();
      const { ref } = attach({ onClose });
      ref.detach();
      expect(onClose).toHaveBeenCalledWith('manual');
    });
  });

  // ── ResizeObserver ───────────────────────────────────────────────────────────

  describe('ResizeObserver', () => {
    it('trigger resize schedules a reposition via rAF', () => {
      const triggerEl = track(makeTriggerEl());
      const ref = service.attach(new ElementRef(triggerEl), pRef());
      rafQueue = []; // clear constructor rAF

      fireResize(triggerEl);

      expect(rafQueue.length).toBe(1);
      ref.detach();
    });

    it('multiple rapid resizes before rAF flush produce only one rAF (coalesced)', () => {
      const triggerEl = track(makeTriggerEl());
      const ref = service.attach(new ElementRef(triggerEl), pRef());
      rafQueue = [];

      fireResize(triggerEl);
      fireResize(triggerEl);
      fireResize(triggerEl);

      expect(rafQueue.length).toBe(1);
      ref.detach();
    });

    it('after detach, resize does not schedule rAF', () => {
      const triggerEl = track(makeTriggerEl());
      const ref = service.attach(new ElementRef(triggerEl), pRef());
      ref.detach();
      rafQueue = [];

      fireResize(triggerEl);

      expect(rafQueue.length).toBe(0);
    });
  });

  // ── 面板自己的大小改變（內容晚到，例如權限回來後選單多了幾項）──────────────────
  // 面板打開時矮、之後才撐高：原本只有觸發鈕的大小變化會重算，面板撐高超出視窗底部也不會翻上去

  describe('面板大小改變', () => {
    const viewportHeight = (): number => window.visualViewport?.height ?? window.innerHeight;

    function panelOfHeight(h: number): HTMLElement {
      const el = track(makePanelEl());
      el.style.height = h + 'px';
      el.style.width = '120px';
      return el;
    }

    it('元素錨點：面板撐高後下面放不下 → 下一幀翻到觸發鈕上方', () => {
      const vh = viewportHeight();
      const triggerEl = track(makeTriggerEl({ top: vh - 60, bottom: vh - 40 }));
      const panelEl = panelOfHeight(20);
      service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { placement: 'bottom-end' });
      flushRaf();
      expect(panelEl.style.top).toBe(`${vh - 40 + 4}px`);

      panelEl.style.height = '200px';
      fireResize(panelEl);
      expect(rafQueue.length).withContext('面板大小改變要排一次重算').toBe(1);
      flushRaf();

      expect(panelEl.style.top).toBe(`${vh - 60 - 4 - 200}px`);
    });

    it('座標錨點：面板撐高後下面放不下 → 下一幀翻到點的上方', () => {
      const vh = viewportHeight();
      const panelEl = panelOfHeight(20);
      service.attachAtPoint(100, vh - 40, new ElementRef(panelEl));
      flushRaf();
      expect(panelEl.style.top).toBe(`${vh - 40 + 4}px`);

      panelEl.style.height = '200px';
      fireResize(panelEl);
      expect(rafQueue.length).withContext('面板大小改變要排一次重算').toBe(1);
      flushRaf();

      expect(panelEl.style.top).toBe(`${vh - 40 - 4 - 200}px`);
    });

    it('面板撐高後下面仍放得下 → 不翻', () => {
      const vh = viewportHeight();
      const mid = Math.floor(vh / 2);
      const triggerEl = track(makeTriggerEl({ top: mid - 20, bottom: mid }));
      const panelEl = panelOfHeight(20);
      service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { placement: 'bottom-end' });
      flushRaf();

      panelEl.style.height = '100px';
      fireResize(panelEl);
      flushRaf();

      expect(panelEl.style.top).toBe(`${mid + 4}px`);
    });

    it('同一幀內面板與觸發鈕都改變大小 → 只排一次重算', () => {
      const triggerEl = track(makeTriggerEl());
      const panelEl = panelOfHeight(20);
      service.attach(new ElementRef(triggerEl), new ElementRef(panelEl));
      rafQueue = [];

      fireResize(panelEl);
      fireResize(triggerEl);
      fireResize(panelEl);

      expect(rafQueue.length).toBe(1);
    });

    it('關閉後面板大小改變不再重算', () => {
      const panelEl = panelOfHeight(20);
      const ref = service.attachAtPoint(100, 100, new ElementRef(panelEl));
      ref.detach();
      rafQueue = [];

      fireResize(panelEl);

      expect(rafQueue.length).toBe(0);
    });

    it('觀察器建在 Angular zone 外（Pattern 39）', () => {
      const zone = TestBed.inject(NgZone);
      zone.run(() => service.attachAtPoint(100, 100, new ElementRef(panelOfHeight(20))));
      expect(resizeObserverCreatedInZone.length).withContext('座標錨點也要觀察面板').toBeGreaterThan(0);
      expect(resizeObserverCreatedInZone.every(inZone => !inZone)).toBeTrue();
    });

    describe('只有面板變大小、觸發鈕沒動：留在現在這一側，這一側放不下才換邊', () => {
      function setTriggerRect(el: HTMLElement, top: number, bottom: number): void {
        (el.getBoundingClientRect as jasmine.Spy).and.returnValue({
          top, bottom, left: 50, right: 250, width: 200, height: bottom - top, x: 0, y: 0, toJSON: () => ({}),
        } as DOMRect);
      }

      it('可搜尋下拉：打開在上方，篩選後變矮、下面放得下了也留在上方，下緣貼著觸發鈕', () => {
        const vh = viewportHeight();
        const triggerEl = track(makeTriggerEl({ top: vh - 120, bottom: vh - 100 }));
        const panelEl = panelOfHeight(200);
        service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { placement: 'bottom-start' });
        flushRaf();
        expect(panelEl.style.top).withContext('打開時下面放不下 → 上方').toBe(`${vh - 120 - 4 - 200}px`);

        panelEl.style.height = '48px';
        fireResize(panelEl);
        flushRaf();
        expect(panelEl.style.top).withContext('變矮：留在上方，下緣貼著觸發鈕').toBe(`${vh - 120 - 4 - 48}px`);

        panelEl.style.height = '200px';
        fireResize(panelEl);
        flushRaf();
        expect(panelEl.style.top).withContext('清空篩選又變高：還是上方').toBe(`${vh - 120 - 4 - 200}px`);
      });

      it('日期選擇器：月份格在下方，切到比較高的年份格放不下 → 翻上去；切回月份格留在上方，不來回跳', () => {
        const vh = viewportHeight();
        // Karma 視窗只有約 413px 高：觸發鈕下方留 120px，月份格（100）放得下、年份格（140）放不下；上方約 265px 放得下年份格
        const triggerEl = track(makeTriggerEl({ top: vh - 144, bottom: vh - 124 }));
        const panelEl = panelOfHeight(100);
        service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { placement: 'bottom-start' });
        flushRaf();
        expect(panelEl.style.top).withContext('月份格放得下 → 下方').toBe(`${vh - 124 + 4}px`);

        panelEl.style.height = '140px';
        fireResize(panelEl);
        flushRaf();
        expect(panelEl.style.top).withContext('年份格下面放不下 → 上方').toBe(`${vh - 144 - 4 - 140}px`);

        panelEl.style.height = '100px';
        fireResize(panelEl);
        flushRaf();
        expect(panelEl.style.top).withContext('切回月份格：留在上方').toBe(`${vh - 144 - 4 - 100}px`);
      });

      it('觸發鈕移動了（捲動）：照原本的方向重新判斷', () => {
        const vh = viewportHeight();
        const triggerEl = track(makeTriggerEl({ top: vh - 120, bottom: vh - 100 }));
        const panelEl = panelOfHeight(200);
        const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { placement: 'bottom-start' });
        flushRaf();
        panelEl.style.height = '48px';
        fireResize(panelEl);
        flushRaf();

        const mid = Math.floor(vh / 2);
        setTriggerRect(triggerEl, mid - 20, mid);
        ref.reposition();
        expect(panelEl.style.top).withContext('上下都放得下 → 回到原本的下方').toBe(`${mid + 4}px`);
      });

      it('改了方向（updatePlacement）：照新的方向重新判斷', () => {
        const vh = viewportHeight();
        const mid = Math.floor(vh / 2);
        const triggerEl = track(makeTriggerEl({ top: mid - 20, bottom: mid }));
        const panelEl = panelOfHeight(100);
        const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { placement: 'bottom-start' });
        flushRaf();
        expect(panelEl.style.top).toBe(`${mid + 4}px`);

        ref.updatePlacement('top-start');
        flushRaf();
        expect(panelEl.style.top).toBe(`${mid - 20 - 4 - 100}px`);
      });

      it('stableFlipHeight 比實際內容矮（骨架少算了）：內容放不下這一側就換邊，不會被夾邊界推上去蓋住觸發鈕', () => {
        const vh = viewportHeight();
        const triggerEl = track(makeTriggerEl({ top: vh - 84, bottom: vh - 60 }));
        const panelEl = panelOfHeight(44);
        service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { placement: 'bottom-end', stableFlipHeight: 44 });
        flushRaf();
        expect(panelEl.style.top).withContext('骨架放得下 → 下方').toBe(`${vh - 60 + 4}px`);

        panelEl.style.height = '70px';
        fireResize(panelEl);
        flushRaf();
        expect(panelEl.style.top).withContext('內容比骨架高、下面放不下 → 上方').toBe(`${vh - 84 - 4 - 70}px`);
      });
    });

    it('真的 ResizeObserver：撐高一次後重算會停下來，不會因為改了位置又一直重算', async () => {
      window.ResizeObserver = REAL_RESIZE_OBSERVER;
      const vh = viewportHeight();
      const triggerEl = track(makeTriggerEl({ top: vh - 60, bottom: vh - 40 }));
      const panelEl = panelOfHeight(20);
      const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), {
        placement: 'bottom-end', boundMaxHeight: 400,
      });
      const repositionSpy = spyOn(ref as unknown as { reposition: () => void }, 'reposition').and.callThrough();
      const settle = async (): Promise<void> => {
        for (let i = 0; i < 6; i++) {
          await new Promise(r => setTimeout(r, 20));
          flushRaf();
        }
      };
      await settle();
      repositionSpy.calls.reset();

      panelEl.style.height = '200px';
      await settle();

      expect(panelEl.style.top).toBe(`${vh - 60 - 4 - 200}px`);
      expect(repositionSpy.calls.count()).withContext('撐高一次最多重算 3 次').toBeLessThanOrEqual(3);
      expect(repositionSpy.calls.count()).toBeGreaterThan(0);

      repositionSpy.calls.reset();
      await settle();
      expect(repositionSpy.calls.count()).withContext('穩定後不再重算').toBe(0);
    });
  });

  // ── IntersectionObserver ─────────────────────────────────────────────────────

  describe('IntersectionObserver', () => {
    it('trigger DOM-removed (ratio=0, size=0) → auto-detach with "trigger-removed"', () => {
      const onClose = jasmine.createSpy<(r: CloseReason) => void>();
      const triggerEl = track(makeTriggerEl());
      const ref = service.attach(new ElementRef(triggerEl), pRef(), { onClose });

      fireIntersection(triggerEl, { isIntersecting: false, ratio: 0, width: 0, height: 0 });

      expect(onClose).toHaveBeenCalledOnceWith('trigger-removed');
    });

    it('trigger scrolled out of viewport (ratio=0 but size>0) → does NOT detach', () => {
      const onClose = jasmine.createSpy<(r: CloseReason) => void>();
      const triggerEl = track(makeTriggerEl());
      const ref = service.attach(new ElementRef(triggerEl), pRef(), { onClose });

      // Still in DOM (has size) — just outside the scrolling viewport
      fireIntersection(triggerEl, { isIntersecting: false, ratio: 0, width: 200, height: 20 });

      expect(onClose).not.toHaveBeenCalled();
      ref.detach();
    });
  });

  // ── trackScroll (document strategy) ─────────────────────────────────────────

  describe('trackScroll', () => {
    it('scroll event schedules reposition when trackScroll=true', () => {
      const { ref } = attach({ trackScroll: true, scrollContainerStrategy: 'document' });
      rafQueue = [];

      document.dispatchEvent(new Event('scroll'));

      expect(rafQueue.length).toBeGreaterThan(0);
      ref.detach();
    });

    it('scroll event does NOT schedule reposition when trackScroll=false', () => {
      const { ref } = attach({ trackScroll: false, scrollContainerStrategy: 'document' });
      rafQueue = [];

      document.dispatchEvent(new Event('scroll'));

      expect(rafQueue.length).toBe(0);
      ref.detach();
    });
  });

  // ── trackScroll (nearest strategy：tooltip / error-tooltip) ─────────────────
  // 2026-11-06 Storybook 說明頁實測：錯誤提示所在的最近外框（overflow:auto、自己不會捲）在頁面很下面，
  // 整頁捲動時錯誤提示不跟著走、也不藏起來，被夾在視窗底邊。舊寫法只聽最近外框的 scroll、
  // 只拿最近外框判斷要不要藏：外層（整頁或更外層的容器）捲動完全收不到，錨點在視窗外也照樣顯示。

  describe('trackScroll — nearest', () => {
    const rect = (top: number, bottom: number): DOMRect => ({
      top, bottom, left: 50, right: 250, width: 200, height: bottom - top,
      x: 0, y: 0, toJSON: () => ({}),
    } as DOMRect);

    // 外框：overflow:auto 的容器；getBoundingClientRect 用 spy 固定，不依賴 Karma 頁面的實際版面
    function makeFrame(top: number, bottom: number, parent: HTMLElement = document.body): HTMLElement {
      const div = document.createElement('div');
      div.style.overflow = 'auto';
      parent.appendChild(div);
      spyOn(div, 'getBoundingClientRect').and.returnValue(rect(top, bottom));
      return parent === document.body ? track(div) : div;
    }

    function triggerIn(parent: HTMLElement, top: number, bottom: number): HTMLElement {
      const el = track(makeTriggerEl({ top, bottom }));
      parent.appendChild(el);
      return el;
    }

    function moveTrigger(el: HTMLElement, top: number, bottom: number): void {
      (el.getBoundingClientRect as jasmine.Spy).and.returnValue(rect(top, bottom));
    }

    // 與 service 同一個來源（visualViewport 測試會把它設成 undefined）
    const viewportHeight = (): number => window.visualViewport?.height ?? window.innerHeight;

    it('沒有外框、整頁捲動：面板跟著錨點重新定位', () => {
      const triggerEl = track(makeTriggerEl({ top: 100, bottom: 120 }));
      const panelEl = track(makePanelEl());
      const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { placement: 'bottom' });
      flushRaf();
      expect(panelEl.style.top).toBe('124px');

      moveTrigger(triggerEl, 60, 80);
      document.dispatchEvent(new Event('scroll'));
      flushRaf();

      expect(panelEl.style.top).toBe('84px');
      ref.detach();
    });

    it('最近的外框自己不捲、外層容器捲動：面板跟著錨點重新定位', () => {
      const outer = makeFrame(0, 400);
      const inner = makeFrame(50, 300, outer);
      const triggerEl = triggerIn(inner, 100, 120);
      const panelEl = track(makePanelEl());
      const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { placement: 'bottom' });
      flushRaf();
      expect(panelEl.style.top).toBe('124px');

      moveTrigger(triggerEl, 60, 80);
      outer.dispatchEvent(new Event('scroll'));
      flushRaf();

      expect(panelEl.style.top).toBe('84px');
      ref.detach();
    });

    it('沒有外框、錨點在視窗外：面板藏起來；捲回視窗內再出現', () => {
      const vh = viewportHeight();
      const triggerEl = track(makeTriggerEl({ top: vh + 100, bottom: vh + 120 }));
      const panelEl = track(makePanelEl());
      const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { placement: 'bottom' });
      flushRaf();
      expect(panelEl.style.display).toBe('none');

      moveTrigger(triggerEl, 100, 120);
      document.dispatchEvent(new Event('scroll'));
      flushRaf();

      expect(panelEl.style.display).toBe('');
      expect(panelEl.style.top).toBe('124px');
      ref.detach();
    });

    it('錨點在最近的外框裡、但外框整個在視窗外：面板藏起來（Storybook 說明頁的情況）', () => {
      const vh = viewportHeight();
      const frame = makeFrame(vh + 50, vh + 200);
      const triggerEl = triggerIn(frame, vh + 100, vh + 120);
      const panelEl = track(makePanelEl());
      const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { placement: 'bottom' });
      flushRaf();

      expect(panelEl.style.display).toBe('none');
      ref.detach();
    });

    it('錨點在最近的外框裡、但被外層容器捲到可視範圍外：面板藏起來', () => {
      const outer = makeFrame(200, 400);
      const inner = makeFrame(100, 300, outer);
      const triggerEl = triggerIn(inner, 150, 170);
      const panelEl = track(makePanelEl());
      const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { placement: 'bottom' });
      flushRaf();

      expect(panelEl.style.display).toBe('none');
      ref.detach();
    });

    it('錨點在最近的外框裡、也在視窗內：照常顯示', () => {
      const frame = makeFrame(50, 300);
      const triggerEl = triggerIn(frame, 100, 120);
      const panelEl = track(makePanelEl());
      const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { placement: 'bottom' });
      flushRaf();

      expect(panelEl.style.display).toBe('');
      expect(panelEl.style.top).toBe('124px');
      ref.detach();
    });

    it('detach 之後，捲動不再重新定位，document 的 scroll 監聽也拿掉', () => {
      const removeSpy = spyOn(document, 'removeEventListener').and.callThrough();
      const triggerEl = track(makeTriggerEl({ top: 100, bottom: 120 }));
      const panelEl = track(makePanelEl());
      const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { placement: 'bottom' });
      flushRaf();
      expect(panelEl.style.top).toBe('124px');
      expect(scrollListeners.length).toBe(1);
      ref.detach();
      expect(removeSpy).toHaveBeenCalledWith('scroll', scrollListeners[0].fn, jasmine.objectContaining({ capture: true }));

      moveTrigger(triggerEl, 60, 80);
      document.dispatchEvent(new Event('scroll'));
      flushRaf();

      // 只看自己的面板：其他測試檔留下的浮層被叫醒不算數
      expect(panelEl.style.top).toBe('124px');
    });

    it('顯示中、錨點往上捲出視窗：面板藏起來', () => {
      const triggerEl = track(makeTriggerEl({ top: 100, bottom: 120 }));
      const panelEl = track(makePanelEl());
      const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { placement: 'bottom' });
      flushRaf();
      expect(panelEl.style.display).toBe('');

      moveTrigger(triggerEl, -60, -10);
      document.dispatchEvent(new Event('scroll'));
      flushRaf();

      expect(panelEl.style.display).toBe('none');
      ref.detach();
    });

    it('錨點落在最近外框的下緣外（仍在視窗內）：面板藏起來', () => {
      const frame = makeFrame(0, 200);
      const triggerEl = triggerIn(frame, 250, 270);
      const panelEl = track(makePanelEl());
      const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { placement: 'bottom' });
      flushRaf();

      expect(panelEl.style.display).toBe('none');
      ref.detach();
    });

    it('nearest 但 trackScroll:false（date-picker 的用法）：錨點在視窗外也不藏', () => {
      const vh = viewportHeight();
      const triggerEl = track(makeTriggerEl({ top: vh + 100, bottom: vh + 120 }));
      const panelEl = track(makePanelEl());
      const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), {
        placement: 'bottom', trackScroll: false,
      });
      flushRaf();

      expect(panelEl.style.display).toBe('');
      ref.detach();
    });

    it('藏著時錨點因版面變動（沒有捲動）回到視窗內：收到進入視窗的通知後面板再出現', () => {
      const vh = viewportHeight();
      const triggerEl = track(makeTriggerEl({ top: vh + 100, bottom: vh + 120 }));
      const panelEl = track(makePanelEl());
      const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { placement: 'bottom' });
      flushRaf();
      expect(panelEl.style.display).toBe('none');

      moveTrigger(triggerEl, 100, 120);
      fireIntersection(triggerEl, { isIntersecting: true, ratio: 1, width: 200, height: 20 });
      flushRaf();

      expect(panelEl.style.display).toBe('');
      expect(panelEl.style.top).toBe('124px');
      ref.detach();
    });

    it('錨點在 position:fixed 的祖先裡：再往外的可捲容器不算，不會誤藏（例如沒搬到 body 的 app-drawer-shell）', () => {
      const outer = makeFrame(0, 100);
      const fixedBox = document.createElement('div');
      fixedBox.style.position = 'fixed';
      outer.appendChild(fixedBox);
      const triggerEl = triggerIn(fixedBox, 300, 320);
      const panelEl = track(makePanelEl());
      const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { placement: 'bottom' });
      flushRaf();

      expect(panelEl.style.display).toBe('');
      expect(panelEl.style.top).toBe('324px');
      ref.detach();
    });

    it('捲動跟錨點無關的元素（例如 body 底下的選單清單）：不重新定位', () => {
      const triggerEl = track(makeTriggerEl({ top: 100, bottom: 120 }));
      const panelEl = track(makePanelEl());
      const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { placement: 'bottom' });
      flushRaf();
      const unrelated = track(document.createElement('div'));
      document.body.appendChild(unrelated);

      moveTrigger(triggerEl, 60, 80);
      unrelated.dispatchEvent(new Event('scroll'));
      flushRaf();

      expect(panelEl.style.top).toBe('124px');
      ref.detach();
    });

    it('在 Angular zone 裡 attach，scroll 監聽仍掛在 zone 外：捲動不觸發變更偵測', () => {
      const zone = TestBed.inject(NgZone);
      const ref = zone.run(() => service.attach(tRef(), pRef(), { placement: 'bottom' }));

      expect(scrollListeners.map(l => l.inAngularZone)).toEqual([false]);
      ref.detach();
    });

    it('document 策略不因錨點在視窗外而藏起來（範圍只動 nearest）', () => {
      const vh = viewportHeight();
      const triggerEl = track(makeTriggerEl({ top: vh + 100, bottom: vh + 120 }));
      const panelEl = track(makePanelEl());
      const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), {
        placement: 'bottom', scrollContainerStrategy: 'document',
      });
      flushRaf();

      expect(panelEl.style.display).toBe('');
      ref.detach();
    });
  });

  // ── reposition() updates panel position ─────────────────────────────────────

  describe('reposition()', () => {
    it('initial reposition positions panel with position:fixed', () => {
      const { ref, panel } = attach({ placement: 'bottom' });

      flushRaf();

      expect(panel.style.position).toBe('fixed');
      ref.detach();
    });

    it('manual reposition() re-calculates after trigger moves', () => {
      const triggerEl = track(makeTriggerEl({ top: 100, bottom: 120 }));
      const panelEl = track(makePanelEl());
      const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { placement: 'bottom' });

      flushRaf(); // initial: top = 120 + 4 = 124
      expect(panelEl.style.top).toBe('124px');

      // Simulate trigger moved down
      (triggerEl.getBoundingClientRect as jasmine.Spy).and.returnValue({
        top: 300, bottom: 320, left: 50, right: 250, width: 200, height: 20,
        x: 0, y: 0, toJSON: () => ({}),
      } as DOMRect);

      ref.reposition(); // manual trigger: top = 320 + 4 = 324
      expect(panelEl.style.top).toBe('324px');
      ref.detach();
    });

    it('updatePlacement() changes placement direction', () => {
      const triggerEl = track(makeTriggerEl({ top: 200, bottom: 220 }));
      const panelEl = track(makePanelEl());
      const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { placement: 'bottom' });

      flushRaf(); // bottom: top = 220 + 4 = 224
      expect(panelEl.style.top).toBe('224px');

      ref.updatePlacement('top');
      flushRaf(); // top: top = 200 - 4 - 0 = 196
      expect(panelEl.style.top).toBe('196px');
      ref.detach();
    });
  });

  // ── visualViewport integration ───────────────────────────────────────────────

  describe('visualViewport', () => {
    it('visualViewport resize triggers reposition for all active refs', () => {
      const vpListeners: Record<string, EventListener> = {};
      const mockVP = {
        height: 600,
        addEventListener: (type: string, fn: EventListener) => { vpListeners[type] = fn; },
        removeEventListener: () => {},
      };
      Object.defineProperty(window, 'visualViewport', { value: mockVP, configurable: true });

      const triggerEl = track(makeTriggerEl({ top: 100, bottom: 120 }));
      const panelEl = track(makePanelEl());
      const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { placement: 'bottom' });
      flushRaf(); // initial reposition

      // Move trigger and fire visualViewport resize
      (triggerEl.getBoundingClientRect as jasmine.Spy).and.returnValue({
        top: 400, bottom: 420, left: 50, right: 250, width: 200, height: 20,
        x: 0, y: 0, toJSON: () => ({}),
      } as DOMRect);
      vpListeners['resize']?.(new Event('resize'));

      expect(panelEl.style.top).toBe('424px'); // 420 + 4
      ref.detach();

      Object.defineProperty(window, 'visualViewport', { value: undefined, configurable: true });
    });

    // ── iOS 鍵盤：visual 座標 → fixed 座標換算（offsetTop / offsetLeft）────────────
    // 座標系事實（2026-07-25 真 iPhone 實測，推薦員工 autocomplete 鍵盤開啟時直接量得）：
    //   offsetTop=208、面板 style.top=212px 時，量到 getBoundingClientRect().top=4
    //   → 212 − 208 = 4，差值恰為 offsetTop。
    // 即：getBoundingClientRect() 回傳 **visual viewport** 座標，position:fixed 吃
    // **layout viewport** 座標，兩者相差 (offsetLeft, offsetTop)。
    // 所以 reposition() 內所有運算維持 visual 座標（可視區間就是 [0, height]，anchorRect 同框），
    // 唯一需要換算的是寫入 style.top/left 的那一步。
    // 下列四支同時否證兩種錯法：(a) 完全不換算（原始 bug，面板上移 offsetTop 被切在畫面外）、
    // (b) 改用 [offsetTop, offsetTop+height] 當運算區間（把 anchorRect 誤當 layout 座標）。
    const IOS_KEYBOARD_VP = { height: 415, offsetTop: 208, offsetLeft: 0 };

    function withIosKeyboardViewport(
      overrides: Partial<typeof IOS_KEYBOARD_VP>,
      fn: () => void,
    ): void {
      Object.defineProperty(window, 'visualViewport', {
        value: {
          ...IOS_KEYBOARD_VP, ...overrides,
          addEventListener: () => {}, removeEventListener: () => {},
        },
        configurable: true,
      });
      try {
        fn();
      } finally {
        Object.defineProperty(window, 'visualViewport', { value: undefined, configurable: true });
      }
    }

    it('offsetTop > 0：style.top = visual 定位 + offsetTop（面板才真正落在 anchor 下緣）', () => {
      withIosKeyboardViewport({}, () => {
        // anchor visual 149–191（實測值）→ visual 目標 top = 191 + gap 4 = 195
        // → 寫入 fixed 座標須 +208 = 403px，量回來才是 visual 195（貼齊 anchor 下緣）
        // 錯法 (a) 不換算：寫 195 → 量到 visual −13 → 被切在畫面頂端外（原始 bug）
        // 錯法 (b) 區間含 offsetTop：clamp 下限 208+4 → 寫 212 → 量到 visual 4（釘在畫面最上緣）
        const triggerEl = track(makeTriggerEl({ top: 149, bottom: 191 }));
        const panelEl = track(makePanelEl());
        const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { placement: 'bottom-start' });

        flushRaf();

        expect(panelEl.style.top).toBe('403px');
        ref.detach();
      });
    });

    it('offsetLeft > 0（縮放）：style.left = visual 定位 + offsetLeft', () => {
      withIosKeyboardViewport({ offsetLeft: 30 }, () => {
        // anchor visual left = 50（makeTriggerEl 預設）→ bottom-start：visual left = 50
        // → 寫入 fixed 座標須 +30 = 80px；錯法 (a) 不換算會寫 50px
        const triggerEl = track(makeTriggerEl({ top: 149, bottom: 191, left: 50, right: 250 }));
        const panelEl = track(makePanelEl());
        const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), { placement: 'bottom-start' });

        flushRaf();

        expect(panelEl.style.left).toBe('80px');
        ref.detach();
      });
    });

    it('offsetTop > 0：boundMaxHeight 的可用空間仍以 visual 區間（[0, height]）計算', () => {
      withIosKeyboardViewport({}, () => {
        // avail = 415 - (191 + 4) - 8 = 212 → maxHeight = max(120, min(240, 212)) = 212
        // 錯法 (b) 會用 (208+415) - 195 - 8 = 420 → 撞上限得 240px（限高等於失效）
        const triggerEl = track(makeTriggerEl({ top: 149, bottom: 191 }));
        const panelEl = track(makePanelEl());
        const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), {
          placement: 'bottom-start',
          boundMaxHeight: 240,
        });

        flushRaf();

        expect(panelEl.style.maxHeight).toBe('212px');
        ref.detach();
      });
    });

    it('offsetTop > 0：翻轉判斷仍以 visual 區間為準，翻轉後同樣要換算座標', () => {
      withIosKeyboardViewport({}, () => {
        // anchor visual 250–292，stableFlipHeight = 240：
        // 下方 292 + 4 + 240 = 536 > 415（visual 區間下緣）→ 空間不足；
        // 上方 250 - 4 - 240 = 6 ≥ 0 → 翻到 top：visual top = 250 - 4 - 0 = 246
        // → 寫入 fixed 座標 246 + 208 = 454px
        // 錯法 (a)：246px（未換算）／錯法 (b)：536 ≤ 623 → 誤判空間足夠不翻 → 296px
        const triggerEl = track(makeTriggerEl({ top: 250, bottom: 292 }));
        const panelEl = track(makePanelEl());
        const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl), {
          placement: 'bottom-start',
          stableFlipHeight: 240,
        });

        flushRaf();

        expect(panelEl.style.top).toBe('454px');
        ref.detach();
      });
    });
  });

  // ── z-index calculation ──────────────────────────────────────────────────────

  describe('z-index calculation', () => {
    it('panel 忽略祖先 stacking context z-index，一律使用 9999 floor（對齊 pre-migration：portal 永遠在 modal/wizard 之上）', () => {
      const container = track(document.createElement('div'));
      container.style.position = 'relative';
      container.style.zIndex = '500';
      document.body.appendChild(container);

      const triggerEl = makeTriggerEl();
      container.appendChild(triggerEl);
      track(triggerEl);

      const panelEl = track(makePanelEl());
      const ref = service.attach(new ElementRef(triggerEl), new ElementRef(panelEl));

      // 不再是 nearest stacking context + 1（501）；Z_INDEX_FLOOR 起算的單調 counter
      expect(panelEl.style.zIndex).toBe('9999');
      ref.detach();
    });

    it('panel gets z-index 9999 when no stacking context found in ancestor chain', () => {
      const { ref, panel } = attach();
      expect(panel.style.zIndex).toBe('9999');
      ref.detach();
    });
  });

  // ── viewport flip ────────────────────────────────────────────────────────────

  describe('viewport flip', () => {
    it('placement="bottom" flips to "top" when trigger bottom + gap exceeds viewport height', () => {
      const vh = window.innerHeight; // 768 in JSDOM
      // trigger bottom at vh-3: bottom+gap = (768-3)+4 = 769 > 768 → flip to top
      const triggerTop = vh - 30;
      const triggerBottom = vh - 3;
      const triggerEl = track(makeTriggerEl({ top: triggerTop, bottom: triggerBottom }));
      const panelEl = track(makePanelEl());
      const ref = service.attach(
        new ElementRef(triggerEl),
        new ElementRef(panelEl),
        { placement: 'bottom' },
      );

      flushRaf();

      // After flip to 'top': top = triggerTop - gap - panelH = (vh-30) - 4 - 0
      const expectedTop = triggerTop - 4;
      expect(panelEl.style.top).toBe(`${expectedTop}px`);
      ref.detach();
    });

    it('placement="bottom" stays bottom when there is sufficient space', () => {
      const vh = window.innerHeight;
      // trigger bottom at vh/2: plenty of space below
      const triggerBottom = Math.floor(vh / 2);
      const triggerTop = triggerBottom - 20;
      const triggerEl = track(makeTriggerEl({ top: triggerTop, bottom: triggerBottom }));
      const panelEl = track(makePanelEl());
      const ref = service.attach(
        new ElementRef(triggerEl),
        new ElementRef(panelEl),
        { placement: 'bottom' },
      );

      flushRaf();

      // Should stay bottom: top = triggerBottom + gap
      const expectedTop = triggerBottom + 4;
      expect(panelEl.style.top).toBe(`${expectedTop}px`);
      ref.detach();
    });
  });

  // ── attachAtPoint ────────────────────────────────────────────────────────────

  describe('attachAtPoint', () => {
    it('positions panel at given viewport coordinates with placement="bottom-start" default', () => {
      const panelEl = track(makePanelEl());
      const ref = service.attachAtPoint(100, 200, new ElementRef(panelEl));

      flushRaf();

      // placement='bottom-start': top = y + gap = 200 + 4 = 204, left = x = 100
      expect(panelEl.style.top).toBe('204px');
      expect(panelEl.style.left).toBe('100px');
      expect(panelEl.style.position).toBe('fixed');
      ref.detach();
    });

    it('clamps left to min 4px when x is near viewport left edge', () => {
      const panelEl = track(makePanelEl());
      const ref = service.attachAtPoint(2, 200, new ElementRef(panelEl)); // x=2 < clamp min 4

      flushRaf();

      expect(panelEl.style.left).toBe('4px');
      ref.detach();
    });

    it('頁面有佔寬度的捲軸：右邊界用扣掉捲軸的寬度夾，面板不會被捲軸擠窄（沒固定寬度的面板會一路縮）', () => {
      const scrollbar = 15;
      const docEl = document.documentElement;
      Object.defineProperty(docEl, 'clientWidth', { configurable: true, get: () => window.innerWidth - scrollbar });
      try {
        const panelEl = track(makePanelEl());
        panelEl.style.width = '120px';
        panelEl.style.height = '20px';
        const ref = service.attachAtPoint(window.innerWidth - 10, 200, new ElementRef(panelEl));
        flushRaf();
        expect(panelEl.style.left).toBe(`${window.innerWidth - scrollbar - 120 - 4}px`);
        ref.detach();
      } finally {
        delete (docEl as unknown as Record<string, unknown>)['clientWidth'];
      }
    });

    it('accepts custom placement override', () => {
      const panelEl = track(makePanelEl());
      const ref = service.attachAtPoint(100, 200, new ElementRef(panelEl), { placement: 'top-start' });

      flushRaf();

      // placement='top-start': top = y - gap - panelH = 200 - 4 - 0 = 196, left = x = 100
      expect(panelEl.style.top).toBe('196px');
      expect(panelEl.style.left).toBe('100px');
      ref.detach();
    });
  });

  // ── No existing component changes (Phase 0 scope integrity) ─────────────────

  describe('Phase 0 scope — no existing elements modified', () => {
    it('service exists in src/app/shared/services/ and is injectable', () => {
      expect(service).toBeTruthy();
      expect(service.attach).toBeDefined();
      expect(service.attachAtPoint).toBeDefined();
    });
  });
});

// 使用端的測試常用只有幾個方法的假物件代替 ModalStackService（mendesky-web 有 25 個測試檔這樣做）。
// 浮層服務建立時不能依賴 ModalStackService 上額外的方法，否則那些測試一建立浮層服務就全部壞掉（2026-11-09）。
describe('PortalPositioningService — 使用端用假的 ModalStackService', () => {
  it('假物件只有 register、unregister、isTopmost → 浮層服務照樣建立得起來', () => {
    TestBed.configureTestingModule({
      providers: [
        PortalPositioningService,
        { provide: ModalStackService, useValue: { register: () => {}, unregister: () => {}, isTopmost: () => true } },
      ],
    });

    expect(() => TestBed.inject(PortalPositioningService)).not.toThrow();
  });
});
