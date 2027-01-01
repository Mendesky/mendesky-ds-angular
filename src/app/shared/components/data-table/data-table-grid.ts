/**
 * 可以操作的表格：鍵盤焦點的規則。只處理「焦點在哪、按鍵要做什麼」，不碰 Angular；
 * 畫面、選取、編輯在 data-table.component.ts。
 *
 * 整張表只有一個 Tab 停留點：能停的東西平常都是 tabindex="-1"，只有目前那一個是 0。
 * 直接改 DOM，不經過樣板：按住方向鍵時每一下都會進來，列很多時不能每次重算整張表。
 */
export interface GridPosition {
  area: 'head' | 'body';
  rowKey: string | null;
  /** 欄的識別字；null＝停在整列（表頭則是全選框） */
  columnKey: string | null;
}

export interface GridHost {
  table: HTMLTableElement;
  rowKeys: () => string[];
  /** 不含勾選欄 */
  columnKeys: () => string[];
  selectable: () => boolean;
  cellMode: () => boolean;
}

/** 勾選欄在表頭裡的代號 */
const SELECT = null;

export class DataTableGrid {
  position: GridPosition = { area: 'body', rowKey: null, columnKey: null };
  private stop: HTMLElement | null = null;

  constructor(private readonly host: GridHost) {}

  private get offset(): number { return this.host.selectable() ? 1 : 0; }

  /** 目前這一列的順序；列不在了就是第一列 */
  rowIndex(): number {
    const keys = this.host.rowKeys();
    const i = this.position.rowKey === null ? 0 : keys.indexOf(this.position.rowKey);
    return i >= 0 ? i : 0;
  }

  row(index: number): HTMLTableRowElement | null {
    return this.host.table.tBodies[0]?.rows[index] ?? null;
  }

  cell(rowIndex: number, columnKey: string): HTMLElement | null {
    const c = this.host.columnKeys().indexOf(columnKey);
    return c < 0 ? null : this.row(rowIndex)?.cells[c + this.offset] ?? null;
  }

  /** 表頭能停的東西，由左到右：全選框、每一欄（可以排序的停在按鈕上） */
  private head(): { key: string | null; el: HTMLElement }[] {
    const out: { key: string | null; el: HTMLElement }[] = [];
    const add = (key: string | null, th: HTMLElement | null): void => {
      const el = th?.querySelector<HTMLButtonElement>('button') ?? th;
      // 停用的全選框（沒有資料時）停不到，留著會讓整張表沒有 Tab 停留點
      if (el && !(el as HTMLButtonElement).disabled) out.push({ key, el });
    };
    const ths = Array.from(this.host.table.tHead?.querySelectorAll<HTMLElement>('th[data-dt-col], td[data-dt-select]') ?? []);
    if (this.host.selectable()) add(SELECT, ths.find((t) => t.hasAttribute('data-dt-select')) ?? null);
    for (const key of this.host.columnKeys()) add(key, ths.find((t) => t.dataset['dtCol'] === key) ?? null);
    return out;
  }

  /** 目前該停的元素。沒有資料列時停在表頭第一個能按的 */
  element(): HTMLElement | null {
    const { area, rowKey, columnKey } = this.position;
    const keys = this.host.rowKeys();
    // 用資料判斷有沒有列，不看畫面：載入中畫面上的列是骨架，不能停
    if (area === 'head' || !keys.length) {
      const head = this.head();
      const found = (area === 'head' ? head.find((h) => h.key === columnKey) : undefined) ?? head.find((h) => h.el instanceof HTMLButtonElement);
      // 停著的那一欄被拿掉、又沒有別的能按：有資料就回到列上
      if (found || !keys.length) return found?.el ?? null;
    }
    const known = rowKey !== null && keys.includes(rowKey);
    const i = this.rowIndex();
    // 原本那一列不在了：停在第一列，不停在格子
    return (known && columnKey !== null && this.host.cellMode() ? this.cell(i, columnKey) : null) ?? this.row(i);
  }

