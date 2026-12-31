import type { StatusKind } from '../status-dot/status-dot.component';

/** 格子的文字顏色。不能只靠顏色分辨，一定要有文字或狀態點 */
export type DataTableTone = 'default' | 'muted' | 'info' | 'warning' | 'error';

/** 由頁面告訴表格現在是哪一種狀態 */
export type DataTableState = 'ready' | 'loading' | 'empty' | 'error';

/** 列高：S 36、M 44、L 52（px）；觸控裝置至少 44。S 只適合一行，有第二行時會撐高到 43 */
export type DataTableDensity = 'S' | 'M' | 'L';

/** 怎麼操作：none＝只看；row＝焦點停在整列；cell＝焦點可以進到一格 */
export type DataTableInteraction = 'none' | 'row' | 'cell';

/**
 * 一格按下去做什麼（interaction 是 cell 時才有作用）：
 * view＝沒有動作；edit＝在格子裡改字；toggle＝馬上記錄；popover、menu＝打開浮層、選單；
 * trigger＝會離開這張表的動作（打開確認視窗、換頁），只接受 Enter 和點擊，按空白鍵不動作，避免誤觸
 */
export type DataTableCellKind = 'view' | 'edit' | 'toggle' | 'popover' | 'menu' | 'trigger';

/** 一格的內容 */
export interface DataTableCell {
  /** 第一行 */
  text?: string;
  /** 第二行，放補充 */
  subText?: string;
  /** 在文字前面畫狀態點 */
  status?: StatusKind;
  /** 第一行文字的顏色 */
  tone?: DataTableTone;
  /** 只有狀態點、沒有文字的格子必填，報讀軟體念這一句 */
  ariaLabel?: string;
  /** 按下去做什麼，預設 view */
  kind?: DataTableCellKind;
  /** 現在該做的：字下面加點狀底線，按 Enter 進格子時優先停在這裡 */
  todo?: boolean;
  /** 有值就是不能改：前面加鎖，滑過或鍵盤停到時顯示這句原因 */
  lockedReason?: string;
  /** 存檔中：轉圈，暫時不能操作。格子裡改字的存檔由元件自己顯示，這個給 toggle、popover 這類用；要寫在那一列的資料裡 */
  pending?: boolean;
  /** kind 是 edit 時，輸入框裡的值；沒給就用 text */
  value?: string;
  /** kind 是 edit 時的輸入種類。number：全形數字轉半形、拿掉逗號，手機出現數字鍵盤 */
  inputType?: 'text' | 'number';
}

/** 啟動了一格（toggle、popover、menu、trigger） */
export interface DataTableCellAction {
  rowKey: string;
  columnKey: string;
  trigger: 'enter' | 'space' | 'click';
  /** 要套用的列：這一列有被選取時是全部選取的列，沒有就只有這一列 */
  rowKeys: string[];
  /** 這一格，給浮層定位；浮層關掉後把焦點還給它 */
  anchor: HTMLElement;
}

/** 改完一格 */
export interface DataTableCellCommit {
  rowKey: string;
  columnKey: string;
  value: string;
  /**
   * 一定要呼叫，不然這一格會一直是存檔中。
   * 成功：先更新 rows，再呼叫 complete()。失敗：complete('原因')，輸入的值會留著。
   * 失敗時那一列已經不在 rows 裡（換頁、篩掉）：畫面上沒有地方顯示原因，頁面要自己通知使用者。
   */
  complete: (error?: string | null) => void;
}

/** 批次列上的一顆按鈕 */
export interface DataTableBatchAction {
  key: string;
  label: string;
  /** 選取的列裡做得到幾筆；0 的不顯示 */
  count: number;
}

/** 按了批次按鈕 */
export interface DataTableBatchEvent {
  key: string;
  rowKeys: string[];
}

/** 一欄的設定 */
export interface DataTableColumn<T = unknown> {
  /** 識別字，不能重複；沒給 cell 時也用它讀資料的同名欄位 */
  key: string;
  /** 欄名 */
  label: string;
  /** 欄名可以換行的地方，例如「預計」「完成日」。接起來要等於 label，不一樣就當作沒給 */
  labelBreaks?: readonly string[];
  /** 屬於哪個群組表頭（bands 的 key）。同一組的欄要排在一起；第一欄不能放進群組 */
  band?: string;
  /** 最小寬（rem） */
  minWidth?: number;
  /**
   * 最大寬（rem）。給了之後第一行固定一行，放不下用刪節號，滑過或鍵盤停留時顯示全文；觸控裝置直接換行。
   * 沒給：最寬 40rem，放不下就換行；帶狀態點的文字不換行
   */
  maxWidth?: number;
  /** 文字靠左（預設）、狀態圖示置中、金額靠右 */
  align?: 'start' | 'center' | 'end';
  /** 欄名可以點來排序 */
  sortable?: boolean;
  /** 第一次點這一欄時的排序方向，預設升冪；數量、日期常用 desc */
  defaultSortDir?: 'asc' | 'desc';
  /**
   * 這一格的內容，只能用傳進來的這一列決定，不要在裡面做重的計算。
   * 可以操作的表格只在 rows、columns 換新或這一列有變時才呼叫：讀了別的變數或 signal，它變了畫面不會跟著變。
   * 存檔中（pending）也一樣，要放進那一列的資料。
   */
  cell?: (row: T) => DataTableCell;
}

/** 橫跨數欄的上層表頭 */
export interface DataTableBand {
  key: string;
  label: string;
}

/** 表尾圖例的一項 */
export interface DataTableLegendItem {
  status: StatusKind;
  label: string;
}
