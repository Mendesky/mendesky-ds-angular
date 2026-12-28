import {
  Directive, Input, AfterViewInit, OnChanges, OnInit, SimpleChanges,
  ElementRef, ApplicationRef, EnvironmentInjector, DestroyRef, NgZone,
  createComponent, ComponentRef,
  inject,
} from '@angular/core';
import { TooltipPortalComponent, TooltipPortalDirection, TooltipPortalStyle } from './tooltip-portal.component';
import { Placement, PortalOverlayRef, PortalPositioningService } from '../../services/portal-positioning.service';
// 「最後一次操作是鍵盤還是滑鼠」整頁只追蹤一份，選單的鍵盤焦點底色也看它
import { lastInputModality, lastPointerType, returningFromAnotherWindow } from '../../components/action-menu/menu-context';

/** 拿到焦點時什麼情況才顯示：any＝一律顯示；keyboard＝最後一次操作是鍵盤才顯示 */
export type TooltipFocusTrigger = 'any' | 'keyboard';

/** 觸控點一下打開後，幾毫秒自動關閉 */
export const TOOLTIP_TAP_HIDE_MS = 4000;

/** 開了 appTooltipExclusive 的提示框，現在開著的那一個（同一時間只留一個） */
let openExclusive: TooltipDirective | null = null;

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
export class TooltipDirective implements OnInit, AfterViewInit, OnChanges {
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

  /**
   * 同一時間只留一個（opt-in）。開了這個的提示框打開時，先關掉另一個開了這個的；焦點移到 host 以外的元素時也關。
   * 給選單的停用原因用：滑鼠停在一個停用選項、再用方向鍵移到別項，原本那個不會留著，也不會跟補充說明面板疊在同一側
   */
  @Input() appTooltipExclusive = false;

  /**
   * 按 Esc 只關提示框（opt-in）。提示框開著、焦點在 host 上時按 Esc：關掉提示框，這次按鍵不往外傳，
   * 外層的對話框、視窗不會跟著關。再按一次 Esc 才往外傳。沒開這個時，Esc 由定位服務在 document 上關提示框，外層同時收得到。
   * 'focus'：只攔因為焦點出現的提示；滑過出現的照沒開處理（Esc 關提示，同一下也傳給外層）。
   * 給按下去會打開東西的按鈕：滑過出現提示、用滑鼠點開浮層後，焦點留在按鈕上，攔下的話第一次 Esc 關不了浮層（2026-12-28 第二輪審查）
   */
  @Input() appTooltipEscapeStops: boolean | 'focus' = false;

  /**
   * 左右（或上下）兩側都放不下時依序改試的方向（opt-in），例：['bottom', 'top']。沒給就跟原本一樣：留在原本那側、夾回視窗內
   */
  @Input() appTooltipFallbackPlacements: readonly Placement[] | null = null;

  /**
   * 字從空的變成有字時，滑鼠或焦點已經在 host 上就接著顯示（opt-in）。給停用原因用：按鈕按下後變成停用並帶原因、
   * 處理中結束時，不用先移開再回來。焦點看它當初是不是用鍵盤移來的（符合 appTooltipFocusTrigger 才算），照焦點的規則；
   * 滑鼠看 :hover，只在最後的指標是滑鼠（含觸控板）時才算：手指、觸控筆點過之後 :hover 會黏在最後點的地方，
   * 不代表停在上面，這時不自動顯示，再點一下才顯示（2026-12-17 使用者選甲）。沒開時跟原本一樣，字出現了也要等下一次滑過或拿到焦點
   */
  @Input() appTooltipShowWhenTextAppears = false;

  /**
   * 「有沒有被裁」由使用端判斷（opt-in，配 appTooltipOnlyWhenTruncated）。有給就在顯示當下問它，不量 host 有沒有溢出；null 照原本量 host。
   * 給自己裁字的使用端用：下拉的「裁中間」把字裁好才放進畫面，host 不會溢出，量 host 會判成沒被裁。
   * 有給時 host 能不能用 Tab 停到由使用端管，這裡不掛 tabindex（例：停用的下拉不能因為字被切掉就變成停得到）
   */
  @Input() appTooltipIsTruncated: (() => boolean) | null = null;

