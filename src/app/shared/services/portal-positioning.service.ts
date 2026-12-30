import { ElementRef, ErrorHandler, Injectable, NgZone, inject } from '@angular/core';
import { ModalStackService } from '../../core/services/modal-stack.service';
import { ModalOpenNotifier } from '../../core/services/modal-open-notifier.service';
import { isImeKey } from './ime-key';

export type Placement =
  | 'top' | 'bottom' | 'left' | 'right'
  | 'top-start' | 'top-end' | 'bottom-start' | 'bottom-end';

export type CloseReason =
  | 'escape' | 'click-outside' | 'modal-open' | 'trigger-removed' | 'manual';

export interface AttachOptions {
  /** 預設 'bottom'；point-anchored 模式預設 'bottom-start' */
  placement?: Placement;
  /** 預設 true；date-picker 用 false */
  trackScroll?: boolean;
  /** 預設 false；error-tooltip 用 true */
  closeOnModalOpen?: boolean;
  /** 預設 false；action-menu / autocomplete / select / date-picker 用 true */
  closeOnClickOutside?: boolean;
  /** 預設 true；error-tooltip 應傳 false（隨 errorMessage 狀態，非手動關閉） */
  closeOnEscape?: boolean;
  /**
   * 關閉時通知 caller 原因。
   * reason 為 'modal-open' 時，在 ModalStackService.register 當下同步呼叫，常落在變更偵測途中
   * （例如 app-dialog 的 ngOnChanges）。這時直接改模板綁定的一般欄位（非 signal），開發模式可能丟 NG0100。
   */
  onClose?: (reason: CloseReason) => void;
  /**
   * 預設 'nearest'；兩種策略都在 document capture phase 監聽 scroll（NgZone 外）。
   * - 'nearest'：只有錨點的祖先或整頁捲動才 reposition；錨點上下捲出任何一層 overflow scrollable 祖先
   *   （往上找到 position:fixed 的祖先就停）、或上下捲出視窗時隱藏 panel（tooltip / error-tooltip）
   * - 'document'：任何捲動都 reposition、不隱藏（action-menu / autocomplete / select）
   */
  scrollContainerStrategy?: 'nearest' | 'document';
  /** GAP 間距，預設 4px */
  gap?: number;
  /** effective placement 改變時通知 caller（viewport flip 後，caller 同步箭頭方向等 UI 元素） */
  onPlacementChange?: (placement: Placement) => void;
  /**
   * 邏輯祖先錨點：point-anchored（attachAtPoint，無 trigger 元素）的浮層用此告訴 click-outside
   * 的 ancestor-protection「我邏輯上屬於哪個元素之下」。典型：巢狀 flyout（如下載 submenu）的觸發鈕
   * 位於父選單 panel 內 → 帶入該觸發鈕，點 flyout 內容時父選單不會被誤判成 click-outside 而關閉。
   * 它也就是這個浮層的觸發鈕：按下它本身不算點外面，跟 element-anchored 的 trigger 一樣
   * （浮層不會在按下時先關；再按一次要不要關，由觸發鈕的點擊處理切換）。
   */
  ancestorAnchorEl?: HTMLElement;
  /**
   * 跟這個浮層算在一起的其他元素（opt-in）。浮層自己畫在 body 底下的附屬面板（例如 action-menu 的補充說明面板）
   * 不在浮層裡面，按它會被當成點外面；列在這裡的元素，按下時跟按浮層裡面一樣，不會關掉浮層。
   * 用函式取：附屬面板常常是之後才出現、會被換掉的元素，每次按下時才問現在是哪些
   */
  companionEls?: () => ReadonlyArray<Element | null | undefined>;
  /**
   * 翻轉方向判斷用的「穩定高度」（opt-in）。有值時，上下翻轉決策改用此固定高度而非
   * 即時 panel 高度 → panel 內容筆數變化時不再反覆翻面跳動（autocomplete 手機打字時）。
   * 面板實際比它高時改用實際高度判斷：這一側放不下、另一側放得下就換邊，不會被夾邊界推上去蓋住觸發鈕；
   * 兩側都放不下時留在這一側、夾在視窗內，會蓋住觸發鈕（每次重算都用當下的高度判斷，面板高度在補間時會一幀一幀變）。
   */
  stableFlipHeight?: number;
  /**
   * 動態限高上限（opt-in，Rule 15）。有值時，panel maxHeight 夾在
   * min(此上限, 選定方向可用空間) → 鍵盤縮小視窗時不會蓋滿畫面。
   */
  boundMaxHeight?: number;
  /**
   * 停用自動翻轉（opt-in，true 時 reposition 不 flip、永遠維持原 placement）。用於 autocomplete
   * 手機打字情境：鍵盤在下方時強制向下開，避免翻上去後面板高度隨結果筆數變動而近輸入框那側位移。
   */
  disableFlip?: boolean;
  /**
   * 兩側都放不下時依序改試的方向（opt-in，2026-12-16 選單停用原因）。先照 placement 判斷、放不下再翻到對側（原本的翻轉）；
   * 翻完這一側還是放不下，才依序試這裡的方向，用第一個放得下的；全都放不下就用第一個。
   * 例：['bottom', 'top']＝右側 → 左側 → 下方 → 上方。沒給就跟原本一樣：兩側都放不下時留在這一側、夾回視窗內（會蓋住觸發元素）
   */
  fallbackPlacements?: readonly Placement[];
  /**
   * 縮放動畫的原點放在觸發點那一側（opt-in）。每次定位都依實際開的方向（翻轉後）重設
   * panel 的 transform-origin：往下開放在面板上緣外、觸發點中線；翻到上方放在面板下緣外；
   * 左右開同理。彈出元件「從觸發點展開、關閉縮回觸發點」靠它（styles/_popover-motion.scss）。
   */
  originAtAnchor?: boolean;
}

