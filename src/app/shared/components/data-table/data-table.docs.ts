import type { ComponentApi } from '../../../../docs/component-doc';

export const dataTableDoc: ComponentApi = {
  id: 'data-table',
  selector: 'app-data-table',
  summary: 'ariaLabel（必填）· [columns]（必填）· [rows] · [rowKey]（必填）· state: ready|loading|empty|error · density: S|M|L · [sort] · [bands] · loadingRows · emptyMessage · errorTitle errorDescription [retrying] · [legend] · interaction: none|row|cell · [rowLabel] · selectable · [selectedKeys] · [batchActions] · unit · (sortChange) · (retry) · (selectedKeysChange) · (batchAction) · (cellAction) · (cellCommit) · (escape)',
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
    { name: 'interaction', type: "'none' | 'row' | 'cell'", default: "'none'", desc: 'none 只看；row 焦點停在整列；cell 可以進到一格操作。row、cell 整張表只有一個 Tab 停留點' },
    { name: 'rowLabel', type: '(row: T) => string', desc: '每一列的名稱，報讀整列和勾選框用。沒給就用第一欄的文字' },
    { name: 'selectable', type: 'boolean', default: 'false', desc: '顯示勾選欄，固定在最左邊' },
    { name: 'selectedKeys', type: 'readonly string[]', default: '[]', desc: '選取的列（rowKey）。不在 rows 裡的不算進筆數，也不會送進批次' },
    { name: 'batchActions', type: 'readonly DataTableBatchAction[]', default: '[]', desc: '批次列的按鈕 { key, label, count }。count 是真的會改到幾筆，頁面自己算；0 就不出現' },
    { name: 'unit', type: 'string', default: "'筆'", desc: '「已選 2 筆」的單位' },
    { name: '(sortChange)', type: 'EventEmitter<SortState>', desc: '點了可以排序的欄名，送出新的排序。頁面排好再傳回 rows 和 sort', isOutput: true },
    { name: '(retry)', type: 'EventEmitter<void>', desc: '載入失敗時按了重試。有接這個事件才會出現重試鈕', isOutput: true },
    { name: '(selectedKeysChange)', type: 'EventEmitter<string[]>', desc: '選取改變，送出全部選取的 rowKey', isOutput: true },
    { name: '(batchAction)', type: 'EventEmitter<DataTableBatchEvent>', desc: '按了批次按鈕，送出 { key, rowKeys }', isOutput: true },
    { name: '(cellAction)', type: 'EventEmitter<DataTableCellAction>', desc: '啟動了一格，送出 { rowKey, columnKey, trigger, rowKeys, anchor }。這一列有選取時 rowKeys 是全部選取的列；anchor 給浮動面板定位', isOutput: true },
    { name: '(cellCommit)', type: 'EventEmitter<DataTableCellCommit>', desc: '改完一格，送出 { rowKey, columnKey, value, complete }。存完一定要呼叫 complete()，失敗時呼叫 complete(原因)', isOutput: true },
    { name: '(escape)', type: 'EventEmitter<void>', desc: '在整列上按 Esc，而且沒有選取', isOutput: true },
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
      label: '在格子裡操作',
      code: `<app-data-table ariaLabel="專案清單" interaction="cell" [selectable]="true" [columns]="columns" [rows]="rows()" [rowKey]="rowKey"
  [rowLabel]="rowLabel" [selectedKeys]="selected()" (selectedKeysChange)="selected.set($event)" [batchActions]="batch()"
  (batchAction)="runBatch($event)" (cellAction)="open($event)" (cellCommit)="save($event)"></app-data-table>

columns: DataTableColumn<Project>[] = [
  { key: 'name', label: '名稱', minWidth: 12 },
  { key: 'progress', label: '進度', cell: (p) => ({ status: p.status, text: p.statusText, kind: 'toggle', todo: !p.done }) },
  { key: 'amount', label: '數量', align: 'end',
    cell: (p) => ({ text: p.amountText, value: String(p.amount), inputType: 'number', kind: 'edit', lockedReason: p.closed ? '已結案，不能再改' : undefined }) },
];
rowLabel = (p: Project) => p.name;

save(e: DataTableCellCommit) {
  this.api.update(e.rowKey, e.columnKey, e.value).subscribe({
    next: (saved) => { this.replaceRow(saved); e.complete(); },
    error: () => e.complete('連線中斷，請再試一次'),
  });
}`,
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
    '可以操作的格子在 `cell` 多回傳：`kind`（`view` 只看、`edit` 在格子裡改、`toggle` 直接切換、`popover`、`menu`、`trigger`）；`todo` 現在該做的，文字加點狀底線；`lockedReason` 不能改的原因，會顯示鎖頭；`pending` 存檔中；`value`、`inputType` 是編輯時的值和型別。',
    '`popover`、`menu` 按 Enter 或空白鍵都會開；`trigger` 用在會離開這張表的動作（開視窗、換頁），只有 Enter 會開，空白鍵提示「按 Enter 開啟」。',
    '編輯：Enter 存好並移到下一個能改的格子，Tab 存好移到右邊，Esc 還原，點到別的地方也會存。值沒變不會送。數字欄送出的是去掉千分位的半形字串。觸控裝置的輸入框右邊有還原鈕，等於 Esc。',
    '直接打字：數字欄用打的數字取代原本的值；文字欄只打開輸入框並選取原本的字，第一個鍵不會輸入，注音才接得上。',
    '編輯到一半那一列不見了（換頁、篩掉），打好的值會照樣送出 `(cellCommit)`。載入中會先留著，資料回來時接著改。',
    '存好之後，先把新的值放進 `rows`，再呼叫 `complete()`。順序反過來，格子會閃一下舊的值。',
    '儲存失敗：值留在格子上，紅框加錯誤提示，報讀會念出是哪一列哪一欄。頁面不要再自己跳提示。只有一個例外：失敗時那一列已經不在 `rows` 裡，畫面上沒有地方顯示，頁面要自己通知。',
    '沒存成的值，格子後來變成不能改（`lockedReason`、`kind` 改了）時會拿掉，顯示 `rows` 的值。',
    'iPhone 的數字鍵盤沒有負號。會用到負數的欄位用 `inputType: \'text\'`，頁面自己檢查格式。',
    '`interaction` 是 `cell` 時，自訂內容裡不要放按鈕、連結、輸入框：鍵盤走不到。要操作的欄位用 `kind`，不要用自訂內容：鎖頭、存檔中、待處理的底線、剛改的值都不會出現在自訂內容裡。有自訂內容的表格每次更新都會重算全部的列，列多時少用。',
    '`cell` 的結果只由那一列的資料決定，`pending` 也要寫在那一列裡。用到別的變數或 signal 時，那個變數變了要給新的 `rows` 或 `columns`，不然畫面不會更新（可以操作的表格只重畫有變的列）。',
    'DataTableColumn 的欄位：`key`、`label` 必填；`labelBreaks` 欄名可以換行的地方；`band` 屬於哪個群組；`minWidth`、`maxWidth` 單位 rem；`align`；`sortable`、`defaultSortDir`；`cell` 傳回 `{ text, subText, status, tone, ariaLabel }`，沒給就顯示資料的同名欄位。',
    '`rowKey` 和 `cell` 寫成元件的屬性，不要在樣板裡現寫函式。',
    '要讓表格不超出剩下的高度、只捲動表格本身：外層用有固定高度的直向 flex，表格是它的直接子元素。列很少時表格不會撐高；外層很矮時最矮留表頭加一列。',
    '數字、日期不會從中間斷行，欄位放不下時表格橫向捲動。中文可以在任何一個字換行，窄畫面會折成很多行，文字欄要給 `minWidth`。',
    '焦點在「清除條件」或重試鈕上、按了之後那一塊消失時，焦點移到表格外框。頁面自己把焦點移到別的地方時不搶。',
    '匯入時 `DataTableCellDirective` 要一起加進 imports，不然自訂的內容不會出現，也不會報錯。',
  ],
};
