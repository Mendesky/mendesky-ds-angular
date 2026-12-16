import {
  Directive, Input, HostListener, AfterViewInit, OnChanges, SimpleChanges,
  ElementRef, ApplicationRef, EnvironmentInjector, DestroyRef,
  createComponent, ComponentRef,
  inject,
} from '@angular/core';
import { TooltipPortalComponent, TooltipPortalDirection, TooltipPortalStyle } from './tooltip-portal.component';
import { Placement, PortalOverlayRef, PortalPositioningService } from '../../services/portal-positioning.service';
// 「最後一次操作是鍵盤還是滑鼠」整頁只追蹤一份，選單的鍵盤焦點底色也看它
import { lastInputModality } from '../../components/action-menu/menu-context';

/** 拿到焦點時什麼情況才顯示：any＝一律顯示；keyboard＝最後一次操作是鍵盤才顯示 */
export type TooltipFocusTrigger = 'any' | 'keyboard';

/** 觸控點一下打開後，幾毫秒自動關閉 */
export const TOOLTIP_TAP_HIDE_MS = 4000;

/**
 * [appTooltip] — 通用 Tooltip Directive
 *
 * Portal 模式：以 createComponent 動態建立 TooltipPortalComponent，直接 append 至 document.body，使用 position: fixed 定位，
 * 完全不受父容器 overflow:hidden 影響。定位邏輯由 PortalPositioningService 統一管理。
 *
 * 用法：
 *   <div [appTooltip]="'提示文字'"
 *        appTooltipDirection="top"
 *        appTooltipStyle="default">
 *   </div>
 *
 * 截斷文字的全文提示：host 自己負責 ellipsis（overflow:hidden + text-overflow:ellipsis），
 * 加上 [appTooltipOnlyWhenTruncated]="true" 後，只有真的被截斷時才顯示 tooltip，
 * 且只有被截斷時 host 才可被鍵盤聚焦（tabindex=0）。沒被截斷時全文已在畫面上，再講一次是噪音。
 *   <span class="ellipsis" [appTooltip]="fileName" [appTooltipOnlyWhenTruncated]="true">{{ fileName }}</span>
 */
@Directive({
  selector: '[appTooltip]',
  standalone: true,
})
export class TooltipDirective implements AfterViewInit, OnChanges {
  /** Tooltip 文字；空字串 = 停用 */
  @Input('appTooltip') text = '';

  /** Tooltip 顯示方向（相對於 trigger），預設在上方 */
  @Input() appTooltipDirection: TooltipPortalDirection = 'top';

  /** 視覺風格 */
  @Input() appTooltipStyle: TooltipPortalStyle = 'default';

  /**
   * 只在 host 文字真的被截斷（scrollWidth > clientWidth）時顯示，並只在截斷時讓 host 可聚焦。
   * 截斷與否在顯示當下量；可聚焦與否靠 ResizeObserver / MutationObserver 追蹤寬度與文字變化。
   */
  @Input() appTooltipOnlyWhenTruncated = false;

  /** 長文字換行：tooltip 文字最寬 520px，超過就換行（給檔名、使用者自填標題這類可能很長的文字）；預設關閉 */
  @Input() appTooltipWrap = false;

  /**
   * 拿到焦點時什麼情況才顯示。預設 any：一律顯示（原本的行為）。
   * keyboard：最後一次操作是鍵盤（Tab、方向鍵）才顯示。滑鼠點開選單後程式把焦點放到第一項、
   * 滑鼠點了按鈕之後程式移焦點，這些都不算，不然沒滑過就跳出來。不看 :focus-visible：Safari 在滑鼠操作後程式移過去的焦點也算
   */
  @Input() appTooltipFocusTrigger: TooltipFocusTrigger = 'any';

  /**
   * 觸控裝置點一下就顯示（預設關閉）。提示框在觸控裝置平常是藏起來的（沒有滑鼠就沒有「滑過」）；
   * 開了這個，手指點一下 host 立刻顯示，點別的地方或 4 秒後關閉。給停用原因這類「不看就不知道為什麼」的提示用
   */
  @Input() appTooltipShowOnTap = false;

