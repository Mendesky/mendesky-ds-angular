import {
  Component, Input, Output, EventEmitter,
  HostBinding,
  OnChanges, SimpleChanges, ViewChildren, QueryList, ElementRef,
  ChangeDetectionStrategy, AfterViewInit, OnDestroy, ChangeDetectorRef, NgZone, inject,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { SelectOption } from './select.component';
import { IconComponent } from '../icon/icon.component';
import { TooltipDirective } from '../../directives/tooltip/tooltip.directive';
import { lastInputModality } from '../action-menu/menu-context';
import { OVERFLOW_EPSILON, contentWidth, fontOf, nextAvailWidth, truncateMiddle, visibleOverflow } from './truncate-middle';
import { FontLoadWatch, watchFontLoads } from './font-loads';
import { afterNextFrame } from './after-next-frame';

/**
 * 觸控裝置（沒有滑鼠可以滑過）：選項換行顯示全名，不裁中間。
 * 跟 styles/_touch.scss 同一個條件：滑過提示在這個條件下藏起來，所以看不到提示的裝置就換行（touch-hide-rules.spec.ts 對照）
 */
export const TOUCH_QUERY = '(hover: none) and (pointer: coarse)';

/** 裁好之後再量幾輪：畫面上逐字補字型時，canvas 量的可能比畫面窄（見 truncate-middle.ts） */
const GUARD_ROUNDS = 3;
/** 量可用寬度時加在面板上的 class：文字層暫時撐滿（平常依字寬縮放，放得下時量到的是字寬、不是可用寬度） */
export const PANEL_MEASURING_CLASS = 'select-panel--measuring';

@Component({
  selector: 'app-select-panel',
  standalone: true,
  imports: [CommonModule, IconComponent, TooltipDirective],
  templateUrl: './select-panel.component.html',
  styleUrls: ['./select-panel.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SelectPanelComponent implements OnChanges, AfterViewInit, OnDestroy {
  @Input() options: SelectOption[] = [];
  @Input() activeIndex = -1;
  /**
   * 選取框目前的值：面板打開時一直標成「選中」（最深藍），鍵盤移到別的選項也留著，看得出現在選的是哪個。
   * 只是外觀：選取框本身已經念得出目前的值。null／undefined 表示還沒選
   */
  @Input() selectedValue: unknown = null;
  /** 長名稱放不下時怎麼裁：end＝裁後面（CSS 刪節號）；middle＝保留開頭與結尾，中間換成「…」。觸控裝置一律換行、不裁 */
  @Input() truncate: 'end' | 'middle' = 'end';

  isSelected(option: SelectOption): boolean {
    return this.selectedValue != null && !option.disabled && option.value === this.selectedValue;
  }
  /** min-width 對齊 trigger 寬度（px）；top/left/z-index 由 PortalPositioningService 負責 */
  @Input() width = 0;

  @Output() optionSelected = new EventEmitter<any>();

  @ViewChildren('optionEl') optionEls!: QueryList<ElementRef<HTMLButtonElement>>;
  @ViewChildren('labelEl') labelEls!: QueryList<ElementRef<HTMLElement>>;
  @ViewChildren('labelEl', { read: TooltipDirective }) labelTips!: QueryList<TooltipDirective>;

  /** click-outside 偵測已移至 PortalPositioningService（closeOnClickOutside: true） */
  @HostBinding('style.position') readonly position = 'fixed';
  @HostBinding('style.min-width.px') get hostWidth() { return this.width; }
  /**
   * max-width 一併鎖在 trigger 寬度（與 app-autocomplete 面板一致）。只綁 min-width 時 host 的
   * width 仍是 auto，對 position:fixed 元素而言寬度＝shrink-to-fit＝min(max-content, 可用寬)，
   * 而 max-content 是「最長選項不換行的寬度」→ 選項一長面板就往外長、在手機上貼齊螢幕兩側，
   * 與同畫面其他下拉不一致（2026-07-25 autocomplete 實測 trigger 366 / panel 506）。
   * 取捨：select 的選項是單行，鎖寬後過長選項會截斷（刪節號畫在選項的文字層，被切掉時滑過、方向鍵移到顯示全名；
   * 觸控裝置改成換行）；autocomplete 則是可換行、不截斷。兩者都以「面板寬度＝輸入框寬度」為準。
   * width 為 0（trigger 還沒量到）時回傳 null 讓 Angular 移除該樣式，避免面板被壓成 0。
   */
  @HostBinding('style.max-width.px') get hostMaxWidth() { return this.width || null; }

  /** 裁中間裁好的字，index 對 options；null＝沒被裁（放得下、沒開裁中間、觸控裝置） */
  fitted: (string | null)[] = [];

  private readonly cdr = inject(ChangeDetectorRef);
  private readonly zone = inject(NgZone);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private _fontWatch: FontLoadWatch | null = null;
  /** 排著的重裁（下一幀或備援計時器）；null＝沒排 */
  private _cancelRefit: (() => void) | null = null;
  private _tipTimer: ReturnType<typeof setTimeout> | null = null;
  /** 每個選項「有沒有被裁」的判斷（給提示框），按 index 快取，畫面更新時不換新的函式 */
  private readonly _cutChecks = new Map<number, () => boolean>();

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['activeIndex'] && this.activeIndex >= 0) {
      setTimeout(() => {
        this.optionEls?.get(this.activeIndex)?.nativeElement
          .scrollIntoView({ block: 'nearest' });
      });
    }
    // 方向鍵移到別的選項：提示跟著換（打開時的第一個值在 ngAfterViewInit 處理）
    if (changes['activeIndex'] && !changes['activeIndex'].firstChange) this._showActiveTip();
    // 打開時換了選項（可輸入模式邊打邊篩、使用端換資料）：舊的裁字馬上作廢（index 對到的是別的選項），畫好之後重裁
    if (changes['options'] && !changes['options'].firstChange) {
      this.fitted = [];
      this._scheduleRefit();
    }
  }

  ngAfterViewInit(): void {
    if (this.truncate === 'middle') {
      // 字型載入完（量字的字型換了）重裁。清單寬度在打開時就跟選取框對齊、之後不變，不用看寬度
      this._fontWatch = watchFontLoads(() => this._scheduleRefit(), this.zone);
      this.refit();
    }
    // 用鍵盤打開（↓、Enter）：移到的那一項被切掉就顯示全名。滑鼠點開不顯示，滑過才顯示
    if (this.activeIndex >= 0 && lastInputModality() === 'keyboard') this._showActiveTip();
  }

  ngOnDestroy(): void {
    this._fontWatch?.stop();
    this._cancelRefit?.();
    if (this._tipTimer !== null) clearTimeout(this._tipTimer);
  }

  select(option: SelectOption): void {
    if (option.disabled) return;
    this.optionSelected.emit(option.value);
  }

  /** 選項 i 有沒有被裁：裁中間裁過，或字被 CSS 刪節號切掉 */
  cutCheck(i: number): () => boolean {
    let fn = this._cutChecks.get(i);
    if (!fn) {
      fn = () => {
        if (this.fitted[i] != null) return true;
        const el = this.labelEls?.get(i)?.nativeElement;
        return !!el && el.scrollWidth > el.clientWidth + 1; // +1 吸收 subpixel 誤差
      };
      this._cutChecks.set(i, fn);
    }
    return fn;
  }

  /**
   * 裁中間：量出每個選項的可用寬度（有狀態標記的少一個圖示），用 canvas 裁好放進去。
   * 量的時候文字層暫時撐滿，量到的跟現在畫的字無關，不用先放回全名（2026-12-23）；
   * 畫好後再量一次，還放不下的扣掉超出的寬度重裁，最多 GUARD_ROUNDS 輪。
   * 觸控裝置不裁：選項換行顯示全名
   */
  refit(): void {
    if (this.truncate !== 'middle' || !this.labelEls) return;
    const els = this.labelEls.toArray().map((r) => r.nativeElement);
    if (window.matchMedia(TOUCH_QUERY).matches || els.length === 0) {
      this._apply(this.options.map(() => null));
      return;
    }
    // 可用寬度：文字層平常依字寬縮放（狀態標記才能緊接在字後面），放得下時量到的是字寬。
    // 量的時候暫時撐滿，量小數寬度（clientWidth 是整數，放得下的字差不到 1px 會被當成放不下；2026-12-23 第一輪審查 A）
    const hostEl = this.host.nativeElement;
    hostEl.classList.add(PANEL_MEASURING_CLASS);
    const avail = els.map((el) => contentWidth(el));
    hostEl.classList.remove(PANEL_MEASURING_CLASS);
    const font = fontOf(els[0]);
    const labels = this.options.map((o) => o.label);
    const fit = (i: number) => {
      const s = truncateMiddle(labels[i], font, avail[i]);
      return s === labels[i] ? null : s;
    };
    let next = labels.map((_, i) => fit(i));
    this._apply(next);
    // 畫好再量：用小數量看得到的字有沒有超出文字層。超出不到 1px 時 CSS 刪節號也會再畫一個「…」、吃掉結尾
    for (let round = 0; round < GUARD_ROUNDS; round++) {
      const over = els.map((el) => visibleOverflow(el));
      if (!over.some((d) => d > OVERFLOW_EPSILON)) break;
      next = next.map((s, i) => {
        if (over[i] <= OVERFLOW_EPSILON) return s;
        avail[i] = nextAvailWidth(avail[i], s ?? labels[i], font, over[i]);
        return fit(i);
      });
      this._apply(next);
    }
    this._fontWatch?.recheck();
  }

  private _apply(next: (string | null)[]): void {
    const changed = next.length !== this.fitted.length || next.some((s, i) => s !== this.fitted[i]);
    if (!changed) return;
    this.fitted = next;
    this.cdr.detectChanges();
  }

  /** 畫面更新之後重裁（下一幀，畫面外的框靠 100ms 備援，見 after-next-frame.ts）；排著的時候再排只做一次 */
  private _scheduleRefit(): void {
    if (this.truncate !== 'middle' || this._cancelRefit) return;
    this.zone.runOutsideAngular(() => {
      this._cancelRefit = afterNextFrame(() => {
        this._cancelRefit = null;
        this.refit();
      });
    });
  }

  /**
   * 方向鍵移到的選項：焦點一直留在選取框上，選項的提示框收不到焦點，由這裡叫。
   * 先關掉其他選項的提示（含滑鼠停著的那個），再叫移到的那個；它沒被切掉就不顯示。跟滑過一樣等 300ms。
   * 等選項畫好（換了選項時 index 對到新的那一項）才叫
   */
  private _showActiveTip(): void {
    if (this._tipTimer !== null) clearTimeout(this._tipTimer);
    this._tipTimer = setTimeout(() => {
      this._tipTimer = null;
      this.labelTips?.forEach((tip, i) => { if (i !== this.activeIndex) tip.onHide(); });
      this.labelTips?.get(this.activeIndex)?.onShow();
    });
  }
}
