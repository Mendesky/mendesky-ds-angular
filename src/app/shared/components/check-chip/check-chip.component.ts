import { Component, Input, forwardRef, ChangeDetectionStrategy, ChangeDetectorRef, ElementRef, InjectionToken, ViewChild, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NG_VALUE_ACCESSOR, ControlValueAccessor } from '@angular/forms';
import { IconComponent } from '../icon/icon.component';

export type CheckChipSize  = 'm' | 's' | 'xs';
export type CheckChipTheme = 'default' | 'transparent' | 'transparent-grey';

/** app-check-chip-group 給標籤的介面：標籤的停用狀態變了就通知群組重排 Tab 停點 */
export interface CheckChipGroupHost {
  chipStateChanged(): void;
}

/** 標籤所在的 app-check-chip-group；放在群組外時注入不到 */
export const CHECK_CHIP_GROUP = new InjectionToken<CheckChipGroupHost>('CHECK_CHIP_GROUP');

@Component({
  selector: 'app-check-chip',
  standalone: true,
  imports: [CommonModule, IconComponent],
  providers: [{
    provide: NG_VALUE_ACCESSOR,
    useExisting: forwardRef(() => CheckChipComponent),
    multi: true,
  }],
  templateUrl: './check-chip.component.html',
  styleUrls: ['./check-chip.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CheckChipComponent implements ControlValueAccessor {
  /** 顯示文字 */
  @Input() text = '';
  /** 尺寸：m（表單大）/ s（表單小，預設）/ xs（緊湊場景） */
  @Input() size: CheckChipSize = 's';
  /**
   * 選中後的色彩主題：
   *  - green        → 綠底白字（表單多選主要用途）
   *  - grey         → 深灰底白字（較低調的多選）
   *  - ghost-green  → 透明底綠字（輕量標籤場景）
   *  - ghost-grey   → 透明底→深灰底白字（次要篩選）
   */
  @Input() theme: CheckChipTheme = 'default';
  /**
   * Template 直接 disable（權限 gating 用；CVA setDisabledState 之外的 additive 入口）。
   * 與 ngModel 一起用時 setDisabledState 不會觸發，故補此 input；預設 false、向後相容。
   */
  @Input() set disabled(d: boolean) { this.setDisabled(d); }
  get disabled(): boolean { return this.isDisabled; }
  /** 報讀軟體念的名稱，落在內層 button 的 aria-label；沒設時念 text */
  @Input() ariaLabel = '';

  /* ── CVA 狀態 ── */
  selected   = false;
  isDisabled = false;

  private readonly group = inject(CHECK_CHIP_GROUP, { optional: true });
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly cdr = inject(ChangeDetectorRef);
  @ViewChild('button', { static: true }) private button?: ElementRef<HTMLButtonElement>;

  private onChange  = (_: boolean) => {};
  private onTouched = () => {};

  writeValue(val: boolean): void        { this.selected   = !!val; }
  registerOnChange(fn: any): void       { this.onChange   = fn; }
  registerOnTouched(fn: any): void      { this.onTouched  = fn; }
  setDisabledState(d: boolean): void    { this.setDisabled(d); }

  private setDisabled(d: boolean): void {
    this.isDisabled = d;
    // OnPush：表單後來才 disable()／enable() 時不會自動重畫，要標記
    this.cdr.markForCheck();
    this.group?.chipStateChanged();
  }

  /** 給 app-check-chip-group 用：這個標籤是不是 Tab 停點（0 是，-1 不是）。不在群組裡的標籤不會被呼叫 */
  setRovingTabIndex(index: 0 | -1): void {
    this.button?.nativeElement.setAttribute('tabindex', String(index));
  }

  /**
   * 給 app-check-chip-group 用：把焦點移到這個標籤。
   * focusVisible：要不要畫焦點框。方向鍵移動時給 true：Safari 在使用者用滑鼠點過標籤後，
   * 用程式移動的焦點不畫焦點框，要明說（TypeScript 5.4 的型別還沒有這個選項）。
   */
  focus(options?: FocusOptions & { focusVisible?: boolean }): void {
    this.button?.nativeElement.focus(options);
  }

  /** 給 app-check-chip-group 用：事件來源是不是這個標籤 */
  contains(node: Node): boolean {
    return this.host.nativeElement.contains(node);
  }

  toggle(): void {
    if (this.isDisabled) return;
    this.selected = !this.selected;
    this.onChange(this.selected);
    this.onTouched();
  }

  get hostClasses(): Record<string, boolean> {
    return {
      [`chip--${this.size}`]:       true,
      [`chip--${this.theme}`]:      true,
      'chip--selected':             this.selected,
      'chip--disabled':             this.isDisabled,
    };
  }

  get iconName(): string {
    return this.selected ? 'CheckedBox' : 'CheckBox';
  }
}