  /** 把唯一的 Tab 停留點放到目前的位置。畫面重畫之後、焦點移動之後都要叫 */
  sync(): void {
    const next = this.element();
    if (this.stop && this.stop !== next) this.stop.setAttribute('tabindex', '-1');
    if (next && next.getAttribute('tabindex') !== '0') next.setAttribute('tabindex', '0');
    this.stop = next;
  }

  focus(): void {
    this.sync();
    const el = this.stop;
    if (!el) return;
    el.focus({ preventScroll: true });
    // 整列比畫面寬：只看第一欄捲上下，不要左右捲；被表頭、固定欄蓋住的距離由 scroll-margin 留
    const target = el instanceof HTMLTableRowElement ? el.cells[this.offset] ?? el : el.closest<HTMLElement>('th, td') ?? el;
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  /** 焦點落在表格裡的某個東西：記住位置。回傳 false＝不是列、格子、表頭 */
  locate(target: HTMLElement): GridPosition | null {
    const { table } = this.host;
    const row = target.closest('tr');
    if (!row || !table.contains(row)) return null;
    if (table.tHead?.contains(row)) {
      const th = target.closest<HTMLElement>('th, td');
      if (!th) return null;
      if (th.hasAttribute('data-dt-select')) return { area: 'head', rowKey: null, columnKey: SELECT };
      const key = th.dataset['dtCol'];
      return key === undefined ? null : { area: 'head', rowKey: null, columnKey: key };
    }
    const r = Array.prototype.indexOf.call(table.tBodies[0]?.rows ?? [], row);
    const rowKey = this.host.rowKeys()[r];
    if (rowKey === undefined) return null;
    const td = target.closest<HTMLTableCellElement>('th, td');
    const c = td ? td.cellIndex - this.offset : -1;
    const columnKey = this.host.cellMode() && c >= 0 ? this.host.columnKeys()[c] ?? null : null;
    return { area: 'body', rowKey, columnKey };
  }

  // ── 移動 ──────────────────────────────

  /** 上下換列。從第一列往上到表頭；回傳有沒有動 */
  moveRow(step: number | 'first' | 'last'): boolean {
    const keys = this.host.rowKeys();
    if (!keys.length) return false;
    const now = this.rowIndex();
    const next = step === 'first' ? 0 : step === 'last' ? keys.length - 1 : now + step;
    if (next < 0) {
      const head = this.head();
      if (!head.length) return false;
      const col = this.position.columnKey;
      this.position = { area: 'head', rowKey: null, columnKey: (head.find((h) => col !== null && h.key === col) ?? head[0]).key };
    } else if (next >= keys.length) {
      return false;
    } else {
      this.position = { area: 'body', rowKey: keys[next], columnKey: this.position.columnKey };
    }
    this.focus();
    return true;
  }

  moveColumn(step: number | 'first' | 'last'): boolean {
    const keys = this.position.area === 'head' ? this.head().map((h) => h.key) : this.host.columnKeys();
    const now = keys.indexOf(this.position.columnKey as string);
    const next = step === 'first' ? 0 : step === 'last' ? keys.length - 1 : now + step;
    if (next < 0 || next >= keys.length) return false;
    this.position = { ...this.position, columnKey: keys[next] };
    this.focus();
    return true;
  }

  /** 表頭按 ↓：回到第一列 */
  toBody(): void {
    const first = this.host.rowKeys()[0];
    if (first === undefined) return;
    this.position = { area: 'body', rowKey: first, columnKey: null };
    this.focus();
  }

  toRow(): void {
    this.position = { ...this.position, columnKey: null };
    this.focus();
  }

  toCell(rowKey: string, columnKey: string): void {
    this.position = { area: 'body', rowKey, columnKey };
    this.focus();
  }
}

/** 全形數字與符號轉半形，拿掉逗號和空白 */
export function normalizeNumber(value: string): string {
  return value.normalize('NFKC').replace(/[,\s]/g, '').replace(/[−–—]/g, '-');
}
