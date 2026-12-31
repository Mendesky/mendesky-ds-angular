import {
  Component, Input, Output, EventEmitter, signal, computed,
  ViewChild, ElementRef, OnDestroy, forwardRef,
  ApplicationRef, EnvironmentInjector, createComponent,
  ComponentRef, HostListener, effect,
  ChangeDetectionStrategy, AfterViewInit, ChangeDetectorRef, NgZone, inject, } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NG_VALUE_ACCESSOR, ControlValueAccessor } from '@angular/forms';
import { IconComponent } from '../icon/icon.component';
import { SelectPanelComponent } from './select-panel.component';
import { ErrorTooltipDirective } from '../../directives/error-tooltip.directive';
import { FieldErrorTextComponent, joinIds, nextFieldErrorId } from '../../directives/field-error-text.component';
import { TooltipDirective } from '../../directives/tooltip/tooltip.directive';
import type { StatusMark } from '../../types/status-mark';
import { PortalOverlayRef, PortalPositioningService } from '../../services/portal-positioning.service';
import { injectOverlayLeave } from '../../services/overlay-leave';
import { OVERFLOW_EPSILON, contentWidth, fontOf, nextAvailWidth, truncateMiddle, visibleOverflow } from './truncate-middle';
import { FontLoadWatch, watchFontLoads } from './font-loads';
import { afterNextFrame } from './after-next-frame';
import { yieldToIme } from '../../services/ime-key';

export interface SelectOption {
  value: any;
  label: string;
  disabled?: boolean;
  /** 名稱後面的狀態標記（選填）：選項與選中後的選取框都在文字右邊顯示紅色驚嘆號 */
  status?: StatusMark | null;
}

let nextId = 0;

function optionsEqual(a: SelectOption[], b: SelectOption[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (
      a[i].value !== b[i].value ||
      a[i].label !== b[i].label ||
      a[i].disabled !== b[i].disabled ||
      (a[i].status?.label ?? null) !== (b[i].status?.label ?? null)
    ) {
      return false;
    }
  }
  return true;
}

/** 量選取框可用寬度時加在選取框上的 class：有狀態標記時文字那一格暫時撐滿 */
const TRIGGER_MEASURING_CLASS = 'select-field--measuring';

