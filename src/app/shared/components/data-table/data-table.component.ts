import { NgTemplateOutlet } from '@angular/common';
import {
  AfterContentInit, AfterViewChecked, AfterViewInit, ChangeDetectionStrategy, ChangeDetectorRef, Component, ContentChildren, DestroyRef,
  ElementRef, EventEmitter, Input, NgZone, OnChanges, Output, QueryList, SimpleChanges, TemplateRef, ViewChild, inject,
} from '@angular/core';
import { ErrorTooltipDirective } from '../../directives/error-tooltip.directive';
import { TooltipDirective } from '../../directives/tooltip/tooltip.directive';
import { lastInputModality } from '../action-menu/menu-context';
import { ButtonComponent } from '../button/button.component';
import { CheckboxComponent } from '../checkbox/checkbox.component';
import { EmptyStateComponent } from '../empty-state/empty-state.component';
import { IconComponent } from '../icon/icon.component';
import { SortHeaderComponent } from '../sort-header/sort-header.component';
import { SortState, nextSort } from '../sort-header/sort-header.model';
import { SpinnerComponent } from '../spinner/spinner.component';
import { StatusDotComponent } from '../status-dot/status-dot.component';
import { DataTableCellContext, DataTableCellDirective } from './data-table-cell.directive';
import { DataTableGrid, GridPosition, normalizeNumber } from './data-table-grid';
import { DataTableRowDirective } from './data-table-row.directive';
import { DataTableErrorDirective, DataTableTipDirective, errorOf, tipOf } from './data-table-tip.directive';
import {
  DataTableBand, DataTableBatchAction, DataTableBatchEvent, DataTableCell, DataTableCellAction, DataTableCellCommit, DataTableCellKind,
  DataTableColumn, DataTableDensity, DataTableInteraction, DataTableLegendItem, DataTableState,
} from './data-table.model';

/** 使用者改過、頁面還沒收下的值 */
interface Draft {
  value: string;
  /** 有值＝儲存失敗的原因；沒有＝存檔中 */
  error?: string;
}

/** 正在改的那一格 */
interface Edit {
  rowKey: string;
  columnKey: string;
  /** 輸入框裡現在的字，每打一個字就更新：輸入框可能隨那一列消失，不能等要送出時才去畫面上讀 */
  text: string;
  /** 還沒改之前的值，用來判斷有沒有改 */
  base: string;
  /** 念給報讀聽的「哪一列 哪一欄」；送出時那一列可能已經不在 */
  name: string;
  number: boolean;
  /** 儲存失敗、焦點還在輸入框裡 */
  error?: string;
  /** 沒存成的那個值：離開時還是它就不再送一次 */
  failed?: string;
}

/** 停到、滑到一格時多加的提示 */
interface Hint {
  id: string;
  text: string;
  /** 是被截斷的全文：格子的內容換了要重新量 */
  full: boolean;
}

/** 畫一格需要的東西 */
interface CellView {
  cell: DataTableCell;
  kind: DataTableCellKind;
  text: string;
  operable: boolean;
  pending: boolean;
  editing: boolean;
  error: string;
  /** 停到這格時的提示：不能改的原因、「按 Enter 開啟」，或被截斷的全文 */
  tip: string;
  /** 滑到這格也要出現（不能改的原因）；其他的只給鍵盤，滑鼠本來就看得到全文 */
  tipOnHover: boolean;
}

let nextId = 0;

/** 表頭第一列的一格：一個群組，或一個不屬於群組的欄 */
interface HeaderCell<T> {
  /** 畫面重複用的識別字；群組可能拆成兩段，所以帶位置 */
  key: string;
  band?: DataTableBand;
  column?: DataTableColumn<T>;
  span: number;
}

/**
 * app-data-table — 資料表格：排序、群組表頭、固定欄、橫向捲動、四種狀態；選取與批次、在格子裡操作
 *
 * 元件只負責顯示。排序、篩選由頁面做好再把 rows 傳進來。
 *
 * 用法：
 *   <app-data-table ariaLabel="專案清單" [columns]="columns" [rows]="rows()" [rowKey]="rowKey"
 *     [state]="state()" [sort]="sort()" (sortChange)="sort.set($event)"></app-data-table>
 *
 * 結構：原生 <table>。外框自己捲動，頁面不橫捲；表頭固定在上方、第一欄固定在左側。
 * 外層是有固定高度的直向 flex 時，表格不會超出剩下的高度，在裡面捲動；最矮留表頭加一列。
 *
 * interaction 是 row、cell 時加上 role="grid"，整張表只有一個 Tab 停留點，用方向鍵移動（規則在 data-table-grid.ts）。
 * 元件只管焦點、選取和編輯的流程；誰能改、改了會怎樣，由頁面決定。
 */
