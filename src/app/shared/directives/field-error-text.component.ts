import { ChangeDetectionStrategy, Component, ElementRef, HostBinding, InjectionToken, Input, OnDestroy, OnInit, inject } from '@angular/core';

/**
 * 外層元件自己決定何時念錯誤時提供它（例如 app-inline-edit 按 Enter 被擋下才念）：
 * 裡面的欄位不主動念，aria-describedby 照舊。
 */
export const FIELD_ERROR_SILENT = new InjectionToken<boolean>('FIELD_ERROR_SILENT');

let nextId = 0;

/** 產生錯誤文字的 id，給控制項的 aria-describedby 指向 */
export function nextFieldErrorId(): string {
  return `app-field-error-${++nextId}`;
}

/** 合併 aria-describedby 的 id；都沒有時回 null（不輸出屬性） */
export function joinIds(...ids: (string | null | false | undefined)[]): string | null {
  return ids.filter(Boolean).join(' ') || null;
}

/**
 * 欄位錯誤的報讀文字，表單元件內部使用，不對外匯出。
 *
 * 畫面上的錯誤提示（appErrorTooltip）放在 body 結尾，跟欄位沒有關聯，報讀軟體停在欄位上念不到。
 * 這裡在欄位旁邊放同一句話，看不見、不佔位置：
 * - 控制項用 aria-describedby 指向它：移到欄位時念得到。
 * - 焦點在這個欄位裡時，它是 aria-live="polite" 區域：錯誤出現或換字會念，不用重新移到欄位。
 *   所以要一直留在畫面上，沒有錯誤時是空的；跟內容一起出現的區域，報讀軟體常常不念。
 * - 焦點在別的地方時是 off：訊息裡沒有欄位名稱，整張表單一起出錯時會連續念好幾句，聽不出是哪一格。
 *   移到那一格時由 aria-describedby 念。
 *
 * 不寫 role="status"：每個欄位都多一個 status，使用端用 role 找狀態文字時會找到好幾個。
 * 要直接放在包住控制項的那一層裡：用上一層元素判斷焦點在不在欄位裡。
 * 那一層或更外層要有 position: relative，不然放在可捲動的區塊裡會把外層的捲動範圍撐高。
 */
@Component({
  selector: 'app-field-error-text',
  standalone: true,
  template: `{{ text }}`,
  host: { 'aria-live': 'off', 'aria-atomic': 'true' },
  styles: [`
    :host {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: -1px;
      padding: 0;
      overflow: hidden;
      clip: rect(0 0 0 0);
      clip-path: inset(50%);
      white-space: nowrap;
      border: 0;
      user-select: none;
    }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FieldErrorTextComponent implements OnInit, OnDestroy {
  @Input({ required: true }) @HostBinding('id') errorId = '';
  @Input() text = '';

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly silent = inject(FIELD_ERROR_SILENT, { optional: true });
  private field: HTMLElement | null = null;

  // 直接改屬性，不走綁定：要在錯誤文字更新之前就生效，也不用為了焦點多跑變更檢查
  private readonly onFocusIn = (): void => this.el.setAttribute('aria-live', 'polite');
  private readonly onFocusOut = (e: FocusEvent): void => {
    if (!this.field?.contains(e.relatedTarget as Node | null)) this.el.setAttribute('aria-live', 'off');
  };

  ngOnInit(): void {
    if (this.silent) return;
    this.field = this.el.parentElement;
    this.field?.addEventListener('focusin', this.onFocusIn);
    this.field?.addEventListener('focusout', this.onFocusOut);
  }

  ngOnDestroy(): void {
    this.field?.removeEventListener('focusin', this.onFocusIn);
    this.field?.removeEventListener('focusout', this.onFocusOut);
  }
}
