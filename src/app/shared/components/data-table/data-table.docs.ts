import type { ComponentApi } from '../../../../docs/component-doc';

export const dataTableDoc: ComponentApi = {
  id: 'data-table',
  selector: 'app-data-table',
  summary: 'ariaLabel（必填）· [columns]（必填）· [rows] · [rowKey]（必填）· state: ready|loading|empty|error · density: S|M|L · [sort] · [bands] · loadingRows · emptyMessage · errorTitle errorDescription [retrying] · [legend] · (sortChange) · (retry)',
  props: [
    { name: 'ariaLabel', type: 'string', desc: '表格的報讀名稱，必填' },
    { name: 'columns', type: 'readonly DataTableColumn<T>[]', desc: '欄位設定，必填，欄位見下方說明。改內容時給新的陣列' },
    { name: 'rows', type: 'readonly T[]', default: '[]', desc: '已經排序、篩選好的資料；元件不會自己排' },
    { name: 'rowKey', type: '(row: T) => string', desc: '每一列固定的識別碼，必填。不要用順序，資料更新時才認得出同一列' },
    { name: 'state', type: "'ready' | 'loading' | 'empty' | 'error'", default: "'ready'", desc: '目前的狀態。ready 但沒有資料時，畫面跟 empty 一樣' },
    { name: 'density', type: "'S' | 'M' | 'L'", default: "'M'", desc: '列高 36、44、52 px。觸控裝置上 S 也是 44。S 只適合一行：有第二行時會撐高到 43' },
    { name: 'sort', type: 'SortState | null', default: 'null', desc: '目前的排序，型別跟 app-sort-header 相同' },
    { name: 'bands', type: 'readonly DataTableBand[]', default: '[]', desc: '群組表頭 { key, label }，欄位用 band 指定屬於哪一組' },
    { name: 'loadingRows', type: 'number', default: '5', desc: '載入中畫幾列骨架' },
    { name: 'emptyMessage', type: 'string', default: "'目前無資料'", desc: '沒有資料時的說明' },
    { name: 'errorTitle', type: 'string', default: "'載入失敗'", desc: '載入失敗的標題' },
    { name: 'errorDescription', type: 'string', default: "''", desc: '載入失敗的說明，寫下一步怎麼做' },
    { name: 'retrying', type: 'boolean', default: 'false', desc: '按了重試、還在等結果' },
    { name: 'legend', type: 'readonly DataTableLegendItem[]', default: '[]', desc: '表尾的狀態圖例 { status, label }，只列這張表會出現的狀態' },
    { name: '(sortChange)', type: 'EventEmitter<SortState>', desc: '點了可以排序的欄名，送出新的排序。頁面排好再傳回 rows 和 sort', isOutput: true },
    { name: '(retry)', type: 'EventEmitter<void>', desc: '載入失敗時按了重試。有接這個事件才會出現重試鈕', isOutput: true },
  ],
  usage: [
    {
      label: '基本用法',
      code: `<app-data-table ariaLabel="專案清單" [columns]="columns" [rows]="rows()" [rowKey]="rowKey"
  [state]="state()" [sort]="sort()" (sortChange)="sort.set($event)" (retry)="load()"></app-data-table>

columns: DataTableColumn<Project>[] = [
  { key: 'name', label: '名稱', minWidth: 12, sortable: true },
  { key: 'progress', label: '進度', cell: (p) => ({ status: p.status, text: p.statusText }) },
  { key: 'amount', label: '數量', align: 'end', sortable: true, defaultSortDir: 'desc' },
];
rowKey = (p: Project) => p.id;`,
    },
    {
      label: '自訂一欄的內容',
      code: `<app-data-table ariaLabel="專案清單" [columns]="columns" [rows]="rows()" [rowKey]="rowKey">
  <ng-template appDataTableCell="owner" let-row>
    <app-avatar [text]="row.owner"></app-avatar>
  </ng-template>
</app-data-table>`,
    },
    {
      label: '沒有資料時放按鈕',
      code: `<app-data-table ariaLabel="專案清單" [columns]="columns" [rows]="[]" [rowKey]="rowKey" emptyMessage="找不到符合條件的專案">
  <app-button tableEmptyActions variant="outlined" size="S" text="清除條件" (btnClick)="clear()"></app-button>
</app-data-table>`,
    },
  ],
  usageNotes: [
    'DataTableColumn 的欄位：`key`、`label` 必填；`labelBreaks` 欄名可以換行的地方；`band` 屬於哪個群組；`minWidth`、`maxWidth` 單位 rem；`align`；`sortable`、`defaultSortDir`；`cell` 傳回 `{ text, subText, status, tone, ariaLabel }`，沒給就顯示資料的同名欄位。',
    '`rowKey` 和 `cell` 寫成元件的屬性，不要在樣板裡現寫函式。',
    '要讓表格不超出剩下的高度、只捲動表格本身：外層用有固定高度的直向 flex，表格是它的直接子元素。列很少時表格不會撐高；外層很矮時最矮留表頭加一列。',
    '數字、日期不會從中間斷行，欄位放不下時表格橫向捲動。中文可以在任何一個字換行，窄畫面會折成很多行，文字欄要給 `minWidth`。',
    '焦點在「清除條件」或重試鈕上、按了之後那一塊消失時，焦點移到表格外框。頁面自己把焦點移到別的地方時不搶。',
    '匯入時 `DataTableCellDirective` 要一起加進 imports，不然自訂的內容不會出現，也不會報錯。',
  ],
};
