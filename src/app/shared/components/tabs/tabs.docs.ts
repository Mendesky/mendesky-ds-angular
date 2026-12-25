import type { ComponentApi } from '../../../../docs/component-doc';

export const tabsDoc: ComponentApi = {
  id: 'tabs',
  selector: 'app-tabs',
  summary: 'items: TabItem[]（必填；{ value, label, disabled?, status?: { label }, tags?: { text, color }[] }）· [value] · ariaLabel（必填）· panelId · appearance（underline／pill）· (valueChange) · 最後一個頁籤右邊可投影按鈕',
  props: [
    {
      name: 'items',
      type: 'TabItem[]',
      desc: '頁籤，依序由左到右。每一項是 { value, label, disabled?, status?, tags? }：value 是這個頁籤代表的值（字串或數字，不能重複）；label 是頁籤上的文字；disabled 為 true 時停用；status 是狀態標記 { label }，有值時文字右邊顯示紅色驚嘆號，滑過顯示 label，報讀軟體把 label 接在文字後面念；tags 是小標籤 { text, color }[]，依序接在文字右邊，顯示成 XXS 的 app-label（color 同 app-label 的 color），文字算進頁籤名稱。必填。',
    },
    {
      name: 'value',
      type: 'string | number | null',
      default: 'null',
      desc: '選中的頁籤的 value。null 是都沒選中，這時 Tab 會停在第一個沒停用的頁籤。元件不會自己改這個值，要在 (valueChange) 裡改。',
    },
    {
      name: 'ariaLabel',
      type: 'string',
      default: "''",
      desc: '頁籤列的名稱，輸出成 role="tablist" 的 aria-label，報讀軟體會念。必填。',
    },
    {
      name: 'panelId',
      type: 'string',
      default: "''",
      desc: '內容外框的 id。給了的話每個頁籤輸出 aria-controls 指向它；內容外框要自己標 role="tabpanel"、id 設成同一個值，aria-labelledby 綁 selectedTabId。空字串不輸出。',
    },
    {
      name: 'appearance',
      type: "'underline' | 'pill'",
      default: "'underline'",
      desc: '外觀。underline 是底線樣式：選中的頁籤深藍字加底線。pill 是膠囊：頁籤放在半透明白底的圓角托盤裡，選中的頁籤深灰底白字，沒有底線。兩種外觀的鍵盤、報讀、捲動行為一樣。',
    },
    {
      name: '(valueChange)',
      type: 'EventEmitter<string | number>',
      desc: '選中另一個頁籤時觸發，帶出那個頁籤的 value：點擊、左右方向鍵、Home、End 都會觸發。點已選中的頁籤、點停用的頁籤不觸發。',
      isOutput: true,
    },
  ],
  usage: [
    {
      label: '基本用法：頁籤切換下方內容，內容外框標成 tabpanel',
      code: `<app-tabs #groupTabs ariaLabel="資料分組" panelId="group-panel"
  [items]="groups" [value]="activeGroup()" (valueChange)="activeGroup.set($event)"></app-tabs>

<div id="group-panel" role="tabpanel" [attr.aria-labelledby]="groupTabs.selectedTabId">
  <!-- activeGroup() 這一組的內容 -->
</div>`,
    },
    {
      label: '狀態標記：有東西要處理的那一組，status 給 { label }',
      code: `groups: TabItem[] = [
  { value: 'a', label: '第一組' },
  { value: 'b', label: '第二組', status: { label: '需處理' } },
  { value: 'c', label: '第三組', disabled: true },
];
// (valueChange) 帶出的值是 string | number，接它的 signal 用同一個型別
activeGroup = signal<string | number>('a');`,
    },
    {
      label: '尾端放按鈕：投影的內容在最後一個頁籤右邊、頁籤清單外面',
      code: `<app-tabs ariaLabel="資料分組" [items]="groups" [value]="activeGroup()"
  (valueChange)="activeGroup.set($event)">
  <app-button variant="ghost" color="neutral" size="S" leftIcon="Plus" text="新增一組"
    (btnClick)="addGroup()"></app-button>
</app-tabs>`,
    },
    {
      label: '膠囊外觀的尾端動作：用 32px 圓形圖示按鈕，一律設 ariaLabel 和 tooltip',
      code: `<app-tabs ariaLabel="資料分組" appearance="pill" [items]="groups" [value]="activeGroup()"
  (valueChange)="activeGroup.set($event)">
  <app-icon-btn size="16" propClass="Normal" ariaLabel="新增一組" tooltip="新增一組" (btnClick)="addGroup()">
    <app-icon name="Plus" size="16"></app-icon>
  </app-icon-btn>
</app-tabs>`,
    },
    {
      label: '膠囊外觀，頁籤帶小標籤',
      code: `<app-tabs ariaLabel="資料分組" appearance="pill" [items]="groups" [value]="activeGroup()"
  (valueChange)="activeGroup.set($event)"></app-tabs>

groups: TabItem[] = [
  { value: 'a', label: '第一組', tags: [{ text: '草稿', color: 'LightWhite' }] },
  { value: 'b', label: '第二組', tags: [{ text: '已封存', color: 'White' }] },
];`,
    },
  ],
  usageNotes: [
    'TabItem、小標籤的型別 TabTag、外觀的型別 TabsAppearance、狀態標記的型別 StatusMark 都從 @mendesky/ds-angular 匯出。',
    {
      type: 'warn',
      content: '膠囊托盤的陰影往下延伸約 26px。外層設了 overflow: hidden 之類會裁切的樣式時，托盤下方要留這麼多空間，不然陰影會被切成一條直線。放不下時浮出的箭頭也有落影，往上約 6px、往下約 10px；底線外觀放在會裁切的外層裡時，上下也要留這麼多。',
    },
    '尾端放什麼：膠囊外觀的尾端動作用 32px 圓形圖示按鈕（app-icon-btn size="16"、propClass="Normal"），跟放不下時浮出的箭頭同一種樣式、大一級；底線外觀用文字按鈕（app-button ghost）。',
    '小標籤的顏色：透明底的 LightWhite、Transparent、GreyOutline 在膠囊選中的深灰底上會自動變白字。要有底色的標籤用 White（白底灰框），選中時也分得出標籤範圍。不要用 Grey80：它跟選中的深灰底同一個顏色，選中時看不出標籤。也不要用 Grey70：白字對比只有 4.12:1。',
    'selectedTabId 是元件上的唯讀屬性。用範本參考變數（例如 #groupTabs）取到元件，再把 groupTabs.selectedTabId 綁到內容外框的 aria-labelledby。都沒選中時是 null，aria-labelledby 就不輸出。',
    {
      type: 'warn',
      content: 'value 是單向輸入：元件發 (valueChange) 後不會自己改選中的頁籤，要使用端把新值傳回 [value]。沒傳回去的話，畫面上選中的頁籤不會變，但焦點已經移到新頁籤上。',
    },
    'value 不能重複。重複的兩個頁籤會一起選中、一起取消；其中一個選中時，點另一個不會發 (valueChange)。Angular 17 不會報錯提醒，要使用端自己保證不重複。',
    '頁籤放不下時，頁籤列左右捲動。還有內容的那一側漸淡，浮出一顆 24px 的箭頭，按一下捲到被切的那顆頁籤整顆露出；捲到盡頭，那一側的箭頭就消失。箭頭只給滑鼠用：不在 Tab 順序、報讀軟體不念，鍵盤用左右方向鍵、Home、End。觸控裝置（沒有滑鼠的手機、平板）不出箭頭，只留漸淡。',
    {
      type: 'warn',
      content: '滑鼠停在頁籤列或箭頭上、上下滾輪時，頁籤列會左右捲：桌機滑鼠多半只有上下滾輪，不這樣做就捲不到後面的頁籤。頁籤捲到那個方向的盡頭，再滾才換頁面捲。頁籤列放在固定在上方的標頭裡時，使用者往下滾會先看到頁籤橫移，捲到底頁面才動。觸控板左右滑、按住 Shift 滾、按住 Ctrl 縮放照瀏覽器原本的做法。',
    },
    '選中的頁籤一改變，頁籤列就自動捲到看得見它，並避開兩側的箭頭，包括使用端自己改 [value]（例如「新增一組」後選中新的那一組）。用鍵盤把焦點移到頁籤時也一樣。選中的沒變、只換了 items 時不捲，不會把使用者自己捲的位置拉回去。字型載入或外框大小改變時，使用者還沒自己捲過，就把選中的頁籤再捲進來一次。',
  ],
};