/**
 * 縮放原點：觸發點相對於面板的位置（originAtAnchor 用）。
 * 上下開的時候，垂直方向用「面板邊緣到觸發點的距離」：往上開寫成 calc(100% + 距離)，
 * 面板高度之後變了（內容載入、篩選）原點仍貼著觸發點那一側；水平方向取觸發點中線，夾在面板寬度內。
 */
function anchorOrigin(
  placement: Placement,
  anchor: { top: number; left: number; right: number; bottom: number; width: number; height: number },
  top: number, left: number, panelW: number, panelH: number,
): string {
  const clamp = (v: number, max: number) => Math.round(Math.max(0, Math.min(max, v)));
  const x = clamp(anchor.left + anchor.width / 2 - left, panelW);
  const y = clamp(anchor.top + anchor.height / 2 - top, panelH);
  if (placement.startsWith('top')) return `${x}px calc(100% + ${Math.round(anchor.top - (top + panelH))}px)`;
  if (placement.startsWith('bottom')) return `${x}px ${Math.round(anchor.bottom - top)}px`;
  if (placement === 'left') return `calc(100% + ${Math.round(anchor.left - (left + panelW))}px) ${y}px`;
  return `${Math.round(anchor.right - left)}px ${y}px`;
}

export interface PortalOverlayRef {
  /** 動態切換方向（caller 在偵測到外部條件變化時呼叫） */
  updatePlacement(placement: Placement): void;
  /** 強制重新計算位置（escape hatch；正常由內建 observer 自動處理） */
  reposition(): void;
  /** 關閉並清理 */
  detach(): void;
}

interface AnchorElement { kind: 'element'; el: HTMLElement; }
interface AnchorPoint { kind: 'point'; x: number; y: number; }
type Anchor = AnchorElement | AnchorPoint;

/** z-index 起始值：確保 portal 永遠位於 modal/wizard（z ~ 500）之上，對齊 pre-migration 行為 */
const Z_INDEX_FLOOR = 9999;

class InternalOverlayRef implements PortalOverlayRef {
  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private intersectionObserver: IntersectionObserver | null = null;
  /** nearest 策略：錨點往上所有 overflow scrollable 祖先（判斷要不要隱藏用） */
  private scrollParents: HTMLElement[] = [];
  private onScroll = (e: Event) => {
    // nearest：只有錨點的祖先（或整頁）捲動會移動錨點。捲別的元素（例如 body 底下的選單清單）不用重算，
    // 不然表單上每個開著的錯誤提示都會被叫醒。
    if (this.options.scrollContainerStrategy === 'nearest' && this.anchor.kind === 'element') {
      const target = e.target;
      const movesAnchor = target === document || target === document.documentElement || target === document.body
        || (target instanceof Node && target.contains(this.anchor.el));
      if (!movesAnchor) return;
    }
    this.scheduleReposition();
  };
  private onResize = () => this.scheduleReposition();
  private detached = false;
  private lastEffectivePlacement: Placement | null = null;
  /**
   * 上一次定位時觸發鈕的位置與視窗大小。這次跟上次一樣，代表只有面板自己變了大小（篩選後變矮、日期格換成年份格、
   * 選單內容晚到）：留在現在這一側，這一側放不下才換邊。不然面板一變矮就從預設方向重判，會在觸發鈕上下來回跳
   */
  private lastLayoutKey: string | null = null;
  /** 使用端改了方向（updatePlacement）：下一次照新方向重判，不沿用現在這一側 */
  private placementChanged = false;

