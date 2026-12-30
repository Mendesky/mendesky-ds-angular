import type { Meta, StoryObj } from '@storybook/angular';
import {
  ButtonComponent, DataTableCellDirective, DataTableColumn, DataTableComponent, LabelComponent, SortState, StatusKind,
} from '../../../../index';

interface Item {
  id: string;
  name: string;
  code: string;
  progress: StatusKind;
  review: StatusKind;
  due: string;
  count: number;
  note: string;
}

const LABEL: Record<StatusKind, string> = {
  done: '完成', part: '部分完成', empty: '未完成', warn: '需注意', fail: '失敗', na: '不適用',
};
const KINDS: StatusKind[] = ['done', 'part', 'empty', 'warn', 'fail', 'na'];

const items = (n: number): Item[] => Array.from({ length: n }, (_, i) => ({
  id: `r${i}`,
  name: `範例項目 ${String(i + 1).padStart(2, '0')}`,
  code: `A-${1001 + i}`,
  progress: KINDS[i % 6],
  review: KINDS[(i * 5 + 2) % 6],
  due: `2027/0${(i % 9) + 1}/${10 + (i % 18)}`,
  count: (i * 7919) % 100000,
  note: i % 3 ? '一般' : '這一段備註比較長，欄位放不下時用刪節號，滑過看全文',
}));

const COLUMNS: DataTableColumn<Item>[] = [
  { key: 'name', label: '名稱', minWidth: 10, sortable: true, cell: (r) => ({ text: r.name, subText: r.code }) },
  { key: 'progress', label: '進度', minWidth: 7, cell: (r) => ({ status: r.progress, text: LABEL[r.progress], tone: r.progress === 'fail' ? 'error' : r.progress === 'warn' ? 'warning' : 'default' }) },
  { key: 'review', label: '覆核', align: 'center', cell: (r) => ({ status: r.review, ariaLabel: `覆核：${LABEL[r.review]}` }) },
  { key: 'due', label: '預計完成日', labelBreaks: ['預計', '完成日'], sortable: true },
  { key: 'count', label: '數量', align: 'end', sortable: true, defaultSortDir: 'desc', cell: (r) => ({ text: r.count.toLocaleString() }) },
  { key: 'note', label: '備註', maxWidth: 14, cell: (r) => ({ text: r.note, tone: 'muted' }) },
];

/** 只有一行的名稱欄，給列高 S 用 */
const NAME: DataTableColumn<Item> = { ...COLUMNS[0], cell: undefined };

const rowKey = (r: Item): string => r.id;
const imports = [DataTableComponent, DataTableCellDirective, ButtonComponent, LabelComponent];

const meta: Meta<DataTableComponent<Item>> = {
  title: '展示元件/Data Table',
  id: 'data-table',
  component: DataTableComponent,
  tags: ['autodocs'],
  argTypes: {
    state: { control: 'select', options: ['ready', 'loading', 'empty', 'error'], description: '目前的狀態' },
    density: { control: 'select', options: ['S', 'M', 'L'], description: '列高 36、44、52 px' },
  },
};

export default meta;
type Story = StoryObj<DataTableComponent<Item>>;

// ── 基本：點欄名真的會排 ───────────────────────────────
export const Default: Story = {
  name: '基本用法（可排序）',
  render: () => ({
    props: {
      columns: COLUMNS, rowKey, rows: items(6), sort: null as SortState | null,
      // 不能叫 onSort：Storybook 會把 props 塞進元件，蓋掉元件自己的同名方法
      applySort(next: SortState): void {
        const self = this as unknown as { rows: Item[]; sort: SortState | null };
        const key = next.key as keyof Item;
        const sign = next.dir === 'asc' ? 1 : -1;
        self.sort = next;
        self.rows = [...self.rows].sort((a, b) => (a[key] > b[key] ? sign : a[key] < b[key] ? -sign : 0));
      },
    },
    template: `<app-data-table ariaLabel="範例清單" [columns]="columns" [rows]="rows" [rowKey]="rowKey" [sort]="sort" (sortChange)="applySort($event)"></app-data-table>`,
    moduleMetadata: { imports },
  }),
};

