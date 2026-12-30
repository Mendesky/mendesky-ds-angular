import type { StatusKind } from '../status-dot/status-dot.component';

/** 格子的文字顏色。不能只靠顏色分辨，一定要有文字或狀態點 */
export type DataTableTone = 'default' | 'muted' | 'info' | 'warning' | 'error';

/** 由頁面告訴表格現在是哪一種狀態 */
export type DataTableState = 'ready' | 'loading' | 'empty' | 'error';

/** 列高：S 36、M 44、L 52（px）；觸控裝置至少 44。S 只適合一行，有第二行時會撐高到 43 */
export type DataTableDensity = 'S' | 'M' | 'L';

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
  /** 這一格的內容。每次畫面更新都會呼叫，不要在裡面做重的計算 */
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