  /**
   * 滑過哪個元素算「滑過」（opt-in）。沒給就是 host。給了之後滑進、滑出只看這個元素，提示照樣對著 host 定位、焦點照樣看 host。
   * 給下拉用：全名提示對著文字，但滑過選項整列、選取框整格（含箭頭與留白）都算（2026-12-23 第一輪審查 D）。
   * 之後換成別的元素也跟著換；滑過顯示中換掉、滑鼠又不在新的元素上，提示關掉（2026-12-23 第二輪複審 nit 1）
   */
  @Input() appTooltipHoverTarget: HTMLElement | null = null;

  /**
   * host 裡面的東西拿到焦點也算（opt-in）。沒開時只看 host 本身的 focus、blur（不會冒泡，裡面的元素拿到焦點 host 收不到）。
   * 開了改聽 focusin、focusout：host 裡面任何元素拿到焦點就照「拿到焦點」處理，焦點在 host 裡面移動不算離開，移到 host 外面才關。
   * 給提示掛在外框、焦點落在裡面那顆按鈕的使用端：#icon-btn 的提示掛在外框，停用的按鈕收不到滑鼠事件，停用時的提示才顯示得出來（2026-12-28）。
   * 畫面畫出來時決定聽哪一種，之後改不算
   */
  @Input() appTooltipFocusWithin = false;

  /**
   * 按下 host（點擊，含在按鈕上按 Enter、空白鍵）時，收起「因為焦點出現」的提示（opt-in）。
   * 給按下去會打開東西的按鈕：打開的浮層若沒有把焦點搬進去（例：預覽視窗只聽 document 的 Esc），
   * 提示會一直浮在上面，第一次 Esc 也會被提示吃掉（2026-12-28 審查 1）。
   * 滑過出現的不收（滑鼠還停在上面，移開就收）；收起後焦點還在，要等焦點離開再回來才會再因焦點出現。
   * 例外：收起後焦點還在 host 上、提示的字又變了（列印換成「產生 PDF 中」、複製換成「已複製」），照拿到焦點顯示新的字（2026-12-28 第二輪審查 N2）
   */
  @Input() appTooltipHideOnPress = false;

  /** 換掉滑過的元素：拿掉舊的滑進、滑出監聽，掛到新的上（ngOnInit 設好；zone 外執行） */
  private _bindHover: ((target: HTMLElement) => void) | null = null;
  private _unbindHover: (() => void) | null = null;

  /**
   * 提示框現在開著、而且看得到沒有（排著要開、還沒開的不算；觸控裝置上被樣式藏起來的也不算）。
   * 給要自己接 Esc 的使用端用：看得到時第一次 Esc 只關提示框。看不到時照常處理 Esc，不然按了沒反應（2026-12-23 第一輪審查 G）
   */
  get isShown(): boolean {
    if (!this._portalRef) return false;
    return getComputedStyle(this._portalRef.location.nativeElement as HTMLElement).display !== 'none';
  }

