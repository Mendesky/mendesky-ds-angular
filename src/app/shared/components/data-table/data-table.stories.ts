import type { Meta, StoryObj } from '@storybook/angular';
import {
  ButtonComponent, DataTableCellAction, DataTableCellCommit, DataTableCellDirective, DataTableColumn, DataTableComponent, LabelComponent,
  SortState, StatusKind,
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

// ── 可以操作 ──────────────────────────────────────

interface Task { id: string; name: string; team: string; status: StatusKind; due: string; budget: number; locked?: boolean; }

const tasks = (n = 3): Task[] => {
  const base: Omit<Task, 'id'>[] = [
    { name: '春季網站改版', team: '設計 2 人', status: 'done', due: '12/05', budget: 128000, locked: true },
    { name: '會員信箱整理', team: '內容 1 人', status: 'part', due: '12/18', budget: 36500 },
    { name: '倉庫盤點', team: '營運 3 人', status: 'empty', due: '12/22', budget: 8200 },
  ];
  return Array.from({ length: n }, (_, i) => ({ ...base[i % 3], id: `t${i}`, name: base[i % 3].name + (i > 2 ? ` ${i + 1}` : '') }));
};

const TASK_COLUMNS: DataTableColumn<Task>[] = [
  { key: 'name', label: '專案', minWidth: 11, sortable: true, cell: (r) => ({ text: r.name, subText: r.team }) },
  { key: 'status', label: '進度', minWidth: 8, cell: (r) => ({ status: r.status, text: LABEL[r.status], kind: 'toggle', todo: r.status !== 'done' }) },
  { key: 'due', label: '交件日', minWidth: 6, cell: (r) => ({ text: r.due, kind: 'edit', todo: r.status === 'empty' }) },
  {
    key: 'budget', label: '預算', align: 'end', minWidth: 8, sortable: true,
    cell: (r) => ({
      text: r.budget.toLocaleString('en-US'), value: String(r.budget), inputType: 'number', kind: 'edit',
      lockedReason: r.locked ? '專案已完成，不能再改預算' : undefined,
    }),
  },
  { key: 'close', label: '結案', minWidth: 6, cell: (r) => ({ text: '結案', kind: 'trigger', lockedReason: r.status === 'done' ? undefined : '完成後才能結案' }) },
];

const taskKey = (r: Task): string => r.id;
const taskLabel = (r: Task): string => r.name;

/** 不能用 selected、edit 這些名字：Storybook 會把 props 塞進元件，蓋掉元件自己的。
 * 像真的頁面一樣：0.6 秒後存好；負數當場說失敗；打 999 會在 0.6 秒後失敗 */
const taskProps = (rows: Task[], selected: string[] = []) => ({
  columns: TASK_COLUMNS, rowKey: taskKey, rowLabel: taskLabel, rows, picked: selected, log: '',
  actions: [{ key: 'done', label: '標記完成', count: 0 }, { key: 'due', label: '改交件日', count: 0 }]
    .map((a, i) => ({ ...a, count: i ? selected.length : rows.filter((r) => selected.includes(r.id) && r.status !== 'done').length })),
  applySelected(keys: string[]): void {
    const self = this as unknown as ReturnType<typeof taskProps>;
    self.picked = keys;
    self.actions = [
      { key: 'done', label: '標記完成', count: self.rows.filter((r) => keys.includes(r.id) && r.status !== 'done').length },
      { key: 'due', label: '改交件日', count: keys.length },
    ];
  },
  applyBatch(e: { key: string; rowKeys: string[] }): void {
    const self = this as unknown as ReturnType<typeof taskProps>;
    self.log = `批次 ${e.key}：${e.rowKeys.length} 筆`;
    if (e.key === 'done') self.rows = self.rows.map((r) => (e.rowKeys.includes(r.id) ? { ...r, status: 'done' as const } : r));
    self.applySelected([]);
  },
  applyAction(e: DataTableCellAction): void {
    const self = this as unknown as ReturnType<typeof taskProps>;
    self.log = `${e.columnKey}（${e.trigger}）：${e.rowKeys.length} 筆`;
    if (e.columnKey === 'status') self.rows = self.rows.map((r) => (e.rowKeys.includes(r.id) ? { ...r, status: 'done' as const } : r));
  },
  applyCommit(e: DataTableCellCommit): void {
    const self = this as unknown as ReturnType<typeof taskProps>;
    if (e.columnKey === 'budget' && !(Number(e.value) >= 0)) return e.complete('預算要是 0 以上的數字');
    setTimeout(() => {
      if (e.value === '999') return e.complete('連線中斷，請再試一次');
      self.rows = self.rows.map((r) => (r.id === e.rowKey ? { ...r, [e.columnKey]: e.columnKey === 'budget' ? Number(e.value) : e.value } : r));
      e.complete();
    }, 600);
  },
});

const TASK_TABLE = `<app-data-table ariaLabel="專案清單" interaction="cell" [selectable]="true" [columns]="columns" [rows]="rows" [rowKey]="rowKey"
  [rowLabel]="rowLabel" [selectedKeys]="picked" [batchActions]="actions" (selectedKeysChange)="applySelected($event)"
  (batchAction)="applyBatch($event)" (cellAction)="applyAction($event)" (cellCommit)="applyCommit($event)"></app-data-table>`;

export const Cells: Story = {
  name: '在格子裡操作',
  render: () => ({
    props: taskProps(tasks()) as object,
    template: `${TASK_TABLE}<p role="status" style="margin:12px 0 0;font-size:14px;color:var(--text\\/body)">{{ log }}</p>`,
    moduleMetadata: { imports },
  }),
};

export const Selection: Story = {
  name: '選取和批次',
  render: () => ({ props: taskProps(tasks(), ['t0', 't1']) as object, template: TASK_TABLE, moduleMetadata: { imports } }),
};

export const Rows: Story = {
  name: '焦點停在整列',
  render: () => ({
    props: taskProps(tasks()) as object,
    template: TASK_TABLE.replace('interaction="cell"', 'interaction="row"'),
    moduleMetadata: { imports },
  }),
};

export const CellStates: Story = {
  name: '格子的狀態',
  render: () => ({
    props: {
      rowKey: taskKey, rowLabel: taskLabel, rows: tasks(),
      columns: [
        TASK_COLUMNS[0],
        { key: 'todo', label: '該做的', cell: () => ({ text: '待確認', kind: 'toggle', todo: true }) },
        { key: 'dot', label: '只有狀態點', align: 'center', cell: () => ({ status: 'empty', ariaLabel: '未完成', kind: 'toggle', todo: true }) },
        { key: 'pending', label: '存檔中', cell: () => ({ text: '42,000', kind: 'edit', pending: true }) },
        { key: 'locked', label: '不能改', cell: () => ({ text: '128,000', kind: 'edit', lockedReason: '已經結案，不能再改' }) },
      ] as DataTableColumn<Task>[],
    },
    template: `<app-data-table ariaLabel="格子的狀態" interaction="cell" [columns]="columns" [rows]="rows" [rowKey]="rowKey" [rowLabel]="rowLabel"></app-data-table>`,
    moduleMetadata: { imports },
  }),
};

export const ManyCells: Story = {
  name: '很多列也能操作',
  render: () => ({
    props: {
      ...taskProps(tasks(204)),
      columns: [
        ...TASK_COLUMNS,
        ...Array.from({ length: 9 }, (_, i): DataTableColumn<Task> => ({
          key: `c${i}`, label: `階段 ${i + 1}`, minWidth: 6, align: 'center',
          cell: (r) => { const s = KINDS[(Number(r.id.slice(1)) + i) % 6]; return { status: s, ariaLabel: LABEL[s], kind: 'toggle' }; },
        })),
      ],
    } as object,
    template: `<div style="display:flex;flex-direction:column;height:420px;max-width:900px">${TASK_TABLE}</div>`,
    moduleMetadata: { imports },
  }),
};
