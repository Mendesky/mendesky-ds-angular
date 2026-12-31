import {
  Component, Input, OnDestroy, ElementRef, ApplicationRef, NgZone,
  EnvironmentInjector, ComponentRef, forwardRef, signal, createComponent, inject,
 ChangeDetectionStrategy, untracked, } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NG_VALUE_ACCESSOR, ControlValueAccessor } from '@angular/forms';
import { IconComponent } from '../icon/icon.component';
import { DatePanelComponent } from './date-panel.component';
import { ErrorTooltipDirective } from '../../directives/error-tooltip.directive';
import { FieldErrorTextComponent, nextFieldErrorId } from '../../directives/field-error-text.component';
import { FieldComponent } from '../field/field.component';
import { PortalOverlayRef, PortalPositioningService } from '../../services/portal-positioning.service';
import { injectOverlayLeave } from '../../services/overlay-leave';

@Component({
  selector: 'app-date-picker',
  standalone: true,
  imports: [CommonModule, IconComponent, ErrorTooltipDirective, FieldErrorTextComponent],
  templateUrl: './date-picker.component.html',
  styleUrls: ['./date-picker.component.scss'],
  providers: [{
    provide: NG_VALUE_ACCESSOR,
    useExisting: forwardRef(() => DatePickerComponent),
    multi: true,
  }],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DatePickerComponent implements ControlValueAccessor, OnDestroy {
  private static counter = 0;

  /** 按鈕文字的 id；放在有標題的 app-field 裡時，報讀名稱＝欄位標題＋這段文字 */
  readonly textId = `app-date-picker-text-${++DatePickerComponent.counter}`;

  @Input() size: 'S' | 'M' | 'L' = 'M';
  @Input() errorMessage = '';
  @Input() errorPosition: 'top' | 'bottom' = 'bottom';
  @Input() placeholder = '';
  /** 空值時顯示的「實心」語意文字（深色，非灰色 placeholder）。用於空值本身有明確業務語意的情境
   *  （如 startDate 空＝「審核通過後開始」）；點擊仍可開面板選日期。空字串時退回一般 placeholder 行為。 */
  @Input() emptyLabel = '';
  @Input() minYear = 110;
  @Input() maxYear = 125;
  /** 不允許選超過此月份（需搭配 maxYear）。null 表示無限制。 */
  @Input() maxMonth: number | null = null;
  /**
   * 選取粒度：'year' 只選年、'month' 選年月（預設）、'period' 選期別（兩個月一期）、'day' 選年月日。
   * period 的值是那一期的起始月（'114-3' 代表 3~4 月）；收到雙數月（例如舊資料 '114-4'）時顯示成它所屬的那一期，值原樣保留。
   */
  @Input() mode: 'year' | 'month' | 'period' | 'day' = 'month';
  /** @deprecated 請改用 mode="year" */
  @Input() yearOnly = false;
  @Input() disabled = false;
  /** 不允許選此日期之後的日期（民國年）。null 表示無限制。 */
  @Input() maxDate: { year: number; month: number; day: number } | null = null;
  /** 顯示清除按鈕（有值且非 disabled 時）；點擊 emit ''（清空）。opt-in，預設關閉。 */
  @Input() clearable = false;
  /**
   * 報讀軟體念的名稱（欄位名稱，例如「開始日期」）。
   * 放在有標題的 app-field 裡不用設（會念欄位標題）；沒有欄位標題時才設。設了就只用它，不用欄位標題。
   */
  @Input() ariaLabel = '';

  /** 錯誤文字的 id，給控制項的 aria-describedby 用 */
  protected readonly errorId = nextFieldErrorId();

  /** 念給報讀軟體聽的錯誤訊息；跟畫面上的錯誤提示同時出現、同時消失 */
  protected get shownError(): string {
    return this.errorMessage || '';
  }

  value = signal('');
  isOpen = signal(false);

  private panelRef: ComponentRef<DatePanelComponent> | null = null;
  /** 播縮回動畫；使用端沒把 REMOVE_STYLES_ON_COMPONENT_DESTROY 設成 false 時是 null，直接移除（見 services/overlay-leave.ts） */
  private readonly _playLeave = injectOverlayLeave();
  private _overlayRef: PortalOverlayRef | null = null;
  /** 正在擋 Esc 連發時，呼叫它停止（見 swallowEscapeRepeats） */
  private stopSwallowingEscape: (() => void) | null = null;
  private onChange: (v: string) => void = () => {};
  private onTouched: () => void = () => {};

  private readonly el = inject(ElementRef<HTMLElement>);
  private readonly appRef = inject(ApplicationRef);
  private readonly zone = inject(NgZone);
  private readonly envInjector = inject(EnvironmentInjector);
  private readonly positioning = inject(PortalPositioningService);
  /** 直接包住它的 app-field（同一個模板裡）；包在別的元件裡時找不到，跟 app-input 一樣 */
  private readonly field = inject(FieldComponent, { optional: true, host: true });

  get resolvedMode(): 'year' | 'month' | 'period' | 'day' {
    return this.yearOnly ? 'year' : this.mode;
  }

  get effectivePlaceholder(): string {
    if (this.placeholder) return this.placeholder;
    const map: Record<string, string> = { year: '選擇年度', month: '選擇月份', period: '選擇期別', day: '選擇日期' };
    return map[this.resolvedMode] ?? '選擇日期';
  }

  /** 按鈕上顯示的文字：值，沒有值時是空值語意文字，再沒有就是提示文字 */
  get triggerText(): string {
    return this.displayText || this.emptyLabel || this.effectivePlaceholder;
  }

  /** ariaLabel 去掉前後空白；只有空白、或沒開嚴格檢查的 template 傳進 undefined，都當成沒設 */
  protected get labelText(): string {
    return (this.ariaLabel ?? '').trim();
  }

  /** 欄位名稱：ariaLabel 優先，其次是直接包住它的欄位標題；都沒有是空字串 */
  protected get nameText(): string {
    return this.labelText || this.field?.labelText() || '';
  }

  /** 名稱跟按鈕上的文字一樣（例如提示文字就寫欄位名稱）時只念一次，不念成「開始日期 開始日期」 */
  private sameAsTriggerText(name: string): boolean {
    return name === this.triggerText.trim();
  }

  /** 有欄位標題且沒設 ariaLabel 時，名稱指到欄位標題＋按鈕文字（同一時間只輸出一種名稱屬性） */
  protected get triggerLabelledBy(): string | null {
    const fieldLabel = this.field?.labelText();
    if (this.labelText || !fieldLabel) return null;
    return this.sameAsTriggerText(fieldLabel) ? this.field!.labelId : `${this.field!.labelId} ${this.textId}`;
  }

  /** 沒有指到欄位標題時的名稱：設了 ariaLabel 念「名稱＋按鈕文字」，否則只念按鈕文字 */
  protected get triggerLabel(): string | null {
    if (this.triggerLabelledBy) return null;
    if (!this.labelText) return this.triggerText;
    return this.sameAsTriggerText(this.labelText) ? this.labelText : `${this.labelText} ${this.triggerText}`;
  }

  /** 直接包住它的欄位必填時帶 aria-required（跟 app-input 一樣）；包在別的元件裡的不帶 */
  protected get ariaRequired(): 'true' | null {
    return this.field?.isRequired() ? 'true' : null;
  }

  /** 清除鈕的名稱：「清除＋欄位名稱」；沒有欄位名稱時念「清除日期」 */
  protected get clearLabel(): string {
    return `清除${this.nameText || '日期'}`;
  }

  get displayText(): string {
    const v = this.value();
    if (!v) return '';
    const parts = v.split('-');
    const year = parseInt(parts[0]);
    if (isNaN(year)) return '';
    if (this.resolvedMode === 'year') return `${year} 年`;
    const month = parseInt(parts[1]);
    if (isNaN(month)) return '';
    if (this.resolvedMode === 'month') return `${year} 年 ${month} 月`;
    if (this.resolvedMode === 'period') {
      const start = DatePickerComponent.periodStart(month);
      return `${year} 年 ${start}~${start + 1} 月`;
    }
    const day = parseInt(parts[2]);
    if (isNaN(day)) return '';
    return `${year} 年 ${month} 月 ${day} 日`;
  }

  get currentYear(): number {
    const v = this.value();
    if (v) {
      const y = parseInt(v.split('-')[0]);
      if (!isNaN(y)) return y;
    }
    return new Date().getFullYear() - 1911;
  }

  get currentMonth(): number | null {
    if (this.resolvedMode === 'year') return null;
    const v = this.value();
    if (!v) return null;
    const m = parseInt(v.split('-')[1]);
    if (isNaN(m)) return null;
    // 期別面板的格子是起始月，雙數月的值要對到它所屬那一期的格子才會標成選中
    return this.resolvedMode === 'period' ? DatePickerComponent.periodStart(m) : m;
  }

  /** 月份所屬那一期的起始月：2→1、4→3…12→11；單數月不變 */
  private static periodStart(month: number): number {
    return month % 2 === 0 ? month - 1 : month;
  }

  get currentDay(): number | null {
    if (this.resolvedMode !== 'day') return null;
    const v = this.value();
    if (!v) return null;
    const d = parseInt(v.split('-')[2]);
    return isNaN(d) ? null : d;
  }

  onTriggerClick(): void {
    if (this.disabled) return;
    if (this.isOpen()) {
      this.closePanel();
    } else {
      this.openPanel();
    }
    this.onTouched();
  }

  /** 是否顯示清除按鈕：opt-in clearable + 有值 + 非 disabled。 */
  get showClear(): boolean {
    return this.clearable && !this.disabled && this.value() !== '';
  }

  /** 清除已選日期（emit 空字串＝清空）。stopPropagation 避免觸發 trigger 開面板。 */
  onClear(event: Event): void {
    event.stopPropagation();
    if (this.disabled) return;
    if (this.isOpen()) this.closePanel(false);
    this.value.set('');
    this.onChange('');
    this.onTouched();
  }

  /** Enter／空白鍵開關面板；按住不放的連發不算（不然選完關面板後，連發會在按鈕上把面板再打開） */
  /** Angular 模板把 keydown.enter／keydown.space 的事件型別當成 Event，所以這裡收 Event 再轉型 */
  onTriggerKey(event: Event): void {
    event.preventDefault();
    if ((event as KeyboardEvent).repeat) return;
    this.onTriggerClick();
  }

  /** ArrowUp / ArrowDown：開啟面板，面板打開後自己把焦點移進格子 */
  onTriggerArrow(dir: 1 | -1): void {
    if (this.disabled) return;
    if (!this.isOpen()) this.openPanel();
    this.onTouched();
  }

  /** Tab / Shift+Tab：關閉面板（不 preventDefault，讓 Tab 繼續移動焦點），並 mark as touched */
  onTriggerTab(): void {
    if (this.isOpen()) this.closePanel(false);
    this.onTouched();
  }

  private openPanel(): void {
    const rect = this.el.nativeElement.getBoundingClientRect();
    const ref = createComponent(DatePanelComponent, {
      environmentInjector: this.envInjector,
    });

    ref.instance.minYear = this.minYear;
    ref.instance.maxYear = this.maxYear;
    ref.instance.maxMonth = this.maxMonth;
    ref.instance.maxDate = this.maxDate;
    ref.instance.initYear = this.currentYear;
    ref.instance.initMonth = this.currentMonth;
    ref.instance.initDay = this.currentDay;
    ref.instance.mode = this.resolvedMode;
    ref.setInput('width', rect.width);

    // 面板最後一個停點按 Tab、第一個按 Shift+Tab：關面板、焦點先回到按鈕。
    // Tab 不擋預設動作，瀏覽器接著從按鈕往下移，等於跳到按鈕的下一個元素。
    ref.instance.tabOut.subscribe(() => {
      this.closePanel(true);
      this.onTouched();
    });

    ref.instance.dateSelected.subscribe(({ year, month, day }) => {
      // Restore focus to trigger BEFORE any downstream state updates (e.g. a parent's signal chain)
      // to prevent focus from being displaced by Angular re-renders or event handlers.
      (this.el.nativeElement.querySelector('.dp-trigger') as HTMLElement | null)?.focus();

      let val: string;
      if (this.resolvedMode === 'year') val = `${year}`;
      else if (this.resolvedMode === 'month' || this.resolvedMode === 'period') val = `${year}-${month}`;
      else val = `${year}-${month}-${day}`;
      this.value.set(val);
      this.onChange(val);
      this.closePanel(false);
    });

    this.appRef.attachView(ref.hostView);
    document.body.appendChild(ref.location.nativeElement);
    this.panelRef = ref;
    this.isOpen.set(true);

    this._overlayRef = this.positioning.attach(
      this.el,
      new ElementRef(ref.location.nativeElement as HTMLElement),
      {
        placement: 'bottom-start',
        gap: 4,
        trackScroll: false,
        closeOnClickOutside: true,
        // Esc 不交給浮層服務：服務在 document 冒泡階段處理，擋不住同樣掛在 document 上的外層視窗。改由下面的 onEscape 處理。
        closeOnEscape: false,
        // 面板開著時又打開 app-dialog、app-modal-shell 這類視窗（登記在 ModalStack）：面板先關，Esc 留給那個視窗。
        // 面板的層級比視窗高，不關會浮在視窗上面。焦點照樣回到按鈕，視窗接手後關掉時才有地方還回來。
        closeOnModalOpen: true,
        onClose: (reason) => {
          if (reason === 'manual') return;
          // 點外面關掉的不捲動頁面：面板開著時頁面可能已經捲走，按鈕不在畫面上，
          // 照預設捲回按鈕的話，滑鼠放開時底下換成別的東西，這一下點擊就沒作用（跟 Action Menu 一樣）。
          // 焦點還給按鈕之後，瀏覽器照原生行為把焦點交給按下的地方（按到空白處落在 body）。
          // 包在 untracked 裡：視窗打開時，浮層服務在 ModalStackService.register 當下同步通知關閉（modal-open），
          // register 可能在 effect 或變更偵測途中被呼叫；closePanel 讀到的 signal 不該變成那段程式的依賴。
          untracked(() => this.closePanel(true, reason === 'click-outside'));
        },
        originAtAnchor: true,
      }
    );
    // Esc 監聽先掛：下面同步定位時，按鈕已經不在畫面上（尺寸 0）會當場關閉面板，關閉時才拿得掉它
    document.addEventListener('keydown', this.onEscape, true);
    // 服務下一幀才定位；先把面板內容畫出來、同步算一次，進場動畫第一幀就在對的位置、
    // 原點就在觸發點那一側（面板高度要先有，往上翻的判斷才對）
    ref.changeDetectorRef.detectChanges();
    this._overlayRef.reposition();
  }

  /**
   * 面板開著時按 Esc：關面板、焦點回按鈕，不往外傳。
   * 掛在 document 的捕獲階段，比外層視窗在 document 上的 Esc 處理（冒泡階段）先收到；
   * 焦點不在面板上（例如點了面板空白處，焦點落到 body）也接得到。面板關閉時拿掉，之後的 Esc 照常傳給外層。
   * 按住不放時，關掉面板後的連發也擋下，見 swallowEscapeRepeats。
   */
  private readonly onEscape = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || !this.isOpen()) return;
    event.stopPropagation();
    this.closePanel(true);
    this.swallowEscapeRepeats();
  };

  /**
   * 用 Esc 關掉面板後，按住不放的連發（keydown 的 repeat 為 true）也不往外傳，不然外層視窗會一直收到 Esc。
   * 放開 Esc、按了新的一下 Esc、視窗失去焦點、或元件被移除時停止。
   * 跟 Action Menu 擋連發同一個做法（services/key-repeat.ts 的 swallowRepeatsUntilKeyup）：掛在 window 的捕獲階段、跑在 NgZone 外。
   */
  private swallowEscapeRepeats(): void {
    this.stopSwallowingEscape?.();
    const stop = (): void => {
      window.removeEventListener('keydown', onKeydown, true);
      window.removeEventListener('keyup', onKeyup, true);
      window.removeEventListener('blur', stop);
      if (this.stopSwallowingEscape === stop) this.stopSwallowingEscape = null;
    };
    const onKeydown = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      if (!e.repeat) {
        stop();
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const onKeyup = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') stop();
    };
    this.zone.runOutsideAngular(() => {
      window.addEventListener('keydown', onKeydown, true);
      window.addEventListener('keyup', onKeyup, true);
      window.addEventListener('blur', stop);
    });
    this.stopSwallowingEscape = stop;
  }

  /**
   * 關閉面板。
   * returnFocus：把焦點還給按鈕。
   * preventScroll：還焦點時不捲動頁面（點外面關掉時用）；其他關法照預設捲到看得到按鈕，用鍵盤的人才看得到焦點在哪。
   */
  closePanel(returnFocus = true, preventScroll = false): void {
    if (returnFocus) {
      // Focus trigger BEFORE destroying the panel so focus never jumps to document.body
      const trigger = this.el.nativeElement.querySelector('.dp-trigger') as HTMLElement | null;
      trigger?.focus(preventScroll ? { preventScroll: true } : undefined);
    }
    document.removeEventListener('keydown', this.onEscape, true);
    const ref = this._overlayRef;
    this._overlayRef = null;
    ref?.detach();
    if (this.panelRef) {
      const panelEl = this.panelRef.location.nativeElement as HTMLElement;
      this.appRef.detachView(this.panelRef.hostView);
      this.panelRef.destroy();
      this.panelRef = null;
      this._playLeave?.(panelEl);
    }
    this.isOpen.set(false);
  }

  ngOnDestroy(): void {
    this.closePanel(false);
    this.stopSwallowingEscape?.();
  }

  writeValue(val: string): void {
    this.value.set(val ?? '');
  }

  registerOnChange(fn: (v: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled = isDisabled;
  }
}