  private readonly el = inject(ElementRef<HTMLElement>);
  private readonly appRef = inject(ApplicationRef);
  private readonly envInjector = inject(EnvironmentInjector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly positioning = inject(PortalPositioningService);
  private readonly zone = inject(NgZone);

  private _portalRef: ComponentRef<TooltipPortalComponent> | null = null;
  private _overlayRef: PortalOverlayRef | null = null;
  private _showTimeoutId: ReturnType<typeof setTimeout> | null = null;

  /** tabindex 是否由本 directive 掛上（host 原本自帶 tabindex 時不碰它） */
  private _ownsTabindex = false;

  /** 觸控點開後的自動關閉計時 */
  private _tapHideId: ReturnType<typeof setTimeout> | null = null;
  /** 觸控點開時，在 document 聽「點到別的地方」；關掉時移除 */
  private _tapOutsideListener: ((e: PointerEvent) => void) | null = null;
  /** 焦點在 host 上、而且符合 appTooltipFocusTrigger：滑鼠移開不關（WCAG 1.4.13 持續：焦點還在就留著） */
  private _focusActive = false;
  /**
   * 現在的焦點是不是用鍵盤移來的：每次拿到焦點的當下重記，字是空的時候也照記（只在焦點在 host 上時讀）。
   * 字剛出現時看這個，不看「最後一次操作」：焦點來了之後又動了滑鼠、按了別的鍵，焦點怎麼來的不會變
   */
  private _focusFromKeyboard = false;
  /** appTooltipFocusWithin 在畫面畫出來時的值：聽哪種焦點事件、「焦點還在不在」都看這個，之後改輸入不算（2026-12-28 審查 nit） */
  private _within = false;
  /**
   * appTooltipHideOnPress 收起了焦點叫出的提示：之後焦點還在 host 上、字變了，就照拿到焦點顯示新的字。
   * 失焦、Esc 關掉時清：只算「按下的那一次」。不清的話，焦點移走再回來、提示被別的關掉（互斥、onHide）之後字一變，又會跳出來（2026-12-28 第三輪審查 3）
   */
  private _pressedWithFocus = false;
  /**
   * 上一次失焦時，焦點叫出的提示是不是開著（或排著要開）。切到別的視窗再切回來、焦點被瀏覽器還回來時照這個：
   * 切走前看得到才再出現；按下收起、Esc 關掉、被互斥或 onHide 關掉、用滑鼠點的，切回來都不出現（2026-12-28 第二輪審查 N3、第三輪審查 2）
   */
  private _shownWhenLeft = false;
  /** appTooltipExclusive 打開時，在 document 聽焦點移到別處；關掉時移除 */
  private _focusAwayListener: ((e: FocusEvent) => void) | null = null;

  constructor() {
    this.destroyRef.onDestroy(() => this._hide());
  }

  /**
   * host 的事件自己掛、掛在 Angular 的 zone 外，不用 @HostListener。
   * @HostListener 每次觸發都把 host 到根的 view 標成要重算並跑一次變更偵測，連字是空的（沒有提示）也一樣；
   * app-button、app-menu-item 一律掛著這個 directive，沒設停用原因的按鈕滑過也會多跑。
   * 這裡先在 zone 外看「有沒有事要做」（每種事件各自的條件，見下面的 needed），沒事就結束，有事才回到 zone 處理
   */
  ngOnInit(): void {
    const host = this.el.nativeElement as HTMLElement;
    // needed：在 zone 外先問「這次有沒有事要做」，沒事就不回到 zone（不跑整頁變更偵測）
    // 回傳拿掉監聽的函式；元件銷毀時一律拿掉（滑過的監聽換元素時也拿掉）
    const listen = <E extends Event>(type: string, handler: (e: E) => void, needed: () => boolean, target: HTMLElement = host, capture = false): (() => void) => {
      const wrapped = (e: Event) => {
        if (!needed()) return;
        this.zone.run(() => handler(e as E));
      };
      target.addEventListener(type, wrapped, capture);
      return () => target.removeEventListener(type, wrapped, capture);
    };
    const offs: Array<() => void> = [];
    this.destroyRef.onDestroy(() => {
      offs.forEach((off) => off());
      this._unbindHover?.();
    });
    // 開著或排著要開：滑出、失焦、按鍵才有事做
    const active = () => this._portalRef !== null || this._showTimeoutId !== null;
    // 滑進、拿到焦點：有字，而且（只在截斷時顯示的）真的被截斷，才會排顯示。截斷在 zone 外量：
    // 下拉的選項、選取框一律掛著有字的提示，沒被切掉的滑進滑出也回到 zone 的話，每一下都跑整頁變更偵測（2026-12-23 第一輪審查 H）
    const wouldShow = () => active() || (!!this.text && (!this.appTooltipOnlyWhenTruncated || this._isTruncated()));
    // 聽哪一種焦點事件：預設只看 host 本身（focus、blur 不冒泡）；appTooltipFocusWithin 改聽會冒泡的 focusin、focusout
    const within = (this._within = this.appTooltipFocusWithin);
    const focusType = within ? 'focusin' : 'focus';
    const blurType = within ? 'focusout' : 'blur';
    // 焦點在 host 裡面移動（例：裡面兩顆按鈕之間）：前一個的 focusout 不算離開，後一個的 focusin 也不算新拿到焦點（焦點怎麼來的照第一次記的）。
    // relatedTarget：focusout 是要拿到焦點的元素，focusin 是剛失去焦點的元素；兩種都在 host 裡面＝在裡面移動。只有 focusWithin 會收到裡面的事件
    const movedWithin = (e: Event): boolean => {
      const other = (e as FocusEvent).relatedTarget;
      return within && other instanceof Node && host.contains(other);
    };
    this.zone.runOutsideAngular(() => {
      // 焦點怎麼來的、失焦清掉「焦點讓它出現」：每次都做，不看有沒有字（不回到 zone，不跑變更偵測）。掛在下面那組之前，onFocus 讀得到這次的值
      const focusIn = (e: Event) => {
        if (movedWithin(e)) return;
        // 從別的視窗回來、焦點被還回來：不是使用者移過來的，照切走前的狀態（切走前看得到才再出現）
        this._focusFromKeyboard = returningFromAnotherWindow() ? this._shownWhenLeft : lastInputModality() === 'keyboard';
      };
      const focusOut = (e: Event) => {
        if (movedWithin(e)) return;
        // 掛在關提示的 blur 監聽之前：這裡看到的是失焦前的樣子
        this._shownWhenLeft = this._focusActive && active();
        this._focusActive = false;
        this._pressedWithFocus = false;
      };
      host.addEventListener(focusType, focusIn);
      host.addEventListener(blurType, focusOut);
      this.destroyRef.onDestroy(() => {
        host.removeEventListener(focusType, focusIn);
        host.removeEventListener(blurType, focusOut);
      });
      this._bindHover = (target) => {
        this._unbindHover?.();
        const hoverOffs = [
          listen('mouseenter', () => this.onShow(), wouldShow, target),
          listen('mouseleave', () => this._onMouseLeave(), active, target),
        ];
        this._unbindHover = () => hoverOffs.forEach((off) => off());
      };
      this._bindHover(this.appTooltipHoverTarget ?? host);
      offs.push(
        // keyboard 觸發而焦點不是用鍵盤移來的（滑鼠點了按鈕）：onFocus 什麼都不做，不回到 zone（2026-12-28 審查 nit）
        listen(focusType, (e) => { if (!movedWithin(e)) this.onFocus(); }, () => (this.appTooltipFocusTrigger !== 'keyboard' || this._focusFromKeyboard) && wouldShow()),
        listen(blurType, (e) => { if (!movedWithin(e)) this._onBlur(); }, active),
        listen<PointerEvent>('pointerup', (e) => this.onPointerUp(e), () => this.appTooltipShowOnTap && !!this.text),
        listen<KeyboardEvent>('keydown', (e) => this._onKeydown(e), () => !!this.appTooltipEscapeStops && this._portalRef !== null),
        // 捕獲階段：比按鈕自己的點擊處理早。真的瀏覽器裡按鈕處理完（例：換成「已複製」）Angular 馬上更新畫面，
        // 冒泡到 host 才收起的話，換好的字跟著被收掉，之後字不再變就不會再出現（2026-12-28 第二輪審查 N2，三瀏覽器實測）
        listen('click', () => this._onPress(), () => this.appTooltipHideOnPress && this._focusActive && active(), host, true),
      );
    });
  }

  /**
   * 打開中換字（例：列印鈕按下去後換成「產生 PDF 中…」）：畫面上的 tooltip 跟著換；換成空字串就關掉。
   * 沒開著、字從空的變成有字：開了 appTooltipShowWhenTextAppears 才看滑鼠、焦點在不在 host 上（見那個輸入）。
   * 第一次給值不算（畫面剛畫出來，游標剛好在上面不跳）
   */
  ngOnChanges(changes: SimpleChanges): void {
    const hover = changes['appTooltipHoverTarget'];
    if (hover && !hover.firstChange && this._bindHover) {
      const target = this.appTooltipHoverTarget ?? (this.el.nativeElement as HTMLElement);
      this.zone.runOutsideAngular(() => this._bindHover!(target));
      // 滑過顯示中（不是焦點讓它出現）、滑鼠又不在新的元素上：舊元素的滑出已經收不到，先關掉
      if ((this._portalRef || this._showTimeoutId !== null) && !this._focusActive && !target.matches(':hover')) this._hide();
    }
    if (!changes['text']) return;
    if (!this._portalRef) {
      // 排著要開時字變成空的：取消，焦點的監聽一起收
      if (!this.text && this._showTimeoutId !== null) this._hide();
      // 按下收起之後焦點還在、字變了：照拿到焦點顯示新的字（appTooltipHideOnPress 的例外）
      if (this.text && this._pressedWithFocus && this._hasFocus()) {
        this.onFocus();
        return;
      }
      if (this.text && !changes['text'].firstChange && this.appTooltipShowWhenTextAppears) this._showIfAlreadyThere();
      return;
    }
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
    if (!this.appTooltipOnlyWhenTruncated || this.appTooltipIsTruncated) return;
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

  onShow(): void {
    this._scheduleShow();
  }

  onFocus(): void {
    if (this.appTooltipFocusTrigger === 'keyboard' && !this._focusFromKeyboard) return;
    this._focusActive = true;
    this._scheduleShow();
  }

  /**
   * 字剛出現時，滑鼠或焦點已經在 host 上：排一次顯示。
   * - 焦點在 host 上，而且當初拿到焦點時符合 appTooltipFocusTrigger：照拿到焦點，滑鼠移開不關、失焦才關
   * - 不然看滑鼠：最後的指標是滑鼠（含觸控板）而且停在 host 上，照滑過，滑鼠移開就關。
   *   手指、觸控筆點過之後的 :hover 不算（黏在最後點的地方），不自動顯示，再點一下才顯示
   */
  private _showIfAlreadyThere(): void {
    const host = this.el.nativeElement as HTMLElement;
    if (this._hasFocus() && (this.appTooltipFocusTrigger === 'any' || this._focusFromKeyboard)) {
      this.onFocus();
      return;
    }
    if (lastPointerType() === 'mouse' && (this.appTooltipHoverTarget ?? host).matches(':hover')) this._scheduleShow();
  }

  /**
   * 觸控點一下（appTooltipShowOnTap）：不等 300ms，立刻顯示，4 秒後或點到別的地方就關。
   * 再點一次同一個 host 重新計時。用 pointerup 不用 click：停用的按鈕會把 click 攔下來。
   * 觸控筆（Apple Pencil）跟手指一樣算點一下
   */
  onPointerUp(event: PointerEvent): void {
    if (!this.appTooltipShowOnTap || (event.pointerType !== 'touch' && event.pointerType !== 'pen') || !this.text) return;
    if (this.appTooltipOnlyWhenTruncated && !this._isTruncated()) return;
    if (this._showTimeoutId !== null) {
      clearTimeout(this._showTimeoutId);
      this._showTimeoutId = null;
    }
    this._openPortal();
    if (!this._portalRef) return;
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

  /** 關掉提示框（也取消排著的顯示） */
  onHide(): void {
    this._hide();
  }

  /** 滑鼠移開：焦點還在 host 上（而且是焦點讓它出現的條件成立）就留著，等失焦才關 */
  private _onMouseLeave(): void {
    if (this._focusActive && this._hasFocus()) return;
    this._hide();
  }

  /**
   * 失焦就關。觸控點一下打開的例外：Safari 用手指點按鈕不給焦點，反而把原本的焦點清回 body，
   * 按鈕原本有焦點時會在點下去的同時失焦，原因一閃就不見。這時改由「點別的地方」或 4 秒後關；
   * 改用鍵盤（Tab）移走的照常關
   */
  private _onBlur(): void {
    if (this._tapOutsideListener && lastInputModality() !== 'keyboard') return;
    this._hide();
  }

  /**
   * appTooltipEscapeStops：看得到時按 Esc 只關提示框，這次按鍵不往外傳。
   * 建立了但看不到（捲出畫面被定位服務藏起來、觸控裝置的樣式藏起來）不攔：使用者不知道有提示框，Esc 是要給外層的（2026-12-23）
   */
  private _onKeydown(event: KeyboardEvent): void {
    if (!this.appTooltipEscapeStops || event.key !== 'Escape' || !this.isShown) return;
    // 'focus'：滑過出現的不攔，Esc 照常傳給外層（定位服務在 document 上關提示）
    if (this.appTooltipEscapeStops === 'focus' && !this._focusActive) return;
    event.stopPropagation();
    this._pressedWithFocus = false;
    // 關掉的是焦點叫出的提示：之後滑過再出現的，滑鼠移開要照常收（2026-12-28 審查 nit）
    this._focusActive = false;
    this._hide();
  }

  /**
   * appTooltipHideOnPress：按下 host 時收起因為焦點出現的提示（也取消排著的顯示）。
   * 焦點不再算數，要離開再回來才會再因焦點出現。滑過出現的不會進來：監聽的 needed 只在 _focusActive 時才回到這裡
   */
  private _onPress(): void {
    this._focusActive = false;
    this._pressedWithFocus = true;
    this._hide();
  }

  /** 焦點在不在 host 上：appTooltipFocusWithin 時 host 裡面的元素有焦點也算 */
  private _hasFocus(): boolean {
    const host = this.el.nativeElement as HTMLElement;
    const active = document.activeElement;
    return active === host || (this._within && active instanceof Node && host.contains(active));
  }

  private _isTruncated(): boolean {
    if (this.appTooltipIsTruncated) return this.appTooltipIsTruncated();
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
    // 排著要開的這 300ms 內焦點移到別處（滑到選項上、馬上按方向鍵移走）：取消，不然移走之後原因才跳出來
    if (this.appTooltipExclusive) this._listenFocusAway();
  }

  /** appTooltipExclusive：焦點移到 host 以外的元素就關（也取消排著的顯示）。已經在聽就不再加 */
  private _listenFocusAway(): void {
    if (this._focusAwayListener) return;
    const host = this.el.nativeElement as HTMLElement;
    this._focusAwayListener = (e: FocusEvent) => {
      if (e.target instanceof Node && host.contains(e.target)) return;
      // 還沒打開、只是排著：只有用鍵盤移走才取消。程式移焦點（打開選單時放到第一項、送出後移到別處）時滑鼠還停著，照常顯示
      if (!this._portalRef && lastInputModality() !== 'keyboard') return;
      this.zone.run(() => this._hide());
    };
    this.zone.runOutsideAngular(() => document.addEventListener('focusin', this._focusAwayListener!, true));
  }

  private _unlistenFocusAway(): void {
    if (!this._focusAwayListener) return;
    document.removeEventListener('focusin', this._focusAwayListener, true);
    this._focusAwayListener = null;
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
    // 開了點一下顯示：不管是滑過、鍵盤還是點一下打開的，觸控裝置上都看得到
    // （iPad 接鍵盤、觸控板也算觸控裝置，不加這個標記會被藏起來）
    this._portalRef.setInput('showOnTouch', this.appTooltipShowOnTap);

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
      fallbackPlacements: this.appTooltipFallbackPlacements ?? undefined,
    });

    if (this.appTooltipExclusive) {
      if (openExclusive && openExclusive !== this) openExclusive._hide();
      openExclusive = this;
      this._listenFocusAway();
    }
  }

  private _hide(): void {
    if (this._showTimeoutId !== null) {
      clearTimeout(this._showTimeoutId);
      this._showTimeoutId = null;
    }
    this._clearTap();
    // 只是排著、還沒開：沒有 onClose 會來，焦點的監聽在這裡收
    if (!this._portalRef) this._unlistenFocusAway();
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
    if (openExclusive === this) openExclusive = null;
    this._unlistenFocusAway();
    if (!this._portalRef) return;
    const portalEl = this._portalRef.location.nativeElement as HTMLElement;
    this.appRef.detachView(this._portalRef.hostView);
    this._portalRef.destroy();
    // 自己掛到 body 上的，自己拿掉。使用端開了 Angular 動畫時，上面 detachView、destroy 從畫面拿掉元素的動作排到這一輪畫面更新結束才做；
    // 焦點若在更新之後才移走（對話框畫好後把焦點放進去），就排到下一輪，之後沒操作就一直留著、蓋在對話框上（2026-12-28 平台實測）。
    // 動畫引擎輪到它時發現已經不在畫面上，就不再動它
    portalEl.remove();
    this._portalRef = null;
    this._overlayRef = null;
  }

  private _syncDirection(placement: Placement): void {
    if (!this._portalRef) return;
    this._portalRef.setInput('direction', placement as TooltipPortalDirection);
    this._portalRef.changeDetectorRef.detectChanges();
  }
}
