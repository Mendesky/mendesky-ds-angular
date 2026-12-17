import {
  ChangeDetectionStrategy, Component, ElementRef, EventEmitter, Input, OnChanges, OnDestroy, Output, inject,
} from '@angular/core';
import { IconComponent } from '../icon/icon.component';
import { MENU_CONTEXT, MenuItemDetails, lastInputModality } from '../action-menu/menu-context';
import { TooltipDirective } from '../../directives/tooltip/tooltip.directive';
import { Placement } from '../../services/portal-positioning.service';

export type MenuItemTone = 'neutral' | 'danger';
/** 點了會在旁邊打開的面板是什麼，輸出成 aria-haspopup。目前只有 dialog：面板裡是按鈕、輸入框這類一般內容 */
export type MenuItemPanel = 'dialog';

let nextId = 0;

/**
 * 選單選項：選單裡的每一項。可以執行一個動作（selected 不設），也可以是一組單選裡的一個值（selected 設 true／false）。
 *
 * 放在 app-action-menu 裡時，會向動作選單登記，動作選單因此進入選單模式；這時外框是 role="none"，
 * 內層按鈕是 menuitem（單選項是 menuitemradio＋aria-checked）。
 * 放在選單外（例如篩選視窗的排序區）時就是一般按鈕，單選項用 aria-pressed。
 * 設了 opensPanel 的選項右邊有箭頭，點了在旁邊打開面板；放在選單裡時，動作選單點了它不關（見 action-menu）。
 * 設了 details 的選項，滑過或用鍵盤移過來時，動作選單在旁邊顯示補充說明面板（面板由 action-menu 管）。
 */
@Component({
  selector: 'app-menu-item',
  standalone: true,
  imports: [IconComponent, TooltipDirective],
  templateUrl: './menu-item.component.html',
  styleUrls: ['./menu-item.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.role]': "inMenu ? 'none' : null",
    '[class.menu-item--in-menu]': 'inMenu',
  },
})
export class MenuItemComponent implements OnChanges, OnDestroy {
  // host: true：只找同一個範本裡包住它的 app-action-menu。包在使用端自己的元件裡時不再往外找，
  // 那個元件（例如一排選單外的排序選項）放進篩選面板，也不會把面板變成選單
  private readonly menu = inject(MENU_CONTEXT, { optional: true, host: true });
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** 放在 app-action-menu 裡（選單模式）時為 true */
  readonly inMenu = this.menu !== null;
  /** 說明文字的 id，給內層按鈕的 aria-describedby 用 */
  readonly descriptionId = `app-menu-item-desc-${++nextId}`;
  /** 藏起來的條列文字的 id，給 aria-describedby 用 */
  readonly detailsId = `app-menu-item-details-${nextId}`;
  /** 停用原因的 id，給 aria-describedby 用 */
  readonly reasonId = `app-menu-item-reason-${nextId}`;
  /**
   * 停用原因的提示框：右側，放不下換左側；窄畫面兩側都放不下時放在選項下方，下方也放不下放上方（2026-12-16 使用者選 A）。
   * 不夾回視窗內蓋住選項自己（會看不到停在哪一項）；放下方、上方會暫時蓋住相鄰的選項
   */
  readonly reasonFallback: readonly Placement[] = ['bottom', 'top'];

  /** 這一項要做什麼，或代表哪一個值 */
  @Input({ required: true }) label!: string;
  /**
   * 文字下方的說明（選填）；有值時文字變成粗體標題（一般項目深色，危險項目維持紅字）。
   * 一行最寬 16 個字，超過換行。停用時用它寫原因，這時標題不加粗、整項灰 50
   */
  @Input() description = '';
  /** 文字左邊的 DS 圖示名稱（選填） */
  @Input() icon = '';
  /** danger＝紅字的危險動作 */
  @Input() tone: MenuItemTone = 'neutral';
  /** 停用：用 aria-disabled，選單裡鍵盤還停得到，點了沒反應 */
  @Input() disabled = false;
  /**
   * 停用的原因（選填）。disabled 為 true 而且這裡有字時：滑過、用鍵盤移到這一項時，在右側顯示提示框
   * （右邊放不下換左側，兩側都放不下放在選項下方、再不行放上方），觸控裝置點一下顯示；報讀軟體從 aria-describedby 念出原因。
   * 這時不顯示補充說明面板（details）。不想在選項下方放字時用它，取代把原因寫在 description
   */
  @Input() disabledReason = '';
  /** null＝一般動作；true／false＝單選項的選中／未選中 */
  @Input() selected: boolean | null = null;
  /** 點了會在旁邊打開面板（選填）：右邊加箭頭、輸出 aria-haspopup；放在選單裡點了不關選單 */
  @Input() opensPanel: MenuItemPanel | null = null;
  /** 旁邊的面板開著沒；設了 opensPanel 才有作用，輸出成 aria-expanded，開著時跟滑過一樣亮著 */
  @Input() panelOpen = false;
  /**
   * 放在 app-action-menu 裡時，點了不關選單（選填）。用在按了之後選單內容會換掉、要留在選單裡的項目，
   * 例如載入失敗時的「重試」：按了使用端把選單變回載入中，選單不關、回到骨架。一般動作不要設
   */
  @Input() keepMenuOpen = false;

