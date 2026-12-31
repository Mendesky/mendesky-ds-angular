import type { ComponentApi } from '../../../../docs/component-doc';

export const selectDoc: ComponentApi = {
  id: 'select',
  selector: 'app-select',
  summary: 'options: SelectOption[]（{ value, label, disabled?, status?: { label } }）· placeholder size: S|M|L · [clearable] errorMessage errorPosition: top|bottom · truncate: end|middle · CVA 控制 value/isDisabled',
  props: [
    {
      name: 'options',
      type: 'SelectOption[]',
      default: '[]',
      desc: '選項列表：{ value, label, disabled?, status? }。status 是狀態標記 { label }，有值時這個選項的文字右邊顯示紅色驚嘆號，滑過顯示 label，報讀軟體把 label 接在文字後面念；選中這個選項後，選取框文字右邊也會顯示。',
    },
    {
      name: 'placeholder',
      type: 'string',
      default: "'請選擇'",
      desc: '未選中時的佔位文字',
    },
    {
      name: 'size',
      type: "'S' | 'M' | 'L'",
      default: "'M'",
      desc: 'L=40px、M=36px、S=32px（觸發框高度）',
    },
    {
      name: 'errorMessage',
      type: 'string',
      default: "''",
      desc: '錯誤訊息；有值時切換 error 狀態。報讀軟體移到欄位時念「無效」和這段訊息；焦點在裡面時，訊息出現或換字也會念',
    },
    {
      name: 'errorPosition',
      type: "'top' | 'bottom'",
      default: "'bottom'",
      desc: '錯誤 tooltip 顯示方向（浮動，不佔版面）',
    },
    {
      name: 'clearable',
      type: 'boolean',
      default: 'false',
      desc: '為 true 時，select 有選中值的情況下右側顯示清除 icon（No-X-Cancel 16px）；點擊清除會將值設為 null',
    },
    {
      name: 'searchable',
      type: 'boolean',
      default: 'false',
      desc: '觸發區改成可輸入的搜尋框，邊打字邊篩選選項。清單打開時空白鍵是打字；要選定先按 ↓ 移到選項、再按 Enter，沒移到選項就按 Enter 只會關上清單。用注音、拼音選字中的按鍵交給輸入法，不會選定或關上清單',
    },
    {
      name: 'disabled',
      type: 'boolean',
      default: 'false',
      desc: '停用；停用時不能開啟下拉',
    },
    {
      name: 'truncate',
      type: "'end' | 'middle'",
      default: "'end'",
      desc: '長名稱放不下時怎麼裁，選項與選取框都適用。end：裁後面，畫「…」。middle：保留開頭與結尾，中間換成一個「…」，給靠結尾分辨的名稱（同一家的不同分處、檔名的版本與副檔名）。兩種都是被切掉時才在滑過、鍵盤移到時顯示全名；觸控裝置的選項一律換行顯示全名，不裁。可輸入模式（searchable）的選取框是輸入框：不裁中間、不畫「…」、沒有全名提示，清單裡的選項照樣適用（2026-12-22）。停用時選取框照樣裁，但不顯示全名提示（停用原因由外層的提示說明；2026-12-23）',
    },
  ],
  usage: [
    {
      label: '搭配 app-field 使用',
      code: `<app-field label="部門" [required]="true">
  <app-select
    [options]="departmentOptions"
    placeholder="請選擇部門"
    [errorMessage]="form.departmentError"
    formControlName="department"
  ></app-select>
</app-field>`,
    },
    {
      label: 'options 格式',
      code: `// component.ts
departmentOptions: SelectOption[] = [
  { value: 'design',      label: '設計部' },
  { value: 'engineering', label: '工程部' },
  { value: 'admin',       label: '行政部', disabled: true },
];`,
    },
    {
      label: '名稱靠結尾分辨：裁中間',
      code: `<app-select
  [options]="fileOptions"
  truncate="middle"
  formControlName="sourceFile"
></app-select>`,
    },
    {
      label: '狀態標記：有東西要處理的選項，status 給 { label }',
      code: `groupOptions: SelectOption[] = [
  { value: 'a', label: '第一組', status: { label: '需處理' } },
  { value: 'b', label: '第二組' },
  { value: 'c', label: '第三組', status: { label: '需處理' } },
];`,
    },
  ],
  usageNotes: [
    {
      type: 'info',
      content: '打開時面板從觸發鈕那一側放大淡入（150ms），關閉時縮回觸發鈕再消失（100ms）；使用者設了減少動態時只淡入淡出，不縮放。關閉動畫要使用端在 app.config 的 providers 加 { provide: REMOVE_STYLES_ON_COMPONENT_DESTROY, useValue: false }（從 @angular/platform-browser 匯入）：Angular 17 預設在元件銷毀時拿掉它的樣式，沒設的話關閉就直接消失，不播動畫。這是整個應用程式的設定：設成 false 後，每種元件的樣式第一次用到就一直留在頁面上（數量以元件種類為上限）。縮回的 100ms 裡面板還在頁面上，點不到、報讀軟體讀不到，id 與 data-testid 已經拿掉；e2e 用 class 或標籤找面板時，要排除 .ds-overlay-leaving。',
    },
    'app-select 實作 CVA（ControlValueAccessor），可直接接 formControlName 或 [(ngModel)]。',
    '狀態標記的型別 StatusMark 從 @mendesky/ds-angular 匯出，跟 app-tabs 的狀態標記是同一個型別。',
    '可輸入模式（[searchable]="true"）打開下拉、正在打字時，選取框的驚嘆號先藏起來；關上後再顯示。選項上的驚嘆號照常顯示。',
    '停用的選項或選取框，驚嘆號跟停用的文字一樣變灰。',
    '下拉清單的選項顏色跟 app-menu-item、app-autocomplete 的選項、app-result-list 的列共用同一組 --option/* token（2026-12-14 提案 C）：滑過、鍵盤移到是中藍底白字（--option/hover），按下深一階（--option/pressed）。選取框目前的值在下拉清單裡標成最深藍底白字（--option/selected，深色模式是淺藍底深藍字），鍵盤移到別的選項也留著；它再被滑過、移到、按下時底色不變，改畫 2px 內框。目前的值是停用的選項時照停用的樣子。選項上的驚嘆號在這些有底色的狀態跟著字變白。強制色彩模式（Windows 高對比）下滑過、移到、按下改畫系統醒目色內框，目前的值用系統選取色實心底。',
    {
      type: 'warn',
      content: '標記的文字只有滑鼠滑過驚嘆號才看得到；下拉清單裡用方向鍵移動時，報讀軟體也念不到選項上的標記。用了標記，選中後的畫面一定要另外寫出原因。',
    },
    'status 只有 label 改變時，選項也會重畫；內容完全相同的新陣列不會重畫。',
    '長名稱被切掉時（2026-12-22）：選項與選取框都畫「…」。只有真的被切掉時，滑過選項（整列）、方向鍵移到選項、滑過選取框（整格，含箭頭與留白）、用鍵盤移到選取框才顯示全名（提示在上方，上方放不下改下方）；沒被切掉的不顯示。滑鼠點選取框拿到的焦點不顯示，要滑過才出現。清單打開時選取框不顯示提示；滑到狀態標記的驚嘆號時只留標記的提示，畫面上同時最多一個提示。可輸入模式（searchable）的選取框是輸入框，不畫「…」、沒有全名提示（2026-12-23）。停用的選取框不顯示全名提示：停用的原因由使用端包在外層的提示說明，兩個一起出現會疊在一起。裁中間時開頭與結尾都看得到，報讀軟體照樣念全名（2026-12-23）。',
    '選取框的全名提示開著、清單關著時按 Esc：第一次只關提示，焦點留在選取框上，這一下不往外傳（外層對話框不跟著關）；再按一次照原本（WCAG 1.4.13，同 app-button 的停用原因）。',
    {
      type: 'info',
      content: '觸控裝置（(hover: none) and (pointer: coarse)，跟提示框藏起來的條件同一個）上，清單裡的選項改成換行顯示全名：長選項變高，一次看到的選項變少。選取框高度固定，照樣是一行。電腦視窗拉窄不換行，照樣滑過顯示全名。',
    },
    {
      type: 'info',
      content: 'truncate="middle" 用 canvas 量字寬來裁，只在開了 middle 時量：清單打開、選項換了、選取框寬度變了、選中的值換了、字型載入完都重裁。量到的跟畫面上差一點時（「…」用別的字型補），畫好後會再量一次修正。報讀軟體念的是全名，不是裁過的字。選項 200 個以上時，打開清單會多花幾十毫秒。',
    },
    {
      type: 'info',
      content: '開了 truncate="middle" 的下拉，畫好、改值、換選項之後會排一次重裁：下一幀，加一個 100ms 的計時器當備援（Safari 畫面外的框會停掉下一幀）。使用端的元件測試用 fakeAsync 時，結尾要 flush() 或 tick(100)，不然會出現「timer(s) still in the queue」。沒開 middle 的下拉不排（2026-12-23）。',
    },
  ],
};
