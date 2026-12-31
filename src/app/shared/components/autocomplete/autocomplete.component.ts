import {
  Component, Input, Output, EventEmitter, HostListener, ElementRef,
  ApplicationRef, EnvironmentInjector, createComponent, ComponentRef, OnDestroy,
  NgZone, inject, signal,
 ChangeDetectionStrategy, } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IconComponent } from '../icon/icon.component';
import { ErrorTooltipDirective } from '../../directives/error-tooltip.directive';
import { FieldErrorTextComponent, nextFieldErrorId } from '../../directives/field-error-text.component';
import { AutocompletePanelComponent } from './autocomplete-panel.component';
import { PortalOverlayRef, PortalPositioningService } from '../../services/portal-positioning.service';
import { injectOverlayLeave } from '../../services/overlay-leave';
import { yieldToIme } from '../../services/ime-key';
import { injectRunAfterRender } from '../../services/run-after-render';
import { swallowRepeatsUntilKeyup } from '../../services/key-repeat';

export type AutocompleteSize = 'S' | 'M' | 'L';

export interface AutocompleteOption {
  value: string;
  label: string;
}

/** 事件發生時，焦點是不是在掛這個事件的元素上 */
function hasFocus(event: Event): boolean {
  return event.currentTarget === document.activeElement;
}

