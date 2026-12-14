import {
  Component, Input, Output, EventEmitter, signal, computed,
  ViewChild, ElementRef, OnDestroy, forwardRef,
  ApplicationRef, EnvironmentInjector, createComponent,
  ComponentRef, HostListener, effect,
 ChangeDetectionStrategy, } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NG_VALUE_ACCESSOR, ControlValueAccessor } from '@angular/forms';
import { IconComponent } from '../icon/icon.component';
import { SelectPanelComponent } from './select-panel.component';
import { ErrorTooltipDirective } from '../../directives/error-tooltip.directive';
import { TooltipDirective } from '../../directives/tooltip/tooltip.directive';
import type { StatusMark } from '../../types/status-mark';
import { PortalOverlayRef, PortalPositioningService } from '../../services/portal-positioning.service';
import { injectOverlayLeave } from '../../services/overlay-leave';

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

@Component({
  selector: 'app-select',
  standalone: true,
  imports: [CommonModule, IconComponent, ErrorTooltipDirective, TooltipDirective],
  providers: [{
    provide: NG_VALUE_ACCESSOR,
    useExisting: forwardRef(() => SelectComponent),
    multi: true,
  }],
  templateUrl: './select.component.html',
  styleUrls: ['./select.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SelectComponent implements ControlValueAccessor, OnDestroy {
  @ViewChild('triggerWrap')  triggerWrapRef!:  ElementRef<HTMLDivElement>;
  @ViewChild('triggerInput') triggerInputRef!: ElementRef<HTMLInputElement>;
  @ViewChild('triggerDiv')   triggerDivRef!:   ElementRef<HTMLDivElement>;

  private readonly _options = signal<SelectOption[]>([], { equal: optionsEqual });
  @Input() set options(val: SelectOption[]) { this._options.set(val ?? []); }
  @Input() placeholder = '請選擇';
  @Input() errorMessage = '';
  @Input() size: 'S' | 'M' | 'L' = 'M';
  @Input() errorPosition: 'top' | 'bottom' = 'bottom';
  @Input() searchable = false;
  @Input() clearable = false;
  @Input() set disabled(val: boolean) { this.isDisabled.set(val); }

  /* ── 內部狀態 ── */
  value       = signal<any>(null);
  isDisabled  = signal(false);
  isOpen      = signal(false);
  inputText   = signal('');
  activeIndex = signal(-1);
  isFocused   = signal(false);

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
    this.value.set(val);
    this.panelRef?.setInput('selectedValue', val);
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
        if (this.isOpen()) {
          e.preventDefault();
          e.stopPropagation();
          this.confirmActive();
        } else if (!this.isDisabled()) {
          e.preventDefault();
          e.stopPropagation();
          this.open();
          if (this.activeIndex() === -1) this.setActiveIndex(0);
        }
        break;
      case 'Tab':
        if (this.isOpen()) this.confirmActive();
        break;
      case 'Escape':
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

  ngOnDestroy(): void { this.close(); }
}
