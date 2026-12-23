import { Component, EventEmitter, Input, Output, ChangeDetectionStrategy, inject } from '@angular/core';
import { IconComponent } from '../icon/icon.component';
import { ModalShellComponent } from '../modal-shell/modal-shell.component';

/**
 * 共用 Modal 關閉鈕。視覺對齊 wizard 的關閉鈕：
 * transparent 底、無邊框、4px 小圓角、grey hover、No-X-Cancel icon（16）。
 * 放進各 modal 自己的 header，關閉決策交 parent：`(closeClick)="requestClose()"`。
 */
@Component({
  selector: 'app-modal-close-btn',
  standalone: true,
  imports: [IconComponent],
  templateUrl: './modal-close-btn.component.html',
  styleUrls: ['./modal-close-btn.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModalCloseBtnComponent {
  /** 無障礙標籤；情境特定可覆寫（如「關閉費用設定」），預設「關閉」 */
  @Input() ariaLabel = '關閉';
  /** 停用（原生停用）。放在 app-modal-shell 裡、送出中要鎖的話，改設外殼的 busy，X 會自動跟著鎖；用 ng-content 或 ngTemplateOutlet 從外層轉放進來的 X 接不上，要自己擋 */
  @Input() disabled = false;
  /** 點擊關閉鈕時觸發；parent 決定 dirty 時直接關還是彈二次確認 */
  @Output() closeClick = new EventEmitter<void>();

  /** 所在的外殼；不在外殼裡時是 null */
  private readonly shell = inject(ModalShellComponent, { optional: true });

  /**
   * 外殼送出中（busy）而且使用端沒有自己設 disabled：鎖住，但不設原生停用。
   * 原生停用時焦點在 X 上的話，瀏覽器會把焦點丟到 body、掉出對話框；改用 aria-disabled，
   * 點擊、Enter、空白由這裡擋（2026-12-21，UX-23）。
   */
  get busyLocked(): boolean {
    return !this.disabled && !!this.shell?.busyLocked();
  }

  /** 鎖住時按下、還沒放開的鍵：鎖住結束時還按著的話，連發與放開都不觸發點擊 */
  private readonly keysHeldSinceLocked = new Set<string>();

  onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    if (this.busyLocked) {
      this.keysHeldSinceLocked.add(event.key);
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    if (event.repeat && this.keysHeldSinceLocked.has(event.key)) event.preventDefault();
  }

  onKeyup(event: KeyboardEvent): void {
    if (!this.keysHeldSinceLocked.delete(event.key)) return;
    event.preventDefault();
  }

  /** 焦點離開：按著的鍵之後在別處放開，這裡收不到 keyup；不清掉的話，回來第一次按空白會被擋 */
  onBlur(): void {
    this.keysHeldSinceLocked.clear();
  }

  onClick(event: Event): void {
    // 鎖住時沒設原生停用，點擊會落在按鈕上：不送事件、不冒泡（跟原生停用一樣）
    if (this.busyLocked) {
      event.stopPropagation();
      return;
    }
    this.closeClick.emit();
  }
}
