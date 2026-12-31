import { ChangeDetectionStrategy, Component, HostBinding, Input } from '@angular/core';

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
 * - 它是 aria-live 區域：錯誤出現或換字時會念，不用重新移到欄位。所以要一直留在畫面上，沒有錯誤時是空的；
 *   跟內容一起出現的區域，報讀軟體常常不念。
 *
 * 不寫 role="status"：每個欄位都多一個 status，使用端用 role 找狀態文字時會找到好幾個。
 * 外層要有 position: relative，不然放在可捲動的區塊裡會把外層的捲動範圍撐高。
 */
@Component({
  selector: 'app-field-error-text',
  standalone: true,
  template: `{{ text }}`,
  host: { 'aria-live': 'polite', 'aria-atomic': 'true' },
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
    }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FieldErrorTextComponent {
  @Input({ required: true }) @HostBinding('id') errorId = '';
  @Input() text = '';
}
