import {
  AfterContentInit,
  ChangeDetectionStrategy,
  Component,
  ContentChildren,
  DestroyRef,
  HostListener,
  Input,
  QueryList,
  forwardRef,
  inject,
} from '@angular/core';
import { CHECK_CHIP_GROUP, CheckChipComponent, CheckChipGroupHost } from '../check-chip/check-chip.component';
import { FieldComponent } from '../field/field.component';

/**
 * 一組可複選的 app-check-chip：整組只佔一個 Tab 停點，組內用方向鍵、Home、End 移動（roving tabindex）。
 * 只管鍵盤與名稱，勾選照舊由每個標籤自己綁值。
 *
 * 取代各頁面手寫的方向鍵處理，讓同一套鍵盤行為只維護一份。
 */
@Component({
  selector: 'app-check-chip-group',
  standalone: true,
  template: '<ng-content></ng-content>',
  styleUrls: ['./check-chip-group.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: CHECK_CHIP_GROUP, useExisting: forwardRef(() => CheckChipGroupComponent) }],
  host: {
    role: 'group',
    '[attr.aria-label]': 'ariaLabel || null',
    '[attr.aria-labelledby]': 'labelledBy',
  },
})
export class CheckChipGroupComponent implements AfterContentInit, CheckChipGroupHost {
  /** 群組名稱；不設時，放在 app-field 裡就指向欄位標題 */
  @Input() ariaLabel = '';

  /** 直接寫在群組裡的標籤（包在 @for、@if 裡也算；中間隔一層元素就不算） */
  @ContentChildren(CheckChipComponent) private chips?: QueryList<CheckChipComponent>;

  // 只認同一個範本裡包著它的欄位（跟 app-input 一樣）：放在別的元件裡、那個元件才在欄位裡時，不拿外層欄位的標題
  private readonly field = inject(FieldComponent, { optional: true, host: true });
  private readonly destroyRef = inject(DestroyRef);

  /** 目前的 Tab 停點；Tab 回到這組時停在它 */
  private active: CheckChipComponent | null = null;

  /** 欄位有標題、且沒設 ariaLabel 時，用欄位標題當名稱 */
  get labelledBy(): string | null {
    if (this.ariaLabel) return null;
    return this.field?.label ? this.field.labelId : null;
  }

  ngAfterContentInit(): void {
    this.syncTabStops();
    const sub = this.chips!.changes.subscribe(() => this.syncTabStops());
    this.destroyRef.onDestroy(() => sub.unsubscribe());
  }

  /** 標籤的停用狀態變了（[disabled] 或表單的 disable()） */
  chipStateChanged(): void {
    this.syncTabStops();
  }

  /** 用滑鼠點、或用 Tab 移進來時，那個標籤成為停點 */
  @HostListener('focusin', ['$event'])
  onFocusIn(event: FocusEvent): void {
    const chip = this.chipOf(event.target);
    if (!chip) return;
    this.active = chip;
    this.syncTabStops();
  }

  @HostListener('keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    // 按著 Alt、Ctrl、Cmd 時是瀏覽器或系統的快速鍵（例如上一頁、行首），不攔
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    // 只處理焦點在標籤上的按鍵；新增鈕、輸入框照原本的作用
    const current = this.chipOf(event.target);
    if (!current) return;
    const enabled = this.enabledChips();
    const index = enabled.indexOf(current);
    if (index === -1) return;

    let next: CheckChipComponent;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        next = enabled[(index + 1) % enabled.length];
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        next = enabled[(index - 1 + enabled.length) % enabled.length];
        break;
      case 'Home':
        next = enabled[0];
        break;
      case 'End':
        next = enabled[enabled.length - 1];
        break;
      default:
        return;
    }
    // 擋下捲動；不擋往外傳，外層的鍵盤處理照常收得到
    event.preventDefault();
    // 先把停點設到 next，不等 focusin：視窗沒焦點時 focus() 不發焦點事件（例如 CI 的瀏覽器），停點會留在原處。
    this.active = next;
    this.syncTabStops();
    // 明說要畫焦點框：Safari 在使用者用滑鼠點過標籤後，用程式移動的焦點不畫焦點框
    next.focus({ focusVisible: true });
  }

  private enabledChips(): CheckChipComponent[] {
    return (this.chips?.toArray() ?? []).filter(chip => !chip.isDisabled);
  }

  /** 事件來源屬於群組管的哪個標籤 */
  private chipOf(target: EventTarget | null): CheckChipComponent | null {
    if (!(target instanceof Node)) return null;
    return this.chips?.find(chip => chip.contains(target)) ?? null;
  }

  /**
   * 停點那個還在、而且可用就留著；不然改停第一個可用的。其餘可用的標籤設 -1。
   * 直接寫 DOM：標籤的停用狀態常在變更偵測途中改變，用綁定會觸發「檢查後又被改」的錯誤。
   */
  private syncTabStops(): void {
    const all = this.chips?.toArray() ?? [];
    const enabled = all.filter(chip => !chip.isDisabled);
    if (!this.active || !enabled.includes(this.active)) this.active = enabled[0] ?? null;
    for (const chip of all) chip.setRovingTabIndex(chip === this.active ? 0 : -1);
  }
}