@Component({
  selector: 'app-data-table',
  standalone: true,
  imports: [
    NgTemplateOutlet, DataTableRowDirective, DataTableTipDirective, DataTableErrorDirective, TooltipDirective, ErrorTooltipDirective, ButtonComponent, CheckboxComponent, EmptyStateComponent, IconComponent,
    SortHeaderComponent, SpinnerComponent, StatusDotComponent,
  ],
  templateUrl: './data-table.component.html',
  styleUrls: ['./data-table.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DataTableComponent<T = any> implements OnChanges, AfterContentInit, AfterViewInit, AfterViewChecked {
  private readonly zone = inject(NgZone);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** 表格的報讀名稱，必填 */
  @Input({ required: true }) ariaLabel!: string;

  /** 欄位設定，必填。改內容時要給新的陣列 */
  @Input({ required: true }) columns: readonly DataTableColumn<T>[] = [];

  /** 已經排序、篩選好的資料 */
  @Input() rows: readonly T[] = [];

  /** 每一列固定的識別碼，必填。資料更新時靠它認出同一列 */
  @Input({ required: true }) rowKey!: (row: T) => string;

  /** 目前的狀態。ready 但沒有資料時，當成 empty */
  @Input() state: DataTableState = 'ready';

  /** 列高 */
  @Input() density: DataTableDensity = 'M';

  /** 目前的排序；null＝沒有排序 */
  @Input() sort: SortState | null = null;

  /** 群組表頭 */
  @Input() bands: readonly DataTableBand[] = [];

  /** 載入中畫幾列骨架 */
  @Input() loadingRows = 5;

  /** 沒有資料時的說明 */
  @Input() emptyMessage = '目前無資料';

  /** 載入失敗的標題 */
  @Input() errorTitle = '載入失敗';

  /** 載入失敗的說明，寫下一步怎麼做 */
  @Input() errorDescription = '';

  /** 按了重試、還在等結果 */
  @Input() retrying = false;

  /** 表尾的狀態圖例，只列這張表會出現的狀態 */
  @Input() legend: readonly DataTableLegendItem[] = [];

  /** 點了可以排序的欄名：送出新的排序，頁面排好再傳回 rows 和 sort */
  @Output() sortChange = new EventEmitter<SortState>();

  /** 載入失敗時按了重試。有接這個事件才會出現重試鈕 */
  @Output() retry = new EventEmitter<void>();

  /** 怎麼操作：none 只看；row 焦點停在整列；cell 焦點可以進到一格 */
  @Input() interaction: DataTableInteraction = 'none';

  /** 每一列的名稱，報讀整列與「選取〈名稱〉」用。可以操作或可以選取時要給 */
  @Input() rowLabel?: (row: T) => string;

  /** 顯示勾選欄 */
  @Input() selectable = false;

  /** 選取的列（rowKey）。不在 rows 裡的不算進筆數，也不會送進批次 */
  @Input() selectedKeys: readonly string[] = [];

  /** 批次列上的按鈕；選取了列才出現 */
  @Input() batchActions: readonly DataTableBatchAction[] = [];

  /** 「已選 2 筆」的單位 */
  @Input() unit = '筆';

  /** 選取改變 */
  @Output() selectedKeysChange = new EventEmitter<string[]>();

  /** 按了批次按鈕 */
  @Output() batchAction = new EventEmitter<DataTableBatchEvent>();

  /** 啟動了一格（toggle、popover、menu、trigger） */
  @Output() cellAction = new EventEmitter<DataTableCellAction>();

  /** 改完一格。一定要呼叫 complete */
  @Output() cellCommit = new EventEmitter<DataTableCellCommit>();

  /** 在整列上按 Esc，而且沒有選取；頁面可以拿來清條件 */
  @Output() escape = new EventEmitter<void>();

  @ContentChildren(DataTableCellDirective) private cellTemplates!: QueryList<DataTableCellDirective>;
  @ViewChild('frame') private frameEl!: ElementRef<HTMLElement>;
  @ViewChild('scroller') private scrollerEl?: ElementRef<HTMLElement>;
  @ViewChild('table') private tableEl!: ElementRef<HTMLTableElement>;
  @ViewChild('live') private liveEl!: ElementRef<HTMLElement>;
  @ViewChild('batch') private batchEl?: ElementRef<HTMLElement>;

  readonly uid = `dt-${nextId++}`;
  edit: Edit | null = null;
  private selected = new Set<string>();
  private drafts = new Map<string, Draft>();
  /** 焦點所在那一格臨時多出來的提示：按了空白鍵的「按 Enter 開啟」，或被截斷的全文 */
  private hint: Hint | null = null;
  /** 滑鼠停的那一格的全文。跟焦點那格分開記，不然滑過別格會把焦點那格的全文換掉 */
  private hoverHint: Hint | null = null;
  /** 捲到看不見的格子：先收起它的錯誤提示，不然會浮在別的地方 */
  private offscreen = new Set<string>();
  /** Shift 連續選取的起點，和開始之前已經選的 */
  private range: { from: number; at: number; base: Set<string> } | null = null;
  /** 這次畫面更新前焦點在表格裡：更新把焦點弄掉的話要放回去 */
  private keepFocus = false;
  /** 正在更新畫面、或正在送出：這時輸入框失去焦點不算「點了外面」 */
  private busy = false;
  /** 沒有列可停時（載入中、沒有資料），焦點先借放的地方，和原本的位置：資料回來時放回去 */
  private lent: { el: Element | null; position: GridPosition } | null = null;
  /** 使用者選取、取消選取前表格的上緣，用來補捲動。null＝這次更新不是使用者選的（剛打開、資料到了、頁面改選取），不捲 */
  private topBefore: number | null = null;
  private grid!: DataTableGrid;
  /** 每一列的版本：頁面給了新資料時全部加一，編輯、提示、錯誤只動到那一列（見 data-table-row.directive.ts） */
  private version = 0;
  private readonly revisions = new Map<string, number>();

  /** 表頭第一列、第二列；沒有群組時只有第一列 */
  headTop: HeaderCell<T>[] = [];
  headSub: DataTableColumn<T>[] = [];

  /** role="status" 區域的文字 */
  statusText = '';

  /** 上一次畫的狀態，用來判斷要不要念 */
  private lastView: DataTableState | null = null;

  /** 焦點在「清除條件」或「重試」上，而那一塊可能要被換掉：畫完要接住焦點 */
  private catchFocus = false;

  private templates = new Map<string, TemplateRef<DataTableCellContext<T>>>();

  get view(): DataTableState {
    return this.state === 'ready' && this.rows.length === 0 ? 'empty' : this.state;
  }

  get skeletonRows(): number[] {
    return Array.from({ length: Math.max(1, Math.floor(this.loadingRows) || 1) }, (_, i) => i);
  }

  get isGrid(): boolean { return this.interaction !== 'none'; }

  /** 選取、而且看得到的列 */
  get chosen(): string[] {
    return this.selected.size ? this.rows.map(this.rowKey).filter((k) => this.selected.has(k)) : [];
  }

  get allChosen(): boolean { return this.rows.length > 0 && this.chosen.length === this.rows.length; }

  get shownActions(): DataTableBatchAction[] { return this.batchActions.filter((a) => a.count > 0); }

  readonly trackRow = (row: T): string => this.rowKey(row);

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['columns'] || changes['bands']) this.buildHeader();
    if (changes['state'] || changes['rows']) {
      this.announce();
      this.catchFocus ||= !!this.host.nativeElement.querySelector('.dt-message')?.contains(document.activeElement);
    } else if (changes['emptyMessage'] && this.lastView === 'empty' && this.statusText) {
      this.statusText = this.emptyMessage;
    }
    // 只換選取和批次按鈕時，沒變的列不用重算
    if (Object.keys(changes).some((name) => name !== 'selectedKeys' && name !== 'batchActions')) this.version++;
    if (changes['selectedKeys']) {
      const next = new Set(this.selectedKeys);
      // 頁面把剛送出去的選取傳回來不算改變；真的被頁面改了，連續選取就要重新起算
      if (next.size !== this.selected.size || [...next].some((k) => !this.selected.has(k))) this.range = null;
      this.selected = next;
    }
    // 頁面每次選取都給新的陣列，順序一樣就還是同一次連續選取
    if (changes['rows'] && this.range) {
      const before = (changes['rows'].previousValue as readonly T[]).map(this.rowKey);
      if (before.length !== this.rows.length || this.rows.some((row, i) => this.rowKey(row) !== before[i])) this.range = null;
    }
    this.dropDeadDrafts();
    if ((changes['ariaLabel'] || changes['interaction']) && this.scrollerEl) this.measure();
    const was = changes['interaction']?.previousValue as DataTableInteraction | undefined;
    this.holdFocus(!!was && was !== 'none');
  }

  ngAfterContentInit(): void {
    this.readTemplates();
    this.cellTemplates.changes.subscribe(() => {
      this.readTemplates();
      this.version++;
      this.cdr.markForCheck();
    });
  }

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      const scroller = this.scrollerEl!.nativeElement;
      const measure = (): void => this.measure();
      const reveal = (e: FocusEvent): void => this.reveal(e.target as HTMLElement);
      const table = this.tableEl.nativeElement;
      this.grid = new DataTableGrid({
        table,
        rowKeys: () => (this.view === 'ready' ? this.rows.map(this.rowKey) : []),
        columnKeys: () => this.columns.map((c) => c.key),
        selectable: () => this.selectable,
        cellMode: () => this.interaction === 'cell',
      });
      const listeners: [string, (e: any) => void][] = [
        ['focusin', (e: FocusEvent) => this.onFocusIn(e)],
        ['focusout', (e: FocusEvent) => this.onFocusOut(e)],
        ['keydown', (e: KeyboardEvent) => this.onKeydown(e)],
        ['click', (e: MouseEvent) => this.onClick(e)],
        ['input', (e: Event) => { if (this.edit && e.target === this.editor) this.edit.text = (e.target as HTMLInputElement).value; }],
        ['mouseover', (e: MouseEvent) => this.onHover(e.target as HTMLElement)],
        // 移出去再回來要重新量：這段時間字可能換了
        ['mouseleave', () => { this.hovered = null; }],
        ['pointerup', (e: PointerEvent) => this.tipOn(e.target as HTMLElement)?.onPointerUp(e)],
      ];
      listeners.forEach(([type, fn]) => table.addEventListener(type, fn));
      // Safari 用滑鼠按按鈕時不給焦點，批次列收起來後就不知道要把焦點接回表格
      const hostEl = this.host.nativeElement as HTMLElement;
      const focusBatch = (e: Event): void => {
        // 使用者自己點了：焦點不再是借放的
        this.lent = null;
        const button = (e.target as HTMLElement).closest<HTMLElement>('.dt-batch button');
        if (button && document.activeElement !== button) button.focus({ preventScroll: true });
      };
      hostEl.addEventListener('click', focusBatch, true);
      if (this.isGrid) this.grid.sync();
      scroller.addEventListener('scroll', measure, { passive: true });
      // 焦點離開外框後再量一次：不用捲了就拿掉 tabindex
      scroller.addEventListener('blur', measure);
      scroller.addEventListener('focusin', reveal);
      // 使用者把焦點移走了：不再是借放的。畫面更新弄掉的、切到別的視窗不算
      const leave = (e: FocusEvent): void => {
        if (e.target === this.lent?.el && !this.busy && document.hasFocus()) this.lent = null;
      };
      scroller.addEventListener('focusout', leave);
      // 下一幀才量：在回呼裡直接改樣式，Safari 同一輪又變尺寸，會報 ResizeObserver loop 錯誤
      let queued = 0;
      const observer = new ResizeObserver(() => {
        cancelAnimationFrame(queued);
        queued = requestAnimationFrame(measure);
      });
      observer.observe(scroller);
      observer.observe(this.tableEl.nativeElement);
      this.destroyRef.onDestroy(() => {
        observer.disconnect();
        cancelAnimationFrame(queued);
        scroller.removeEventListener('scroll', measure);
        scroller.removeEventListener('blur', measure);
        scroller.removeEventListener('focusin', reveal);
        scroller.removeEventListener('focusout', leave);
        listeners.forEach(([type, fn]) => table.removeEventListener(type, fn));
        hostEl.removeEventListener('click', focusBatch, true);
      });
    });
  }

  ngAfterViewChecked(): void {
    this.afterGridRender();
    if (!this.catchFocus) return;
    this.catchFocus = false;
    // 等這一輪畫面更新結束再移焦點，不在更新途中觸發別人的 focus 事件
    this.zone.runOutsideAngular(() => queueMicrotask(() => {
      const s = this.scrollerEl!.nativeElement;
      // 焦點還在，或頁面自己移到別的地方：不搶
      if (!s.isConnected || (document.activeElement && document.activeElement !== document.body)) return;
      if (!s.hasAttribute('tabindex')) {
        // 不用捲動的表格平常不能聚焦：暫時給，焦點離開時 measure 會拿掉
        s.setAttribute('tabindex', '-1');
        s.setAttribute('role', 'region');
        s.setAttribute('aria-label', this.ariaLabel);
      }
      s.focus({ preventScroll: true });
    }));
  }

  templateOf(column: DataTableColumn<T>): TemplateRef<DataTableCellContext<T>> | null {
    return this.templates.get(column.key) ?? null;
  }

  cellOf(column: DataTableColumn<T>, row: T): DataTableCell {
    if (column.cell) return column.cell(row);
    const value = (row as Record<string, unknown>)[column.key];
    return { text: value === null || value === undefined ? '' : String(value) };
  }

  /** 欄名拆成幾段；沒給斷點，或接起來跟欄名不一樣，就是整段 */
  labelParts(column: DataTableColumn<T>): readonly string[] {
    const parts = column.labelBreaks;
    return parts?.length && parts.join('') === column.label ? parts : [column.label];
  }

  ariaSort(column: DataTableColumn<T>): 'ascending' | 'descending' | 'none' | null {
    if (!column.sortable) return null;
    if (this.sort?.key !== column.key) return 'none';
    return this.sort.dir === 'asc' ? 'ascending' : 'descending';
  }

  onSort(column: DataTableColumn<T>): void {
    this.sortChange.emit(nextSort(this.sort, column.key, column.defaultSortDir ?? 'asc'));
  }

  private readTemplates(): void {
    this.templates = new Map(this.cellTemplates.map((t) => [t.columnKey, t.template]));
  }

  private buildHeader(): void {
    const bands = new Map(this.bands.map((b) => [b.key, b]));
    const top: HeaderCell<T>[] = [];
    const sub: DataTableColumn<T>[] = [];
    this.columns.forEach((column, i) => {
      // 第一欄固定在左側，不能跟著群組捲走
      const band = i > 0 && column.band ? bands.get(column.band) : undefined;
      if (!band) {
        top.push({ key: `column-${column.key}`, column, span: 1 });
        return;
      }
      const last = top[top.length - 1];
      if (last?.band === band) last.span++;
      else top.push({ key: `band-${i}`, band, span: 1 });
      sub.push(column);
    });
    this.headTop = top;
    this.headSub = sub;
  }

  /**
   * 畫面換成另一種狀態才念，包括篩選到 0 筆、清掉條件又有資料。同一種狀態下換資料不念。
   * 第一次出現時，載入中以外的不念（使用者自己會讀到表格）
   */
  private announce(): void {
    const view = this.view;
    const before = this.lastView;
    this.lastView = view;
    if (view === 'loading') this.statusText = '載入中';
    // 載入失敗由 empty-state 的 role="status" 念，這裡不重複
    else if (!before || view === 'error') this.statusText = '';
    else if (view === 'empty') this.statusText = before === 'empty' ? this.statusText : this.emptyMessage;
    else if (before === 'ready') this.statusText = '';
    else this.statusText = before === 'empty' ? `共 ${this.rows.length} 筆` : `已載入 ${this.rows.length} 筆`;
  }

  /**
   * 鍵盤停到的東西被固定的表頭或第一欄蓋住時，捲到看得見。
   * 不用 scroll-padding：它對固定欄裡的欄名也有效，停到那裡會把表格捲回去。
   */
  private reveal(target: HTMLElement): void {
    const s = this.scrollerEl!.nativeElement;
    const cell = target.closest<HTMLElement>('th, td');
    if (target === s || !cell || !target.matches(':focus-visible')) return;
    // 瀏覽器自己的捲動可能在 focus 事件之後，下一幀再量
    requestAnimationFrame(() => {
      // 按鍵很快時，這一幀焦點已經到別格：照舊的那格捲，會把畫面捲回去、新的那格跑到外面
      if (document.activeElement !== target) return;
      const head = this.tableEl.nativeElement.tHead;
      const t = target.getBoundingClientRect();
      const box = s.getBoundingClientRect();
      const pinned = this.frameEl.nativeElement.classList.contains('dt-frame--pin') && !cell.classList.contains('dt-pin');
      const pin = pinned ? parseFloat(this.frameEl.nativeElement.style.getPropertyValue('--dt-pin-w')) || 0 : 0;
      const top = head && !head.contains(cell) ? head.offsetHeight : 0;
      // 留 4px 放焦點框
      const x = t.left - box.left - pin - 4;
      const y = t.top - box.top - top - 4;
      if (pin && x < 0) s.scrollLeft += x;
      if (top && y < 0) s.scrollTop += y;
    });
  }

  /**
   * 量捲動狀態，直接改 DOM：捲動時每一幀都會進來，不觸發畫面更新。
   * - 捲得動時外框才停得到 Tab、才有名稱：Safari 不會自己讓捲動區塊可以聚焦
   * - 右邊還有欄位沒露出來：顯示右緣漸淡
   * - 第一欄佔掉一半以上：不固定，不然窄畫面看不到其他欄
   */
  private measure(): void {
    const s = this.scrollerEl!.nativeElement;
    const frame = this.frameEl.nativeElement;
    const x = s.scrollWidth > s.clientWidth + 1;
    const y = s.scrollHeight > s.clientHeight + 1;
    // 可以操作的表格用方向鍵移動就會跟著捲，外框不用再多停一次
    if ((x || y) && !this.isGrid) {
      s.setAttribute('tabindex', '0');
      s.setAttribute('role', 'region');
      s.setAttribute('aria-label', `${this.ariaLabel}，可捲動`);
    } else if (this.isGrid) {
      // 瀏覽器自己會讓捲得動的區塊停得到 Tab（Firefox、Chrome），要寫明不停
      if (document.activeElement !== s) {
        s.setAttribute('tabindex', '-1');
        ['role', 'aria-label'].forEach((name) => s.removeAttribute(name));
      }
    } else if (document.activeElement !== s) {
      // 焦點還在外框上時先留著，拿掉會讓焦點掉到頁面上；下次量再拿
      ['tabindex', 'role', 'aria-label'].forEach((name) => s.removeAttribute(name));
    }
    const head = this.tableEl.nativeElement.tHead;
    const pinWidth = Array.from(head?.rows[0]?.cells ?? []).filter((c) => c.classList.contains('dt-pin')).reduce((w, c) => w + c.offsetWidth, 0);
    const pin = pinWidth > 0 && pinWidth <= s.clientWidth / 2;
    frame.classList.toggle('dt-frame--pin', pin);
    frame.classList.toggle('dt-frame--scrolled', x && s.scrollLeft > 0);
    frame.classList.toggle('dt-frame--more', x && s.scrollLeft + s.clientWidth < s.scrollWidth - 1);
    this.setVar('--dt-scrollbar-y', s.offsetWidth - s.clientWidth);
    this.setVar('--dt-scrollbar-x', s.offsetHeight - s.clientHeight);
    // 鍵盤移到的格子捲進來時，留出表頭和固定欄的位置
    this.setVar('--dt-head-h', head?.offsetHeight ?? 0);
    this.setVar('--dt-pin-w', pin ? pinWidth : 0);
    this.checkOffscreen(pin ? pinWidth : 0, head?.offsetHeight ?? 0);
  }

  // ── 畫面 ──────────────────────────────

  /** 這一列的版本號，變了才重算；null＝每次都重算 */
  rowState(row: T, index: number): string | null {
    if (!this.isGrid || this.templates.size) return null;
    const key = this.rowKey(row);
    return `${this.version}/${this.revisions.get(key) ?? 0}/${this.selected.has(key)}/${index}`;
  }

  private touch(rowKey: string): void {
    this.revisions.set(rowKey, (this.revisions.get(rowKey) ?? 0) + 1);
    this.cdr.markForCheck();
  }

  /** 一格的識別字 */
  private id(rowKey: string, columnKey: string): string { return `${rowKey}\u0000${columnKey}`; }

  labelOf(row: T): string {
    if (this.rowLabel) return this.rowLabel(row);
    return this.columns.length ? this.cellOf(this.columns[0], row).text ?? '' : '';
  }

  isChosen(row: T): boolean { return this.selected.has(this.rowKey(row)); }

  viewOf(column: DataTableColumn<T>, row: T): CellView {
    const cell = this.cellOf(column, row);
    const cellMode = this.interaction === 'cell';
    const kind = cellMode ? cell.kind ?? 'view' : 'view';
    const id = this.id(this.rowKey(row), column.key);
    const draft = this.drafts.get(id);
    const editing = cellMode && this.edit?.rowKey === this.rowKey(row) && this.edit.columnKey === column.key;
    const pending = !!cell.pending || (!!draft && !draft.error);
    const locked = cellMode ? cell.lockedReason ?? '' : '';
    return {
      cell, kind, editing, pending,
      text: draft ? this.showDraft(cell, draft.value) : cell.text ?? '',
      operable: kind !== 'view' && !locked && !pending,
      error: editing ? this.edit!.error ?? '' : draft?.error ?? '',
      // 截斷又不能改：全文和原因放在同一個提示，不要兩個疊在一起
      tip: [[this.hint, this.hoverHint].find((h) => h?.id === id)?.text, locked].filter(Boolean).join('｜'),
      tipOnHover: !!locked,
    };
  }

  private rowKeyOf(id: string): string { return id.slice(0, id.indexOf('\u0000')); }

  isOffscreen(row: T, column: DataTableColumn<T>): boolean { return this.offscreen.has(this.id(this.rowKey(row), column.key)); }

  hasPopup(kind: DataTableCellKind): 'dialog' | 'menu' | null {
    // trigger 可能是換頁，不一定開視窗，不標
    return kind === 'menu' ? 'menu' : kind === 'popover' ? 'dialog' : null;
  }

  /** 截斷文字的提示：可以操作的表格裡，截斷的字不能多一個 Tab 停留點（給了這個，提示就不會自己掛 tabindex） */
  truncatedOf(el: HTMLElement): (() => boolean) | null {
    if (!this.isGrid) return null;
    let fn = this.truncated.get(el);
    if (!fn) this.truncated.set(el, (fn = () => el.scrollWidth > el.clientWidth + 1));
    return fn;
  }
  private readonly truncated = new WeakMap<HTMLElement, () => boolean>();

  private showDraft(cell: DataTableCell, value: string): string {
    const n = Number(value);
    return cell.inputType === 'number' && value !== '' && Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: 20 }) : value;
  }

  /** 畫面要更新了：記住焦點在不在表格裡。重新排序會搬動列，瀏覽器搬動時會把焦點弄掉 */
  private holdFocus(wasGrid = false): void {
    const now = document.activeElement;
    // 只看的表格：只有批次列會自己消失；剛從可以操作換過來的，格子和輸入框也停不住了
    if (!this.isGrid) {
      this.keepFocus ||= !!this.batchEl?.nativeElement.contains(now) || (wasGrid && this.tableEl.nativeElement.contains(now));
      return;
    }
    // 焦點在外框：只有元件自己放過去的（載入中沒有列可停）才接回列上，使用者點到空白處的不動
    this.keepFocus ||= now === this.scrollerEl?.nativeElement ? this.lent?.el === now : this.host.nativeElement.contains(now);
    this.busy = this.keepFocus;
  }

  /** 使用者選取讓批次列出現、消失：把捲動補回來，游標或手指下的那一列不會跑掉。表格自己捲不動就捲外層 */
  private keepRowsInPlace(): void {
    const top = this.topBefore;
    this.topBefore = null;
    if (top === null) return;
    let left = this.tableEl.nativeElement.getBoundingClientRect().top - top;
    for (let el: Element | null = this.scrollerEl!.nativeElement; el && Math.abs(left) >= 1; el = el.parentElement) {
      const style = getComputedStyle(el);
      if (el === document.scrollingElement || /auto|scroll/.test(style.overflowY)) {
        const before = el.scrollTop;
        el.scrollBy({ top: left, behavior: 'instant' });
        left -= el.scrollTop - before;
      }
      // 在視窗（固定定位）裡：捲後面的頁面，表格也不會動
      if (style.position === 'fixed') return;
    }
  }

  /** 輸入框開著，但焦點不在裡面：那一列不見了，或載入中焦點被移到別處。載入中、失敗時先留著，列可能會回來 */
  private get strayEdit(): boolean {
    return !!this.edit && (!this.isGrid || (this.view !== 'loading' && this.view !== 'error')) && document.activeElement !== this.editor;
  }

  private afterGridRender(): void {
    if (!this.grid) return;
    this.keepRowsInPlace();
    if (this.drafts.size || this.edit?.error) this.followErrors();
    if (this.isGrid) this.grid.sync();
    if (this.hint?.full || this.hoverHint) this.zone.runOutsideAngular(() => queueMicrotask(() => { if (this.scrollerEl!.nativeElement.isConnected) this.refreshHints(); }));
    if (!this.keepFocus && (this.busy || !this.strayEdit)) return;
    const keep = this.keepFocus;
    this.keepFocus = false;
    this.zone.runOutsideAngular(() => queueMicrotask(() => {
      this.busy = false;
      if (!this.scrollerEl!.nativeElement.isConnected) return;
      if (keep) this.restoreFocus();
      // 沒人在用的輸入框不能留著：跟點了外面一樣，送出打好的值
      if (this.strayEdit) this.zone.run(() => this.commit(false));
    }));
  }

  private restoreFocus(): void {
    const s = this.scrollerEl!.nativeElement;
    const now = document.activeElement;
    const batch = this.batchEl?.nativeElement;
    // 焦點還在，或頁面自己移走了：不搶
    // 剛藏起來的批次列：瀏覽器要到下次重畫才把焦點拿掉，這時看起來還在按鈕上
    const lost = !now || now === document.body || now === s || now === this.lent?.el || (!!batch?.hidden && batch.contains(now))
      || (!this.isGrid && now.matches('td, th, tr') && !now.hasAttribute('tabindex') && this.tableEl.nativeElement.contains(now));
    if (!lost) return;
    const position = this.lent?.position ?? this.grid.position;
    if (!this.isGrid) {
      const all = this.tableEl.nativeElement.querySelector<HTMLElement>('thead [data-dt-select] button:not(:disabled)');
      if (all) all.focus({ preventScroll: true });
      else this.focusFrame();
      return;
    }
    const rows = this.view === 'ready';
    if (!rows && this.lent && now === this.lent.el) return;
    this.grid.position = position;
    if (this.editor) this.editor.focus({ preventScroll: true });
    else if (this.grid.element()) this.grid.focus();
    else this.focusFrame();
    this.lent = rows ? null : { el: document.activeElement, position };
  }

  /** 沒有列、也沒有欄名可以停時，焦點先放在外框 */
  private focusFrame(): void {
    const s = this.scrollerEl!.nativeElement;
    s.setAttribute('tabindex', '-1');
    s.setAttribute('role', 'region');
    s.setAttribute('aria-label', this.ariaLabel);
    s.focus({ preventScroll: true });
  }

  /** 列可能被搬動、推開了：下一次重畫前，錯誤提示跟著紅框走，看不見的先收起來 */
  private followErrors(): void {
    cancelAnimationFrame(this.following);
    this.zone.runOutsideAngular(() => {
      this.following = requestAnimationFrame(() => {
        if (!this.scrollerEl!.nativeElement.isConnected) return;
        this.checkOffscreen(this.vars.get('--dt-pin-w') ?? 0, this.vars.get('--dt-head-h') ?? 0);
        this.tableEl.nativeElement.querySelectorAll('.dt-error').forEach((el) => errorOf(el)?.reposition());
      });
    });
  }
  private following = 0;

  /** 值沒變就不寫：變數會傳給每一格，寫一次整張表的樣式都要重算 */
  private setVar(name: string, px: number): void {
    if (this.vars.get(name) === px) return;
    this.vars.set(name, px);
    this.frameEl.nativeElement.style.setProperty(name, `${px}px`);
  }
  private readonly vars = new Map<string, number>();

  /** 念一句。同一句連續念兩次時，字要不一樣報讀軟體才會再念 */
  private say(text: string): void {
    const el = this.liveEl.nativeElement;
    el.textContent = el.textContent === text ? `${text}\u00a0` : text;
  }

  private rowOf(rowKey: string): T | undefined { return this.rows.find((r) => this.rowKey(r) === rowKey); }

  private columnOf(columnKey: string): DataTableColumn<T> | undefined { return this.columns.find((c) => c.key === columnKey); }

  /** 有錯誤提示的格子捲到看不見：提示先收起來，捲回來再出現 */
  private checkOffscreen(pin: number, head: number): void {
    const next = new Set<string>();
    if (this.drafts.size || this.edit?.error) {
      const box = this.scrollerEl!.nativeElement.getBoundingClientRect();
      this.tableEl.nativeElement.querySelectorAll<HTMLElement>('.dt-error').forEach((e) => {
        const td = e.closest<HTMLElement>('th, td')!;
        const r = td.getBoundingClientRect();
        const pos = this.grid?.locate(td);
        const left = td.classList.contains('dt-pin') ? box.left : box.left + pin;
        const mid = (r.top + r.bottom) / 2;
        if (pos?.rowKey && pos.columnKey && (r.right <= left + 8 || r.left >= box.right - 8 || mid < box.top + head || mid > box.bottom)) {
          next.add(this.id(pos.rowKey, pos.columnKey));
        }
      });
    }
    if (next.size === this.offscreen.size && [...next].every((k) => this.offscreen.has(k))) return;
    this.zone.run(() => {
      const changed = new Set([...next, ...this.offscreen].map((k) => this.rowKeyOf(k)));
      this.offscreen = next;
      changed.forEach((k) => this.touch(k));
    });
  }

  /** 正在用的輸入框。不用 ViewChild：會讓 Angular 每次把每一格掃一遍 */
  private get editor(): HTMLInputElement | null { return this.edit ? this.tableEl.nativeElement.querySelector('.dt-editor') : null; }

  // ── 焦點與提示 ──────────────────────────────

  private tipOn(target: HTMLElement): TooltipDirective | undefined {
    return tipOf(target.closest?.('th, td'));
  }

  private onFocusIn(e: FocusEvent): void {
    if (!this.isGrid) return;
    const target = e.target as HTMLElement;
    const pos = this.grid.locate(target);
    if (!pos) return;
    if (target !== this.lent?.el) this.lent = null;
    this.grid.position = pos;
    this.grid.sync();
    if (this.hint && this.hint.id !== this.id(pos.rowKey ?? '', pos.columnKey ?? '')) {
      const from = this.rowKeyOf(this.hint.id);
      this.hint = null;
      this.zone.run(() => this.touch(from));
    }
    // 點了勾選框：焦點放回整列，方向鍵才接得下去
    if (pos.area === 'body' && target.closest('[data-dt-select]')) this.grid.focus();
    else if (pos.rowKey && target.matches('th, td, tr')) this.showFullText(pos.rowKey, target);
  }

  /** 停到的地方有被截斷的字就顯示全文。整列模式進不了格子，整列的全文放在同一個提示，掛在第一個被截斷的格子 */
  private showFullText(rowKey: string, target: HTMLElement): void {
    // 整列：滑鼠點的不顯示，滑過的那一格自己會出現，兩個會疊在一起
    if (target.matches('tr') && (this.interaction !== 'row' || lastInputModality() === 'pointer')) return;
    const full = this.clippedText(target);
    const cell = target.matches('tr') ? this.clipped(target)[0]?.closest<HTMLTableCellElement>('th, td') : target as HTMLTableCellElement;
    const column = cell && this.columns[cell.cellIndex - (this.selectable ? 1 : 0)];
    if (full && column) this.showHint(rowKey, column.key, full);
    else this.tipOn(target)?.onFocus();
  }

  /** 滑過不能改又被截斷的格子：原因的提示先補上全文 */
  private onHover(target: HTMLElement): void {
    if (this.interaction !== 'cell') return;
    const cell = target.closest<HTMLElement>('th, td');
    if (cell === this.hovered) return;
    this.hovered = cell;
    if (!cell?.querySelector('.dt-tip')) return;
    const full = this.clippedText(cell);
    const pos = full ? this.grid.locate(cell) : null;
    if (pos?.rowKey && pos.columnKey) this.setHint('hoverHint', pos.rowKey, pos.columnKey, full);
  }
  private hovered: HTMLElement | null = null;

  private setHint(slot: 'hint' | 'hoverHint', rowKey: string, columnKey: string, text: string, full = true): void {
    const id = this.id(rowKey, columnKey);
    const before = this[slot];
    if (before?.id === id && before.text === text) return;
    this.zone.run(() => {
      if (before) this.touch(this.rowKeyOf(before.id));
      this[slot] = text ? { id, text, full } : null;
      this.touch(rowKey);
      this.cdr.detectChanges();
    });
  }

  /** 格子的內容換了：全文跟著換，不再截斷就拿掉，不然提示會留著舊的字 */
  private refreshHints(): void {
    for (const slot of ['hint', 'hoverHint'] as const) {
      const now = this[slot];
      if (!now?.full) continue;
      const [rowKey, columnKey] = now.id.split('\u0000');
      const cell = this.grid.cell(this.rows.findIndex((r) => this.rowKey(r) === rowKey), columnKey);
      if (!cell) continue;
      const row = slot === 'hint' && this.interaction === 'row' ? cell.parentElement : null;
      this.setHint(slot, rowKey, columnKey, this.clippedText(row ?? cell));
    }
  }

  private showHint(rowKey: string, columnKey: string, text: string, full = true): void {
    this.setHint('hint', rowKey, columnKey, text, full);
    this.hintTip()?.onFocus();
  }

  private hintTip(): TooltipDirective | undefined {
    if (!this.hint) return undefined;
    const [rowKey, columnKey] = this.hint.id.split('\u0000');
    return tipOf(this.grid.cell(this.rows.findIndex((r) => this.rowKey(r) === rowKey), columnKey));
  }

  private clipped(el: HTMLElement): HTMLElement[] {
    return Array.from(el.querySelectorAll<HTMLElement>('.dt-text--clip')).filter((t) => t.scrollWidth > t.clientWidth + 1);
  }

  /** 被截斷的字，好幾段就都給；沒有截斷是空字串 */
  private clippedText(el: HTMLElement): string { return this.clipped(el).map((t) => t.textContent!.trim()).join('｜'); }

  private onFocusOut(e: FocusEvent): void {
    if (!this.isGrid) return;
    const target = e.target as HTMLElement;
    this.tipOn(target)?.onHide();
    this.hintTip()?.onHide();
    // 切到別的視窗不算離開，回來時焦點還在輸入框
    if (target !== this.editor || this.busy || !this.edit || !document.hasFocus()) return;
    this.zone.run(() => this.commit(false));
  }

  // ── 按鍵與點擊 ──────────────────────────────

  private onKeydown(e: KeyboardEvent): void {
    // 輸入法選字中的按鍵一律不處理
    if (!this.isGrid || e.isComposing || e.keyCode === 229) return;
    this.lent = null;
    const target = e.target as HTMLElement;
    if (target === this.editor) return this.onEditorKey(e);
    const pos = this.grid.locate(target);
    // 自訂內容裡的按鈕、輸入框自己處理按鍵
    if (!pos || (target !== this.grid.element() && !target.matches('tr'))) return;
    if ((e.key === 'Enter' || e.key === ' ') && e.repeat) return e.preventDefault();
    if (this.handleKey(e, pos.area === 'head')) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  /** 回傳 true＝處理掉了，不往外傳 */
  private handleKey(e: KeyboardEvent, head: boolean): boolean {
    if (e.key === 'Shift') return false;
    const g = this.grid;
    const inCell = !head && g.position.columnKey !== null;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'a' && this.selectable && !head) {
      this.zone.run(() => this.toggleAll());
      return true;
    }
    if (mod || e.altKey) return false;

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (head) {
        if (e.key === 'ArrowUp') return false;
        g.toBody();
        return true;
      }
      const step = e.key === 'ArrowDown' ? 1 : -1;
      if (e.shiftKey && !inCell && this.selectable) this.extend(step);
      else g.moveRow(step);
      return true;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      if (head || inCell) g.moveColumn(e.key === 'ArrowRight' ? 1 : -1);
      else if (e.key === 'ArrowRight' && this.interaction === 'cell') this.enterRow();
      else return false;
      return true;
    }
    if (e.key === 'Home' || e.key === 'End') {
      const to = e.key === 'Home' ? 'first' : 'last';
      if (head || inCell) g.moveColumn(to);
      else g.moveRow(to);
      return true;
    }
    if (head) return false;

    if (e.key === 'Escape') return this.onEscape(inCell);
    if (!inCell) {
      if (e.key === 'Enter' && this.interaction === 'cell') { this.enterRow(); return true; }
      if (e.key === ' ' && this.selectable) { this.zone.run(() => this.toggleRow(g.position.rowKey!)); return true; }
      return false;
    }
    if (e.key === 'Enter') return this.activate('enter');
    if (e.key === ' ') return this.activate('space');
    const c = this.current();
    if (c?.view.kind !== 'edit') return false;
    if (e.key === 'F2') return this.activate('enter');
    if (e.key.length !== 1 || !c.view.operable) return false;
    // 直接打數字：取代原本的值，只收數字和負號、小數點
    // 文字欄只打開輸入框、選取原本的字，這個鍵不輸入：焦點在格子上時輸入法接不到第一個鍵，注音會變成英文字母
    const number = c.view.cell.inputType === 'number';
    if (number && !/[\d.-]/.test(e.key.normalize('NFKC'))) return false;
    this.zone.run(() => this.startEdit(c.rowKey, c.column, number ? e.key : undefined));
    return true;
  }

  private onEscape(inCell: boolean): boolean {
    if (inCell) {
      this.grid.toRow();
      return true;
    }
    // 選取的列都被篩掉時，畫面上看不出有選取，不要讓這次 Esc 像沒反應
    if (this.chosen.length) {
      this.zone.run(() => this.setSelected([]));
      return true;
    }
    // 沒有事可做：送出去，也讓外層的視窗收得到
    this.zone.run(() => this.escape.emit());
    return false;
  }

  /** 進格子：先停第一個該做的，沒有就停第一個能操作的，再沒有就第一格 */
  private enterRow(): void {
    const row = this.rows[this.grid.rowIndex()];
    if (!row || !this.columns.length) return;
    const views = this.columns.map((column) => ({ column, view: this.viewOf(column, row) }));
    const hit = views.find((v) => v.view.cell.todo && v.view.operable) ?? views.find((v) => v.view.operable) ?? views[0];
    this.grid.toCell(this.rowKey(row), hit.column.key);
  }

  /** 焦點所在的那一格 */
  private current(): { rowKey: string; column: DataTableColumn<T>; view: CellView } | null {
    const { rowKey, columnKey } = this.grid.position;
    const row = rowKey === null ? undefined : this.rowOf(rowKey);
    const column = columnKey === null ? undefined : this.columnOf(columnKey);
    return row && column ? { rowKey: rowKey!, column, view: this.viewOf(column, row) } : null;
  }

  private activate(trigger: 'enter' | 'space' | 'click'): boolean {
    const c = this.current();
    if (!c) return false;
    const { view, rowKey, column } = c;
    if (view.cell.lockedReason) this.say(view.cell.lockedReason);
    else if (view.pending) this.say('存檔中');
    else if (view.kind === 'edit') this.zone.run(() => this.startEdit(rowKey, column));
    else if (view.kind === 'trigger' && trigger === 'space') {
      this.showHint(rowKey, column.key, '按 Enter 開啟', false);
      this.say('按 Enter 開啟');
    } else if (view.kind !== 'view') {
      const rowKeys = this.selected.has(rowKey) ? this.chosen : [rowKey];
      const anchor = this.grid.cell(this.grid.rowIndex(), column.key)!;
      this.zone.run(() => this.cellAction.emit({ rowKey, columnKey: column.key, trigger, rowKeys, anchor }));
    }
    return true;
  }

  private onClick(e: MouseEvent): void {
    const target = e.target as HTMLElement;
    const td = target.closest<HTMLElement>('td, th');
    if (!td || this.view !== 'ready') return;
    if (td.closest('thead')) {
      // 全選那一格：點到勾選框旁邊也算
      if (td.hasAttribute('data-dt-select') && !target.closest('button')) this.zone.run(() => this.toggleAll());
      return;
    }
    if (td.hasAttribute('data-dt-select')) {
      // 勾選框自己會處理；點到旁邊的空白也算
      const i = (td.parentElement as HTMLTableRowElement).sectionRowIndex;
      if (!target.closest('button') && this.rows[i]) this.zone.run(() => this.toggleRow(this.rowKey(this.rows[i])));
      return;
    }
    if (this.interaction !== 'cell' || target.closest('input, button, a')) return;
    // 正在選字（要複製）：不當成點擊
    if (window.getSelection()?.toString()) return;
    const pos = this.grid.locate(td);
    if (!pos) return;
    // Safari 點格子不一定給焦點
    if (document.activeElement !== td) td.focus({ preventScroll: true });
    this.grid.position = pos;
    this.activate('click');
  }

  // ── 選取 ──────────────────────────────

  private setSelected(keys: Iterable<string>, extending = false): void {
    if (!extending) this.range = null;
    this.holdFocus();
    this.topBefore = this.tableEl.nativeElement.getBoundingClientRect().top;
    this.selected = new Set(keys);
    this.selectedKeysChange.emit([...this.selected]);
    this.say(this.chosen.length ? `已選 ${this.chosen.length} ${this.unit}` : '已取消選取');
    this.cdr.markForCheck();
  }

  toggleRow(rowKey: string): void {
    const next = new Set(this.selected);
    if (!next.delete(rowKey)) next.add(rowKey);
    this.setSelected(next);
  }

  toggleAll(): void {
    const all = this.allChosen;
    const next = new Set(this.selected);
    this.rows.map(this.rowKey).forEach((k) => (all ? next.delete(k) : next.add(k)));
    this.setSelected(next);
  }

  clearSelected(): void { this.setSelected([]); }

  onBatch(action: DataTableBatchAction): void { this.batchAction.emit({ key: action.key, rowKeys: this.chosen }); }

  /** Shift＋上下：從起點連續選到現在這一列；往回走時，多選的會退掉 */
  private extend(step: number): void {
    const from = this.grid.rowIndex();
    if (from + step < 0 || from + step >= this.rows.length) return;
    // 上次連續選取停的不是這一列：使用者移到別的地方了，從這一列重新起算
    if (this.range?.at !== from) this.range = { from, at: from, base: new Set(this.selected) };
    const range = this.range!;
    this.grid.moveRow(step);
    const to = range.at = this.grid.rowIndex();
    const [a, b] = [Math.min(range.from, to), Math.max(range.from, to)];
    this.zone.run(() => this.setSelected([...range.base, ...this.rows.slice(a, b + 1).map(this.rowKey)], true));
  }

  // ── 編輯 ──────────────────────────────

  private startEdit(rowKey: string, column: DataTableColumn<T>, typed?: string): void {
    // 同時只能有一個輸入框
    if (this.edit) this.commit(false);
    const row = this.rowOf(rowKey);
    if (!row) return;
    const cell = this.cellOf(column, row);
    const raw = cell.value ?? cell.text ?? '';
    const base = cell.inputType === 'number' ? normalizeNumber(raw) : raw;
    const draft = this.drafts.get(this.id(rowKey, column.key));
    this.edit = { rowKey, columnKey: column.key, base, text: typed ?? draft?.value ?? base, error: draft?.error, failed: draft?.value,
      name: `${this.labelOf(row)} ${column.label}`, number: cell.inputType === 'number' };
    this.touch(rowKey);
    this.busy = true;
    this.cdr.detectChanges();
    this.busy = false;
    const input = this.editor!;
    // 觸控裝置會跳出鍵盤：讓瀏覽器自己把輸入框捲到鍵盤上面
    input.focus({ preventScroll: !matchMedia('(pointer: coarse)').matches });
    if (typed === undefined) input.select();
    else input.setSelectionRange(input.value.length, input.value.length);
  }

  private onEditorKey(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.zone.run(() => this.undoEdit());
    } else if (e.key === 'Enter' || e.key === 'Tab') {
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      const back = e.shiftKey;
      const next = e.key === 'Enter' ? this.nextEditable(back ? -1 : 1) : this.neighbour(back ? -1 : 1);
      this.zone.run(() => {
        if (!this.commit(true)) return;
        // 頁面收到值就把焦點移走（例如跳出確認視窗）：不搶回來
        const now = document.activeElement;
        if (!now || now === document.body || this.host.nativeElement.contains(now)) this.grid.toCell(next.rowKey, next.columnKey);
      });
    } else {
      // 方向鍵、Home 這類留給輸入框自己用
      e.stopPropagation();
    }
  }

  /** 還原成原本的值：Esc，或儲存失敗時輸入框裡的還原鈕（觸控裝置沒有 Esc） */
  undoEdit(): void {
    const { rowKey, columnKey } = this.edit!;
    this.drafts.delete(this.id(rowKey, columnKey));
    this.closeEditor();
    this.grid.toCell(rowKey, columnKey);
  }

  private closeEditor(): void {
    if (this.edit) this.touch(this.edit.rowKey);
    this.edit = null;
    this.busy = true;
    this.cdr.detectChanges();
    this.busy = false;
  }

  /**
   * 送出輸入框的值。回傳 false＝頁面當場說失敗，而且焦點還在輸入框：留在原地讓使用者改。
   * stay：按鍵送出是 true；點到別的地方是 false，失敗也不把焦點搶回來
   */
  private commit(stay: boolean): boolean {
    const edit = this.edit!;
    const { text, name } = edit;
    const id = this.id(edit.rowKey, edit.columnKey);
    const value = edit.number ? normalizeNumber(text) : text;
    if (value === edit.base) {
      this.drafts.delete(id);
      this.closeEditor();
      return true;
    }
    // 剛剛就是這個值沒存成，使用者離開或那一列不見了：不再送一次，錯誤留在格子上。要重試就按 Enter
    if (!stay && edit.error && value === edit.failed) {
      this.drafts.set(id, { value, error: edit.error });
      this.dropDeadDrafts();
      this.closeEditor();
      return true;
    }
    const draft: Draft = { value };
    let now = true;
    let done = false;
    let failed = '';
    const complete = (error?: string | null): void => {
      if (done) return;
      done = true;
      if (now) {
        failed = error || '';
        return;
      }
      if (this.drafts.get(id) !== draft) return;
      this.zone.run(() => {
        if (error) this.drafts.set(id, { value, error });
        else this.drafts.delete(id);
        if (error) this.say(`${name}，儲存失敗：${error}`);
        this.dropDeadDrafts();
        this.touch(edit.rowKey);
      });
    };
    this.busy = true;
    this.cellCommit.emit({ rowKey: edit.rowKey, columnKey: edit.columnKey, value, complete });
    this.busy = false;
    now = false;
    if (failed) this.say(`${name}，儲存失敗：${failed}`);
    // 頁面當場把焦點移走（例如跳出說明視窗）、或把格子鎖住了：不留輸入框，錯誤改放在格子上
    if (failed && stay && document.activeElement === this.editor && this.canEdit(edit.rowKey, edit.columnKey)) {
      this.edit = { ...edit, error: failed, failed: value };
      this.touch(edit.rowKey);
      return false;
    }
    if (failed) this.drafts.set(id, { value, error: failed });
    else if (done) this.drafts.delete(id);
    else this.drafts.set(id, draft);
    this.dropDeadDrafts();
    this.closeEditor();
    return true;
  }

  private canEdit(rowKey: string, columnKey: string): boolean {
    const row = this.rowOf(rowKey);
    const column = this.columnOf(columnKey);
    const cell = row && column && this.cellOf(column, row);
    return this.interaction === 'cell' && cell?.kind === 'edit' && !cell.lockedReason;
  }

  /** 沒存成的值，格子後來變成不能改了：使用者沒辦法重試也沒辦法還原，直接拿掉，顯示頁面給的值 */
  private dropDeadDrafts(): void {
    this.drafts.forEach((draft, id) => {
      if (!draft.error) return;
      const [rowKey, columnKey] = id.split('\u0000');
      // 列暫時不在畫面上：留著，回來時還看得到
      if (this.interaction === 'cell' && (!this.rowOf(rowKey) || !this.columnOf(columnKey))) return;
      if (this.canEdit(rowKey, columnKey)) return;
      this.drafts.delete(id);
      this.touch(rowKey);
    });
  }

  /** 下一個（或上一個）可以改的格子，會跨列；沒有就留在原本那格 */
  private nextEditable(step: 1 | -1): { rowKey: string; columnKey: string } {
    const { rowKey, columnKey } = this.edit!;
    const cols = this.columns.length;
    const from = this.rows.findIndex((r) => this.rowKey(r) === rowKey) * cols + this.columns.findIndex((c) => c.key === columnKey);
    for (let i = from + step; i >= 0 && i < this.rows.length * cols; i += step) {
      const row = this.rows[Math.floor(i / cols)];
      const column = this.columns[i % cols];
      const view = this.viewOf(column, row);
      if (view.kind === 'edit' && view.operable) return { rowKey: this.rowKey(row), columnKey: column.key };
    }
    return { rowKey, columnKey };
  }

  private neighbour(step: 1 | -1): { rowKey: string; columnKey: string } {
    const { rowKey, columnKey } = this.edit!;
    const next = this.columns[this.columns.findIndex((c) => c.key === columnKey) + step];
    return { rowKey, columnKey: next?.key ?? columnKey };
  }
}