@Component({
  selector: 'app-select',
  standalone: true,
  imports: [CommonModule, IconComponent, ErrorTooltipDirective, FieldErrorTextComponent, TooltipDirective],
  providers: [{
    provide: NG_VALUE_ACCESSOR,
    useExisting: forwardRef(() => SelectComponent),
    multi: true,
  }],
  templateUrl: './select.component.html',
  styleUrls: ['./select.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SelectComponent implements ControlValueAccessor, OnDestroy, AfterViewInit {
  @ViewChild('triggerWrap')  triggerWrapRef!:  ElementRef<HTMLDivElement>;
  @ViewChild('triggerInput') triggerInputRef!: ElementRef<HTMLInputElement>;
  @ViewChild('triggerDiv')   triggerDivRef!:   ElementRef<HTMLDivElement>;
  /** 選取框（不可輸入模式）的全名提示：第一次 Esc 要先看它開著沒有 */
  @ViewChild('triggerDiv', { read: TooltipDirective }) private _triggerTip?: TooltipDirective;

  private readonly _options = signal<SelectOption[]>([], { equal: optionsEqual });
  @Input() set options(val: SelectOption[]) {
    const before = this._fitKey();
    this._options.set(val ?? []);
    // 選中項目的名稱、或它的狀態標記有沒有（標記佔掉文字的位置）跟著換了：裁好的字作廢，畫好後重裁
    if (this._fitKey() !== before) this._invalidateFit();
  }
  @Input() placeholder = '請選擇';
  @Input() errorMessage = '';
  @Input() size: 'S' | 'M' | 'L' = 'M';
  @Input() errorPosition: 'top' | 'bottom' = 'bottom';
  @Input() searchable = false;
  @Input() clearable = false;
  @Input() set disabled(val: boolean) { this.isDisabled.set(val); }
  /**
   * 長名稱放不下時怎麼裁（選項與選取框都適用）：
   * - end（預設）：裁後面，畫「…」。
   * - middle：保留開頭與結尾，中間換成「…」。給名稱靠結尾分辨的下拉（分公司、檔名的版本與副檔名）。
   * 兩種都是被切掉時滑過、鍵盤移到顯示全名；觸控裝置的選項一律換行顯示全名。可輸入模式（searchable）的選取框不裁中間
   */
  @Input() set truncate(val: 'end' | 'middle') {
    this._truncate = val === 'middle' ? 'middle' : 'end';
    if (this._viewReady) this._syncFitWatch();
    this._invalidateFit();
  }
  get truncate(): 'end' | 'middle' { return this._truncate; }
  private _truncate: 'end' | 'middle' = 'end';

  /* ── 內部狀態 ── */
  value       = signal<any>(null);
  isDisabled  = signal(false);
  isOpen      = signal(false);
  inputText   = signal('');
  activeIndex = signal(-1);
  isFocused   = signal(false);

  /** 裁中間時選取框裡畫的字；null＝沒被裁（放得下、沒開裁中間、沒有值） */
  fittedLabel = signal<string | null>(null);

  /**
   * 選取框的全名提示文字：清單打開時不給（清單裡的選項自己有提示）、沒有值不給、可輸入模式不給。
   * 停用時不給：停用的原因由使用端包在外層的提示說明，兩個一起出現會疊在一起；
   * 跟這個提示加進來之前一樣（停用的下拉本來就沒有全名提示）。名稱裁中間時開頭與結尾都看得到，報讀軟體照樣念全名（2026-12-23 第二批審查 I）
   */
  triggerTipText = computed(() =>
    (!this.searchable && !this.isOpen() && !this.isDisabled() && this.hasValue()) ? this.displayLabel() : ''
  );


  /** 選取框的字有沒有被裁：裁中間裁過，或被 CSS 刪節號切掉（有狀態標記時量文字那一層） */
  readonly isTriggerCut = (): boolean => {
    if (this.fittedLabel() !== null) return true;
    const el = this._triggerTextEl();
    return !!el && el.scrollWidth > el.clientWidth + 1; // +1 吸收 subpixel 誤差
  };

  /** 已選項目的顯示文字 */
  displayLabel = computed(() =>
    this._options().find(o => o.value === this.value())?.label ?? ''
  );

  /** 選中項目的狀態標記；沒有就是 null */
  selectedStatus = computed<StatusMark | null>(() =>
    this._options().find(o => o.value === this.value())?.status ?? null
  );

  /**
   * 選取框要不要顯示狀態標記：選中項目有標記才顯示。可輸入模式打開時框裡是使用者打的字，不是選中項目，所以不顯示
   */
  showStatus = computed(() => !!this.selectedStatus() && !(this.searchable && this.isOpen()));

  /** 狀態文字的 id，給選取框的 aria-describedby 用 */
  readonly statusId = `app-select-status-${++nextId}`;

  /** 錯誤文字的 id，給控制項的 aria-describedby 用 */
  protected readonly errorId = nextFieldErrorId();

  /** 念給報讀軟體聽的錯誤訊息；跟畫面上的錯誤提示同時出現、同時消失 */
  protected get shownError(): string {
    return this.isDisabled() ? '' : this.errorMessage || '';
  }

  /** 選取框的補充說明：狀態標記在前，錯誤訊息在後 */
  protected get describedBy(): string | null {
    return joinIds(this.showStatus() && this.statusId, this.shownError && this.errorId);
  }

  /** 是否有選中值（用於 --actived 狀態） */
  hasValue = computed(() => this.value() !== null && this.value() !== undefined);

  /** 取得目前 trigger 元素（div 或 input，由 searchable 決定） */
  private get triggerEl(): HTMLElement | undefined {
    return this.searchable
      ? this.triggerInputRef?.nativeElement
      : this.triggerDivRef?.nativeElement;
  }

  inputDisplayValue = computed(() =>
    this.isOpen() ? this.inputText() : this.displayLabel()
  );

  inputPlaceholder = computed(() =>
    this.isOpen() ? (this.displayLabel() || this.placeholder) : this.placeholder
  );

  filteredOptions = computed(() => {
    const q = this.inputText().trim().toLowerCase();
    const opts = this._options();
    return q
      ? opts.filter(o => o.label.toLowerCase().includes(q))
      : opts;
  });

  get hasError(): boolean { return !!this.errorMessage; }

  /* ── Portal 相關 ── */
  private panelRef: ComponentRef<SelectPanelComponent> | null = null;
  private _overlayRef: PortalOverlayRef | null = null;
  /** 播縮回動畫；使用端沒把 REMOVE_STYLES_ON_COMPONENT_DESTROY 設成 false 時是 null，直接移除（見 services/overlay-leave.ts） */
  private readonly _playLeave = injectOverlayLeave();

  private readonly cdr = inject(ChangeDetectorRef);
  private readonly zone = inject(NgZone);
  private _viewReady = false;
  private _resizeObserver: ResizeObserver | null = null;
  private _fontWatch: FontLoadWatch | null = null;
  /** 排著的重裁（下一幀或備援計時器）；null＝沒排 */
  private _cancelRefit: (() => void) | null = null;

  constructor(
    private appRef:      ApplicationRef,
    private envInjector: EnvironmentInjector,
    private positioning: PortalPositioningService,
  ) {
    /* filteredOptions 變動時即時同步到 panel */
    effect(() => {
      const opts = this.filteredOptions();
      this.panelRef?.setInput('options', opts);
    });
  }

  /**
   * 改值一律走這裡，順便把目前的值同步給開著的面板（使用端在面板開著時改值）。
   * 不用 effect：effect 被弄髒時會排一個 microtask，排著的期間 NgZone 不算穩定，
   * ApplicationRef.tick 就往後延。ngModel 第一次 CD 之後才非同步 writeValue，
   * 結果掛在 appRef 上的浮層（例如表單錯誤提示）在同一拍裡畫不出來，
   * 使用端的元件測試在 detectChanges 後立刻斷言就會讀到空白（ds-angular v0.21.33）。
   */
  private _setValue(val: any): void {
    const before = this._fitKey();
    this.value.set(val);
    this.panelRef?.setInput('selectedValue', val);
    if (this._fitKey() !== before) this._invalidateFit();
  }

  /** 選取框裁中間的結果跟著什麼變：選中項目的名稱，與有沒有狀態標記（2026-12-23 第一輪審查 B：只看名稱時，標記出現後不重裁） */
  private _fitKey(): string {
    return `${this.showStatus() ? 1 : 0}\u0000${this.displayLabel()}`;
  }

  ngAfterViewInit(): void {
    this._viewReady = true;
    this._syncFitWatch();
    this._scheduleRefit();
  }

  /* ── 裁中間（選取框） ── */

  /** 選取框裡畫字的那一層：有狀態標記時是文字那一格，不然是選取框本身。可輸入模式畫的是輸入框、沒有這一層：回 null＝不裁 */
  private _triggerTextEl(): HTMLElement | null {
    const div = this.triggerDivRef?.nativeElement;
    if (!div) return null;
    return div.querySelector<HTMLElement>('.select-field__text') ?? div;
  }

  /** 裁好的字作廢（名稱換了、設定換了），畫好後重裁。不用 effect：見 _setValue 的說明 */
  private _invalidateFit(): void {
    if (this.fittedLabel() !== null) this.fittedLabel.set(null);
    this._scheduleRefit();
  }

  /** 開了裁中間才看寬度與字型：選取框寬度變了、字型載入完都重裁 */
  private _syncFitWatch(): void {
    const on = this._truncate === 'middle';
    if (on && !this._resizeObserver && this.triggerDivRef) {
      this.zone.runOutsideAngular(() => {
        this._resizeObserver = new ResizeObserver(() => this._scheduleRefit());
        this._resizeObserver.observe(this.triggerDivRef.nativeElement);
      });
      this._fontWatch = watchFontLoads(() => this._scheduleRefit(), this.zone);
    } else if (!on) {
      this._stopFitWatch();
    }
  }

  private _stopFitWatch(): void {
    this._resizeObserver?.disconnect();
    this._resizeObserver = null;
    this._fontWatch?.stop();
    this._fontWatch = null;
  }

  /**
   * 畫面更新之後重裁（下一幀；畫面外的框 WebKit 會停掉下一幀，靠 100ms 備援，見 after-next-frame.ts）。
   * 排著的時候再排只做一次。排在 zone 外：等待本身不讓整頁更新往後延
   */
  private _scheduleRefit(): void {
    if (!this._viewReady || this._cancelRefit || this._truncate !== 'middle') return;
    this.zone.runOutsideAngular(() => {
      this._cancelRefit = afterNextFrame(() => {
        this._cancelRefit = null;
        this.refitTrigger();
      });
    });
  }

  /**
   * 裁選取框裡的字：量出可用寬度，用 canvas 裁好放進去；
   * 畫好後再量一次，還放不下就扣掉超出的寬度重裁，最多 3 輪（畫面上逐字補字型時，canvas 量的可能比畫面窄）
   */
  refitTrigger(): void {
    if (!this._viewReady) return;
    const on = this._truncate === 'middle' && this.hasValue();
    const el = this._triggerTextEl();
    // 關掉裁中間、清掉值、換選項時，排重裁的當下（_invalidateFit）就清掉了裁好的字，這裡不用再清。
    // 量可用寬度時文字那一格暫時撐滿，跟現在畫的字無關，不用先放回全名（2026-12-23）
    if (!on || !el) return;
    const label = this.displayLabel();
    const font = fontOf(el);
    // 可用寬度量小數；有狀態標記時文字那一格依字寬縮放，量的時候暫時撐滿（見清單的 refit；2026-12-23 第一輪審查 A）
    const div = this.triggerDivRef.nativeElement;
    div.classList.add(TRIGGER_MEASURING_CLASS);
    let avail = contentWidth(el);
    div.classList.remove(TRIGGER_MEASURING_CLASS);
    for (let round = 0; round < 4; round++) {
      const s = truncateMiddle(label, font, avail);
      this.fittedLabel.set(s === label ? null : s);
      this.cdr.detectChanges();
      // 用小數量有沒有超出：超出不到 1px 時 CSS 刪節號也會再畫一個「…」
      const over = visibleOverflow(el);
      if (over <= OVERFLOW_EPSILON) break;
      avail = nextAvailWidth(avail, s, font, over);
    }
    this._fontWatch?.recheck();
  }

  /* ── CVA ── */
  private onChange  = (_: any) => {};
  private onTouched = () => {};

  writeValue(val: any): void        { this._setValue(val ?? null); }
  registerOnChange(fn: any): void   { this.onChange = fn; }
  registerOnTouched(fn: any): void  { this.onTouched = fn; }
  setDisabledState(d: boolean): void { this.isDisabled.set(d); }

  clearValue(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this._setValue(null);
    this.onChange(null);
    this.onTouched();
  }

  /* ── 事件處理 ── */

  /**
   * 滑鼠點擊旗標：pointerdown 時設為 true，click 結束後重置。
   * 防止 focus 事件（由滑鼠點擊觸發）與 click 事件競爭，
   * 造成 panel 開了又馬上被 close() 關掉。
   */
  private _pointerIsDown = false;
  /** iOS Safari 安全網：選取選項後補 focus 期間，暫時阻擋 onTriggerFocus 重新開啟面板 */
  private _restoring = false;

  /** 清單是用空白鍵打開的，而且那一下還沒放開（放開後第一個空白鍵不是連發，就清掉） */
  private _openedBySpace = false;

  onWrapPointerdown(e: PointerEvent): void {
    e.stopPropagation();
    this._pointerIsDown = true;
  }

  onWrapClick(): void {
    this._pointerIsDown = false;
    if (this.isDisabled()) return;
    this.isOpen() ? this.close() : this.open();
  }

  /** focus 事件（Tab 進入或滑鼠點擊）— 不自動開 panel，僅標記 isFocused */
  onTriggerFocus(): void { this.isFocused.set(true); }

  onTriggerBlur(): void { this.isFocused.set(false); }

  onInput(e: Event): void {
    const val = (e.target as HTMLInputElement).value;
    this.inputText.set(val);
    if (!this.isOpen()) this.open();
    this.setActiveIndex(-1);
  }

  onKeydown(e: KeyboardEvent): void {
    if (yieldToIme(e)) return;
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        if (!this.isOpen()) {
          this.open();
          if (this.activeIndex() === -1) this.setActiveIndex(0);
        } else {
          this.moveActive(1);
        }
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (!this.isOpen()) {
          this.open();
          if (this.activeIndex() === -1) {
            this.setActiveIndex(this.filteredOptions().length - 1);
          }
        } else {
          this.moveActive(-1);
        }
        break;
      case 'Enter':
      case ' ':
        // 可輸入模式開著時，空白鍵是打字（名稱裡有空白的選項才搜得到），交給輸入框。
        // 用空白鍵打開清單、還按著不放的連發不算打字，吃掉
        if (e.key === ' ' && this.searchable && this.isOpen()) {
          if (e.repeat && this._openedBySpace) e.preventDefault();
          else this._openedBySpace = false;
          break;
        }
        // 按住不放的連發不算再按一次：不然按住 Enter 會打開清單又馬上選到第一項
        if (e.repeat) {
          e.preventDefault();
          e.stopPropagation();
          break;
        }
        if (this.isOpen()) {
          e.preventDefault();
          e.stopPropagation();
          this.confirmActive();
        } else if (!this.isDisabled()) {
          e.preventDefault();
          e.stopPropagation();
          this.open();
          this._openedBySpace = e.key === ' ';
          if (this.activeIndex() === -1) this.setActiveIndex(0);
        }
        break;
      case 'Tab':
        if (this.isOpen()) this.confirmActive();
        break;
      case 'Escape':
        // 清單關著、選取框的全名提示開著：第一次 Esc 只關提示，焦點留著、不往外傳（外層對話框不跟著關）。
        // 選取框自己先處理 Esc，提示框的「Esc 只關提示」走不到，由這裡接手（WCAG 1.4.13；同 app-button 的停用原因）
        if (!this.isOpen() && this._triggerTip?.isShown) {
          e.stopPropagation();
          this._triggerTip.onHide();
          break;
        }
        if (this.isOpen()) {
          e.stopPropagation();
        }
        this.close();
        this.triggerEl?.blur();
        break;
    }
  }

  private setActiveIndex(idx: number): void {
    this.activeIndex.set(idx);
    this.panelRef?.setInput('activeIndex', idx);
  }

  private moveActive(dir: 1 | -1): void {
    const opts = this.filteredOptions();
    if (opts.length === 0) return;
    const current = this.activeIndex();
    let next = current === -1
      ? (dir === 1 ? 0 : opts.length - 1)
      : (current + dir + opts.length) % opts.length;
    let attempts = 0;
    while (opts[next]?.disabled && attempts < opts.length) {
      next = (next + dir + opts.length) % opts.length;
      attempts++;
    }
    this.setActiveIndex(next);
  }

  private confirmActive(): void {
    const idx  = this.activeIndex();
    const opts = this.filteredOptions();
    if (idx >= 0 && idx < opts.length && !opts[idx].disabled) {
      this._setValue(opts[idx].value);
      this.onChange(opts[idx].value);
    }
    this.close();
  }

  /* ── Panel 開關 ── */

  open(): void {
    if (this.panelRef || this.isDisabled()) return;

    const rect = this.triggerWrapRef.nativeElement.getBoundingClientRect();

    this.panelRef = createComponent(SelectPanelComponent, {
      environmentInjector: this.envInjector,
    });

    const initIdx = this.filteredOptions().findIndex(o => o.value === this.value());
    this.activeIndex.set(initIdx);

    this.panelRef.setInput('options',      this.filteredOptions());
    this.panelRef.setInput('activeIndex',  initIdx);
    this.panelRef.setInput('selectedValue', this.value());
    this.panelRef.setInput('width',        rect.width);
    this.panelRef.setInput('truncate',     this._truncate);

    this.panelRef.instance.optionSelected.subscribe((val: any) => {
      this._setValue(val);
      this.onChange(val);
      this.close();
      // iOS Safari 安全網：touchend 可能比 mousedown 更早 blur 觸發 input，
      // 此處補 focus 讓後續 focusout（使用者真正離開 section 時）能正常觸發。
      this._restoring = true;
      this.triggerEl?.focus();
      setTimeout(() => this._restoring = false);
    });

    this.appRef.attachView(this.panelRef.hostView);
    document.body.appendChild(this.panelRef.location.nativeElement);
    this.isOpen.set(true);
    this.triggerEl?.focus();

    this._overlayRef = this.positioning.attach(
      this.triggerWrapRef,
      new ElementRef(this.panelRef.location.nativeElement as HTMLElement),
      {
        placement: 'bottom-start',
        gap: 4,
        trackScroll: true,
        scrollContainerStrategy: 'document',
        closeOnClickOutside: true,
        closeOnEscape: false,
        onClose: (reason) => {
          if (reason === 'manual') return;
          this.close();
        },
        originAtAnchor: true,
      },
    );
    // 服務下一幀才定位；先把面板內容畫出來、同步算一次，進場動畫第一幀就在對的位置、
    // 原點就在觸發點那一側（面板高度要先有，往上翻的判斷才對）
    this.panelRef!.changeDetectorRef.detectChanges();
    this._overlayRef.reposition();
  }

  close(): void {
    if (!this.panelRef) return;
    const ref = this._overlayRef;
    this._overlayRef = null;
    ref?.detach();
    const panelEl = this.panelRef.location.nativeElement as HTMLElement;
    this.appRef.detachView(this.panelRef.hostView);
    this.panelRef.destroy();
    this.panelRef = null;
    this._playLeave?.(panelEl);
    this.inputText.set('');
    this.activeIndex.set(-1);
    this.isOpen.set(false);
    this.onTouched();
  }

  ngOnDestroy(): void {
    this.close();
    this._stopFitWatch();
    this._cancelRefit?.();
  }
}