  private readonly el = inject(ElementRef<HTMLElement>);
  private readonly appRef = inject(ApplicationRef);
  private readonly envInjector = inject(EnvironmentInjector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly positioning = inject(PortalPositioningService);

  private _portalRef: ComponentRef<TooltipPortalComponent> | null = null;
  private _overlayRef: PortalOverlayRef | null = null;
  private _showTimeoutId: ReturnType<typeof setTimeout> | null = null;

  /** tabindex 是否由本 directive 掛上（host 原本自帶 tabindex 時不碰它） */
  private _ownsTabindex = false;

  /** 觸控點開後的自動關閉計時 */
  private _tapHideId: ReturnType<typeof setTimeout> | null = null;
  /** 觸控點開時，在 document 聽「點到別的地方」；關掉時移除 */
  private _tapOutsideListener: ((e: PointerEvent) => void) | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this._hide());
  }

  /** 打開中換字（例：列印鈕按下去後換成「產生 PDF 中…」）：畫面上的 tooltip 跟著換；換成空字串就關掉 */
  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['text'] || !this._portalRef) return;
    if (!this.text) {
      this._hide();
      return;
    }
    this._portalRef.setInput('text', this.text);
    this._portalRef.changeDetectorRef.detectChanges();
    // 字數變了 tooltip 寬度就變；定位服務只觀察觸發元素的尺寸，要自己叫它重算，否則會偏一邊
    this._overlayRef?.reposition();
  }

  ngAfterViewInit(): void {
    if (!this.appTooltipOnlyWhenTruncated) return;
    const host = this.el.nativeElement as HTMLElement;
    if (host.hasAttribute('tabindex')) return;
    this._ownsTabindex = true;

    const sync = () => this._syncFocusable();
    const resizeObserver = new ResizeObserver(sync);
    resizeObserver.observe(host);
    // 欄寬不變、文字變長也會變成截斷（例如 flex:1 的檔名欄），所以文字變化也要重量
    const mutationObserver = new MutationObserver(sync);
    mutationObserver.observe(host, { characterData: true, childList: true, subtree: true });
    this.destroyRef.onDestroy(() => {
      resizeObserver.disconnect();
      mutationObserver.disconnect();
    });
    sync();
  }

  @HostListener('mouseenter')
  onShow(): void {
    this._scheduleShow();
  }

  @HostListener('focus')
  onFocus(): void {
    if (this.appTooltipFocusTrigger === 'keyboard' && lastInputModality() !== 'keyboard') return;
    this._scheduleShow();
  }

  /**
   * 觸控點一下（appTooltipShowOnTap）：不等 300ms，立刻顯示，4 秒後或點到別的地方就關。
   * 再點一次同一個 host 重新計時。用 pointerup 不用 click：停用的按鈕會把 click 攔下來
   */
  @HostListener('pointerup', ['$event'])
  onPointerUp(event: PointerEvent): void {
    if (!this.appTooltipShowOnTap || event.pointerType !== 'touch' || !this.text) return;
    if (this._showTimeoutId !== null) {
      clearTimeout(this._showTimeoutId);
      this._showTimeoutId = null;
    }
    this._openPortal();
    if (!this._portalRef) return;
    this._portalRef.setInput('showOnTouch', true);
    this._portalRef.changeDetectorRef.detectChanges();
    if (this._tapHideId !== null) clearTimeout(this._tapHideId);
    this._tapHideId = setTimeout(() => {
      this._tapHideId = null;
      this._hide();
    }, TOOLTIP_TAP_HIDE_MS);
    if (!this._tapOutsideListener) {
      const host = this.el.nativeElement as HTMLElement;
      this._tapOutsideListener = (e: PointerEvent) => {
        if (e.target instanceof Node && host.contains(e.target)) return;
        this._hide();
      };
      document.addEventListener('pointerdown', this._tapOutsideListener, true);
    }
  }

  @HostListener('mouseleave')
  @HostListener('blur')
  onHide(): void {
    this._hide();
  }

  private _isTruncated(): boolean {
    const host = this.el.nativeElement as HTMLElement;
    return host.scrollWidth > host.clientWidth + 1; // +1 吸收 subpixel 誤差
  }

  private _syncFocusable(): void {
    if (!this._ownsTabindex) return;
    const host = this.el.nativeElement as HTMLElement;
    if (this._isTruncated()) {
      host.setAttribute('tabindex', '0');
    } else {
      host.removeAttribute('tabindex');
    }
  }

  private _scheduleShow(): void {
    if (!this.text || this._showTimeoutId !== null || this._portalRef) return;
    if (this.appTooltipOnlyWhenTruncated && !this._isTruncated()) return;
    this._showTimeoutId = setTimeout(() => {
      this._showTimeoutId = null;
      this._openPortal();
    }, 300);
  }

  private _openPortal(): void {
    if (this._portalRef || !this.text) return;

    this._portalRef = createComponent(TooltipPortalComponent, {
      environmentInjector: this.envInjector,
    });
    this._portalRef.setInput('text', this.text);
    this._portalRef.setInput('tooltipStyle', this.appTooltipStyle);
    this._portalRef.setInput('direction', this.appTooltipDirection);
    this._portalRef.setInput('wrap', this.appTooltipWrap);

    this.appRef.attachView(this._portalRef.hostView);
    document.body.appendChild(this._portalRef.location.nativeElement);

    const panelRef = new ElementRef(this._portalRef.location.nativeElement as HTMLElement);
    this._overlayRef = this.positioning.attach(this.el, panelRef, {
      placement: this.appTooltipDirection,
      gap: 8,
      trackScroll: true,
      scrollContainerStrategy: 'nearest',
      closeOnClickOutside: false,
      closeOnEscape: true,
      onClose: () => this._destroyPortal(),
      onPlacementChange: (p) => this._syncDirection(p),
    });
  }

  private _hide(): void {
    if (this._showTimeoutId !== null) {
      clearTimeout(this._showTimeoutId);
      this._showTimeoutId = null;
    }
    this._clearTap();
    this._overlayRef?.detach();
    // _destroyPortal 透過 onClose callback 觸發
  }

  private _clearTap(): void {
    if (this._tapHideId !== null) {
      clearTimeout(this._tapHideId);
      this._tapHideId = null;
    }
    if (this._tapOutsideListener) {
      document.removeEventListener('pointerdown', this._tapOutsideListener, true);
      this._tapOutsideListener = null;
    }
  }

  private _destroyPortal(): void {
    // 按 Esc、捲動等由定位服務關掉時也走這裡：觸控的計時與監聽一起收
    this._clearTap();
    if (!this._portalRef) return;
    this.appRef.detachView(this._portalRef.hostView);
    this._portalRef.destroy();
    this._portalRef = null;
    this._overlayRef = null;
  }

  private _syncDirection(placement: Placement): void {
    if (!this._portalRef) return;
    this._portalRef.setInput('direction', placement as TooltipPortalDirection);
    this._portalRef.changeDetectorRef.detectChanges();
  }
}