// ── 群組表頭、固定欄、橫向捲動、圖例 ─────────────────────
export const Bands: Story = {
  name: '群組表頭與橫向捲動',
  render: () => ({
    props: {
      rowKey, rows: items(30),
      bands: [{ key: 'a', label: '第一階段' }, { key: 'b', label: '第二階段' }],
      legend: KINDS.map((status) => ({ status, label: LABEL[status] })),
      columns: [
        NAME,
        ...['a', 'b'].flatMap((band) => ['準備', '送出', '回覆', '確認'].map((label, i): DataTableColumn<Item> => ({
          key: `${band}${i}`, band, label, minWidth: 7, align: 'center',
          cell: (r) => { const s = KINDS[(Number(r.id.slice(1)) + i) % 6]; return { status: s, ariaLabel: LABEL[s] }; },
        }))),
        COLUMNS[4],
      ],
    },
    template: `
      <div style="display:flex;flex-direction:column;height:360px;max-width:720px;">
        <app-data-table ariaLabel="各階段進度" density="S" [columns]="columns" [rows]="rows" [rowKey]="rowKey" [bands]="bands" [legend]="legend"></app-data-table>
      </div>`,
    moduleMetadata: { imports },
  }),
};

export const Density: Story = {
  name: '列高 S、M、L',
  render: () => ({
    // 名稱的第二行只有 L 有：S 只適合一行
    props: { columns: COLUMNS.slice(0, 5), single: [NAME, ...COLUMNS.slice(1, 5)], rowKey, rows: items(2) },
    template: `
      <div style="display:flex;flex-direction:column;gap:24px;">
        <app-data-table ariaLabel="列高 S" density="S" [columns]="single" [rows]="rows" [rowKey]="rowKey"></app-data-table>
        <app-data-table ariaLabel="列高 M" density="M" [columns]="single" [rows]="rows" [rowKey]="rowKey"></app-data-table>
        <app-data-table ariaLabel="列高 L" density="L" [columns]="columns" [rows]="rows" [rowKey]="rowKey"></app-data-table>
      </div>`,
    moduleMetadata: { imports },
  }),
};

export const CustomCell: Story = {
  name: '自訂格子內容',
  render: () => ({
    props: { columns: [COLUMNS[0], { key: 'tag', label: '分類' }, COLUMNS[4]], rowKey, rows: items(3) },
    template: `
      <app-data-table ariaLabel="自訂格子" [columns]="columns" [rows]="rows" [rowKey]="rowKey">
        <ng-template appDataTableCell="tag" let-row><app-label [text]="row.code"></app-label></ng-template>
      </app-data-table>`,
    moduleMetadata: { imports },
  }),
};

export const Loading: Story = {
  name: '載入中',
  render: () => ({
    props: { columns: COLUMNS, rowKey },
    template: `<app-data-table ariaLabel="載入中的清單" state="loading" [columns]="columns" [rows]="[]" [rowKey]="rowKey"></app-data-table>`,
    moduleMetadata: { imports },
  }),
};

export const Empty: Story = {
  name: '沒有資料',
  render: () => ({
    props: { columns: COLUMNS, rowKey },
    template: `
      <app-data-table ariaLabel="沒有資料的清單" [columns]="columns" [rows]="[]" [rowKey]="rowKey" emptyMessage="找不到符合條件的項目">
        <app-button tableEmptyActions variant="outlined" color="neutral" size="S" text="清除條件"></app-button>
      </app-data-table>`,
    moduleMetadata: { imports },
  }),
};

export const LoadError: Story = {
  name: '載入失敗',
  render: () => ({
    props: { columns: COLUMNS, rowKey, onRetry: () => undefined },
    template: `<app-data-table ariaLabel="載入失敗的清單" state="error" errorTitle="清單載入失敗" errorDescription="請確認網路後再試一次" [columns]="columns" [rows]="[]" [rowKey]="rowKey" (retry)="onRetry()"></app-data-table>`,
    moduleMetadata: { imports },
  }),
};

// ── 204 列：看捲動順不順 ────────────────────────────────
export const ManyRows: Story = {
  name: '204 列',
  render: () => ({
    props: { columns: COLUMNS, rowKey, rows: items(204) },
    template: `
      <div style="display:flex;flex-direction:column;height:400px;">
        <app-data-table ariaLabel="很多列的清單" [columns]="columns" [rows]="rows" [rowKey]="rowKey"></app-data-table>
      </div>`,
    moduleMetadata: { imports },
  }),
};
