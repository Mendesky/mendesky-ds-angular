import {
  Component, Input, Output, EventEmitter, ChangeDetectionStrategy, booleanAttribute,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ButtonComponent } from '../button/button.component';
import { IconComponent } from '../icon/icon.component';

/** empty：讀到了但沒有資料（預設）；error：內容讀取失敗 */
export type EmptyStateVariant = 'empty' | 'error';

@Component({
  selector: 'app-empty-state',
  standalone: true,
  imports: [CommonModule, ButtonComponent, IconComponent],
  templateUrl: './empty-state.component.html',
  styleUrls: ['./empty-state.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.es-host--error]': "variant === 'error'",
    '[class.es-host--text]': "variant !== 'error' && !illustration",
    // title 是元件屬性；寫成靜態屬性 title="…" 時 Angular 也會把它留在 host 上，
    // 滑過整塊會跳出瀏覽器原生提示。這裡把 host 的 title 屬性拿掉。
    '[attr.title]': 'null',
  },
})
export class EmptyStateComponent {
  /** empty（預設）顯示插圖與 message；error 改顯示紅色圖示、標題、說明與重試鈕 */
  @Input() variant: EmptyStateVariant = 'empty';
  /** 插圖下方的說明文字；空字串時不顯示。只有 empty 版本顯示 */
  @Input() message = '目前無資料';
  /** empty 版本是否顯示插圖。放不下插圖的小區塊（選單、彈窗裡的清單）設 false，只留一行 message。error 版本不受影響。
   *  靜態寫 illustration="false" 也會當成 false（booleanAttribute） */
  @Input({ transform: booleanAttribute }) illustration = true;
  /** true 時放大鏡停在當下的位置，改回 false 從那裡接著擺（animation-play-state，不拿掉動畫）。
   *  給使用端在需要畫面靜止時用，例如使用者正在旁邊的輸入框打字。系統要求減少動態時一律不擺，跟這個值無關。
   *  錯誤版本與 illustration=false 沒有放大鏡，這個值沒有作用。靜態寫 paused 也算 true（booleanAttribute） */
  @Input({ transform: booleanAttribute }) paused = false;
  /** error 版本的標題：寫哪一塊沒載入 */
  @Input() title = '載入失敗';
  /** error 版本的說明：寫下一步；空字串時不顯示 */
  @Input() description = '';
  /** error 版本重試鈕的文字 */
  @Input() retryText = '重試';
  /** error 版本：true 時重試鈕顯示載入圈與「重試中」，再按不會送出 retry */
  @Input() retrying = false;
  /** error 版本按下重試鈕。只有使用端接了這個事件，重試鈕才會出現 */
  @Output() retry = new EventEmitter<void>();

  get isError(): boolean {
    return this.variant === 'error';
  }

  /** 使用端有接 (retry) 才顯示重試鈕：不能重試的地方不出現按了沒用的按鈕 */
  get showRetry(): boolean {
    return this.isError && this.retry.observed;
  }

  onRetryClick(): void {
    // 按鈕處理中時自己就不送 btnClick；這裡再擋一次，避免任何路徑在重試中重送
    if (this.retrying) return;
    this.retry.emit();
  }
}