@Component({
  selector: 'app-autocomplete',
  standalone: true,
  imports: [CommonModule, IconComponent, ErrorTooltipDirective, FieldErrorTextComponent],
  templateUrl: './autocomplete.component.html',
  styleUrls: ['./autocomplete.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AutocompleteComponent implements OnDestroy {
  @Input() size: AutocompleteSize = 'L';
  @Input() placeholder = 'Placeholder';
  @Input() options: AutocompleteOption[] = [];
  @Input() set value(v: AutocompleteOption[]) {
    this._selected = v ? [...v] : [];
  }
  @Input() errorMessage = '';
  @Input() errorPosition: 'top' | 'bottom' = 'bottom';
  @Input() disabled = false;
  @Input() singleSelect = false;
  /**
   * 是否允許清空已選值。預設 `true`（既有呼叫端行為不變）。
   * 設 `false` 會關掉**三條**清空路徑：清除全部 X 鈕、chip 移除鈕、輸入框為空時的 Backspace。
   * 用於「後端 endpoint 為 required 且無 clear 路由」的欄位——清空在後端無法表達，
   * UI 就不該提供，否則畫面空但後端留舊值、reopen 又跑回來。命名對齊 app-select 的同名 prop。
   */
  @Input() clearable = true;

  @Output() selectionChange = new EventEmitter<AutocompleteOption[]>();

  /** 錯誤文字的 id，給控制項的 aria-describedby 用 */
  protected readonly errorId = nextFieldErrorId();

  /** 念給報讀軟體聽的錯誤訊息；跟畫面上的錯誤提示同時出現、同時消失 */
  protected get shownError(): string {
    return this.disabled ? '' : this.errorMessage || '';
  }

  protected _selected: AutocompleteOption[] = [];
  protected inputValue = '';
  // signal（非 plain 欄位）：onBlur 的 setTimeout、selectOption（被 portal 面板的
  // optionClick.subscribe 呼叫）、PortalPositioningService 的 onClose callback 三條路徑
  // 都不是本元件 template 自己的事件來源，OnPush 元件下 plain 欄位變更不會觸發重繪。
  protected focused = signal(false);
  protected showDropdown = signal(false);
  protected activeIndex = signal(-1);

  private readonly el = inject(ElementRef<HTMLElement>);
  private readonly appRef = inject(ApplicationRef);
  private readonly envInjector = inject(EnvironmentInjector);
  private readonly positioning = inject(PortalPositioningService);

  private panelRef: ComponentRef<AutocompletePanelComponent> | null = null;
  /** 播縮回動畫；使用端沒把 REMOVE_STYLES_ON_COMPONENT_DESTROY 設成 false 時是 null，直接移除（見 services/overlay-leave.ts） */
  private readonly _playLeave = injectOverlayLeave();
  private _overlayRef: PortalOverlayRef | null = null;
  private readonly zone = inject(NgZone);
  private readonly runAfterRender = injectRunAfterRender();
  private blurTimer: ReturnType<typeof setTimeout> | undefined;

  ngOnDestroy(): void {
    clearTimeout(this.blurTimer);
    this.closePanel();
  }

  get hasSelection(): boolean {
    return this._selected.length > 0;
  }

  get filteredOptions(): AutocompleteOption[] {
    const q = this.inputValue.trim().toLowerCase();
    return this.options.filter(o => {
      const notSelected = !this._selected.find(s => s.value === o.value);
      const matched = !q || o.label.toLowerCase().includes(q);
      return notSelected && matched;
    });
  }

  get wrapClasses(): Record<string, boolean> {
    return {
      [`autocomplete-wrap--${this.size.toLowerCase()}`]: true,
      'autocomplete-wrap--disabled': this.disabled,
      'autocomplete-wrap--error':    !this.disabled && !!this.errorMessage,
      'autocomplete-wrap--focus':    !this.disabled && !this.errorMessage && this.focused(),
      'autocomplete-wrap--actived':  !this.disabled && !this.errorMessage && !this.focused() && this.hasSelection,
    };
  }

  onFocus(): void {
    if (this.disabled) return;
    this.focused.set(true);
    if (!this.panelRef) {
      this.showDropdown.set(true);
      this.openPanel();
    }
  }

  /** 焦點真的回到輸入框：上一次失焦的計時不算數，不然剛打開的下拉會被它關掉 */
  onInputFocus(): void {
    clearTimeout(this.blurTimer);
    this.onFocus();
  }

  onBlur(): void {
    clearTimeout(this.blurTimer);
    this.blurTimer = setTimeout(() => {
      // 用 Tab 移到「清除全部」時它要留著，不然還沒按就消失；下拉照常收起
      const clearBtn = this.el.nativeElement.querySelector('.autocomplete-clear');
      this.focused.set(!!clearBtn && clearBtn === document.activeElement);
      if (this.showDropdown()) {
        this.showDropdown.set(false);
        this.closePanel();
        this.activeIndex.set(-1);
      }
    }, 150);
  }

  onInput(event: Event): void {
    this.inputValue = (event.target as HTMLInputElement).value;
    this.activeIndex.set(-1);
    if (!this.panelRef) {
      this.showDropdown.set(true);
      this.openPanel();
    } else {
      this.syncPanel();
    }
  }

  onKeydown(event: KeyboardEvent): void {
    if (this.disabled || yieldToIme(event)) return;
    const opts = this.filteredOptions;

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (!this.showDropdown()) {
          this.showDropdown.set(true);
          this.openPanel();
          this.activeIndex.set(0);
          this.syncPanel();
        } else {
          this.activeIndex.set(opts.length === 0 ? -1
            : Math.min(this.activeIndex() + 1, opts.length - 1));
          this.syncPanel();
        }
        break;

      case 'ArrowUp':
        event.preventDefault();
        if (this.showDropdown() && opts.length > 0) {
          this.activeIndex.set(Math.max(this.activeIndex() - 1, 0));
          this.syncPanel();
        }
        break;

      case 'Enter': {
        if (this.showDropdown() && this.activeIndex() >= 0 && this.activeIndex() < opts.length) {
          event.preventDefault();
          event.stopPropagation();
          this.selectOption(opts[this.activeIndex()]);
        }
        break;
      }

      case 'Tab':
        if (this.showDropdown() && this.activeIndex() >= 0 && this.activeIndex() < opts.length) {
          this.selectOption(opts[this.activeIndex()]);
        }
        break;

      case 'Escape':
        if (this.showDropdown()) {
          event.stopPropagation();
          this.showDropdown.set(false);
          this.closePanel();
          this.activeIndex.set(-1);
        }
        break;

      case 'Backspace':
        // clearable=false → Backspace 不得成為第三條清空路徑
        if (this.clearable && this.inputValue === '' && this._selected.length > 0) {
          this._selected = this._selected.slice(0, -1);
          this.selectionChange.emit(this._selected);
          this.syncPanel();
        }
        break;
    }
  }

  selectOption(option: AutocompleteOption): void {
    this._selected = this.singleSelect ? [option] : [...this._selected, option];
    this.inputValue = '';
    this.activeIndex.set(-1);
    this.selectionChange.emit(this._selected);

    if (this.singleSelect) {
      this.showDropdown.set(false);
      this.focused.set(false);
      this.closePanel();
    } else {
      this.syncPanel();
    }
  }

  removeItem(item: AutocompleteOption, event: MouseEvent): void {
    event.stopPropagation();
    if (!this.clearable || this.disabled) return;
    this._selected = this._selected.filter(s => s.value !== item.value);
    this.selectionChange.emit(this._selected);
    this.syncPanel();
  }

  clearAll(event: MouseEvent): void {
    event.preventDefault();
    if (!this.clearable || this.disabled) return;
    this._selected = [];
    this.inputValue = '';
    this.activeIndex.set(-1);
    this.selectionChange.emit([]);
    this.syncPanel();
  }

  /** 移除鈕、清除全部的 mousedown 已經處理過的那顆按鈕；同一個工作裡接著來的 click 不再處理一次 */
  private pressHandledOn: EventTarget | null = null;

  /** 滑鼠、觸控在 mousedown 就移除（等到 click 輸入框已經失焦）。報讀軟體也可能走這裡，見 markPressHandled */
  onRemovePress(item: AutocompleteOption, event: MouseEvent): void {
    this.markPressHandled(event);
    this.removeAndMoveFocus(item, event, hasFocus(event));
  }

  /** 鍵盤按「移除」只有 click、沒有 mousedown */
  onRemoveClick(item: AutocompleteOption, event: MouseEvent): void {
    if (this.isUnhandledKeyPress(event)) this.removeAndMoveFocus(item, event, true);
  }

  onClearPress(event: MouseEvent): void {
    this.markPressHandled(event);
    this.clearAndMoveFocus(event, hasFocus(event));
  }

  onClearClick(event: MouseEvent): void {
    if (this.isUnhandledKeyPress(event)) this.clearAndMoveFocus(event, true);
  }

  /**
   * 報讀軟體按按鈕時，瀏覽器在同一個工作裡連續送出 mousedown、mouseup、click。click 的 detail 在舊版 Safari 是 0
   * （跟鍵盤一樣）、在 Chrome 和新版 Safari 是 1（跟滑鼠一樣），所以不能只看 detail，要記住 mousedown 處理過了。
   * 真的滑鼠放開是之後的工作，那時記號已經清掉，click 的 detail 不是 0，也不會再處理。
   */
  private markPressHandled(event: MouseEvent): void {
    this.pressHandledOn = event.currentTarget;
    this.zone.runOutsideAngular(() => setTimeout(() => (this.pressHandledOn = null)));
  }

  private isUnhandledKeyPress(event: MouseEvent): boolean {
    if (this.pressHandledOn === event.currentTarget) {
      // 傳到輸入框外框會打開下拉，但焦點不在輸入框
      event.stopPropagation();
      return false;
    }
    return event.detail === 0;
  }

  /** 按下的鈕會消失。焦點原本在它上面時，移到同一個位置的下一個移除鈕，沒有就前一個，都沒有就回輸入框 */
  private removeAndMoveFocus(item: AutocompleteOption, event: MouseEvent, moveFocus: boolean): void {
    const index = this._selected.findIndex(s => s.value === item.value);
    this.removeItem(item, event);
    if (!moveFocus) return;
    this.focusAfterClear(() => {
      const buttons = this.el.nativeElement.querySelectorAll('.autocomplete-chip__remove') as NodeListOf<HTMLElement>;
      return buttons[Math.min(index, buttons.length - 1)];
    });
  }

  private clearAndMoveFocus(event: MouseEvent, moveFocus: boolean): void {
    if (moveFocus) event.stopPropagation();
    this.clearAll(event);
    if (moveFocus) this.focusAfterClear(() => undefined);
  }

  private focusAfterClear(target: () => HTMLElement | undefined): void {
    // 按住 Enter 的連發會按到接手焦點的下一顆，一路刪光
    this.zone.runOutsideAngular(() => swallowRepeatsUntilKeyup('Enter'));
    this.runAfterRender(() => {
      const host = this.el.nativeElement as HTMLElement;
      const active = document.activeElement;
      // 使用端在 selectionChange 裡把焦點移到別處時，不搶回來
      if (active && active !== document.body && !host.contains(active)) return;
      (target() ?? host.querySelector<HTMLElement>('.autocomplete-input'))?.focus();
    });
  }

  /** 使用端每次給新物件時不重建按鈕，按鈕上的焦點才留得住 */
  protected trackByValue(_: number, item: AutocompleteOption): string {
    return item.value;
  }

  private openPanel(): void {
    if (this.panelRef || this.disabled) return;
    const boxEl = this.el.nativeElement.querySelector('.autocomplete-box') as HTMLElement | null;
    if (!boxEl) return;
    const rect = boxEl.getBoundingClientRect();

    this.panelRef = createComponent(AutocompletePanelComponent, {
      environmentInjector: this.envInjector,
    });
    this.panelRef.setInput('options',     this.filteredOptions);
    this.panelRef.setInput('activeIndex', this.activeIndex());
    this.panelRef.setInput('width',       rect.width);

    this.panelRef.instance.optionClick.subscribe((opt: AutocompleteOption) => {
      this.selectOption(opt);
    });

    this.appRef.attachView(this.panelRef.hostView);
    document.body.appendChild(this.panelRef.location.nativeElement);

    this._overlayRef = this.positioning.attach(
      new ElementRef(boxEl),
      new ElementRef(this.panelRef.location.nativeElement as HTMLElement),
      {
        placement: 'bottom-start',
        gap: 4,
        // 手機（≤767px，打字時鍵盤在下方）：強制向下開、不翻轉（disableFlip）——向下開時面板頂端
        // 固定貼齊輸入框下緣，結果筆數變動只往下長、近輸入框那側不位移（可選得到）。
        // 桌機維持會翻轉（stableFlipHeight 讓翻轉決策穩定）。boundMaxHeight 動態限高不蓋滿鍵盤縮小的視窗。
        disableFlip: window.matchMedia('(max-width: 767px)').matches,
        stableFlipHeight: 240,
        boundMaxHeight: 240,
        trackScroll: true,
        scrollContainerStrategy: 'document',
        closeOnClickOutside: true,
        closeOnEscape: false,
        onClose: (reason) => {
          if (reason === 'manual') return;
          this.showDropdown.set(false);
          this.closePanel();
          this.activeIndex.set(-1);
          this.focused.set(false);
        },
        originAtAnchor: true,
      },
    );
    // 服務下一幀才定位；先把面板內容畫出來、同步算一次，進場動畫第一幀就在對的位置、
    // 原點就在觸發點那一側（面板高度要先有，往上翻的判斷才對）
    this.panelRef!.changeDetectorRef.detectChanges();
    this._overlayRef.reposition();
  }

  private closePanel(): void {
    const ref = this._overlayRef;
    this._overlayRef = null;
    ref?.detach();
    if (!this.panelRef) return;
    const panelEl = this.panelRef.location.nativeElement as HTMLElement;
    this.appRef.detachView(this.panelRef.hostView);
    this.panelRef.destroy();
    this.panelRef = null;
    this._playLeave?.(panelEl);
  }

  private syncPanel(): void {
    if (!this.panelRef) return;
    this.panelRef.setInput('options',     this.filteredOptions);
    this.panelRef.setInput('activeIndex', this.activeIndex());
  }
}
