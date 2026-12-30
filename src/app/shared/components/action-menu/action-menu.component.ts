import {
  Component, Input, Output, EventEmitter,
  HostListener, ElementRef, AfterViewInit, OnChanges, OnDestroy,
  NgZone, inject, forwardRef, signal, ViewChild,
 ChangeDetectionStrategy, SimpleChanges, } from '@angular/core';
import { PortalTeleportDirective } from '../../directives/portal-teleport.directive';
import { CloseReason, Placement, PortalOverlayRef, PortalPositioningService } from '../../services/portal-positioning.service';
import { injectOverlayLeave } from '../../services/overlay-leave';
import { runAfterRender } from '../../services/run-after-render';
import {
  MENU_CONTEXT, MenuContext, MenuItemDetails, WIDGET_ROLES, expandedMenuTrigger, initialMenuItem, isFormFieldTarget, isInteractiveTarget,
  menuItemsIn, KEEP_MENU_OPEN_ATTR, KEYBOARD_FOCUS_ATTR, KEYBOARD_MODE_ATTR, isRealPointerMove, lastInputModality,
} from './menu-context';

/** 直接放在選單裡、當成選項換底色的 ghost 按鈕（見 action-menu.component.scss 的 ghost 段） */
const GHOST_OPTION_CLASSES = ['btn--ghost-primary', 'btn--ghost-danger', 'btn--ghost-neutral'];

