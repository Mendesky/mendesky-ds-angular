import {
  Component,
  ElementRef,
  EventEmitter,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  Output,
  Renderer2,
  SimpleChanges,
  inject,
  signal,
 ChangeDetectionStrategy, } from '@angular/core';
import { A11yModule } from '@angular/cdk/a11y';
import { CommonModule } from '@angular/common';
import { ButtonComponent } from '../button/button.component';
import { IconComponent } from '../icon/icon.component';
import { ModalStackService } from '../../../core/services/modal-stack.service';

/** 畫面顯示用的輸入值（見 `DialogComponent.shown`） */
interface DialogView {
  header: string;
  content: string;
  propClass: 'Warning' | 'Normal';
  confirmText: string;
  confirmIcon: string;
  showCancel: boolean;
  cancelText: string;
  loading: boolean;
  loadingLabel: string;
}

@Component({
  selector: 'app-dialog',
  standalone: true,
  imports: [CommonModule, ButtonComponent, IconComponent, A11yModule],
  templateUrl: './dialog.component.html',
  styleUrls: ['./dialog.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DialogComponent implements OnChanges, OnDestroy {
  @Input() isOpen = false;
  @Input() header = 'Header';
  @Input() content = 'Content';
  /** Warning：紅色確認鈕、標題圖示是圓圈驚嘆號；Normal：藍色確認鈕、標題圖示是圓圈 i。 */
  @Input() propClass: 'Warning' | 'Normal' = 'Warning';
  @Input() confirmText = '確認封存';
  /**
   * Warning confirm 按鈕的 leftIcon。預設 'Trash-Del' 保留刪除類 dialog 既有外觀；
   * 非刪除/告知型 dialog 傳 '' 即可移除圖示（紅色仍保留作為警示）。
   * 註：Warning 代表「紅色嚴重度」，不等於「刪除動作」，故圖示與 propClass 解耦。
   */
  @Input() confirmIcon = 'Trash-Del';
  @Input() showCancel = true;
  /** 取消（次要）按鈕文字。預設「取消並關閉」維持既有 dialog 外觀；可依情境覆寫（如 wizard 放棄確認用「繼續新建」）。 */
  @Input() cancelText = '取消並關閉';
  @Input() loading = false;
  /**
   * 讀取中念給報讀軟體聽的話（例：「處理中」），原樣傳給確認鈕（app-button 的 loadingLabel）。
   * 設了就在確認鈕旁放一個一直存在、看不見的 role="status"，讀取中填字、結束清空；在卡片裡面，aria-modal 打開時報讀軟體也念得到。
   * 沒設就不放，讀取中不會主動念任何話。一開始就設好，不要跟著 loading 一起切換（第一次常常不會念）。
   */
  @Input() loadingLabel = '';

  /** 讀取中取消鈕停用的原因：滑過、鍵盤移到時顯示，報讀軟體從 aria-describedby 念出 */
  protected readonly cancelLockedReason = '處理中，完成後才能關閉';

  @Output() cancel = new EventEmitter<void>();
  @Output() confirm = new EventEmitter<void>();

  visible = signal(false);
  isClosing = signal(false);
  private closeTimer?: ReturnType<typeof setTimeout>;

  /**
   * 畫面實際顯示的值。打開中跟著輸入走；isOpen 變 false 的那一刻固定住，淡出結束前都用這份，
   * 重新打開（含淡出中重開）才再跟著輸入。
   * 使用端常在關閉的同一刻把綁進來的字清掉或換掉（訊息設回 null、模式切回預設），
   * 畫面若直接讀輸入，0.25 秒的淡出期間標題、內文、按鈕就先變空或換成另一段。
   */
  protected readonly shown = signal<DialogView>(this.readInputs());

  private readInputs(): DialogView {
    return {
      header: this.header,
      content: this.content,
      propClass: this.propClass,
      confirmText: this.confirmText,
      confirmIcon: this.confirmIcon,
      showCancel: this.showCancel,
      cancelText: this.cancelText,
      loading: this.loading,
      loadingLabel: this.loadingLabel,
    };
  }

  private static counter = 0;
  private readonly dialogId = `dialog-${++DialogComponent.counter}`;
  private modalStack = inject(ModalStackService);
  private elRef = inject(ElementRef);
  private renderer = inject(Renderer2);
  private zone = inject(NgZone);

  /**
   * Esc 監聽：只在打開時掛在 document 上，而且掛在 Angular 的 zone 外。
   * 不用 @HostListener('document:keydown')：那樣關著也一直掛著、又在 zone 裡，
   * 頁面上每個對話框都讓每一次按鍵多跑一次整個 app 的變更檢查。只有打開中、最上層的對話框收到 Esc 才回到 zone；
   * 疊在下面的對話框在 zone 外判斷完就結束，不多跑一次變更檢查。
   * 關閉（isOpen 變 false）當下就拿掉，退場動畫期間按 Esc 不會再送出 cancel。
   */
  private readonly onDocumentKeydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return;
    // 輸入法選字中（注音、拼音）按 Esc 是取消選字，不是關閉。Safari 選字中的 keyCode 是 229、isComposing 不一定是 true
    if (event.isComposing || event.keyCode === 229) return;
    if (!this.isOpen) return;
    if (!this.modalStack.isTopmost(this.dialogId)) return;
    // 讀取中全部鎖住（UX-23，modal.dismissal 的 savingLocked）：請求已經送出，關掉也擋不住它。
    // 吞掉這次 Esc、不送出 cancel；沒有狀態要變，不回到 zone
    if (this.loading) {
      this.escHeldSinceLocked = true;
      event.preventDefault();
      return;
    }
    // 鎖住期間按下、解鎖時還按著的 Esc：連發不送出 cancel（跟 X、取消鈕的 Enter、空白一樣）。放開再按一次才算
    if (event.repeat && this.escHeldSinceLocked) {
      event.preventDefault();
      return;
    }
    this.escHeldSinceLocked = false;
    this.zone.run(() => {
      event.preventDefault();
      this.onCancel();
    });
  };
  /** 鎖住期間按過 Esc、之後還沒有新的一次按下（不是連發）；用來擋解鎖時還按著的連發 */
  private escHeldSinceLocked = false;
  private listening = false;

  private listenKeydown(): void {
    if (this.listening) return;
    this.listening = true;
    this.zone.runOutsideAngular(() => document.addEventListener('keydown', this.onDocumentKeydown));
  }

  private unlistenKeydown(): void {
    if (!this.listening) return;
    this.listening = false;
    document.removeEventListener('keydown', this.onDocumentKeydown);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['isOpen']) this.applyOpenChange();
    // 放在開關處理之後：同一次變更裡關閉並換字時，isClosing 已是 true，畫面停在換字前
    if (!this.isClosing()) this.shown.set(this.readInputs());
  }

  private applyOpenChange(): void {
    if (this.isOpen) {
      if (this.closeTimer) clearTimeout(this.closeTimer);
      this.visible.set(true);
      this.isClosing.set(false);
      // 搬到 document.body 根層，脫離父 modal-shell card 的 transform stacking context，
      // 確保 dialog（含 wizard 放棄編輯的二次確認）永遠浮在最上層，不被父 modal 蓋住
      this.renderer.appendChild(document.body, this.elRef.nativeElement);
      this.modalStack.register(this.dialogId);
      this.listenKeydown();
    } else if (this.visible()) {
      this.unlistenKeydown();
      this.modalStack.unregister(this.dialogId);
      this.isClosing.set(true);
      this.closeTimer = setTimeout(() => {
        this.visible.set(false);
        this.isClosing.set(false);
      }, 250);
    }
  }

  ngOnDestroy(): void {
    if (this.closeTimer) clearTimeout(this.closeTimer);
    this.unlistenKeydown();
    this.modalStack.unregister(this.dialogId);
    const host = this.elRef.nativeElement as HTMLElement;
    if (host.parentNode === document.body) {
      document.body.removeChild(host);
    }
  }

  /** 淡出中（isClosing）不送出：畫面停在關閉當下，按鈕看起來還能按，但這時按下去的動作已經不屬於這次開窗 */
  onCancel(): void {
    if (this.isClosing()) return;
    this.cancel.emit();
  }

  onConfirm(): void {
    if (this.isClosing()) return;
    this.confirm.emit();
  }
}
