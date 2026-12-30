import { Component, ElementRef, Input, NgZone, Output, EventEmitter, forwardRef, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NG_VALUE_ACCESSOR, ControlValueAccessor } from '@angular/forms';
import { IconComponent } from '../icon/icon.component';
import { swallowRepeatsUntilKeyup } from '../../services/key-repeat';

export type RadioChipSize = 'm' | 's' | 'xs';

@Component({
  selector: 'app-radio-chip',
  standalone: true,
  imports: [CommonModule, IconComponent],
  providers: [{
    provide: NG_VALUE_ACCESSOR,
    useExisting: forwardRef(() => RadioChipComponent),
    multi: true,
  }],
  templateUrl: './radio-chip.component.html',
  styleUrls: ['./radio-chip.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RadioChipComponent implements ControlValueAccessor {
  /** 顯示文字 */
  @Input() text = '';
  /** 尺寸：m / s（預設）/ xs */
  @Input() size: RadioChipSize = 's';
  /** 是否顯示左側 Radio 圓圈圖示 */
  @Input() showRadio = true;
  /** 選中後是否顯示右側取消（×）按鈕 */
  @Input() showCancel = false;

  /** 點擊取消按鈕時觸發（父層可清空整個篩選群組） */
  @Output() cancelClick = new EventEmitter<void>();

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly zone = inject(NgZone);

  /* ── CVA 狀態 ── */
  selected   = false;
  isDisabled = false;

  private onChange  = (_: boolean) => {};
  private onTouched = () => {};

  writeValue(val: boolean): void       { this.selected   = !!val; }
  registerOnChange(fn: any): void      { this.onChange   = fn; }
  registerOnTouched(fn: any): void     { this.onTouched  = fn; }
  setDisabledState(d: boolean): void   { this.isDisabled = d; }

  select(): void {
    if (this.isDisabled || this.selected) return;
    this.selected = true;
    this.onChange(true);
    this.onTouched();
  }

  onCancel(e: MouseEvent): void {
    e.stopPropagation();
    if (this.isDisabled) return;
    // 取消鈕會消失。焦點在它上面時（鍵盤、報讀軟體），先把焦點交給標籤本身，不然會掉到頁面最外層；
    // 按住 Enter 的連發會落在標籤上、又選回來，放開前都吃掉。
    // 不看 detail：Chrome 和新版 Safari 的報讀軟體送的 click，detail 跟滑鼠一樣是 1
    if (e.currentTarget === document.activeElement) {
      this.el.nativeElement.querySelector<HTMLElement>('.chip')?.focus();
      this.zone.runOutsideAngular(() => swallowRepeatsUntilKeyup('Enter'));
    }
    this.selected = false;
    this.onChange(false);
    this.onTouched();
    this.cancelClick.emit();
  }

  /** 取消鈕的報讀名稱：帶上文字，同一組有好幾個時才分得出是哪一個 */
  get cancelLabel(): string {
    return `取消選取 ${this.text}`.trim();
  }

  get radioIcon(): string {
    return this.selected ? 'Round-Circle-Selected' : 'Round-Circle';
  }

  get hostClasses(): Record<string, boolean> {
    return {
      [`chip--${this.size}`]:  true,
      'chip--selected':        this.selected,
      'chip--disabled':        this.isDisabled,
    };
  }
}