@Component({
  selector: 'app-action-menu',
  standalone: true,
  imports: [PortalTeleportDirective],
  templateUrl: './action-menu.component.html',
  styleUrls: ['./action-menu.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // 放在裡面的 app-menu-item 透過 MENU_CONTEXT 登記；有登記就是選單模式
  providers: [{ provide: MENU_CONTEXT, useExisting: forwardRef(() => ActionMenuComponent) }],
  host: { '[class.am-panel]': "variant === 'panel'" },
})
export class ActionMenuComponent implements AfterViewInit, OnChanges, OnDestroy, MenuContext {
  private readonly el = inject(ElementRef<HTMLElement>);
  private readonly positioning = inject(PortalPositioningService);
  private readonly zone = inject(NgZone);

  /** 點擊選單內部的子元素時是否自動 emit closeMenu。預設 true（適合 More 操作選單）；複雜篩選面板設 false。 */
  @Input() autoCloseOnAction = true;

  /** 對齊方向：'left' = 左對齊 trigger，'right' = 右對齊 trigger，'center' = 水平置中 trigger。 */
  @Input() align: 'left' | 'right' | 'center' = 'left';

  /**
   * 外部 anchor element：用於 trigger 不是 host.parentElement 的情境（如 contenteditable 內的 inline chip）。
   * 傳入後走 element-anchored 模式，由 PortalPositioningService 自動 track scroll/resize。
   */
  @Input() anchorEl: HTMLElement | null = null;

  /**
   * Legacy fixed 定位模式（向後相容）：
   * 有傳 fixedTop/fixedLeft 等值時，直接走 attachAtPoint；不傳則走 attach（element-anchored）。
   */
  @Input() fixedMode = false;
  @Input() fixedTop: number | null = null;
  @Input() fixedBottom: number | null = null;
  @Input() fixedRight: number | null = null;
  @Input() fixedLeft: number | null = null;
  @Input() fixedWidth: number | null = null;
  /**
   * 邏輯祖先錨點（僅 fixedMode/point-anchored 用）：巢狀 flyout 的觸發元素（位於父選單 panel 內）。
   * 帶入後，點此 flyout 內容時 click-outside 的 ancestor-protection 不會誤關父選單；
   * 按下這個元素本身也不算點外面（flyout 不會在按下時先關，再按一次關不關由使用端的切換決定）。
   * 選單裡的那一項在 flyout 開著時按右方向鍵，也靠它找到這個 flyout、把焦點移進來。
   */
  @Input() ancestorAnchorEl: HTMLElement | null = null;

  /**
   * 打開時是否把焦點移到第一個選項。預設 true（More 選單等：開了就用鍵盤選）。
   * 錨點是輸入框、使用者打開選單後還要繼續打字時設 false（如搜尋框下的「最近開啟」），
   * 否則游標會被搶進選單，接下來打的字進不了輸入框。設 false 時鍵盤進入選單由呼叫端負責。
   * 選單模式下，焦點先停在已選中的那一項，沒有選中項才停第一項。
   */
  @Input() autoFocusFirst = true;

  /**
   * 選單的名稱，外框是選單時輸出成外框的 aria-label：放了 app-menu-item，或在載入中（loading）。
   * 用畫面上看得到的字，例如「排序」「每頁顯示筆數」。選單一定要設；沒設時載入中退回念「載入中」，內容回來後沒有名稱。
   */
  @Input() ariaLabel = '';

  /**
   * 選項還在載入（例如使用者的權限還沒回來）：先打開選單、顯示 loadingRows 條骨架列，內容回來再換上選項。
   * 用法：載入中不放 app-menu-item，loading 變 false 的同一次畫面更新放進選項（至少一項）。
   * 載入失敗時只放一項「重試」，description 寫失敗原因，並設 app-menu-item 的 keepMenuOpen：按了不關選單，
   * 使用端把 loading 設回 true 就回到骨架。
   * 載入中外框就是選單（role="menu"），加 aria-busy="true"、名稱加「，載入中」（沒設 ariaLabel 時念「載入中」），
   * 打開時焦點停在外框（報讀軟體念出名稱，Esc 關得掉）；內容回來後焦點移到第一項（焦點已經被使用者移走就不搶）。
   * 使用端自己在外框寫了 role（例如旁邊面板的 role="dialog"）：載入中保留使用端的 role，只加 aria-busy 和 tabindex="-1"；
   * 載入完把 tabindex 還原成使用端原本的值（原本沒有就拿掉），role 不動。使用端自己寫的 aria-label 也保留，
   * 但設了 ariaLabel 時，載入中名稱一樣換成「{ariaLabel}，載入中」，載入完才還原成使用端原本的值。
   * 高度從骨架補間到內容（300ms、--ease-enter），選項淡入；減少動態時直接換上。
   * 打開時就在載入中的，上下方向先用骨架的高度決定；內容回來比骨架矮就留在這一側，比骨架高、這一側放不下、
   * 另一側放得下才換過去，不會蓋住觸發鈕。上下兩側都放不下時會夾在視窗內、蓋住觸發鈕：減少動態時留在原本這一側；
   * 有補間時每一幀都用當下的高度重新判斷（見 _revealAfterLoading），另一側的空間比這一側大的話，
   * 高度長到這一側放不下、另一側還放得下時會先換過去，最後停在那一側夾住，補間途中方向會跳一次。
   */
  @Input() loading = false;

  /**
   * 載入中的骨架列數。放這次最多可能出現的項數，帶說明（description）的選項算 2 列，分隔線不用算。
   * 算少了不會壞：內容比骨架高、這一側放不下時選單會換到另一側，只是內容回來時會換一次方向（見 loading）
   */
  @Input() loadingRows = 3;

  /**
   * 外框內距。menu（預設）：5px，放 app-menu-item 或一排按鈕當選項的選單用。
   * panel：--spacing/sm（12px），把選單當面板外框、裡面自己排版的用（篩選面板、通知面板）：
   * 裡面的標題、按鈕組、輸入框、分隔線不用再自己補內距，第一塊是什麼，離外框都是 12px。
   * 只改內距：關閉時機、焦點、角色照其他設定（篩選面板通常也要設 autoCloseOnAction="false"）。
   * 內距算在寬度裡（border-box）：寫了 width，或外框停在最小寬度時，外框寬度不變；
   * 外框跟著內容變寬時，panel 比 menu 寬 14px（左右各多 7px）。
   * 當選單用的（放 app-menu-item，或一排 app-button 當選項）不要用 panel：選項離外框太遠，跟其他選單不一致
   */
  @Input() variant: 'menu' | 'panel' = 'menu';

  /** 模板用：骨架列 */
  skeletonRows: number[] = [0, 1, 2];

  /** 應關閉選單時發射（點擊外部 或 autoCloseOnAction=true 時點擊內部；點到設了 keepMenuOpen 的選項不發）。 */
  @Output() closeMenu = new EventEmitter<void>();

  private _overlayRef: PortalOverlayRef | null = null;
  /** 播縮回動畫；使用端沒把 REMOVE_STYLES_ON_COMPONENT_DESTROY 設成 false 時是 null，直接移除（見 services/overlay-leave.ts） */
  private readonly _playLeave = injectOverlayLeave();
  /** 記住開啟 menu 前的 focused 元素，Escape 時還原 focus */
  private _triggerEl: HTMLElement | null = null;
  /** focus-when-ready：等非同步內容（skeleton→內容）出現才種初始焦點用。 */
  private _focusObserver: MutationObserver | null = null;

  /** 已登記的 app-menu-item；有任何一個就是選單模式 */
  private readonly _menuItems = new Set<object>();
  /** 這次打開期間進過選單模式。選單項目可能比外框先銷毀，關閉時不能只看當下有沒有項目 */
  private _wasMenu = false;
  /** 外框搬到 body 之前所在的外層元素：記不到觸發鈕時，到這裡找標了 aria-expanded="true" 的選單按鈕 */
  private _originParent: HTMLElement | null = null;
  /**
   * 選單開著時認出來的觸發鈕（外層裡 aria-expanded="true" 的那顆）。關閉的過程中觸發鈕的
   * aria-expanded 可能先變回 false，外層裡又有好幾顆時就認不出來，所以趁開著時先記下
   */
  private _openTrigger: HTMLElement | null = null;
  /** role／tabindex 是不是選單模式加上的；只移除自己加的 */
  private _menuAttrsApplied = false;
  /** aria-label 是不是由 ariaLabel 加上的；沒設 ariaLabel 時不動使用端直接寫在外框上的 aria-label */
  private _ariaLabelApplied = false;
  /**
   * 元件第一次改外框的 role、tabindex、aria-label 之前，使用端原本寫的值（null＝原本沒寫）。
   * 外框不再是選單時照這裡還原，不會把使用端自己寫的屬性一起刪掉（例如旁邊面板的 role="dialog"）
   */
  private _ownRole: string | null = null;
  private _ownTabindex: string | null = null;
  private _ownAriaLabel: string | null = null;
  /** 選單模式下是不是因為點了選單外面而關閉（關閉後要再確認一次焦點） */
  private _closedByOutsideClick = false;
  /**
   * 選單開著時最近一次按下（滑鼠或手指）的元素。在 window 的 capture 階段記，
   * 比定位服務在 document 上判斷「點到外面」早一步，關閉時才知道使用者按的是什麼
   */
  private _lastPointerTarget: Element | null = null;
  /** 最近一次按下的那一刻，焦點在不在選單裡（跟 _lastPointerTarget 同時記，瀏覽器這時還沒移動焦點） */
  private _focusInMenuAtPress = false;
  /** 最近一次按下的是不是選單裡面。要在按下時記：按到的選項可能接著被重建、離開畫面，關閉時已經查不出來 */
  private _pressedInMenu = false;
  /**
   * 點擊剛傳進外框、還沒到選項自己的點擊監聽之前，按到的是哪個選單項目、它當時停用沒、會不會在旁邊打開面板。
   * 選項的 itemClick 跑完後畫面會先更新一次，外框收到這次點擊時，那一項可能已經停用、被重建或換掉了圖示
   */
  private _clickSnapshot: { event: Event; item: HTMLElement | null; disabled: boolean; opensPanel: boolean; keepOpen: boolean } | null = null;
  /** 選單模式下最後拿到焦點的選單項目和它的位置：那一項在選單開著時被拿掉，才知道焦點要補到哪 */
  private _focusedItem: HTMLElement | null = null;
  private _focusedIndex = -1;
  private _destroyed = false;
  private _viewInit = false;
  /** 載入完成後的高度補間（WAAPI）與每一幀跟著重算位置的 requestAnimationFrame */
  private _heightAnim: Animation | null = null;
  private _tweenFrame: number | null = null;
  private _revealTimer: ReturnType<typeof setTimeout> | null = null;
  /**
   * loading 剛變 false、這次畫面更新還沒跑完：使用端的選項要等同一次更新稍後才登記進來。
   * 這段期間外框維持選單（role、tabindex 不拿掉），焦點停在外框上才不會因為外框暫時不能聚焦而掉到 body
   */
  private _awaitingContent = false;

  /** 補充說明面板目前顯示的內容與座標；null＝沒有面板 */
  readonly detailsPanel = signal<DetailsPanelState | null>(null);
  @ViewChild('detailsEl') private _detailsEl?: ElementRef<HTMLElement>;
  /** 面板目前是哪一項的說明，以及那一項給的內容（位置要重算時用） */
  private _detailsOwner: object | null = null;
  private _details: MenuItemDetails | null = null;
  /** 等下一幀量面板高度、重算位置的 requestAnimationFrame */
  private _detailsFrame: number | null = null;
  /** 換項目後、等畫面更新完再量一次的排程（取消函式） */
  private _cancelDetailsAfterRender: (() => void) | null = null;
  private _detailsListening = false;
  /**
   * 選單被定位服務移動時（改外框的 style），面板跟著重算。只聽捲動不夠：捲動事件先到面板、後到定位服務，
   * 面板在同一幀先量會量到選單移動前的位置
   */
  private _detailsMoveObserver: MutationObserver | null = null;
  /** 頁面或選單捲動、視窗大小改變：選單或那一列可能移動了，下一幀重算面板位置 */
  private readonly _onDetailsViewportChange = (): void => this._scheduleDetailsLayout();

  private readonly _onWindowPointerDown = (event: PointerEvent): void => {
    const host = this.el.nativeElement as HTMLElement;
    this._lastPointerTarget = event.target instanceof Element ? event.target : null;
    this._focusInMenuAtPress = host.contains(document.activeElement);
    // 補充說明面板畫在 body 底下，但按它算按在選單裡（見 _detailsCompanions）
    this._pressedInMenu = host.contains(this._lastPointerTarget)
      || !!this._detailsEl?.nativeElement.contains(this._lastPointerTarget);
  };

  /** 跟選單算在一起的元素：補充說明面板。按它不算點外面，選單不關（定位服務的 companionEls） */
  private readonly _detailsCompanions = (): ReadonlyArray<Element | null | undefined> => [this._detailsEl?.nativeElement];

  private readonly _onHostClickCapture = (event: MouseEvent): void => {
    const item = this._menuItemAt(event.target);
    this._clickSnapshot = {
      event,
      item,
      disabled: item?.getAttribute('aria-disabled') === 'true',
      opensPanel: !!item?.hasAttribute('aria-haspopup'),
      keepOpen: !!item?.hasAttribute(KEEP_MENU_OPEN_ATTR),
    };
  };

  /** MenuContext：app-menu-item 建立時登記 */
  register(item: object): void {
    this._menuItems.add(item);
    this._wasMenu = true;
    this._syncMenuAttrs();
  }

  /** MenuContext：app-menu-item 銷毀時取消登記 */
  unregister(item: object): void {
    this._menuItems.delete(item);
    if (item === this._detailsOwner) this._hideDetails();
    this._syncMenuAttrs();
    // 焦點所在的項目被拿掉時，焦點會掉回 body，方向鍵和 Esc 都收不到；等這一輪畫面更新完再補回選單裡
    if (this._focusedItem) queueMicrotask(() => this._refocusAfterItemRemoved());
  }

  ngOnChanges(changes: SimpleChanges = {}): void {
    if (changes['loadingRows']) {
      const n = Math.max(1, Math.floor(Number(this.loadingRows)) || 1);
      this.skeletonRows = Array.from({ length: n }, (_, i) => i);
    }
    const loadingChange = changes['loading'];
    if (loadingChange && !loadingChange.firstChange && this._viewInit && !this._destroyed) {
      if (loadingChange.previousValue && !loadingChange.currentValue) {
        this._awaitingContent = true;
        this.zone.runOutsideAngular(() => queueMicrotask(() => {
          this._awaitingContent = false;
          if (!this._destroyed) this._syncMenuAttrs();
        }));
        this._revealAfterLoading();
      } else if (!loadingChange.previousValue && loadingChange.currentValue) {
        this._awaitContentAgain();
      }
    }
    this._syncMenuAttrs();
  }

  /**
   * 載入完成：高度從骨架補間到內容，選項淡入。這時（ngOnChanges）畫面還沒更新，量到的是骨架的高度；
   * 這次畫面更新跑完（選項已經放進來）再量內容的高度，在下一次繪製前開始補間。
   * 補間期間每一幀自己重算一次位置：往上開時下緣才會每一幀都貼著觸發鈕，不會晚一幀
   */
  private _revealAfterLoading(): void {
    const host = this.el.nativeElement as HTMLElement;
    const from = host.offsetHeight;
    this._stopHeightTween();
    this.zone.runOutsideAngular(() => queueMicrotask(() => {
      if (this._destroyed || this.loading) return;
      // 選項放進來了：先照內容的高度重算一次位置（比骨架高、這一側放不下就換到另一側），補間從換好的位置開始
      this._overlayRef?.reposition();
      if (prefersReducedMotion()) return;
      host.classList.add('am-revealing');
      if (this._revealTimer !== null) clearTimeout(this._revealTimer);
      this._revealTimer = setTimeout(() => {
        this._revealTimer = null;
        host.classList.remove('am-revealing');
      }, REVEAL_MS);
      const to = host.offsetHeight;
      if (!from || from === to || typeof host.animate !== 'function') return;
      host.style.overflow = 'hidden';
      const anim = host.animate(
        [{ height: `${from}px` }, { height: `${to}px` }],
        { duration: HEIGHT_TWEEN_MS, easing: easeEnter() },
      );
      this._heightAnim = anim;
      const follow = (): void => {
        if (this._heightAnim !== anim) return;
        this._overlayRef?.reposition();
        this._tweenFrame = requestAnimationFrame(follow);
      };
      this._tweenFrame = requestAnimationFrame(follow);
      const end = (): void => {
        if (this._heightAnim !== anim) return;
        this._stopHeightTween();
        this._overlayRef?.reposition();
      };
      anim.onfinish = end;
      anim.oncancel = end;
    }));
  }

  private _stopHeightTween(): void {
    const anim = this._heightAnim;
    this._heightAnim = null;
    if (this._tweenFrame !== null) {
      cancelAnimationFrame(this._tweenFrame);
      this._tweenFrame = null;
    }
    if (anim) {
      anim.cancel();
      (this.el.nativeElement as HTMLElement).style.overflow = '';
    }
  }

  /**
   * 內容回來後又變回載入中（例如按了「重試」）：焦點所在的選項被拿掉、補回外框後（見 _refocusAfterItemRemoved），
   * 再等一次內容出現、把焦點移到第一項。焦點已經被使用者移到選單外就不管
   */
  private _awaitContentAgain(): void {
    this._stopHeightTween();
    if (!this.autoFocusFirst) return;
    const host = this.el.nativeElement as HTMLElement;
    requestAnimationFrame(() => {
      if (this._destroyed) return;
      const active = document.activeElement;
      const lost = !active || active === document.body || active === document.documentElement;
      if (!this.loading) {
        // 下一幀之前就回來了（例如離線時重試幾毫秒就失敗）：內容已經放回來，焦點還停在外框或掉了才移到第一項；
        // 使用者已經移到某一項就不動
        if (!lost && active !== host) return;
        this._teardownFocusWatch();
        this._focusFirstWhenReady();
        return;
      }
      const inMenuOrLost = lost || host.contains(active);
      if (!inMenuOrLost) return;
      this._teardownFocusWatch();
      this._focusFirstWhenReady();
    });
  }

  /** MenuContext：滑過、或用鍵盤移到某一項時，顯示它的補充說明；那一項沒有說明（null）就收起來 */
  showDetails(item: object, details: MenuItemDetails | null): void {
    if (this._destroyed) return;
    if (!details) {
      this._hideDetails();
      return;
    }
    this._detailsOwner = item;
    this._details = details;
    if (!this._detailsListening) {
      this._detailsListening = true;
      this.zone.runOutsideAngular(() => {
        window.addEventListener('scroll', this._onDetailsViewportChange, { capture: true, passive: true });
        window.addEventListener('resize', this._onDetailsViewportChange, { passive: true });
        this._detailsMoveObserver = new MutationObserver(() => this._scheduleDetailsLayout());
        this._detailsMoveObserver.observe(this.el.nativeElement as HTMLElement, { attributes: true, attributeFilter: ['style'] });
      });
    }
    // 先用面板現在的高度放一次（換選項時是上一項的高度，第一次出現時不管高度），下一幀量到新內容的高度再修正。
    // 使用端沒開合併檢查時，畫面在這個事件裡就更新了，下一幀那次在第一次繪製前就修正好。
    // 開了合併檢查時，畫面在下一幀才更新、下一幀那次量到的還是舊內容，所以畫面更新完再量一次
    this._layoutDetails();
    this._scheduleDetailsLayout();
    this._scheduleDetailsLayoutAfterRender();
  }

  /**
   * 選單打開時有 150ms 的縮放動畫（styles/_popover-motion.scss 的 popover-enter），動畫期間量到的列位置是縮放中的。
   * 鍵盤打開時第一項的說明在動畫中就出現，滑得快的也會在動畫中滑過；動畫結束再對齊一次，面板才貼齊那一列
   */
  @HostListener('animationend', ['$event'])
  onHostAnimationEnd(event: AnimationEvent): void {
    if (event.target !== this.el.nativeElement || !this._details) return;
    this._scheduleDetailsLayout();
  }

  /** MenuContext：某一項的說明改了。正在顯示的就是那一項時才跟著換 */
  updateDetails(item: object, details: MenuItemDetails | null): void {
    if (item !== this._detailsOwner) return;
    this.showDetails(item, details);
  }

  ngAfterViewInit(): void {
    this._viewInit = true;
    this._triggerEl = document.activeElement as HTMLElement | null;
    const host = this.el.nativeElement as HTMLElement;
    this._originParent = host.parentElement;
    this.zone.runOutsideAngular(() => {
      window.addEventListener('pointerdown', this._onWindowPointerDown, true);
      host.addEventListener('click', this._onHostClickCapture, true);
      // 滑鼠每動一下都會進來：放在 Angular 的 zone 外面，不觸發畫面更新
      host.addEventListener('pointermove', this._onHostPointerMove, { passive: true });
      host.addEventListener('pointerdown', this._onHostPointerDown, true);
      host.addEventListener('focusout', this._onHostFocusOut);
    });
    // 原生觸發鈕的 aria-expanded 這時已經是 true；app-button 裡的按鈕比選單晚一步更新，下一幀再認一次、以那次為準
    this._rememberOpenTrigger(false);
    requestAnimationFrame(() => this._rememberOpenTrigger(true));

    if (this.fixedMode && this._hasLegacyCoords()) {
      // position:fixed 在 transform / backdrop-filter 祖先（如 modal-card--glass）內會被
      // containing block 困住、座標改相對容器解析 — 與 element-anchored 模式一致搬到 body，
      // 讓 fixedTop/fixedRight 真正以 viewport 為座標系（ngOnDestroy 已涵蓋自 body 移除）
      document.body.appendChild(host);
      this._attachFixed(host);
      return;
    }

    // Element-anchored：搬到 body → service 接管定位、scroll/resize、click-outside
    const anchorEl = this.anchorEl ?? (host.parentElement as HTMLElement);
    document.body.appendChild(host);
    const stableFlipHeight = this._loadingFlipHeight(host);
    this._overlayRef = this.positioning.attach(
      new ElementRef(anchorEl),
      this.el,
      {
        placement: this.align === 'right' ? 'bottom-end' : this.align === 'center' ? 'bottom' : 'bottom-start',
        gap: 6,
        trackScroll: true,
        scrollContainerStrategy: 'document',
        closeOnClickOutside: true,
        closeOnEscape: false,
        companionEls: this._detailsCompanions,
        onClose: (reason) => this._onOverlayClose(reason),
        originAtAnchor: true,
        stableFlipHeight,
      },
    );
    // 服務下一幀才定位；先同步算一次，進場動畫第一幀就在對的位置、原點就在觸發點那一側
    this._overlayRef.reposition();
    if (this.autoFocusFirst) requestAnimationFrame(() => this._focusFirstWhenReady());
  }

  ngOnDestroy(): void {
    this._destroyed = true;
    this._stopHeightTween();
    if (this._revealTimer !== null) clearTimeout(this._revealTimer);
    this._hideDetails();
    sidePanels.delete(this);
    const host = this.el.nativeElement as HTMLElement;
    window.removeEventListener('pointerdown', this._onWindowPointerDown, true);
    host.removeEventListener('click', this._onHostClickCapture, true);
    host.removeEventListener('pointermove', this._onHostPointerMove);
    host.removeEventListener('pointerdown', this._onHostPointerDown, true);
    host.removeEventListener('focusout', this._onHostFocusOut);
    this._setKeyboardFocusMark(null);
    this._setKeyboardMode(false);
    this._teardownFocusWatch();
    this._overlayRef?.detach();
    const trigger = this._wasMenu ? this._menuTrigger() : null;
    const pressed = this._lastPointerTarget;
    // 下面這些情況不把焦點拉回這個選單的觸發鈕。
    // 點外面關掉的：
    // - 按到的是別的按鈕、連結、輸入框：使用者換去操作那個東西了，焦點交給瀏覽器處理
    //   （Chrome 會給它焦點，Safari 點按鈕不給、留在 body）
    // - 按下那一刻焦點不在選單裡：例如 autoFocusFirst 設 false、焦點一直在錨點的輸入框，使用者沒在用這個選單
    // - 觸發鈕是輸入框（例如搜尋框下的「最近開啟」）：使用者是點走了，游標不該跳回輸入框；
    //   這種輸入框常常一拿到焦點就打開下拉，還回去會讓選單關了又開
    // 不是點外面關掉的：
    // - 按到的是選單外面、觸發鈕以外的控制項，例如同一個外層裡另一個選單的觸發鈕（在外層裡，不算點外面），
    //   使用端切換狀態把這個選單關了：使用者換去操作它了。Chrome 按下時就把焦點給它，
    //   Safari 按按鈕不給、焦點在 body，也不該拉回這個選單的觸發鈕
    const leaveFocus = this._closedByOutsideClick
      ? isInteractiveTarget(pressed) || !this._focusInMenuAtPress || isFormFieldTarget(trigger)
      : !!pressed && !this._pressedInMenu && !trigger?.contains(pressed) && isInteractiveTarget(pressed);
    // 選單模式：選完、點外面或其他原因關掉時，焦點還在選單裡（或隨選單移除掉回 body）就還給觸發鈕；
    // 焦點已經被別的元素拿走（例如選項打開了對話框）就不搶。
    // 再按一次這個選單自己的觸發鈕關掉的：Safari 按下時焦點停到外面那層點得到焦點的外框
    // （例如 tabindex="-1" 的對話框卡片），也還給觸發鈕，跟 Chrome 按下就給它焦點的結果一樣
    const pressedOwnTrigger = !this._closedByOutsideClick && !!pressed && !!trigger?.contains(pressed);
    const restoreFocus = this._wasMenu && !leaveFocus
      && (this._focusLostWith(host) || (pressedOwnTrigger && this._focusParkedAfterPress(pressed)));
    if (this._playLeave) {
      // 播完縮回動畫才移除（使用端有設 REMOVE_STYLES_ON_COMPONENT_DESTROY = false 時）
      this._playLeave(host);
    } else if (host.parentNode === document.body) {
      document.body.removeChild(host);
    }
    // 點外面關掉的不捲動頁面：觸發鈕可能已經捲出畫面，使用者是用滑鼠點別處，不該被捲回觸發鈕那裡。
    // 其他方式關掉的（Esc、Tab、選完一項）照預設捲到看得到觸發鈕，用鍵盤的人才看得到焦點在哪
    if (restoreFocus) trigger?.focus(this._closedByOutsideClick ? { preventScroll: true } : undefined);
    // 點外面空白處關掉的：瀏覽器接著處理同一次滑鼠按下，會把焦點移回 body，
    // 或停在按到的地方外面那層點得到焦點的外框（例如 tabindex="-1" 的對話框卡片）。
    // 等這次點擊處理完再看一次，焦點落在這兩種地方才還給觸發鈕
    if (this._wasMenu && this._closedByOutsideClick && !leaveFocus) {
      setTimeout(() => {
        if (trigger?.isConnected && this._focusParkedAfterPress(pressed)) trigger.focus({ preventScroll: true });
      });
    }
  }

  @HostListener('click', ['$event'])
  onHostClick(event?: MouseEvent): void {
    if (this._isMenu) {
      this._onMenuClick(event);
      return;
    }
    if (this.autoCloseOnAction) {
      this.closeMenu.emit();
    }
  }

  /** 選單模式：記下焦點停在第幾個選單項目（那一項之後被拿掉時用） */
  @HostListener('focusin', ['$event'])
  onFocusIn(event: FocusEvent): void {
    this._syncKeyboardFocusMark();
    if (!this._isMenu) return;
    const items = menuItemsIn(this.el.nativeElement as HTMLElement);
    const idx = items.indexOf(event.target as HTMLElement);
    this._focusedItem = idx >= 0 ? items[idx] : null;
    this._focusedIndex = idx;
  }

  /** 鍵盤導覽：Arrow Up/Down 移動焦點，Enter/Space 觸發 item，Escape 關閉 */
  @HostListener('keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    // 改用鍵盤操作了：焦點所在的那一項塗上鍵盤焦點的底色（例如滑鼠移過去的那一項，按了鍵之後；只按 Cmd、Option、Ctrl 不算，見 menu-context 的 MODIFIER_KEYS）
    this._syncKeyboardFocusMark();
    // 改用鍵盤操作了：之前按下的元素不是接下來關閉的原因（見 ngOnDestroy 的 leaveFocus）
    this._lastPointerTarget = null;
    this._pressedInMenu = false;
    if (this._isMenu) {
      this._onMenuKeydown(event);
      return;
    }
    // 同選單模式：用輸入法選字時的按鍵是給輸入法的（例如在面板的輸入框按 Esc 是取消選字），浮層不處理
    if (yieldToIme(event)) return;
    // 裡面的欄位自己處理過這個鍵（例如 #select、#date-picker 按方向鍵、Enter 打開清單，並取消預設動作）：交給它，
    // 不然方向鍵會把焦點搶走、Enter 會再點一次把剛打開的清單關掉。Esc 照舊由浮層處理，欄位要留住 Esc 會自己擋下不往外傳
    if (event.defaultPrevented && event.key !== 'Escape') return;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        // 焦點在輸入框、下拉、多行輸入框、可編輯區裡：方向鍵是移動游標，不搶焦點
        if (isFormFieldTarget(document.activeElement)) return;
        event.preventDefault();
        const items = this._getFocusableItems();
        if (!items.length) return;
        const idx = items.indexOf(document.activeElement as HTMLElement);
        if (event.key === 'ArrowDown') {
          items[(idx + 1) % items.length].focus();
        } else {
          items[idx <= 0 ? items.length - 1 : idx - 1].focus();
        }
        break;
      }
      case 'Enter':
      case ' ': {
        // 跳過表單欄位：輸入框、多行輸入框、下拉、可編輯區有各自的原生 Enter/Space 行為（例如打字、換行）
        if (isFormFieldTarget(document.activeElement)) return;
        event.preventDefault();
        // 消費後不再冒泡：否則同一個 Enter 會續傳到 document 層快速鍵（如 kanban Enter 重開卡片選單），
        // 造成選單「關了又被重開、浮在剛開的 modal 上」（比照下方 Escape 分支）。
        event.stopPropagation();
        // 同選單模式：按住不放的連發不執行（例如按住 Enter 用快捷鍵打開浮層，連發落進了浮層）；
        // 執行之後、放開之前的連發都吃掉，不然會按到選項打開的對話框裡的按鈕
        if (event.repeat) break;
        this.zone.runOutsideAngular(() => swallowRepeatsUntilKeyup(event.key));
        // WAI-ARIA Menu Pattern：Enter/Space 啟動 focused menuitem。
        // 主動 click 繞過「程式化 .focus() 後原生 Enter 不自動 trigger click」的瀏覽器差異。
        (document.activeElement as HTMLElement)?.click();
        break;
      }
      case 'Escape':
        event.stopPropagation();
        // 按住不放的連發吃掉：選單旁邊的面板按 Esc，第一下關面板、焦點回到選單裡打開它的那一項，
        // 接下來的連發會落進選單、把選單也關掉
        if (event.repeat) break;
        this.zone.runOutsideAngular(() => swallowRepeatsUntilKeyup(event.key));
        this._triggerEl?.focus();
        this.closeMenu.emit();
        break;
    }
  }

  /**
   * 定位服務關閉浮層時（點選單外面等）：照舊發 closeMenu；選單模式另外記下是不是點外面關的。
   * 看的是這次打開期間有沒有進過選單模式，不是當下：項目可能已經全被拿掉
   */
  private _onOverlayClose(reason: CloseReason): void {
    if (reason === 'manual') return;
    if (reason === 'click-outside' && this._wasMenu) this._closedByOutsideClick = true;
    this.closeMenu.emit();
  }

  /** 目前掛著鍵盤焦點標記（KEYBOARD_FOCUS_ATTR）的元素 */
  private _keyboardFocusEl: HTMLElement | null = null;

  /**
   * 鍵盤焦點的底色（2026-12-14 使用者選選項 A）：最後一次操作是鍵盤時，焦點所在的那一項掛上標記，
   * 選單項目、直接放在選單裡的 ghost 按鈕看到標記才塗滿底色；最後一次操作是滑鼠時拿掉。
   * 滑鼠點開選單時程式把焦點放到第一項，最後一次操作是滑鼠（按下），第一項不塗色，Safari 也一樣。
   * 在拿到焦點、按鍵、滑鼠按下、滑鼠真的動了的時候重算
   */
  private _syncKeyboardFocusMark(): void {
    const host = this.el.nativeElement as HTMLElement;
    const active = document.activeElement as HTMLElement | null;
    const keyboard = lastInputModality() === 'keyboard';
    this._setKeyboardMode(keyboard);
    this._setKeyboardFocusMark(keyboard && active && active !== host && host.contains(active) ? active : null);
  }

  /** 目前是不是「最後一次操作是鍵盤」：選項上掛著 KEYBOARD_MODE_ATTR */
  private _keyboardMode = false;

  /**
   * 最後一次操作是鍵盤時，在每個選項上掛 KEYBOARD_MODE_ATTR，選項的滑過不塗色；換成滑鼠時拿掉。
   * 鍵盤模式下每次都重掛一次：選單內容可能換過（例如載入完成），新的選項也要有
   */
  private _setKeyboardMode(on: boolean): void {
    if (!on && !this._keyboardMode) return;
    const host = this.el.nativeElement as HTMLElement;
    if (on) {
      for (const el of this._optionButtons()) el.setAttribute(KEYBOARD_MODE_ATTR, '');
    } else {
      host.querySelectorAll(`[${KEYBOARD_MODE_ATTR}]`).forEach((el) => el.removeAttribute(KEYBOARD_MODE_ATTR));
    }
    this._keyboardMode = on;
  }

  /** 選單的選項：已登記的選單項目，加上直接放在外框裡的 ghost 按鈕（藍、紅、灰三款） */
  private _optionButtons(): HTMLElement[] {
    const host = this.el.nativeElement as HTMLElement;
    const ghosts = Array.from(host.children)
      .filter((c) => c.tagName === 'APP-BUTTON')
      .map((c) => c.querySelector<HTMLElement>('button'))
      .filter((b): b is HTMLElement => !!b && GHOST_OPTION_CLASSES.some((k) => b.classList.contains(k)));
    return [...menuItemsIn(host), ...ghosts];
  }

  private _setKeyboardFocusMark(el: HTMLElement | null): void {
    if (el === this._keyboardFocusEl) return;
    this._keyboardFocusEl?.removeAttribute(KEYBOARD_FOCUS_ATTR);
    el?.setAttribute(KEYBOARD_FOCUS_ATTR, '');
    this._keyboardFocusEl = el;
  }

  /** 焦點離開掛著標記的那一項：拿掉標記（焦點移到下一項時，focusin 再決定要不要掛）。鍵盤模式照舊，滑鼠動了才拿掉 */
  private readonly _onHostFocusOut = (event: FocusEvent): void => {
    if (event.target === this._keyboardFocusEl) this._setKeyboardFocusMark(null);
  };

  /** 在選單裡按下滑鼠：最後一次操作變成滑鼠，拿掉鍵盤焦點的底色（document 的捕獲階段已經先記下是滑鼠） */
  private readonly _onHostPointerDown = (): void => {
    this._syncKeyboardFocusMark();
  };

  /**
   * 焦點跟著滑鼠（2026-12-14 使用者選選項 A）：滑鼠移到可用的選單項目、直接放在選單裡的按鈕上，焦點就移過去，
   * 選單裡永遠只有一列有底色（滑過的那一列），Enter 執行的就是看到的那一項，跟 Windows、Mac 內建選單一樣。
   * - 只算滑鼠真的動了（isRealPointerMove）：捲動時滑鼠停著不動，瀏覽器補發的移動事件不搶焦點。
   * - 焦點不在這個選單裡時不搶（例如旁邊打開的面板、autoFocusFirst 設 false 時留在錨點輸入框的焦點）。
   * - 焦點在浮層裡的欄位時不搶（_keepsFocusFromPointer）：使用者正在打字或選選項，搶走後接著按的鍵會落到按鈕上。
   * - 停用的項目不移過去；包在使用端版面裡的按鈕（面板內容）也不算。
   * - preventScroll：選單捲動中不因為焦點移動而跳。
   * 移出選單不把焦點拉回。報讀軟體會念出滑鼠移到的那一項，這是預期的（原生選單也這樣）
   */
  private readonly _onHostPointerMove = (event: PointerEvent): void => {
    if (!isRealPointerMove(event)) return;
    this._syncKeyboardFocusMark();
    const host = this.el.nativeElement as HTMLElement;
    const active = document.activeElement;
    if (!active || !host.contains(active) || this._keepsFocusFromPointer(active)) return;
    const target = this._pointerFollowTarget(event.target);
    if (!target || target === active) return;
    target.focus({ preventScroll: true });
  };

  /**
   * 焦點在這個元素上時，滑鼠移過選項不搶焦點：輸入框、多行輸入框、原生下拉、可編輯區，
   * 加上 app-select、app-date-picker 的觸發區（role="combobox" 的 div，不在 isFormFieldTarget 裡；
   * 那份清單還管方向鍵和 Enter，所以不加在那裡）。勾選框、單選鈕不打字，照舊跟著滑鼠
   */
  private _keepsFocusFromPointer(active: Element): boolean {
    if (active.matches('input[type="checkbox"], input[type="radio"]')) return false;
    return isFormFieldTarget(active) || !!active.closest('[role="combobox"]');
  }

  /**
   * 滑鼠下面那一項：已登記的選單項目，或直接放在選單外框裡的 ghost 按鈕（藍、紅、灰三款，跟換底色的按鈕同一批）；停用的不算。
   * 其他按鈕（例如篩選面板底部實心的「套用」）不搶焦點：那是面板的按鈕，不是選項
   */
  private _pointerFollowTarget(target: EventTarget | null): HTMLElement | null {
    if (!(target instanceof Element)) return null;
    const host = this.el.nativeElement as HTMLElement;
    const btn = target.closest('button');
    if (!btn || !host.contains(btn)) return null;
    if (btn.disabled || btn.getAttribute('aria-disabled') === 'true') return null;
    if (menuItemsIn(host).includes(btn)) return btn;
    const appButton = btn.closest('app-button');
    if (!appButton || appButton.parentElement !== host) return null;
    return GHOST_OPTION_CLASSES.some((c) => btn.classList.contains(c)) ? btn : null;
  }

  private get _isMenu(): boolean {
    return this._menuItems.size > 0 || this.loading || this._awaitingContent;
  }

  /**
   * 打開時就在載入中：上下方向先用骨架的高度決定（定位服務的 stableFlipHeight）。
   * 內容回來比骨架矮：定位服務只看到面板變大小，留在這一側；比骨架高、這一側放不下：定位服務改用實際高度、換到另一側
   */
  private _loadingFlipHeight(host: HTMLElement): number | undefined {
    return this.loading ? host.offsetHeight || undefined : undefined;
  }

  /**
   * 選單模式才加 role="menu"、tabindex="-1"（點分隔線時接住焦點，但不進 Tab 順序）與 aria-label。
   * 沒設 ariaLabel、載入中：名稱退回「載入中」，骨架列不給報讀軟體念，不然外框沒有任何字可念。
   * 使用端直接寫在外框上的 aria-label 不動。
   * 使用端自己寫了 role 的（例如旁邊面板的 role="dialog"）：只有放了選項才換成 menu，載入中保留使用端的 role；
   * 外框不再是選單時，role、tabindex、aria-label 還原成使用端原本的值（原本沒寫才拿掉）
   */
  private _syncMenuAttrs(): void {
    const host = this.el.nativeElement as HTMLElement;
    if (this._isMenu) {
      if (!this._menuAttrsApplied) {
        this._ownRole = host.getAttribute('role');
        this._ownTabindex = host.getAttribute('tabindex');
      }
      if (this._menuItems.size > 0 || !this._ownRole) host.setAttribute('role', 'menu');
      else host.setAttribute('role', this._ownRole);
      host.setAttribute('tabindex', '-1');
      this._menuAttrsApplied = true;
      this._wasMenu = true;
    } else if (this._menuAttrsApplied) {
      this._restoreAttr('role', this._ownRole);
      this._restoreAttr('tabindex', this._ownTabindex);
      this._menuAttrsApplied = false;
    }
    if (this.loading) host.setAttribute('aria-busy', 'true');
    else host.removeAttribute('aria-busy');
    const ownLabel = !this._ariaLabelApplied && host.hasAttribute('aria-label');
    const label = this.ariaLabel
      ? (this.loading ? `${this.ariaLabel}，載入中` : this.ariaLabel)
      : (this.loading && !ownLabel ? '載入中' : '');
    if (this._isMenu && label) {
      if (!this._ariaLabelApplied) this._ownAriaLabel = host.getAttribute('aria-label');
      host.setAttribute('aria-label', label);
      this._ariaLabelApplied = true;
    } else if (this._ariaLabelApplied) {
      this._restoreAttr('aria-label', this._ownAriaLabel);
      this._ariaLabelApplied = false;
    }
  }

  /** 把外框的屬性還原成使用端原本的值；原本沒寫（null）就拿掉 */
  private _restoreAttr(name: string, own: string | null): void {
    const host = this.el.nativeElement as HTMLElement;
    if (own === null) host.removeAttribute(name);
    else host.setAttribute(name, own);
  }

  /**
   * 選單模式的鍵盤（WAI-ARIA APG Menu）：上下方向鍵只在選單項目間循環（停用的也停得到）、
   * Home／End 跳頭尾、Enter／空白鍵執行目前這一項、Esc 與 Tab 關閉並把焦點交回觸發鈕。
   * 會在旁邊打開面板的項目（app-menu-item 設了 opensPanel），右方向鍵跟 Enter 一樣打開面板。
   */
  private _onMenuKeydown(event: KeyboardEvent): void {
    // 用輸入法選字時的按鍵（Esc 取消選字、Enter 確定）是給輸入法的，選單不處理
    if (yieldToIme(event)) return;
    // 焦點在輸入框、下拉、可編輯區時（規格不允許放進選單，萬一放了）：跟一般模式一樣只有 Esc 關選單，
    // 其他鍵交給欄位自己，不然空白打不進去、方向鍵移不了游標、Tab 會把選單關掉
    if (event.key !== 'Escape' && isFormFieldTarget(event.target)) return;
    const items = menuItemsIn(this.el.nativeElement as HTMLElement);
    const active = document.activeElement as HTMLElement | null;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault();
        if (!items.length) return;
        const idx = active ? items.indexOf(active) : -1;
        if (event.key === 'ArrowDown') {
          items[(idx + 1) % items.length].focus();
        } else {
          items[idx <= 0 ? items.length - 1 : idx - 1].focus();
        }
        break;
      }
      case 'Home':
      case 'End':
        event.preventDefault();
        (event.key === 'Home' ? items[0] : items[items.length - 1])?.focus();
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        // 同一般模式：不冒泡到 document 層快速鍵；主動 click 讓程式化 focus 後的 Enter 也會執行
        event.stopPropagation();
        // 按住不放的連發不執行，例如按住 Enter 打開選單，連發落進了選單
        if (event.repeat) break;
        // 執行之後、放開這個鍵之前的連發都吃掉：不然選單關掉、焦點回到觸發鈕後，連發會讓觸發鈕再打開選單、
        // 再執行一次，一直循環；選項打開了對話框時，連發也會按到對話框裡的按鈕
        this.zone.runOutsideAngular(() => swallowRepeatsUntilKeyup(event.key));
        active?.click();
        break;
      case 'ArrowRight':
        // 只處理會在旁邊打開面板的項目（APG 子選單的做法）。停用的不動；其他項目和左方向鍵都不處理，事件照常往外傳
        if (!active || !items.includes(active) || !active.hasAttribute('aria-haspopup')) break;
        if (active.getAttribute('aria-disabled') === 'true') break;
        if (active.getAttribute('aria-expanded') === 'true') {
          // 面板已經開著、焦點卻還在這一項（例如內容載入中、面板設了 autoFocusFirst=false）：把焦點移進面板。
          // 不再按一次，那會把面板關掉。找不到面板（沒用 ancestorAnchorEl 指回這一項），或面板裡還沒有可以操作的東西就不動
          if (!sidePanelOpenedBy(active)?._focusFirst()) break;
          event.preventDefault();
          event.stopPropagation();
          break;
        }
        event.preventDefault();
        event.stopPropagation();
        // 同 Enter：按住不放的連發不執行，執行之後、放開之前的連發都吃掉，不然面板會一開一關
        if (event.repeat) break;
        this.zone.runOutsideAngular(() => swallowRepeatsUntilKeyup(event.key));
        active.click();
        break;
      case 'Escape':
        event.stopPropagation();
        this._menuTrigger()?.focus();
        this.closeMenu.emit();
        break;
      case 'Tab':
        // 不 preventDefault：焦點先交回觸發鈕，瀏覽器接著把它移到觸發鈕的下一個（Shift+Tab 是上一個）元素
        this._menuTrigger()?.focus();
        this.closeMenu.emit();
        break;
    }
  }

  /**
   * 選單模式的點擊：只有點到可用的選單項目才關（autoCloseOnAction 為 true 時）。
   * 點到分隔線、空白處不關，焦點留在選單外框；點到停用的項目也不關，焦點停在那一項。方向鍵照樣能用。
   * 點到會在旁邊打開面板的項目也不關：選單留著，面板打開在它旁邊（焦點由 app-menu-item 自己留在那一項）。
   * 點到哪一項、停用沒，看點擊剛傳進外框時記下的（見 _clickSnapshot）
   */
  private _onMenuClick(event?: MouseEvent): void {
    const host = this.el.nativeElement as HTMLElement;
    const target = event?.target ?? null;
    const snap = event && this._clickSnapshot?.event === event ? this._clickSnapshot : null;
    this._clickSnapshot = null;
    const item = snap ? snap.item : this._menuItemAt(target);
    if (!item) {
      // 點到輸入框這類欄位時焦點留給它（見 _onMenuKeydown）
      if (!isFormFieldTarget(target)) host.focus();
      return;
    }
    if (snap ? snap.disabled : item.getAttribute('aria-disabled') === 'true') {
      item.focus();
      return;
    }
    if (snap ? snap.opensPanel : item.hasAttribute('aria-haspopup')) return;
    // 設了 keepMenuOpen 的項目（例如載入失敗的「重試」）點了不關。看按下那一刻記下的：那一項的點擊處理可能已經把選單
    // 變回載入中、畫面也更新過了，這時那一項已經被拿掉，查不到了
    if (snap ? snap.keepOpen : item.hasAttribute(KEEP_MENU_OPEN_ATTR)) return;
    if (this.autoCloseOnAction) this.closeMenu.emit();
  }

  /** 事件目標所在的選單項目（app-menu-item 內層的按鈕） */
  private _menuItemAt(target: EventTarget | null): HTMLElement | null {
    if (!(target instanceof Node)) return null;
    return menuItemsIn(this.el.nativeElement as HTMLElement).find((el) => el.contains(target)) ?? null;
  }

  /** 焦點還在選單裡、或已經掉回 body（選單從畫面移除時，裡面的焦點會掉回 body） */
  private _focusLostWith(host: HTMLElement): boolean {
    const active = document.activeElement;
    return !active || active === document.body || active === document.documentElement || host.contains(active);
  }

  /**
   * 點外面空白處、瀏覽器處理完這次按下之後，焦點算不算「沒交給任何控制項」：
   * 掉在 body，或停在按到的地方外面那層、本身不是控制項的外框（例如 tabindex="-1" 的對話框卡片）
   */
  private _focusParkedAfterPress(pressed: Element | null): boolean {
    const active = document.activeElement;
    if (!active || active === document.body || active === document.documentElement) return true;
    return !!pressed && active.contains(pressed) && !isInteractiveTarget(active);
  }

  /**
   * 選單開著時認觸發鈕（見 expandedMenuTrigger），好幾顆開著時取打開前有焦點的那顆。
   * 打開那一刻（final 為 false）認得出來才記：app-button 裡的按鈕比選單晚一步更新，這時可能還認到剛關掉的
   * 上一個選單的觸發鈕。下一幀（final 為 true）以那次為準，認不出來就清掉
   */
  private _rememberOpenTrigger(final: boolean): void {
    if (this._destroyed) return;
    const found = expandedMenuTrigger(this.anchorEl ?? this._originParent, this._triggerEl);
    if (found || final) this._openTrigger = found;
  }

  /**
   * 選單模式要把焦點還給的觸發鈕，依序：
   * 1. 選單開著時認出來的觸發鈕（見 _rememberOpenTrigger）。放最前面：Safari 點按鈕時焦點會落到點得到焦點的外層，
   *    打開前有焦點的可能是外層，不是觸發鈕。打開前的焦點在外層裡別的地方時（例如用 Chrome 滑鼠點、用鍵盤打開
   *    一顆沒標 aria-expanded 的觸發鈕），外層裡標著的是別的選單的觸發鈕，不認，改用第 3 項。Safari 點原生按鈕時
   *    打開前的焦點在 body 或外框上，分不出來，還是會認那顆；所以觸發鈕要照規格標 aria-expanded
   * 2. 第 1 顆在選單開著時被重建、已經不在畫面上（例如清單重新載入、版面變窄換了一顆按鈕）：到外層再認一次換上來的那顆
   * 3. 打開前有焦點的元素
   * 都沒有就不還（Safari 用滑鼠點按鈕不給焦點，打開前焦點在 body）。開著時沒認出來的，關閉的時候不再認：這時觸發鈕的
   * aria-expanded 可能已經先變回 false，外層裡還標著的可能是另一個開著的選單的觸發鈕。外層裡只有一顆選單按鈕、
   * 但沒標 aria-expanded="true" 時，也不拿它來猜：用鍵盤快捷鍵、右鍵打開的選單，那顆可能跟這個選單無關
   */
  private _menuTrigger(): HTMLElement | null {
    const opened = this._openTrigger?.isConnected ? this._openTrigger : null;
    if (opened) return opened;
    const rebuilt = this._openTrigger ? expandedMenuTrigger(this.anchorEl ?? this._originParent, this._triggerEl) : null;
    if (rebuilt) return rebuilt;
    const host = this.el.nativeElement as HTMLElement;
    const t = this._triggerEl;
    const usable = !!t && t !== document.body && t !== document.documentElement && t.isConnected && !host.contains(t);
    return usable ? t : null;
  }

  /**
   * 焦點所在的選單項目被拿掉、焦點掉回 body 時：補到同一個位置現在的那一項。
   * 項目全沒了、也不在載入中，外框就不是選單了（tabindex 也拿掉了、接不住焦點），焦點改還給觸發鈕。
   * 在載入中（例如按了「重試」）外框還是選單，焦點補回外框，等內容回來再移到第一項（見 _awaitContentAgain）
   */
  private _refocusAfterItemRemoved(): void {
    const host = this.el.nativeElement as HTMLElement;
    const lost = this._focusedItem;
    if (this._destroyed || !lost || host.contains(lost)) return;
    const active = document.activeElement;
    if (active && active !== document.body && active !== document.documentElement) return;
    if (!this._isMenu) {
      this._focusedItem = null;
      this._menuTrigger()?.focus();
      return;
    }
    const items = menuItemsIn(host);
    (items[Math.min(this._focusedIndex, items.length - 1)] ?? host).focus();
  }

  /** 一般模式上下方向鍵走得到的按鈕：Tab 停不到的輔助鈕（tabindex="-1"，例如 #number-input 的增減鈕）、看不到的不算（見 isShown） */
  private _getFocusableItems(): HTMLElement[] {
    const host = this.el.nativeElement as HTMLElement;
    return Array.from(
      host.querySelectorAll<HTMLElement>('button:not(:disabled):not([tabindex="-1"]), [role="menuitem"]:not([disabled])')
    ).filter(isShown);
  }

  /**
   * 種初始焦點：一般模式到第一顆按鈕，沒有按鈕才到第一個欄位或連結（見 FIELD_SELECTOR）；
   * Tab 停不到的不算（見 focusIfTabbable），真的拿到焦點才算成功。
   * 選單模式到已選中的那項，沒有就第一項。成功回 true、沒有可以聚焦的回 false。
   * 選單裡的選項按右方向鍵、面板已經開著時也呼叫它（見 _onMenuKeydown），所以不是 private
   */
  _focusFirst(): boolean {
    const host = this.el.nativeElement as HTMLElement;
    if (this._isMenu) {
      const first = initialMenuItem(menuItemsIn(host));
      if (!first) return false;
      first.focus();
      return true;
    }
    const buttons = Array.from(host.querySelectorAll<HTMLElement>('button'));
    const fields = Array.from(host.querySelectorAll<HTMLElement>(FIELD_SELECTOR));
    return [...buttons, ...fields].some(focusIfTabbable);
  }

  /**
   * 種初始焦點，並容忍「非同步內容」：若當下沒有可聚焦項（如 flyout 正顯示 loading skeleton，
   * 內容尚未由 API 回填），掛 MutationObserver 等內容出現的那一刻立即補種焦點、隨即 disconnect。
   * 同步內容（一般 More 選單）在首次即成功、不會掛 observer。
   * 不設時間上限：內容晚多久出來都等（後端慢的時候，用鍵盤的人才進得了面板）。浮層關掉（ngOnDestroy）就停；
   * 內容出來之前使用者已經把焦點移到別處（例如回選單換了一項）也停，不搶回來。
   * （對齊 DS pattern loading.api-hydration-skeleton：skeleton 無 tabindex、內容備妥才進焦點。）
   */
  private _focusFirstWhenReady(): void {
    if (this._focusFirst()) return;
    const host = this.el.nativeElement as HTMLElement;
    // 載入中（見 loading）：焦點先停在外框，報讀軟體念出「…，載入中」，Esc 也收得到
    if (this.loading && host.getAttribute('tabindex') === '-1') host.focus({ preventScroll: true });
    const waitingOn = document.activeElement;
    this._focusObserver = new MutationObserver(() => {
      const active = document.activeElement;
      // 載入中焦點停在外框（上面那行），waitingOn 就是外框；使用者把焦點移到選單外才不搶
      const stillWaiting = !active || active === waitingOn || active === document.body || active === document.documentElement;
      if (!stillWaiting || this._focusFirst()) this._teardownFocusWatch();
    });
    // 內容不一定是新增的元素，也可能是原本藏著（hidden、class、style）、停用或 tabindex="-1" 的元素變成可以用，這些也要再試
    this._focusObserver.observe(host, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['hidden', 'class', 'style', 'disabled', 'tabindex', 'inert'],
    });
  }

  private _teardownFocusWatch(): void {
    this._focusObserver?.disconnect();
    this._focusObserver = null;
  }

  /**
   * 算面板位置：選單右邊隔 8px，頂端對齊那一列（列頂減去選單上內距，面板頂端才跟選單的外框齊）。
   * 右邊放不下 320px 改放左邊；兩邊都放不下就放空間大的那邊、縮窄到放得下，不到 200px 不顯示（面板不蓋住選單）。
   * 下面放不下往上移，上面至少留 8px。疊放層級跟選單一樣：選單在其他浮層上時，面板也在
   */
  private _layoutDetails(): void {
    const d = this._details;
    if (!d) return;
    const host = this.el.nativeElement as HTMLElement;
    const menu = host.getBoundingClientRect();
    const row = d.row.getBoundingClientRect();
    const hostStyle = getComputedStyle(host);
    const padTop = parseFloat(hostStyle.paddingTop) || 0;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const roomRight = vw - DETAILS_MARGIN - (menu.right + DETAILS_GAP);
    const roomLeft = menu.left - DETAILS_GAP - DETAILS_MARGIN;
    let side: 'right' | 'left';
    let width = DETAILS_WIDTH;
    if (roomRight >= DETAILS_WIDTH) side = 'right';
    else if (roomLeft >= DETAILS_WIDTH) side = 'left';
    else {
      side = roomRight >= roomLeft ? 'right' : 'left';
      width = Math.floor(Math.max(roomRight, roomLeft));
    }
    if (width < DETAILS_MIN_WIDTH) {
      // 太窄讀不下去：不顯示，但記著這一項，視窗變寬時（resize 重算）再出現
      if (this.detailsPanel() !== null) this.zone.run(() => this.detailsPanel.set(null));
      return;
    }
    const left = side === 'right' ? menu.right + DETAILS_GAP : menu.left - DETAILS_GAP - width;

    let top = row.top - padTop;
    const height = this._detailsEl?.nativeElement.offsetHeight ?? 0;
    if (height > 0) top = Math.min(top, vh - DETAILS_MARGIN - height);
    top = Math.max(DETAILS_MARGIN, top);

    const zParsed = parseInt(hostStyle.zIndex, 10);
    const z = Number.isNaN(zParsed) ? null : zParsed;

    const prev = this.detailsPanel();
    if (prev && prev.top === top && prev.left === left && prev.width === width && prev.z === z
      && prev.label === d.label && prev.items === d.items) return;
    // 捲動、視窗大小的監聽在 Angular 外面跑，改面板要回到 Angular 裡面，畫面才會更新
    this.zone.run(() => this.detailsPanel.set({ label: d.label, items: d.items, top, left, width, z }));
  }

  /**
   * 下一幀再算一次位置。捲動、縮放、選單被移動時也走這裡：面板內容沒變，同一幀就跟上，一幀最多一次
   */
  private _scheduleDetailsLayout(): void {
    if (this._detailsFrame !== null) return;
    this.zone.runOutsideAngular(() => {
      this._detailsFrame = requestAnimationFrame(() => {
        this._detailsFrame = null;
        this._layoutDetails();
      });
    });
  }

  /**
   * 換項目後，畫面更新完再算一次位置：那時面板已經畫出新內容，量得到高度。
   * 使用端開了合併檢查時畫面在下一幀才更新，單層 rAF 比它早跑，量到上一項的高度（見 services/run-after-render.ts）。
   * 每次換項目都取消還在等的那一筆再重排：舊的那筆可能在新項目畫出來之前就跑。
   * 排在 Angular zone 外、callback 也留在外面：等待與量位置不觸發畫面檢查，_layoutDetails 要改狀態時自己回到 zone
   */
  private _scheduleDetailsLayoutAfterRender(): void {
    this._cancelDetailsAfterRender?.();
    this._cancelDetailsAfterRender = this.zone.runOutsideAngular(() => runAfterRender(() => {
      this._cancelDetailsAfterRender = null;
      this._layoutDetails();
    }));
  }

  private _hideDetails(): void {
    this._detailsOwner = null;
    this._details = null;
    if (this._detailsFrame !== null) {
      cancelAnimationFrame(this._detailsFrame);
      this._detailsFrame = null;
    }
    this._cancelDetailsAfterRender?.();
    this._cancelDetailsAfterRender = null;
    if (this._detailsListening) {
      this._detailsListening = false;
      window.removeEventListener('scroll', this._onDetailsViewportChange, { capture: true });
      window.removeEventListener('resize', this._onDetailsViewportChange);
      this._detailsMoveObserver?.disconnect();
      this._detailsMoveObserver = null;
    }
    if (this.detailsPanel() !== null) this.detailsPanel.set(null);
  }

  private _hasLegacyCoords(): boolean {
    return this.fixedTop !== null || this.fixedBottom !== null ||
           this.fixedLeft !== null || this.fixedRight !== null;
  }

  /**
   * Point-anchored 模式：將 fixedTop/fixedLeft/fixedBottom/fixedRight 轉為
   * viewport 座標，交由 attachAtPoint 定位（含 viewport flip 與 click-outside 偵測）。
   *
   * fixedBottom/fixedRight 的對應：
   *   fixedLeft  + fixedTop    → placement: 'bottom-start'（top-left 錨點）
   *   fixedRight + fixedTop    → placement: 'bottom-end'  （top-right 錨點）
   *   fixedLeft  + fixedBottom → placement: 'top-start'   （bottom-left 錨點）
   *   fixedRight + fixedBottom → placement: 'top-end'     （bottom-right 錨點）
   */
  private _attachFixed(host: HTMLElement): void {
    if (this.fixedWidth !== null) host.style.width = this.fixedWidth + 'px';

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const x = this.fixedLeft  !== null ? this.fixedLeft
             : (this.fixedRight  !== null ? vw - this.fixedRight  : 0);
    const y = this.fixedTop   !== null ? this.fixedTop
             : (this.fixedBottom !== null ? vh - this.fixedBottom : 0);

    let placement: Placement = 'bottom-start';
    if      (this.fixedBottom !== null && this.fixedRight !== null) placement = 'top-end';
    else if (this.fixedBottom !== null)                             placement = 'top-start';
    else if (this.fixedRight  !== null)                             placement = 'bottom-end';

    if (this.ancestorAnchorEl) sidePanels.add(this);
    const stableFlipHeight = this._loadingFlipHeight(host);
    this._overlayRef = this.positioning.attachAtPoint(x, y, this.el, {
      placement,
      gap: 0,
      trackScroll: false,
      closeOnClickOutside: true,
      closeOnEscape: false,
      ancestorAnchorEl: this.ancestorAnchorEl ?? undefined,
      companionEls: this._detailsCompanions,
      onClose: (reason) => this._onOverlayClose(reason),
      originAtAnchor: true,
      stableFlipHeight,
    });
    this._overlayRef.reposition();
    if (this.autoFocusFirst) requestAnimationFrame(() => this._focusFirstWhenReady());
  }
}