  /** 開啟時的 ModalStack stackSize；closeOnModalOpen 用此判斷是否要關閉 */
  readonly openedAtStackSize: number;

  constructor(
    private readonly anchor: Anchor,
    private readonly panelEl: HTMLElement,
    private placement: Placement,
    private readonly options: Required<Pick<AttachOptions,
      'trackScroll' | 'closeOnModalOpen' | 'closeOnClickOutside' | 'closeOnEscape' | 'scrollContainerStrategy' | 'gap'>> & { onClose?: (reason: CloseReason) => void; onPlacementChange?: (placement: Placement) => void; ancestorAnchorEl?: HTMLElement; companionEls?: () => ReadonlyArray<Element | null | undefined>; stableFlipHeight?: number; boundMaxHeight?: number; disableFlip?: boolean; fallbackPlacements?: readonly Placement[]; originAtAnchor?: boolean },
    private readonly modalStackSize: number,
    private readonly zIndex: number,
    private readonly removeFromService: (ref: InternalOverlayRef) => void,
  ) {
    this.openedAtStackSize = modalStackSize;
    this.setupPanelStyle();
    this.attachObservers();
    this.attachScrollListeners();
    requestAnimationFrame(() => this.reposition());
  }

  get triggerEl(): HTMLElement | null {
    return this.anchor.kind === 'element' ? this.anchor.el : null;
  }

  /** 邏輯祖先錨點（point-anchored 浮層用，供 ancestor-protection 判斷）；無則 null */
  get ancestorAnchorEl(): HTMLElement | null {
    return this.options.ancestorAnchorEl ?? null;
  }

  get isCloseOnClickOutside(): boolean { return this.options.closeOnClickOutside; }
  get isCloseOnEscape(): boolean { return this.options.closeOnEscape; }
  get isCloseOnModalOpen(): boolean { return this.options.closeOnModalOpen; }

  panelContains(target: EventTarget | null): boolean {
    if (!(target instanceof Node)) return false;
    if (this.panelEl.contains(target)) return true;
    return (this.options.companionEls?.() ?? []).some((el) => !!el && el.contains(target));
  }

  triggerContains(target: EventTarget | null): boolean {
    if (this.anchor.kind !== 'element') return false;
    if (!(target instanceof Node)) return false;
    return this.anchor.el.contains(target);
  }

  /** 按到的是不是邏輯祖先錨點（point-anchored 浮層的「觸發鈕」，例如上層選單裡打開它的那一項） */
  ancestorAnchorContains(target: EventTarget | null): boolean {
    if (!(target instanceof Node)) return false;
    return !!this.options.ancestorAnchorEl?.contains(target);
  }

  updatePlacement(placement: Placement): void {
    this.placement = placement;
    this.placementChanged = true;
    this.scheduleReposition();
  }

