import type { ComponentApi } from '../../../../docs/component-doc';

export const richTextEditorDoc: ComponentApi = {
  id: 'rich-text-editor',
  selector: 'app-rich-text-editor',
  summary: 'Tiptap base 富文字編輯器。toolbar（標題/粗體/斜體/底線/刪除線/文字顏色/清單/表格，hiddenTools 可縮減）+ readOnly + placeholder + paste pipeline。一般富文字欄位直接用，需要圖片上傳或範本變數時在外面包一層 wrapper。',
  props: [
    {
      name: 'value',
      type: 'ProseMirrorJSON | null',
      default: 'null',
      desc: 'Tiptap 文件 JSON（見 prosemirror.model.ts 的 ProseMirrorJSON）；null 時顯示空編輯器',
    },
    {
      name: 'placeholder',
      type: 'string',
      default: "''",
      desc: '空白時顯示的佔位文字',
    },
    {
      name: 'readOnly',
      type: 'boolean',
      default: 'false',
      desc: '唯讀模式：隱藏 toolbar、禁用 contenteditable、paste、drop',
    },
    {
      name: 'extraExtensions',
      type: 'Extension[]',
      default: '[]',
      desc: '額外 Tiptap extension（如 ImageAssetNode、TemplateVariableNode）；由 wrapper 注入',
    },
    {
      name: 'ignoredAttrs',
      type: 'string[]',
      default: '[]',
      desc: "docEquals 比對時忽略的 attr key（例如會把 blob URL 寫進 displayUrl 的圖片上傳 wrapper 傳 ['displayUrl']）",
    },
    {
      name: 'hiddenTools',
      type: "ReadonlyArray<'underline' | 'color' | 'table'>",
      default: '[]',
      desc: '要隱藏的工具：按鈕 + 對應 extension 一併關閉（快捷鍵/貼上也進不了 schema）。消費端序列化目標不支援某格式時傳入——例如要轉成 Notion blocks 時傳全部三個（Notion 轉換不支援）；須於 editor 初始化前設定',
    },
    {
      name: 'tableStructureEditing',
      type: 'boolean',
      default: 'false',
      desc: 'opt-in 開啟 Notion 式表格結構編輯：hover/tap 列或欄邊緣浮出情境把手（app-rte-table-grip，portal 到 body），點開得增刪列欄 / 建立複本 / 清除內容選單，選單開啟時以 ProseMirror Decoration 高亮該列/欄操作範圍（整塊外框 + 淡底）。表頭列不出「上方插入列」、整表刪除不放選單。只在需要讓使用者調整表格結構的欄位傳 true；唯讀 view 不開。設計原則見 ds-patterns interaction.contextual-selection-toolbar',
    },
    {
      name: '(valueChange)',
      type: 'EventEmitter<ProseMirrorJSON>',
      desc: 'Tiptap onUpdate 觸發；已排除 suppressEmit 情境',
      isOutput: true,
    },
    {
      name: '(composedBlur)',
      type: 'EventEmitter<void>',
      desc: '焦點離開整個 editor 元件時 emit（含 toolbar、panel）',
      isOutput: true,
    },
    {
      name: '(imagePasted)',
      type: 'EventEmitter<File>',
      desc: '剪貼簿或 drop 有圖片 File 時 emit；wrapper 自行處理上傳',
      isOutput: true,
    },
  ],
  usage: [
    {
      label: '一般段落欄位',
      code: `<app-rich-text-editor
  [value]="situationDoc"
  placeholder="請輸入背景說明…"
  [readOnly]="readOnly"
  (valueChange)="onSituationChange($event)"
  (composedBlur)="onBlur()">
</app-rich-text-editor>`,
    },
    {
      label: 'wrapper 注入額外按鈕',
      code: `<app-rich-text-editor [value]="draft?.docJson" ...>
  <ng-container extraToolbar>
    <app-icon-btn size="16" propClass="SectionBtn" tooltip="插入圖片" tooltipPos="Top" ariaLabel="插入圖片" (btnClick)="triggerImageUpload()">
      <app-icon name="Image" size="16"></app-icon>
    </app-icon-btn>
  </ng-container>
  <ng-container toolbarRight>
    <app-button variant="outlined" color="danger" size="S" leftIcon="Recover" text="重設" (btnClick)="restoreClick.emit()"></app-button>
  </ng-container>
</app-rich-text-editor>`,
    },
  ],
  usageNotes: [
    {
      type: 'info',
      content: 'template-var-panel 打開時面板從觸發鈕那一側放大淡入（150ms），關閉時縮回觸發鈕再消失（100ms）；使用者設了減少動態時只淡入淡出，不縮放。關閉動畫要使用端在 app.config 的 providers 加 { provide: REMOVE_STYLES_ON_COMPONENT_DESTROY, useValue: false }（從 @angular/platform-browser 匯入），沒設就直接消失：面板裡的下拉選單關閉時跟著銷毀，Angular 預設會拿掉它的樣式。這是整個應用程式的設定：設成 false 後，每種元件的樣式第一次用到就一直留在頁面上（數量以元件種類為上限）。縮回的 100ms 裡面板還在頁面上，點不到、報讀軟體讀不到，id 與 data-testid 已經拿掉；e2e 用 class 或標籤找面板時，要排除 .ds-overlay-leaving。',
    },
    'wrapper 自己用 template-var-panel 做打字叫出變數清單（openAt／updateInline）時，第一個參數傳錨點 { rect, container }，不要傳量好的 DOMRect。rect() 回傳游標目前的螢幕矩形（DOMRect），量不到回 null。用 Tiptap 時用 view.coordsAtPos 量：它只回 left、right、top、bottom，要自己組成 new DOMRect(left, top, 0, bottom - top)；位置不合法時它會丟例外（例如中文組字剛結束），要接住並沿用上一次量到的值，不要讓面板因此關閉；觸發狀態已結束時才回 null。container 傳編輯區元素（view.dom）。面板每次重新定位都呼叫 rect()，捲動頁面或外層容器時跟著游標走；游標整個被捲出畫面或外層會裁切的容器時面板關閉，使用者再打字時照常重新呼叫 openAt。傳 DOMRect 的話位置固定，捲動不跟。面板自己關掉後，wrapper 若還記著「觸發中」，從 ⓘ 面板插入時不要刪使用者打的觸發文字（面板送出插入時 inline 為 true 才是來自打字叫出的清單）。面板關閉時送出 (closed)，內容有 reason 與 focusInPanel：焦點在面板的情境下拉時面板因捲出可視範圍（anchorGone）或 Esc 關閉，焦點會掉到頁面最外層，這時把焦點還給編輯器（Tiptap 用 view.focus()）。情境下拉的選項清單開著時，第一次 Esc 由下拉收起清單、焦點掉到頁面最外層；面板仍把焦點算在面板裡，第二次 Esc 由面板關閉並送出 focusInPanel 為 true，wrapper 照上面還焦點，Esc 不會往外送。編輯器失焦或取得焦點時若只是送出沒有改到文件與游標的交易，不要重新通知面板打開，否則面板關掉後點 ⓘ，第一下會被這次重開吃掉。',
    '自訂內容用 ng-content 投影，共三個位置：<ng-content select="[extraToolbar]">（toolbar 左側末尾）、<ng-content select="[toolbarRight]">（toolbar 右側）、不帶 select 的預設 ng-content（body 底部，如 template-var-panel）。在要投影的元素加上 extraToolbar 或 toolbarRight 屬性即可，例如 <ng-container extraToolbar>。',
    'wrapper 用 @ViewChild(RichTextEditorComponent) 取得 app-rich-text-editor 的實例，再呼叫 getEditor() 取得 Tiptap Editor instance，或用 runSuppressed(fn) 執行不觸發 valueChange 的操作。',
    '色票常數 TEXT_COLORS 與貼上顏色吸附的 snapPasteColor 都在 rich-text-editor.helpers.ts；component 只把 TEXT_COLORS 轉出給 template。',
    '純圖片貼上只在使用端綁了 (imagePasted) 時才接手：元件以 imagePasted.observed 判斷。',
    '放在 eager 載入的元件裡（例如常駐 header 的 dialog）時，template 以 @defer 包裹 app-rich-text-editor，讓 TipTap 留在 lazy chunk。',
  ],
};
