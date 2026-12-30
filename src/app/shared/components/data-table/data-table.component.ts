import { NgTemplateOutlet } from '@angular/common';
import {
  AfterContentInit, AfterViewChecked, AfterViewInit, ChangeDetectionStrategy, ChangeDetectorRef, Component, ContentChildren, DestroyRef,
  ElementRef, EventEmitter, Input, NgZone, OnChanges, Output, QueryList, SimpleChanges, TemplateRef, ViewChild, inject,
} from '@angular/core';
import { TooltipDirective } from '../../directives/tooltip/tooltip.directive';
import { EmptyStateComponent } from '../empty-state/empty-state.component';
import { SortHeaderComponent } from '../sort-header/sort-header.component';
import { SortState, nextSort } from '../sort-header/sort-header.model';
import { StatusDotComponent } from '../status-dot/status-dot.component';
import { DataTableCellContext, DataTableCellDirective } from './data-table-cell.directive';
import {
  DataTableBand, DataTableCell, DataTableColumn, DataTableDensity, DataTableLegendItem, DataTableState,
} from './data-table.model';

/** 表頭第一列的一格：一個群組，或一個不屬於群組的欄 */
interface HeaderCell<T> {
  /** 畫面重複用的識別字；群組可能拆成兩段，所以帶位置 */
  key: string;
  band?: DataTableBand;
  column?: DataTableColumn<T>;
  span: number;
}

/**
 * app-data-table — 資料表格（目前只有看的版本：排序、群組表頭、固定欄、橫向捲動、四種狀態）
 *
 * 元件只負責顯示。排序、篩選由頁面做好再把 rows 傳進來。
 *
 * 用法：
 *   <app-data-table ariaLabel="專案清單" [columns]="columns" [rows]="rows()" [rowKey]="rowKey"
 *     [state]="state()" [sort]="sort()" (sortChange)="sort.set($event)"></app-data-table>
 *
 * 結構：原生 <table>。外框自己捲動，頁面不橫捲；表頭固定在上方、第一欄固定在左側。
 * 外層是有固定高度的直向 flex 時，表格不會超出剩下的高度，在裡面捲動；最矮留表頭加一列。
 */
@Component({
  selector: 'app-data-table',
  standalone: true,
  imports: [NgTemplateOutlet, TooltipDirective, EmptyStateComponent, SortHeaderComponent, StatusDotComponent],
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

  @ContentChildren(DataTableCellDirective) private cellTemplates!: QueryList<DataTableCellDirective>;
  @ViewChild('frame') private frameEl!: ElementRef<HTMLElement>;
  @ViewChild('scroller') private scrollerEl?: ElementRef<HTMLElement>;
  @ViewChild('table') private tableEl!: ElementRef<HTMLTableElement>;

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

  readonly trackRow = (row: T): string => this.rowKey(row);

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['columns'] || changes['bands']) this.buildHeader();
    if (changes['state'] || changes['rows']) {
      this.announce();
      this.catchFocus ||= !!this.host.nativeElement.querySelector('.dt-message')?.contains(document.activeElement);
    } else if (changes['emptyMessage'] && this.lastView === 'empty' && this.statusText) {
      this.statusText = this.emptyMessage;
    }
    if (changes['ariaLabel'] && this.scrollerEl) this.measure();
  }

  ngAfterContentInit(): void {
    this.readTemplates();
    this.cellTemplates.changes.subscribe(() => {
      this.readTemplates();
      this.cdr.markForCheck();
    });
  }

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      const scroller = this.scrollerEl!.nativeElement;
      const measure = (): void => this.measure();
      const reveal = (e: FocusEvent): void => this.reveal(e.target as HTMLElement);
      scroller.addEventListener('scroll', measure, { passive: true });
      // 焦點離開外框後再量一次：不用捲了就拿掉 tabindex
      scroller.addEventListener('blur', measure);
      scroller.addEventListener('focusin', reveal);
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
      });
    });
  }

  ngAfterViewChecked(): void {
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
      const head = this.tableEl.nativeElement.tHead;
      const t = target.getBoundingClientRect();
      const box = s.getBoundingClientRect();
      const pinned = this.frameEl.nativeElement.classList.contains('dt-frame--pin') && !cell.classList.contains('dt-pin');
      const pin = pinned ? (head?.querySelector<HTMLElement>('.dt-pin')?.offsetWidth ?? 0) : 0;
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
    if (x || y) {
      s.setAttribute('tabindex', '0');
      s.setAttribute('role', 'region');
      s.setAttribute('aria-label', `${this.ariaLabel}，可捲動`);
    } else if (document.activeElement !== s) {
      // 焦點還在外框上時先留著，拿掉會讓焦點掉到頁面上；下次量再拿
      ['tabindex', 'role', 'aria-label'].forEach((name) => s.removeAttribute(name));
    }
    const first = this.tableEl.nativeElement.tHead?.rows[0]?.cells[0];
    const pin = !!first && first.offsetWidth <= s.clientWidth / 2;
    frame.classList.toggle('dt-frame--pin', pin);
    frame.classList.toggle('dt-frame--scrolled', x && s.scrollLeft > 0);
    frame.classList.toggle('dt-frame--more', x && s.scrollLeft + s.clientWidth < s.scrollWidth - 1);
    frame.style.setProperty('--dt-scrollbar-y', `${s.offsetWidth - s.clientWidth}px`);
    frame.style.setProperty('--dt-scrollbar-x', `${s.offsetHeight - s.clientHeight}px`);
  }
}