  reposition(): void {
    if (this.detached) return;
    // 以下所有運算都在 **visual viewport 座標**（anchorRect 來自 getBoundingClientRect，
    // 與 vw/vh 同框；可視區間就是 [0, vh]）。寫入 style.top/left 前再換算成 fixed 座標，
    // 見本函式末端的座標換算註解。
    // 寬度扣掉頁面佔寬度的捲軸（Windows、整頁捲動的頁面）：用 innerWidth（含捲軸）夾右邊界，
    // 沒固定寬度的面板會被捲軸擠窄；面板變窄又觸發重算，會一幀一幀一路縮下去。
    // 取兩者較小的：手機縮放時 innerWidth 是可視區的寬度，比 clientWidth 小
    const vw = Math.min(window.innerWidth, document.documentElement.clientWidth || window.innerWidth);
    const vvp = window.visualViewport;
    const vh = (vvp?.height ?? window.innerHeight);

    let anchorRect: { top: number; left: number; right: number; bottom: number; width: number; height: number };

    if (this.anchor.kind === 'element') {
      const r = this.anchor.el.getBoundingClientRect();
      // anchor 已歸零（被 *ngIf 移除但 IntersectionObserver 還沒觸發）→ 主動 detach
      if (r.width === 0 && r.height === 0) {
        this.close('trigger-removed');
        return;
      }
      anchorRect = { top: r.top, left: r.left, right: r.right, bottom: r.bottom, width: r.width, height: r.height };

      // nearest 策略：錨點上下捲出任何一層可捲動祖先、或上下捲出視窗（visual 座標 [0, vh]）時隱藏（tooltip / error-tooltip）。
      // 只看最近一層不夠：最近的外框可能自己不會捲（例如只設了 overflow:auto 的區塊），真正在捲的是外層或整頁，
      // 錨點早已不在畫面上，面板卻被夾在視窗邊緣顯示（2026-11-06 Storybook 說明頁實測）。
      if (this.options.scrollContainerStrategy === 'nearest' && this.options.trackScroll) {
        const visible = r.bottom > 0 && r.top < vh && this.scrollParents.every((p) => {
          const c = p.getBoundingClientRect();
          return r.bottom > c.top && r.top < c.bottom;
        });
        this.panelEl.style.display = visible ? '' : 'none';
        if (!visible) return;
      }
    } else {
      anchorRect = {
        top: this.anchor.y, left: this.anchor.x,
        right: this.anchor.x, bottom: this.anchor.y,
        width: 0, height: 0,
      };
    }

    const panelW = this.panelEl.offsetWidth || 0;
    let panelH = this.panelEl.offsetHeight || 0;
    const gap = this.options.gap;
    // 翻轉決策改用「穩定高度」（opt-in）：panel 內容筆數變化時不重算翻面，消除跳動。
    // 實際內容比穩定高度高（例如選單的骨架少算了列數）時改用實際高度，不然放不下也不換邊，會被下面夾邊界推上去蓋住觸發鈕
    const flipH = Math.max(this.options.stableFlipHeight ?? 0, panelH);

    const fitsBelow = anchorRect.bottom + gap + flipH <= vh;
    const fitsAbove = anchorRect.top - gap - flipH >= 0;
    const fitsRight = anchorRect.right + gap + panelW <= vw;
    const fitsLeft = anchorRect.left - gap - panelW >= 0;

    // 只有面板自己變了大小（觸發鈕、視窗都沒變、方向也沒改）：從現在這一側判斷（見 lastLayoutKey）
    const layoutKey = `${anchorRect.top},${anchorRect.left},${anchorRect.right},${anchorRect.bottom},${vw},${vh}`;
    const keepSide = this.lastEffectivePlacement !== null && !this.placementChanged && layoutKey === this.lastLayoutKey;
    this.lastLayoutKey = layoutKey;
    this.placementChanged = false;

    // viewport flip：根據 placement 計算 base，空間不足時翻轉。
    // disableFlip 時整段跳過、維持原 placement（autocomplete 手機打字：強制向下開，
    // 避免翻上去後面板高度隨結果筆數變動而近輸入框那側位移）。
    let placement = keepSide ? this.lastEffectivePlacement! : this.placement;
    if (!this.options.disableFlip) {
      if (placement === 'bottom' || placement === 'bottom-start' || placement === 'bottom-end') {
        if (!fitsBelow && fitsAbove) {
          placement = placement.replace('bottom', 'top') as Placement;
        }
      } else if (placement === 'top' || placement === 'top-start' || placement === 'top-end') {
        if (!fitsAbove && fitsBelow) {
          placement = placement.replace('top', 'bottom') as Placement;
        }
      } else if (placement === 'left') {
        if (!fitsLeft && fitsRight) {
          placement = 'right';
        }
      } else if (placement === 'right') {
        if (!fitsRight && fitsLeft) {
          placement = 'left';
        }
      }
    }

    // 改試的方向（opt-in）：翻轉後這一側還是放不下，依序改試，用第一個放得下的；全都放不下就用第一個
    const fallbacks = this.options.fallbackPlacements;
    if (!this.options.disableFlip && fallbacks?.length) {
      const fits = (p: Placement): boolean =>
        p.startsWith('bottom') ? fitsBelow : p.startsWith('top') ? fitsAbove : p === 'left' ? fitsLeft : fitsRight;
      if (!fits(placement)) placement = fallbacks.find(fits) ?? fallbacks[0];
    }

    // 通知 caller effective placement 是否改變（viewport flip 後同步箭頭等 UI 元素）
    if (placement !== this.lastEffectivePlacement) {
      this.lastEffectivePlacement = placement;
      this.options.onPlacementChange?.(placement);
    }

    // 動態限高（opt-in，Rule 15）：把 panel 夾在「選定方向可用空間」與設計上限之間，
    // 鍵盤縮小視窗（visualViewport）時不會蓋滿畫面；panelH 同步收斂供下方定位運算使用。
    if (this.options.boundMaxHeight != null) {
      const margin = 8;
      const isTop = placement.startsWith('top');
      const avail = isTop
        ? anchorRect.top - gap - margin
        : vh - (anchorRect.bottom + gap) - margin;
      const capped = Math.max(120, Math.min(this.options.boundMaxHeight, avail));
      this.panelEl.style.maxHeight = capped + 'px';
      panelH = Math.min(panelH, capped);
    }

    let top = 0, left = 0;
    switch (placement) {
      case 'bottom':
        top = anchorRect.bottom + gap;
        left = anchorRect.left + (anchorRect.width - panelW) / 2;
        break;
      case 'bottom-start':
        top = anchorRect.bottom + gap;
        left = anchorRect.left;
        break;
      case 'bottom-end':
        top = anchorRect.bottom + gap;
        left = anchorRect.right - panelW;
        break;
      case 'top':
        top = anchorRect.top - gap - panelH;
        left = anchorRect.left + (anchorRect.width - panelW) / 2;
        break;
      case 'top-start':
        top = anchorRect.top - gap - panelH;
        left = anchorRect.left;
        break;
      case 'top-end':
        top = anchorRect.top - gap - panelH;
        left = anchorRect.right - panelW;
        break;
      case 'left':
        top = anchorRect.top + (anchorRect.height - panelH) / 2;
        left = anchorRect.left - gap - panelW;
        break;
      case 'right':
        top = anchorRect.top + (anchorRect.height - panelH) / 2;
        left = anchorRect.right + gap;
        break;
    }

    // 夾在 viewport 邊界內（visual viewport 座標，可視區間 = [0, vh]）
    left = Math.max(4, Math.min(left, vw - panelW - 4));
    top = Math.max(4, Math.min(top, vh - panelH - 4));

    if (this.options.originAtAnchor) {
      this.panelEl.style.transformOrigin = anchorOrigin(placement, anchorRect, top, left, panelW, panelH);
    }

    // ── visual → fixed 座標換算（iOS 鍵盤，錯一次代價高）────────────────────────
    // getBoundingClientRect() 回傳 **visual viewport** 座標；position:fixed 的 top/left
    // 吃的是 **layout viewport** 座標。iOS Safari 鍵盤開啟時 visual viewport 會在 layout
    // viewport 內下移，兩者相差 (offsetLeft, offsetTop) → 直接把上面算好的值寫進 style
    // 會讓浮層整體上移 offsetTop，落到可視範圍外（手機下拉選單被切在畫面頂端、選不到）。
    // 實測（2026-07-25 真 iPhone，推薦員工 autocomplete 鍵盤開啟）：offsetTop=208 時
    // style.top=212px 的面板量到 getBoundingClientRect().top=4 → 212 − 208 = 4，差值恰為 offsetTop。
    // 桌機／鍵盤收合時 offset 恆為 0 → 行為完全不變。同源坑：toast 的 --vv-offset-top。
    this.panelEl.style.position = 'fixed';
    this.panelEl.style.top = (top + (vvp?.offsetTop ?? 0)) + 'px';
    this.panelEl.style.left = (left + (vvp?.offsetLeft ?? 0)) + 'px';
    this.panelEl.style.right = 'auto';
    this.panelEl.style.bottom = 'auto';
  }

