import { Component, Input, Output, EventEmitter, OnChanges, SimpleChanges, signal, ChangeDetectionStrategy, AfterViewInit, ElementRef, ViewChild, isDevMode } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IconComponent } from '../icon/icon.component';
import { LabelComponent, LabelColor, LabelSize } from '../label/label.component';
import { ErrorTooltipDirective } from '../../directives/error-tooltip.directive';
import { SpinnerComponent, SpinnerSize } from '../spinner/spinner.component';
import { TooltipDirective } from '../../directives/tooltip/tooltip.directive';
// 拆鍵放在另一個檔：src/index.ts 對這個檔是 export *，放這裡會變成對外 API
import { splitShortcut } from './button-shortcut';

export type ButtonVariant = 'filled' | 'tonal' | 'outlined' | 'ghost' | 'elevated';
export type ButtonColor = 'primary' | 'success' | 'danger' | 'neutral';
export type ButtonSize = 'XXS' | 'XS' | 'S' | 'M' | 'L';
/** aria-current 的值：'true' 用在清單裡的目前項目，其餘依 WAI-ARIA 定義 */
export type ButtonAriaCurrent = 'page' | 'step' | 'location' | 'date' | 'time' | 'true' | 'false';
/** aria-haspopup 的值：這顆按鈕會打開哪一種浮層。目前只開放 'menu'（打開放了 app-menu-item 的 app-action-menu） */
export type ButtonAriaHaspopup = 'menu';

let nextReasonId = 0;

/** Button 內嵌 label 的設定 */
export interface BtnLabelConfig {
  text: string;
  color: LabelColor;
  size?: LabelSize;
}

