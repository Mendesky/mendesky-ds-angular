import {
  Component,
  Input,
  Output,
  EventEmitter,
  signal,
  OnChanges,
  SimpleChanges,
  ElementRef,
  OnDestroy,
  Renderer2,
  NgZone,
  inject,
  computed,
  effect,
  isDevMode,
  untracked,
  ViewChild,
  Signal,
 ChangeDetectionStrategy, } from '@angular/core';
import { A11yModule, CdkTrapFocus } from '@angular/cdk/a11y';
import { ModalStackService } from '../../../core/services/modal-stack.service';
import { PortalPositioningService } from '../../services/portal-positioning.service';
import { CommonModule } from '@angular/common';

/** appModalTitle 向外殼登記時交出的標題 */
export interface ModalTitleRef {
  readonly titleId: Signal<string>;
}

@Component({
  selector: 'app-modal-shell',
  standalone: true,
  imports: [CommonModule, A11yModule],
  templateUrl: './modal-shell.component.html',
  styleUrls: ['./modal-shell.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModalShellComponent implements OnChanges, OnDestroy {
  /** 控制顯示 / 隱藏 */
  @Input() isOpen = false;

  /** 卡片寬度（預設 580px） */
  @Input() width = '580px';

  /** 卡片最大高度（預設 88vh） */
  @Input() maxHeight = '88vh';

  /** 卡片樣式變體：default（垂直置中）| search（上方對齊 14vh）| floating-right（右下角浮層，dock 上方）*/
  @Input() variant: 'default' | 'search' | 'floating-right' = 'default';

  /**
   * 對應 aria-labelledby 的元素 ID。
   * 一般不用設：在標題加 appModalTitle 就會自動指向它。標題在外殼外面、要指多個元素時才用。
   */
  @Input() ariaLabelledBy = '';

  /**
   * 對話框的報讀名稱（aria-label）。沒有可見標題時才用，例如搜尋視窗。
   * 有設時卡片只輸出 aria-label，不輸出 aria-labelledby。
   */
  @Input() ariaLabel = '';

  /** 讓卡片 overflow: visible，用於 stepper 浮在卡片上方的 wizard 模式 */
  @Input() overflowVisible = false;

  /** 啟用卡片毛玻璃效果（預設不透明，opt-in 啟用） */
  @Input() frostedGlass = false;

  /** 加深 backdrop（用於需要高度聚焦的彈窗，如版本更新公告）；預設用標準淺色 backdrop */
  @Input() darkBackdrop = false;

  /**
   * 內容高度變化時平滑過渡 card 高度（opt-in）。用於多步驟 wizard 切步、skeleton↔內容切換等——
   * card 是 fit-content（受 max-height 限制），內容一變高度就瞬跳。啟用後以 ResizeObserver 偵測
   * card 高度變化 → WAAPI FLIP 平滑補間（DS Component tier 300ms + 進場曲線）。
   * 進場動畫（450ms）結束後才啟用（避開開場）；尊重 prefers-reduced-motion。
   * 內容超過 max-height 時 card 固定 max-height、內容變化不改 card 高度 → 不觸發（body 捲動，符合預期）。
   */
  @Input() animateContentHeight = false;

  /**
   * 點 backdrop 是否可關閉（對齊 ds-patterns modal.dismissal）。
   * parent 傳 `[canDismiss]="!isDirty()"`：dirty 時 false → backdrop 完全 inert（不 emit、不關）；
   * clean 時 true → 照常 emit backdropClick。預設 true，既有使用點不傳即維持原行為。
   * 注意：此 gate 只作用於 backdrop；ESC 不受 gate（dirty 時仍 emit escapePress，由 parent 決定直接關或彈二次確認）。
   * 送出中要連 Esc、X 一起鎖，用 busy（busy 為 true 時以 busy 為準）。
   */
  @Input() canDismiss = true;

  private readonly busyState = signal(false);
  /**
   * 送出中全部鎖住（對齊 modal.dismissal 的 savingLocked）。true 時按 Esc 不送 escapePress、
   * 點 backdrop 不送 backdropClick（不管 canDismiss）；卡片裡的 app-modal-close-btn 也跟著鎖
   * （用 ng-content 或 ngTemplateOutlet 從外層轉放進來的 X 接不上，要自己擋）。
   * 使用端放進卡片的「取消」按鈕仍要自己擋。預設 false。
   * 卡片不加 aria-busy：卡片裡的報讀區域（送出鈕的 loadingLabel）有 aria-busy 的祖先時，Firefox＋NVDA 不念。
   * 使用端要保證 busy 一定會設回 false（請求成功、失敗都要；請求可能懸著時要有逾時），否則使用者只能重新整理。
   */
  @Input() set busy(value: boolean) { this.busyState.set(!!value); }
  get busy(): boolean { return this.busyState(); }
  /** 卡片裡的元件（app-modal-close-btn）讀目前是否忙碌 */
  readonly busyLocked = this.busyState.asReadonly();

  /** 點擊 backdrop 時觸發（父層決定是否關閉） */
  @Output() backdropClick = new EventEmitter<void>();

  /** 按 Escape 鍵時觸發（父層決定是否關閉） */
  @Output() escapePress = new EventEmitter<void>();

  /** leave 動畫結束後觸發（450ms 後）；用於「確認後清 target」等需要等動畫結束的場景 */
  @Output() afterLeave = new EventEmitter<void>();

  /** 內部 render 狀態：確保 leave 動畫結束後才移除 DOM */
  protected visible = signal(false);
  protected isClosing = signal(false);

  @ViewChild(CdkTrapFocus) private trap?: CdkTrapFocus;
  /**
   * 焦點移進卡片之前在哪，關閉後還給它。
   * 不用 cdkTrapFocusAutoCapture：它拿焦點、還焦點時都不看上面有沒有別的對話視窗，
   * 會把焦點從疊在上面的 app-doc-preview 搶走，Tab 又停在被蓋住的按鈕上。
   */
  private focusBefore: HTMLElement | null = null;
  /** 進場播完時焦點在上面的對話視窗裡：等自己回到最上層，再看要不要把焦點移進來 */
  private readonly captureWhenTop = signal(false);

  private static counter = 0;
  private readonly modalId = `modal-shell-${++ModalShellComponent.counter}`;

  /**
   * appModalTitle 登記的標題。用 signal 存：標題可能在外殼檢查完之後才登記
   * （投影進來的子元件、@if），一般陣列會觸發 ExpressionChangedAfterChecked。
   */
  private readonly titles = signal<readonly ModalTitleRef[]>([]);
  /** 卡片 aria-labelledby 自動指向的標題 id；沒有標題時是空字串 */
  protected readonly labelledBy = computed(() => this.titles()[0]?.titleId() ?? '');

  /** ariaLabel 去掉前後空白；只有空白、或沒開嚴格檢查的 template 傳進 undefined，都當成沒設 */
  protected get labelText(): string {
    return (this.ariaLabel ?? '').trim();
  }

  private closeTimer: ReturnType<typeof setTimeout> | null = null;
  private trapTimer: ReturnType<typeof setTimeout> | null = null;
  // ── 內容高度過渡（animateContentHeight）──
  private resizeObs: ResizeObserver | null = null;
  private lastCardHeight: number | null = null;
  private heightAnim: Animation | null = null;
  private renderer = inject(Renderer2);
  private elRef = inject(ElementRef);
  private modalStack = inject(ModalStackService);
  private portals = inject(PortalPositioningService);
  private zone = inject(NgZone);

  constructor() {
    effect(() => {
      this.modalStack.stackSize();
      if (!this.captureWhenTop() || !this.modalStack.isTopmost(this.modalId)) return;
      if (this.trapTimer) clearTimeout(this.trapTimer);
      // 上面的視窗關閉後會把焦點還回來，最晚等它的退場播完（450ms）；沒有還到卡片裡才移進來
      this.trapTimer = setTimeout(() => {
        this.trapTimer = null;
        if (this.cardEl()?.contains(document.activeElement)) untracked(() => this.captureWhenTop.set(false));
        else this.captureFocus();
      }, 450);
    });
  }

  /** 進場播完後把焦點移進卡片。焦點已經在疊在上面的對話視窗裡就先不動 */
  private captureFocus(): void {
    const covered = !this.modalStack.isTopmost(this.modalId) && this.focusInOtherDialog();
    this.captureWhenTop.set(covered);
    if (covered) return;
    this.focusBefore = document.activeElement as HTMLElement | null;
    void this.trap?.focusTrap.focusInitialElementWhenReady();
  }

  /**
   * 退場播完後把焦點還回去。焦點還在這個外殼裡、或已經掉回 body 才還；
   * 使用者已經移到別的地方、或別的對話視窗已經接走就不搶
   */
  private restoreFocus(): void {
    const target = this.focusBefore;
    this.focusBefore = null;
    const host = this.elRef.nativeElement as HTMLElement;
    const active = document.activeElement;
    const ours = !active || active === document.body || active === document.documentElement || host.contains(active);
    // 內容自己先拿了焦點時（例如搜尋框），記到的是卡片裡的元素，卡片馬上要拿掉，還給它沒有意義
    if (target?.isConnected && ours && !host.contains(target)) target.focus();
  }

  private focusInOtherDialog(): boolean {
    const dialog = document.activeElement?.closest('[aria-modal="true"]');
    return !!dialog && dialog !== this.cardEl();
  }

  /**
   * Esc 監聽：只在打開時掛在 document 上，而且掛在 Angular 的 zone 外。
   * 不用 @HostListener('document:keydown')：那樣關著也一直掛著、又在 zone 裡，
   * 頁面上每個外殼都讓每一次按鍵多跑一次整個 app 的變更檢查。只有打開中、最上層的外殼收到 Esc 才回到 zone；
   * 疊在下面的外殼在 zone 外判斷完就結束，不多跑一次變更檢查。
   * 關閉（isOpen 變 false）當下就拿掉，退場動畫期間按 Esc 不會再送出 escapePress。
   */
  private readonly onDocumentKeydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return;
    // 輸入法選字中（注音、拼音）按 Esc 是取消選字，不是關閉。Safari 選字中的 keyCode 是 229、isComposing 不一定是 true
    if (event.isComposing || event.keyCode === 229) return;
    if (!this.isOpen) return;
    // 只有 stack 最上層的 modal 才回應 Escape
    if (!this.modalStack.isTopmost(this.modalId)) return;
    // 送出中（busy）全部鎖住：吞掉這次 Esc、不送 escapePress；沒有狀態要變，不回到 zone
    if (this.busyState()) {
      this.escHeldSinceLocked = true;
      event.preventDefault();
      return;
    }
    // 鎖住期間按下、解鎖時還按著的 Esc：連發不送 escapePress（跟 X 的 Enter、空白一樣）。放開再按一次才算
    if (event.repeat && this.escHeldSinceLocked) {
      event.preventDefault();
      return;
    }
    this.escHeldSinceLocked = false;
    this.zone.run(() => {
      event.preventDefault();
      this.escapePress.emit();
    });
  };
  /** 鎖住期間按過 Esc、之後還沒有新的一次按下（不是連發）；用來擋解鎖時還按著的連發 */
  private escHeldSinceLocked = false;
  private listening = false;

  /**
   * 淡出期間攔下卡片裡的鍵盤（2026-12-09，Mendesky/mendesky-web#434 審查）。
   * 關閉後卡片還要淡出 0.45 秒，內容停在關閉當下、焦點也還在卡片裡；退場 class 只有 pointer-events:none，
   * 擋得住滑鼠、擋不住鍵盤：按 Esc 取消後馬上按 Enter，卡片裡的 Enter 處理照樣送出，
   * 冒泡到頁面還會觸發頁面的單鍵快速鍵。
   * 做法：掛在 host 的 capture 階段（host 已搬到 body，卡片內容都在底下），所有按鍵都 stopPropagation，
   * 卡片裡的處理和頁面的快速鍵都收不到；焦點不動，不會觸發欄位的 blur。
   * - 一般按鍵（含 Enter、空白、Tab、方向鍵、字元、Esc）同時 preventDefault：不打字、不按到按鈕、焦點不在卡片裡移動。
   * - Ctrl／Cmd 組合鍵只 stopPropagation，瀏覽器自己的快速鍵（重新整理、關分頁、複製）照常；
   *   但會改動輸入框內容、或會按到按鈕的也 preventDefault：V、X、Z（含 Shift）、Y、Backspace、Delete，
   *   以及空白、Enter（Ctrl／Cmd＋空白在 Chromium、WebKit 都會按到原生按鈕）。
   * - macOS 的 Ctrl 編輯鍵（H 刪前一字、D 刪後一字、K 刪到行尾、T 對調、O 插入換行）會改輸入框內容，
   *   只在 macOS 擋；其他系統的 Ctrl＋這些鍵是瀏覽器快速鍵，照常。
   * - keyup 同樣處理：原生按鈕的空白鍵在 keyup 才觸發 click。
   * 只有焦點在卡片裡的按鍵會經過這裡；焦點已經移到頁面上時，頁面照常收到。
   */
  private static readonly COMBO_KEYS_TO_BLOCK = new Set(['v', 'x', 'z', 'y', 'backspace', 'delete', ' ', 'enter']);
  private static readonly MAC_CTRL_EDITING_KEYS = new Set(['h', 'd', 'k', 't', 'o']);
  private static isMac(): boolean {
    return typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform);
  }
  private readonly onLeavingKey = (event: KeyboardEvent): void => {
    event.stopPropagation();
    if (event.ctrlKey || event.metaKey) {
      const key = event.key.toLowerCase();
      const macCtrlEditing = event.ctrlKey && !event.metaKey
        && ModalShellComponent.MAC_CTRL_EDITING_KEYS.has(key) && ModalShellComponent.isMac();
      if (!ModalShellComponent.COMBO_KEYS_TO_BLOCK.has(key) && !macCtrlEditing) return;
    }
    event.preventDefault();
  };
  private blockingKeys = false;

  private blockKeys(): void {
    if (this.blockingKeys) return;
    this.blockingKeys = true;
    const host = this.elRef.nativeElement as HTMLElement;
    this.zone.runOutsideAngular(() => {
      host.addEventListener('keydown', this.onLeavingKey, true);
      host.addEventListener('keyup', this.onLeavingKey, true);
    });
  }

  private unblockKeys(): void {
    if (!this.blockingKeys) return;
    this.blockingKeys = false;
    const host = this.elRef.nativeElement as HTMLElement;
    host.removeEventListener('keydown', this.onLeavingKey, true);
    host.removeEventListener('keyup', this.onLeavingKey, true);
  }

  private listenKeydown(): void {
    if (this.listening) return;
    this.listening = true;
    this.zone.runOutsideAngular(() => document.addEventListener('keydown', this.onDocumentKeydown));
  }

  private unlistenKeydown(): void {
    if (!this.listening) return;
    this.listening = false;
    document.removeEventListener('keydown', this.onDocumentKeydown);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['isOpen']) return;

    const opened = changes['isOpen'].currentValue as boolean;

    if (opened) {
      // 清掉正在進行的 timer
      if (this.closeTimer) { clearTimeout(this.closeTimer); this.closeTimer = null; }
      if (this.trapTimer) { clearTimeout(this.trapTimer); this.trapTimer = null; }
      this.isClosing.set(false);
      this.unblockKeys();
      this.visible.set(true);
      // 把 host element 移到 document.body 根層，
      // 使 backdrop-filter 不受祖先 overflow:hidden 限制
      this.renderer.appendChild(document.body, this.elRef.nativeElement);
      // 註冊到 ModalStackService
      this.modalStack.register(this.modalId);
      this.listenKeydown();
      // 動畫完成（Panel tier = 450ms）後才移焦點，避免動畫進行中焦點跳動
      this.trapTimer = setTimeout(() => {
        this.trapTimer = null;
        this.captureFocus();
        // 進場動畫結束後才啟用高度過渡觀察（避開開場的 scale/opacity 動畫）
        if (this.animateContentHeight) this.enableHeightObserver();
        // 內容此時已渲染完，檢查一次報讀名稱；只在開發模式
        if (isDevMode()) this.warnIfUnnamed();
      }, 450);
    } else {
      // 立即從 stack 移除、拿掉 Esc 監聽，讓下層 modal 可以立刻接管 Escape
      this.unlistenKeydown();
      this.modalStack.unregister(this.modalId);
      if (this.trapTimer) { clearTimeout(this.trapTimer); this.trapTimer = null; }
      this.captureWhenTop.set(false);
      this.teardownHeightObserver();
      // 觸發 leave 動畫，450ms 後移除 DOM
      this.isClosing.set(true);
      // 一建立時 isOpen 的初始值 false 也會走到這裡，那時卡片沒畫出來，不用攔鍵盤、也沒有浮層要關
      if (this.visible()) {
        this.blockKeys();
        // 錨在卡片裡的下拉、選單當場關掉：卡片拿掉時投影的元件不會被銷毀，浮層會一直留在畫面上
        this.portals.closeAnchoredWithin(this.elRef.nativeElement);
      }
      this.closeTimer = setTimeout(() => {
        this.unblockKeys();
        this.visible.set(false);
        this.isClosing.set(false);
        this.closeTimer = null;
        this.restoreFocus();
        this.afterLeave.emit();
      }, 450);
    }
  }

  ngOnDestroy(): void {
    if (this.closeTimer) clearTimeout(this.closeTimer);
    if (this.trapTimer) clearTimeout(this.trapTimer);
    this.teardownHeightObserver();
    this.unlistenKeydown();
    this.unblockKeys();
    this.modalStack.unregister(this.modalId);
    this.restoreFocus();
    const host = this.elRef.nativeElement as HTMLElement;
    if (host.parentNode === document.body) {
      document.body.removeChild(host);
    }
  }

  registerTitle(title: ModalTitleRef): void {
    this.titles.update(list => [...list, title]);
  }

  unregisterTitle(title: ModalTitleRef): void {
    this.titles.update(list => list.filter(t => t !== title));
  }

  // ── 報讀名稱檢查（開發模式）──────────────────────────────────────────
  private warnIfUnnamed(): void {
    if (!this.labelText && !this.ariaLabelledBy && this.titles().length > 1) {
      console.warn('[app-modal-shell] 這個對話框同時有不只一個 appModalTitle，只會用最早建立的那一個當名稱。請只留一個，或改設 ariaLabel。');
      return;
    }
    if (this.accessibleName()) return;
    console.warn('[app-modal-shell] 這個對話框開啟 0.45 秒後還沒有報讀名稱。請在標題加上 appModalTitle；沒有標題時設定 ariaLabel。標題要等資料載入才出現的話，載入中也先顯示標題文字。');
  }

  /** 依卡片目前的 aria-label／aria-labelledby 算出報讀軟體會念的名稱 */
  private accessibleName(): string {
    if (this.labelText) return this.labelText;
    return (this.ariaLabelledBy || this.labelledBy())
      .split(/\s+/)
      .filter(Boolean)
      .map(id => document.getElementById(id)?.textContent?.trim() ?? '')
      .join(' ')
      .trim();
  }

  // ── 內容高度過渡（animateContentHeight）──────────────────────────────
  private enableHeightObserver(): void {
    if (this.prefersReducedMotion() || typeof ResizeObserver === 'undefined') return;
    const card = this.cardEl();
    if (!card) return;
    this.lastCardHeight = card.offsetHeight;
    this.resizeObs = new ResizeObserver(() => this.onCardResize(card));
    this.resizeObs.observe(card);
  }

  private onCardResize(card: HTMLElement): void {
    const next = card.offsetHeight;
    const prev = this.lastCardHeight;
    this.lastCardHeight = next;
    if (prev === null || prev === next) return;
    // WAAPI animate height 會逐幀改 layout → ResizeObserver 迴圈；動畫期間先停止觀察，結束再接回。
    this.resizeObs?.disconnect();
    this.heightAnim?.cancel();
    const anim = card.animate(
      [{ height: `${prev}px` }, { height: `${next}px` }],
      { duration: 300, easing: this.easeEnter() }, // DS Component tier
    );
    this.heightAnim = anim;
    const done = (): void => {
      this.heightAnim = null;
      // 重記當前實際高度（動畫期間內容若又變，以最終佈局為準）後恢復觀察
      this.lastCardHeight = card.offsetHeight;
      this.resizeObs?.observe(card);
    };
    anim.onfinish = done;
    anim.oncancel = () => { this.heightAnim = null; };
  }

  private teardownHeightObserver(): void {
    this.resizeObs?.disconnect();
    this.resizeObs = null;
    this.heightAnim?.cancel();
    this.heightAnim = null;
    this.lastCardHeight = null;
  }

  private cardEl(): HTMLElement | null {
    return (this.elRef.nativeElement as HTMLElement).querySelector('.modal-card');
  }

  private easeEnter(): string {
    const v = getComputedStyle(document.documentElement).getPropertyValue('--ease-enter').trim();
    return v || 'cubic-bezier(0.215, 0.61, 0.355, 1)';
  }

  private prefersReducedMotion(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  protected onBackdropClick(): void {
    // 送出中（busy）全部鎖住，不管 canDismiss
    if (this.busyState()) return;
    // dirty 時 canDismiss=false → backdrop 完全 inert，不 emit（不關閉，避免誤觸丟失輸入）
    if (this.canDismiss) this.backdropClick.emit();
  }

  isTopmost(): boolean {
    return this.modalStack.isTopmost(this.modalId);
  }
}