  detach(): void {
    this.close('manual');
  }

  closeWithReason(reason: CloseReason): void {
    this.close(reason);
  }

  private close(reason: CloseReason): void {
    if (this.detached) return;
    this.detached = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();
    this.detachScrollListeners();
    this.removeFromService(this);
    this.options.onClose?.(reason);
  }

  private setupPanelStyle(): void {
    this.panelEl.style.position = 'fixed';
    this.panelEl.style.zIndex = String(this.zIndex);
  }

  private attachObservers(): void {
    // ResizeObserver：面板自己或觸發鈕的大小改變 → 下一幀重算位置與翻轉。
    // 面板：內容晚到（例如選單打開後權限才回來、多出幾項）會讓面板撐高，不重算的話撐出視窗底部也不會翻上去。
    // 兩種錨點都要看面板，座標錨點（attachAtPoint）也一樣會撐高。只有面板變大小時留在現在這一側（見 lastLayoutKey），
    // 篩選變矮、日期格切換不會上下來回跳。
    // 重算只改 top／left。沒固定寬度的面板寬度會跟著 left 變，所以右邊界用扣掉捲軸的寬度夾（見 reposition 的 vw），
    // 面板放得進去就不會被擠窄、不會再觸發下一次；boundMaxHeight 設了 maxHeight 頂多再一次就穩定。
    // 觸發鈕：尺寸變化（如 autocomplete chips 增減）。
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.scheduleReposition());
      this.resizeObserver.observe(this.panelEl);
      if (this.anchor.kind === 'element') this.resizeObserver.observe(this.anchor.el);
    }

    if (this.anchor.kind !== 'element') return;
    const target = this.anchor.el;

    // IntersectionObserver：trigger 不可見（被 *ngIf 移除 / display:none）→ 自動 detach
    if (typeof IntersectionObserver !== 'undefined') {
      this.intersectionObserver = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting && entry.intersectionRatio === 0) {
            // intersectionRatio = 0 代表完全不可見；可能是被移除或滑出 viewport
            // 但若 trigger 還在 layout、只是滑出 viewport，我們不該 detach（scroll 仍可帶回視野）
            // 用 boundingClientRect 寬高判斷：歸零 = 真的被移除
            if (entry.boundingClientRect.width === 0 && entry.boundingClientRect.height === 0) {
              this.close('trigger-removed');
            }
          }
          // 錨點進出視窗不一定伴隨捲動（例如上方區塊收合，欄位被推進視窗）：排一次 reposition，
          // nearest 策略藏起來的面板才會再出現，移出視窗的才會藏起來。已 close 時 scheduleReposition 不做事。
          this.scheduleReposition();
        }
      });
      this.intersectionObserver.observe(target);
    }
  }

  private attachScrollListeners(): void {
    if (!this.options.trackScroll) return;

    // 全局 capture phase：任何 ancestor（含整頁）捲動都觸發 reposition。
    // nearest 以前只聽最近一層 scroll parent：外層或整頁捲動時收不到，面板停在原地。
    document.addEventListener('scroll', this.onScroll, { capture: true, passive: true });
    if (this.options.scrollContainerStrategy === 'nearest' && this.anchor.kind === 'element') {
      this.scrollParents = this.findScrollParents(this.anchor.el);
    }
    window.addEventListener('resize', this.onResize, { passive: true });
  }

  private detachScrollListeners(): void {
    document.removeEventListener('scroll', this.onScroll, { capture: true });
    this.scrollParents = [];
    window.removeEventListener('resize', this.onResize);
  }

  private findScrollParents(el: HTMLElement): HTMLElement[] {
    const found: HTMLElement[] = [];
    let parent = el.parentElement;
    while (parent && parent !== document.body) {
      const style = getComputedStyle(parent);
      if (style.overflowY === 'auto' || style.overflowY === 'scroll') found.push(parent);
      // position:fixed 的祖先跳出外層容器的裁切（例如沒搬到 body 的 app-drawer-shell），再往外的容器不算
      if (style.position === 'fixed') break;
      parent = parent.parentElement;
    }
    return found;
  }

  private scheduleReposition(): void {
    if (this.detached || this.rafId !== null) return;
    this.rafId = requestAnimationFrame(() => {
      this.rafId = null;
      this.reposition();
    });
  }
}