@Component({
  selector: 'app-button',
  standalone: true,
  imports: [CommonModule, IconComponent, LabelComponent, ErrorTooltipDirective, SpinnerComponent, TooltipDirective],
  templateUrl: './button.component.html',
  styleUrls: ['./button.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ButtonComponent implements OnChanges, AfterViewInit {
  @Input() variant: ButtonVariant = 'filled';
  @Input() color: ButtonColor = 'primary';
  @Input() size: ButtonSize = 'M';
  @Input() text = '';
  @Input() leftIcon = '';
  @Input() rightIcon = '';
  /** leftIcon 之後、文字之前的 app-label（null = 隱藏） */
  @Input() leftLabel: BtnLabelConfig | null = null;
  /** leftLabel 之後、文字之前的第二個 app-label */
  @Input() centerLabel: BtnLabelConfig | null = null;
  /** 文字之後、rightIcon 之前的 app-label */
  @Input() rightLabel: BtnLabelConfig | null = null;
  @Input() disabled = false;
  @Input() fullWidth = false;
  @Input() loading = false;
  @Input() loadingText = '';
  /**
   * 處理中念給報讀軟體聽的話（例：「送出中」）。設了就在按鈕外面放一個一直存在、看不見的 role="status"，
   * 處理中填字、結束清空。沒設就不放，報讀軟體只從按鈕的 aria-busy、aria-disabled 知道暫時不能按。
   */
  @Input() loadingLabel = '';
  /** 雙行模式：名稱下方的說明文字（選填）。有值時按鈕變 auto height、文字靠左 */
  @Input() description = '';

  /**
   * 鍵盤快速鍵提示文字（e.g. "⌘K"、"Ctrl+Shift+P"），顯示在按鈕右側，每個鍵一個框（拆法見 splitShortcut）。
   * 框只給眼睛看；報讀軟體念的是原字串。XXS 放不下框，直接顯示原字串。
   * 只顯示提示，不負責綁定快速鍵行為。不傳或傳空字串就不顯示。
   */
  @Input() shortcut = '';

  /** true 時用 aria-disabled 取代原生 disabled，讓 click 事件仍可穿透。處理中（loading）時例外：還是原生停用，disabledClick 不觸發。同時設了 disabledReason 時以 disabledReason 為準。*/
  @Input() clickableWhenDisabled = false;
  /** disabled 狀態點擊時顯示在按鈕正上方的 tooltip。單條傳 string，多條傳 string[]。*/
  @Input() disabledMessage: string | string[] = [];

  /**
   * 停用的原因（選填）。disabled 為 true 而且這裡有字時：按鈕改用 aria-disabled（Tab 停得到），
   * 滑過、用鍵盤移到時在上方顯示提示框，觸控裝置點一下顯示；報讀軟體從 aria-describedby 念出原因。
   * 點擊、Enter、Space 都沒反應，Enter、Space 按下（keydown）不往外傳，放開（keyup）照常往外傳。外觀跟原生停用一樣。
   * 處理中（loading）時照處理中（aria-busy、念 loadingLabel），不顯示原因；處理結束時滑鼠停在按鈕上、或用鍵盤移到的焦點還在，就接著顯示；用手指或觸控筆點過的不會自己跳出來，再點一下才顯示。
   * 同時設了 clickableWhenDisabled 時以這裡為準（點了不跳紅色提示）
   */
  @Input() disabledReason = '';

  /** 報讀軟體念的名稱，落在內層 button 的 aria-label。只有圖示、沒有文字時必填 */
  @Input() ariaLabel = '';
  /** 按下／未按下狀態（aria-pressed）；null＝不是切換鈕，不輸出 */
  @Input() ariaPressed: boolean | null = null;
  /** 清單或導覽中的「目前這一項」（aria-current）；null＝不輸出 */
  @Input() ariaCurrent: ButtonAriaCurrent | null = null;
  /** 這顆按鈕會打開選單（aria-haspopup）；null＝不輸出。Safari 關閉選單後要同時有它和 ariaExpanded 才認得出觸發鈕 */
  @Input() ariaHaspopup: ButtonAriaHaspopup | null = null;
  /** 選單現在開著沒（aria-expanded）；null＝不輸出，true／false 照實輸出 */
  @Input() ariaExpanded: boolean | null = null;

  @Output() btnClick = new EventEmitter<void>();
  /** clickableWhenDisabled=true 且 disabled=true 時，點擊觸發。處理中（loading）時不觸發：那時按鈕是原生停用。*/
  @Output() disabledClick = new EventEmitter<void>();

  @ViewChild('btn', { static: true }) private btnRef!: ElementRef<HTMLButtonElement>;

  /** 停用原因的 id，給內層按鈕的 aria-describedby 用 */
  readonly reasonId = `app-button-reason-${++nextReasonId}`;
  private _warnedReasonWithClickable = false;

  private _disabledClickedOnce = signal(false);

  get iconSize(): number {
    const map: Record<ButtonSize, number> = {
      XXS: 12, XS: 12, S: 14, M: 16, L: 24,
    };
    return map[this.size];
  }

  /** 載入轉圈的大小：跟按鈕內建圖示一樣（XXS、XS、S 12；M 16；L 24） */
  get spinnerSize(): SpinnerSize {
    const size = this.iconSizeStr;
    return size === '12' || size === '16' || size === '24' ? size : '24';
  }

  get iconSizeStr(): '12' | '16' | '24' | '32' | '36' | '48' {
    const px = this.iconSize;
    if (px <= 14) return '12';
    if (px <= 20) return '16';
    if (px <= 28) return '24';
    if (px <= 34) return '32';
    if (px <= 42) return '36';
    return '48';
  }

  get labelSize(): LabelSize {
    const map: Record<ButtonSize, LabelSize> = {
      XXS: 'S', XS: 'S', S: 'S', M: 'M', L: 'M',
    };
    return map[this.size];
  }

  get sizeClass(): string {
    const map: Record<ButtonSize, string> = {
      XXS: 'btn--xxs', XS: 'btn--xs', S: 'btn--s', M: 'btn--m', L: 'btn--l',
    };
    return map[this.size];
  }

  /** 快速鍵提示拆成的每個鍵；空陣列＝不顯示提示 */
  get shortcutKeys(): string[] {
    return splitShortcut(this.shortcut);
  }

  get variantClass(): string {
    if (this.variant === 'elevated') return 'btn--elevated';
    return `btn--${this.variant}-${this.color}`;
  }

  ngOnChanges(changes: SimpleChanges): void {
    const d = changes['disabled'];
    if (d && d.previousValue === true && d.currentValue === false) {
      this._disabledClickedOnce.set(false);
    }
    if (isDevMode() && !this._warnedReasonWithClickable && this.disabledReason && this.clickableWhenDisabled) {
      this._warnedReasonWithClickable = true;
      console.warn('[app-button] disabledReason 與 clickableWhenDisabled 同時設定：以 disabledReason 為準，點了不會跳出 disabledMessage。二選一即可。');
    }
  }

  /** 停用而且有原因：用 aria-disabled，滑過、鍵盤移到時顯示原因 */
  get reasonActive(): boolean {
    return this.disabled && !!this.disabledReason;
  }

  /** 要顯示的原因：處理中不顯示（轉圈已經在說「在處理」） */
  get shownReason(): string {
    return this.reasonActive && !this.loading ? this.disabledReason : '';
  }

  /** 原生 disabled：停用、沒給原因，而且不是「停用但可點」（處理中的「停用但可點」照舊原生停用） */
  get nativeDisabled(): boolean {
    return this.disabled && !this.reasonActive && (!this.clickableWhenDisabled || this.loading);
  }

  get ariaDisabled(): boolean {
    return this.reasonActive || (this.clickableWhenDisabled && this.disabled) || this.busy;
  }

  ngAfterViewInit(): void {
    // 只看第一次渲染：內層 button 沒有任何文字（只有圖示）又沒給 ariaLabel，報讀軟體念不出名稱
    if (!isDevMode() || this.ariaLabel || this.loading) return;
    if (this.btnRef.nativeElement.textContent?.trim()) return;
    console.warn('[app-button] 按鈕沒有文字也沒有 ariaLabel，報讀軟體念不出名稱。只有圖示時改用 app-icon-btn，或設定 ariaLabel。');
  }

  /**
   * 處理中、而且不是原生停用。處理中不設原生 disabled（焦點在按鈕上時瀏覽器會把焦點丟到 body），
   * 改用 aria-disabled＋aria-busy；同時設了 disabled（沒有原因）時以 disabled 為準（原生停用）。跟 app-icon-btn 一樣。
   * 停用而且有原因（disabledReason）時焦點本來就留著，處理中照處理中：念 loadingLabel、aria-busy，不顯示原因（2026-12-16）
   */
  get busy(): boolean {
    return this.loading && (!this.disabled || this.reasonActive);
  }

  /** 處理中而且沒設 loadingText：按鈕裡的字留著但看不見，名稱跟處理前一樣 */
  get keepName(): boolean {
    return this.loading && !this.loadingText;
  }

  get disabledTooltipInput(): string | string[] {
    if (!this.clickableWhenDisabled || !this.disabled || this.reasonActive) return '';
    if (!this._disabledClickedOnce()) return '';
    return this.disabledMessage;
  }

  /** 處理中按下的 Enter 或 Space（還沒放開）。按住跨過處理結束時，放開或連發不能再送一次 */
  private readonly _keysHeldSinceBusy = new Set<string>();

  /**
   * 處理中焦點留在按鈕上，Enter、Space 會打在按鈕上（原生停用時焦點已經掉走，打不到）：
   * - 處理中：不讓按鍵觸發點擊，也不往外層傳（外層寫了「按 Enter 送出」的話會再送一次）。
   * - 處理中按下、處理結束時還按著：Enter 連發、Space 放開都不觸發點擊，放開後才恢復。
   * app-icon-btn 的 onKeydown／onKeyup／onBlur 是同一套做法，改一處要一起改另一處。
   */
  onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    // 停用而且有原因：焦點停得到，但 Enter、Space 跟原生停用一樣沒反應，也不往外層傳（外層寫了「按 Enter 送出」的話會被觸發）
    if (this.busy || this.reasonActive) {
      this._keysHeldSinceBusy.add(event.key);
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (event.repeat && this._keysHeldSinceBusy.has(event.key)) event.preventDefault();
  }

  /** Chrome 在 Space 按下被擋之後，放開本來就不會觸發點擊；這裡另外擋一次，給沒實測的瀏覽器 */
  onKeyup(event: KeyboardEvent): void {
    if (!this._keysHeldSinceBusy.delete(event.key)) return;
    event.preventDefault();
  }

  /**
   * 焦點離開按鈕：按著的鍵之後在別的元素上放開，這顆收不到 keyup。不清掉的話，
   * 下次回來按 Space，放開時會被當成「處理中按下的那一次」擋掉，第一次按沒反應。
   */
  onBlur(): void {
    this._keysHeldSinceBusy.clear();
  }

  onClick(event: Event): void {
    // 處理中不設原生 disabled，Enter、Space、滑鼠點都會產生 click：不送事件，也不讓它冒泡到使用端寫在 <app-button> 上的 (click)。
    // 代價：document 層的監聽（例如「點外面就關」）也收不到這次點擊
    if (this.loading) {
      event.stopPropagation();
      return;
    }
    // 停用而且有原因：沒設原生 disabled，點擊會落在按鈕上。不送事件、不冒泡（跟原生停用一樣，使用端寫在 <app-button> 上的 (click) 收不到）。
    // 代價同處理中：document 層的監聽（例如「點外面就關」）也收不到這次點擊
    if (this.reasonActive) {
      event.stopPropagation();
      return;
    }
    if (this.disabled) {
      if (this.clickableWhenDisabled) {
        this._disabledClickedOnce.set(true);
        this.disabledClick.emit();
      }
      return;
    }
    this.btnClick.emit();
  }
}
