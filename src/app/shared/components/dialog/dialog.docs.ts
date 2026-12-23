import type { ComponentApi } from '../../../../docs/component-doc';

export const dialogDoc: ComponentApi = {
  id: 'dialog',
  selector: 'app-dialog',
  summary: '[isOpen] header content propClass: Warning|Normal confirmText confirmIcon showCancel cancelText loading loadingLabel · (cancel) (confirm)',
  props: [
    {
      name: 'isOpen',
      type: 'boolean',
      desc: '控制顯示/隱藏。變成 false 後播淡出，淡出期間畫面停在關閉當下的標題、內文與按鈕；使用端在關閉同一刻清掉或換掉綁進來的值也不會閃。重新打開（含淡出中重開）才跟著新的值。淡出期間按確認鈕、取消鈕都不送出事件',
    },
    {
      name: 'header',
      type: 'string',
      desc: '標題文字',
    },
    {
      name: 'content',
      type: 'string',
      desc: '內容說明文字',
    },
    {
      name: 'propClass',
      type: "'Warning' | 'Normal'",
      desc: 'Warning：紅色危險按鈕，標題圖示是圓圈驚嘆號（Alert-Info）；Normal：藍色主要按鈕，標題圖示是圓圈 i。confirmIcon 只用在 Warning 的確認鈕；Normal 的確認鈕沒有圖示',
    },
    {
      name: 'confirmText',
      type: 'string',
      desc: '確認按鈕文字',
    },
    {
      name: 'confirmIcon',
      type: 'string',
      default: "'Trash-Del'",
      desc: 'Warning 按鈕的 leftIcon。預設垃圾桶供刪除類使用；告知型/非刪除確認 dialog 傳 "" 移除圖示（紅色仍保留）',
    },
    {
      name: 'showCancel',
      type: 'boolean',
      default: 'true',
      desc: '是否顯示取消（次要）按鈕；設為 false 可做單按鈕 alert 模式',
    },
    {
      name: 'cancelText',
      type: 'string',
      default: "'取消並關閉'",
      desc: '取消（次要）按鈕文字。預設「取消並關閉」維持既有外觀；可依情境覆寫（如 wizard 取消新建確認改「繼續新建」）',
    },
    {
      name: 'loading',
      type: 'boolean',
      default: 'false',
      desc: '讀取中（API 飛行中）整個對話框鎖住（對齊 modal.dismissal 的 savingLocked）：確認鈕只剩轉圈，點擊、Enter、Space 都不送 (confirm)；取消鈕停用，點擊、Enter、Space 都不送 (cancel)，滑過或用鍵盤移到時顯示「處理中，完成後才能關閉」；按 Esc 也不送 (cancel)。兩顆按鈕都不是原生 disabled（改用 aria-disabled），焦點在哪顆上就留在哪顆上；確認鈕的名稱還是 confirmText。讀取結束後取消鈕、Esc 立刻恢復；讀取中按下、結束時還按著的 Esc 連發不送，放開再按一次才送。使用端要保證 loading 一定會設回 false：請求成功、失敗都要（寫在 finally）；請求可能懸著不回時要有逾時。鎖住期間 Esc、取消都關不掉，沒設回的話使用者只能重新整理頁面。卡片不加 aria-busy（報讀區域有 aria-busy 的祖先時 Firefox＋NVDA 不念）。要讓報讀軟體念出在等什麼，設 loadingLabel',
    },
    {
      name: 'loadingLabel',
      type: 'string',
      default: "''",
      desc: '讀取中念給報讀軟體聽的話（例：「處理中」），原樣傳給確認鈕（同 app-button 的 loadingLabel）。設了就在確認鈕旁放一個一直存在、看不見的 role="status"，在卡片裡面（aria-modal 打開時報讀軟體也念得到）；讀取中填字、結束清空。沒設就不放，讀取中不會主動念任何話。一開始就設好、不要跟著 loading 一起切換：報讀軟體只念已經在畫面上的區域裡新出現的字，打開時已經是讀取中、loadingLabel 跟 loading 同時設，或讀取中換 propClass（確認鈕會重新建立），第一次常常不會念。淡出期間跟標題、內文一樣停在關閉當下的值',
    },
    {
      name: '(cancel)',
      type: 'EventEmitter<void>',
      desc: '取消/關閉事件（取消鈕、Esc）。讀取中（loading）與淡出期間不送出',
      isOutput: true,
    },
    {
      name: '(confirm)',
      type: 'EventEmitter<void>',
      desc: '確認事件。淡出期間不送出',
      isOutput: true,
    },
  ],
  usage: [
    {
      label: '基本用法（confirm 模式）',
      code: `<app-dialog
  [isOpen]="showDialog"
  header="確認刪除"
  content="此操作無法復原，確定要刪除這筆資料嗎？"
  propClass="Warning"
  confirmText="刪除"
  (cancel)="showDialog=false"
  (confirm)="onDelete()"
></app-dialog>`,
    },
    {
      label: 'Alert 模式（單按鈕）',
      code: `<app-dialog
  [isOpen]="showErrorDialog()"
  header="登入失敗"
  [content]="errorMsg()"
  propClass="Normal"
  confirmText="重新登入"
  [showCancel]="false"
  (cancel)="closeDialog()"
  (confirm)="closeDialog()"
></app-dialog>`,
    },
  ],
};