@Injectable({ providedIn: 'root' })
export class PortalPositioningService {
  private readonly modalStack = inject(ModalStackService);
  private readonly modalOpenNotifier = inject(ModalOpenNotifier);
  private readonly zone = inject(NgZone);
  private readonly errorHandler = inject(ErrorHandler);
  private readonly refs = new Set<InternalOverlayRef>();
  private documentListenersAttached = false;
  private visualViewportListenersAttached = false;
  /** 單調遞增 z-index；每次 attach 分配下一個值，確保後開的 panel 永遠在先開的上面 */
  private zIndexCounter = Z_INDEX_FLOOR;

  private readonly onPointerDown = (e: PointerEvent) => {
    const refsArr = Array.from(this.refs);
    const target = e.target;

    // Build a "safe" set: refs whose panel/trigger directly contains the click target.
    // point-anchored 浮層沒有 trigger，ancestorAnchorEl 就是它的觸發鈕：按它跟按 element-anchored 的 trigger 一樣不算點外面，
    // 由觸發鈕自己的點擊決定開關（例如再按一次上層選單裡那一項關掉面板）。不這樣的話，按下時先關、放開時又被那一項打開
    const safeRefs = new Set<InternalOverlayRef>(
      refsArr.filter(r => r.panelContains(target) || r.triggerContains(target) || r.ancestorAnchorContains(target)),
    );

    // Ancestor-protection pass:
    // When panels are teleported to body they become DOM siblings, so clicking
    // inside panel B does NOT satisfy A.panelContains(target) even when B's
    // trigger lives inside A's panel.  Walk upward: if any safe ref's trigger
    // (element-anchored) OR ancestorAnchorEl (point-anchored, e.g. nested flyout
    // whose 觸發鈕 lives in the parent menu panel) is physically inside ref_A's
    // panel, then ref_A is a logical ancestor of that safe ref and must also be
    // protected from closing.
    let grew = true;
    while (grew) {
      grew = false;
      for (const ref of refsArr) {
        if (safeRefs.has(ref)) continue;
        for (const safe of safeRefs) {
          const safeAnchor = safe.triggerEl ?? safe.ancestorAnchorEl;
          if (safeAnchor && ref.panelContains(safeAnchor)) {
            safeRefs.add(ref);
            grew = true;
            break;
          }
        }
      }
    }

    for (const ref of refsArr) {
      if (!ref.isCloseOnClickOutside) continue;
      if (!safeRefs.has(ref)) ref.closeWithReason('click-outside');
    }
  };