  /**
   * 補充說明（選填），每一個字串是一條，只能是純文字。滑過、或用鍵盤移到這一項時，選單旁邊出現面板，
   * 標題是 label。只在 app-action-menu 裡有作用；設了 opensPanel 時不生效
   */
  @Input() details: readonly string[] | null = null;

  /** 點擊或按 Enter／空白鍵執行時觸發；停用時不觸發 */
  @Output() itemClick = new EventEmitter<void>();

  constructor() {
    this.menu?.register(this);
  }

  ngOnChanges(): void {
    // 正在顯示的那一項改了說明或標題時，面板跟著換（不是那一項時動作選單不理）
    this.menu?.updateDetails?.(this, this.detailsPayload());
  }

  ngOnDestroy(): void {
    this.menu?.unregister(this);
  }

  /** 停用而且有原因：滑過、鍵盤移到時顯示原因 */
  get reasonActive(): boolean {
    return this.disabled && !!this.disabledReason;
  }

  /** details 有沒有作用：放在選單裡、沒設 opensPanel、至少一條；停用而且有原因時不顯示（兩個浮層會疊在同一側） */
  get hasDetails(): boolean {
    return this.inMenu && !this.opensPanel && !this.reasonActive && !!this.details && this.details.length > 0;
  }

  /** aria-describedby：說明、停用原因、條列，依序；都沒有就不輸出 */
  get describedBy(): string | null {
    const ids = [
      this.description ? this.descriptionId : '',
      this.reasonActive ? this.reasonId : '',
      this.hasDetails ? this.detailsId : '',
    ].filter(Boolean);
    return ids.length ? ids.join(' ') : null;
  }

  /** 給報讀軟體念的條列：每一條後面補句號，念的時候才會斷開；已經有句末標點的不補 */
  get detailsSpoken(): string[] {
    return (this.details ?? []).map((d) => (/[。！？.!?]$/.test(d) ? d : `${d}。`));
  }

  /** 滑鼠移進來：換成這一項的說明，沒有說明就收起來 */
  onPointerEnter(): void {
    this.menu?.showDetails?.(this, this.detailsPayload());
  }

  /**
   * 拿到焦點：最後一次操作是鍵盤（方向鍵、用 Enter 打開選單、快捷鍵）才換成這一項的說明。
   * 滑鼠點開選單時，動作選單也會把焦點放到第一項，這時不顯示，要滑過才出現。
   * 滑鼠移進來時焦點也會跟過來（見 action-menu 的焦點跟著滑鼠），那時最後一次操作是滑鼠，面板已經由 onPointerEnter 換好，不會再換一次。
   * 不看 :focus-visible：Safari 在滑鼠點開後，程式移過去的焦點也會畫焦點框，靠它判斷會在滑鼠點開時跳出面板
   */
  onFocus(): void {
    if (lastInputModality() !== 'keyboard') return;
    this.menu?.showDetails?.(this, this.detailsPayload());
  }

  private detailsPayload(): MenuItemDetails | null {
    if (!this.hasDetails) return null;
    return { label: this.label, items: this.details!, row: this.host.nativeElement };
  }

  get isRadio(): boolean {
    return this.selected !== null && this.selected !== undefined;
  }

  get itemRole(): 'menuitem' | 'menuitemradio' | null {
    if (!this.inMenu) return null;
    return this.isRadio ? 'menuitemradio' : 'menuitem';
  }

  onClick(event?: Event): void {
    // 停用沒用原生 disabled（選單裡方向鍵要停得到），點擊要自己攔下來
    if (this.disabled) return;
    // 會在旁邊打開面板的：先把焦點放到自己身上（Safari 用滑鼠點按鈕不會給焦點）。面板打開時記下的
    // 「打開前的焦點」才會是這一項，面板按 Esc 關掉後焦點回得來；要在 emit 前做，使用端一收到就可能打開面板
    if (this.opensPanel) (event?.currentTarget as HTMLElement | null)?.focus();
    this.itemClick.emit();
  }
}