/** 載入完成的高度補間：DS Component 等級 300ms、--ease-enter（同 appAutoHeight） */
const HEIGHT_TWEEN_MS = 300;
/** 選項淡入：Micro 等級 150ms（樣式裡的 am-reveal）；類別多留一點時間再拿掉 */
const REVEAL_MS = 200;

let easeEnterCache: string | null = null;
/** --ease-enter 是 :root 的靜態 token，讀一次就好 */
function easeEnter(): string {
  return (easeEnterCache ??=
    getComputedStyle(document.documentElement).getPropertyValue('--ease-enter').trim()
    || 'cubic-bezier(0.215, 0.61, 0.355, 1)');
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** 補充說明面板：寬度、跟選單的距離、離視窗邊緣至少留多少 */
const DETAILS_WIDTH = 320;
const DETAILS_GAP = 8;
const DETAILS_MARGIN = 8;
/** 兩邊都放不下 320px 時面板會縮窄；比這個窄就不顯示，一行只剩幾個字讀不下去 */
const DETAILS_MIN_WIDTH = 200;

interface DetailsPanelState {
  label: string;
  items: readonly string[];
  top: number;
  left: number;
  /** 面板寬：平常 320px，兩邊都放不下時縮窄 */
  width: number;
  /** 跟選單一樣的疊放層級（定位服務寫在選單上的 z-index）；選單沒有時用樣式裡的預設值 */
  z: number | null;
}

/**
 * 一般模式沒有按鈕時，初始焦點改落在的欄位：原生的輸入框、下拉、多行輸入框、連結、可編輯區，
 * 以及用 tabindex 加控制項角色做成的欄位（DS 的 #select、#date-picker 是 role="combobox" 的 div，
 * #upload-dropzone 是 role="button" 的 div）。只有 tabindex、沒有控制項角色的（例如文字被截斷時才加 tabindex 的提示文字）不算
 */
const FIELD_SELECTOR = [
  'input:not([type="hidden"])', 'select', 'textarea', 'a[href]',
  '[contenteditable]:not([contenteditable="false"])',
  ...WIDGET_ROLES.map((r) => `[role="${r}"][tabindex]`),
].join(', ');

/** 看得到、也沒被 inert 擋住：方向鍵清單和初始焦點用同一套標準 */
function isShown(el: HTMLElement): boolean {
  return !el.closest('[inert]') && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
}

/**
 * Tab 停得到才把焦點放上去，回傳是不是真的拿到焦點。
 * tabindex="-1" 的輔助鈕（例如 #number-input 的增減鈕）、原生 disabled 的、
 * 看不到的（例如 #upload-dropzone 裡 hidden 的檔案輸入框）都不算。
 * aria-disabled="true" 的算：#button 的「停用但可點」就是要讓人停得到、看得到原因，Tab 也停得到它
 */
function focusIfTabbable(el: HTMLElement): boolean {
  if (el.getAttribute('tabindex') === '-1' || el.matches(':disabled')) return false;
  if (!isShown(el)) return false;
  el.focus();
  return el.contains(document.activeElement);
}

/**
 * 用輸入法選字時的按鍵（Esc 取消選字、Enter 確定）是給輸入法的，浮層不處理，回傳 true。
 * Esc 照樣不往外傳：外層的對話框多半在 document 上聽 Esc 關閉，傳出去會把對話框關掉。
 * 有的瀏覽器選字時 key 是 "Process"，所以也看 code
 */
function yieldToIme(event: KeyboardEvent): boolean {
  if (!event.isComposing && event.keyCode !== 229) return false;
  if (event.key === 'Escape' || event.code === 'Escape') event.stopPropagation();
  return true;
}

/** 開著、用 ancestorAnchorEl 指回選單裡某一項的面板（fixedMode 的 app-action-menu） */
const sidePanels = new Set<ActionMenuComponent>();

/** 找打開這一項旁邊面板的那個浮層：面板的 ancestorAnchorEl 是這一項，或包著這一項（例如 app-menu-item 的元素） */
function sidePanelOpenedBy(item: HTMLElement): ActionMenuComponent | null {
  for (const panel of sidePanels) {
    const anchor = panel.ancestorAnchorEl;
    if (anchor && anchor.contains(item)) return panel;
  }
  return null;
}

/**
 * 從現在到放開 key 之前，吃掉這個鍵的連發（keydown 的 repeat 為 true）：不執行預設動作、也不再傳下去。
 * 放開那一下也取消預設動作（空白鍵在按鈕上是放開時才按下去）。焦點離開視窗、或沒收到放開就又按了一次時停止
 */
function swallowRepeatsUntilKeyup(key: string): void {
  const stop = (): void => {
    window.removeEventListener('keydown', onKeydown, true);
    window.removeEventListener('keyup', onKeyup, true);
    window.removeEventListener('blur', stop);
  };
  const onKeydown = (e: KeyboardEvent): void => {
    if (e.key !== key) return;
    if (!e.repeat) {
      stop();
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const onKeyup = (e: KeyboardEvent): void => {
    if (e.key !== key) return;
    e.preventDefault();
    stop();
  };
  window.addEventListener('keydown', onKeydown, true);
  window.addEventListener('keyup', onKeyup, true);
  window.addEventListener('blur', stop);
}