  private readonly onKeyDown = (e: KeyboardEvent) => {
    // 用輸入法選字時按 Esc 是取消選字，不關浮層
    if (e.key !== 'Escape' || isImeKey(e)) return;
    // 只關 topmost：找最後一個（latest attached）closeOnEscape ref
    const candidates = Array.from(this.refs).filter(r => r.isCloseOnEscape);
    const topmost = candidates[candidates.length - 1];
    if (!topmost) return;
    e.stopPropagation();
    topmost.closeWithReason('escape');
  };

  private readonly onVisualViewportChange = () => {
    for (const ref of this.refs) ref.reposition();
  };

  constructor() {
    // 有新的 modal 登記時，當場關掉 closeOnModalOpen 的 ref（比 ref 開啟時的層數多才關）。
    // 不用 effect 讀 stackSize：effect 比 modal 第一次畫出來還晚，app-dialog 一畫出來就記下
    // 「關掉後焦點還給誰」，那時日期面板還開著、焦點在面板的格子上，dialog 會記到即將被移除的格子，
    // 關掉後焦點落到 body。登記當下就關，面板先把焦點還給觸發元素，dialog 記到的才是它。
    // 關閉不在 effect 裡執行，onClose 裡寫 signal 不會丟 NG0600（原本由 effect 關閉時會）。
    // 訂閱掛在 ModalOpenNotifier（DS 內部服務）而不是 ModalStackService：使用端測試常用假物件代替
    // ModalStackService，假物件沒有訂閱方法，浮層服務一建立就會壞。
    // 每個 ref 各自接住錯誤：一個使用端的 onClose 出錯，不能擋住後面的 ref，也不能讓 register（modal 打開）跟著出錯。
    this.modalOpenNotifier.listen((size) => {
      for (const ref of Array.from(this.refs)) {
        if (ref.isCloseOnModalOpen && size > ref.openedAtStackSize) {
          try {
            ref.closeWithReason('modal-open');
          } catch (error) {
            this.errorHandler.handleError(error);
          }
        }
      }
    });
  }

  /**
   * 關掉錨在 container 裡的浮層，連同錨在這些浮層裡的下一層（例如選單裡的子選單）。
   * app-modal-shell 關閉當下呼叫：卡片淡出、從畫面拿掉時，投影進卡片的元件不會被銷毀，
   * 錨在卡片裡的下拉會一直留在畫面上（2026-12-09 確認原本就有）；淡出期間也還能用鍵盤操作它。
   */
  closeAnchoredWithin(container: Element): void {
    const doomed = new Set<InternalOverlayRef>();
    let grew = true;
    while (grew) {
      grew = false;
      for (const ref of this.refs) {
        if (doomed.has(ref)) continue;
        const anchor = ref.triggerEl ?? ref.ancestorAnchorEl;
        if (!anchor) continue;
        if (container.contains(anchor) || Array.from(doomed).some(d => d.panelContains(anchor))) {
          doomed.add(ref);
          grew = true;
        }
      }
    }
    for (const ref of doomed) {
      try {
        ref.closeWithReason('trigger-removed');
      } catch (error) {
        this.errorHandler.handleError(error);
      }
    }
  }

  /** Element-anchored attach — 浮層貼齊 trigger 元素 */
  attach(trigger: ElementRef<HTMLElement>, panel: ElementRef<HTMLElement>, options?: AttachOptions): PortalOverlayRef {
    return this.create({ kind: 'element', el: trigger.nativeElement }, panel.nativeElement, options);
  }

  /**
   * Point-anchored attach — 浮層貼齊指定座標。
   * 座標為 viewport coordinates（與 event.clientX/Y、position: fixed 一致）。
   */
  attachAtPoint(x: number, y: number, panel: ElementRef<HTMLElement>, options?: AttachOptions): PortalOverlayRef {
    return this.create({ kind: 'point', x, y }, panel.nativeElement, { placement: 'bottom-start', ...options });
  }

  private create(anchor: Anchor, panelEl: HTMLElement, options?: AttachOptions): PortalOverlayRef {
    this.ensureDocumentListeners();
    const merged: Required<Pick<AttachOptions,
      'trackScroll' | 'closeOnModalOpen' | 'closeOnClickOutside' | 'closeOnEscape' | 'scrollContainerStrategy' | 'gap'>> & { onClose?: (reason: CloseReason) => void; onPlacementChange?: (placement: Placement) => void; ancestorAnchorEl?: HTMLElement; companionEls?: () => ReadonlyArray<Element | null | undefined>; stableFlipHeight?: number; boundMaxHeight?: number; disableFlip?: boolean; fallbackPlacements?: readonly Placement[]; originAtAnchor?: boolean } = {
      trackScroll: options?.trackScroll ?? true,
      closeOnModalOpen: options?.closeOnModalOpen ?? false,
      closeOnClickOutside: options?.closeOnClickOutside ?? false,
      closeOnEscape: options?.closeOnEscape ?? true,
      scrollContainerStrategy: options?.scrollContainerStrategy ?? 'nearest',
      gap: options?.gap ?? 4,
      onClose: options?.onClose
        ? (reason: CloseReason) => this.zone.run(() => options.onClose!(reason))
        : undefined,
      onPlacementChange: options?.onPlacementChange
        ? (placement: Placement) => this.zone.run(() => options.onPlacementChange!(placement))
        : undefined,
      ancestorAnchorEl: options?.ancestorAnchorEl,
      companionEls: options?.companionEls,
      stableFlipHeight: options?.stableFlipHeight,
      boundMaxHeight: options?.boundMaxHeight,
      disableFlip: options?.disableFlip,
      fallbackPlacements: options?.fallbackPlacements,
      originAtAnchor: options?.originAtAnchor,
    };
    const placement: Placement = options?.placement ?? 'bottom';

    // 在 NgZone 外建立：scroll／resize 監聽、requestAnimationFrame、Resize／IntersectionObserver 都不觸發變更偵測。
    // 要通知 Angular 的 onClose／onPlacementChange 已在上面各自 zone.run。
    const ref = this.zone.runOutsideAngular(() => new InternalOverlayRef(
      anchor,
      panelEl,
      placement,
      merged,
      this.modalStack.stackSize(),
      this.zIndexCounter++,
      (r) => this.refs.delete(r),
    ));
    this.refs.add(ref);
    return ref;
  }

  private ensureDocumentListeners(): void {
    if (!this.documentListenersAttached) {
      // 跑在 NgZone 外避免每次 pointerdown / keydown 都觸發 Change Detection
      this.zone.runOutsideAngular(() => {
        document.addEventListener('pointerdown', this.onPointerDown, { capture: true });
        document.addEventListener('keydown', this.onKeyDown);
      });
      this.documentListenersAttached = true;
    }
    if (!this.visualViewportListenersAttached && typeof window !== 'undefined' && window.visualViewport) {
      this.zone.runOutsideAngular(() => {
        window.visualViewport!.addEventListener('resize', this.onVisualViewportChange);
        window.visualViewport!.addEventListener('scroll', this.onVisualViewportChange);
      });
      this.visualViewportListenersAttached = true;
    }
  }
}
