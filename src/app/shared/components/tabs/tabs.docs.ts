import type { ComponentApi } from '../../../../docs/component-doc';

export const tabsDoc: ComponentApi = {
  id: 'tabs',
  selector: 'app-tabs',
  summary: 'items: TabItem[]（必填；{ value, label, disabled?, status?: { label }, tags?: TabTag[], prefixTags?: TabTag[], contentWidth?, dividerAfter? }，TabTag＝{ text, color, shape? }）· [value] · ariaLabel（必填）· panelId · appearance（underline／pill）· layout（content／equal）· (valueChange) · 最後一個頁籤右邊可投影按鈕',
  props: [
    {
      name: 'items',
      type: 'TabItem[]',
      desc: '頁籤，依序由左到右。每一項是 { value, label, disabled?, status?, tags?, prefixTags?, contentWidth?, dividerAfter? }：value 是這個頁籤代表的值（字串或數字，不能重複）；label 是頁籤上的文字；disabled 為 true 時停用；status 是狀態標記 { label }，有值時文字右邊顯示紅色驚嘆號，滑過顯示 label，報讀軟體把 label 接在文字後面念；tags 是小標籤 { text, color, shape? }[]，依序接在文字右邊，顯示成 XXS 的 app-label（color、shape 同 app-label 的 color、shape），文字算進頁籤名稱；prefixTags 格式同 tags，依序畫在文字左邊，報讀軟體先念這些再念文字。沒給或空陣列時不留位置。停用的頁籤裡，前面、後面的小標籤都變淡 50%。contentWidth 為 true 時，layout="equal" 下這顆照內容寬、不參加平分（其他 layout 本來就照內容寬，設了沒有差別）。dividerAfter 為 true 時，這顆後面畫一條 1px 的灰線（#D3D3D3），離兩邊頁籤各 6px，把前後兩群頁籤分開；線不是頁籤，方向鍵、Home、End 不停、報讀軟體不念、點了沒反應。最後一顆設了不畫；停用的頁籤後面照畫。兩者沒給都是 false。必填。',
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
      desc: '外觀。underline 是底線樣式：選中的頁籤深藍字加底線（深色模式是淺藍）。pill 是膠囊：頁籤放在半透明白底的圓角托盤裡（深色模式的托盤是不透明的 --surface/panel），選中的頁籤深灰底白字，沒有底線。兩種外觀的鍵盤、報讀、捲動行為一樣。',
    },
    {
      name: 'layout',
      type: "'content' | 'equal'",
      default: "'content'",
      desc: '頁籤寬度。content 是每顆照內容寬、靠左，膠囊托盤也跟著內容寬。equal 是撐滿元件本身的寬度（膠囊托盤也撐滿；元件放進 flex 外層時多寬由使用端決定，見使用說明），頁籤平分寬度、文字置中，尾端的自訂內容靠右；設了 contentWidth 的那顆照內容寬，其他平分剩下的。外層變窄時，平分後比文字窄的那顆照內容寬；全部照內容寬還放不下，就跟 content 一樣左右捲動。兩種外觀都適用。',
    },
    {
      name: '(valueChange)',
      type: 'EventEmitter<string | number>',
      desc: '選中另一個頁籤時觸發，帶出那個頁籤的 value：點擊、Enter、空白鍵、左右方向鍵、Home、End 都會觸發。用鍵盤選頁籤不會觸發 click 事件，要知道選了哪個一律接這個輸出。點已選中的頁籤、點停用的頁籤不觸發。',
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
      label: '膠囊外觀，名稱前面放全圓角的白標籤',
      code: `groups: TabItem[] = [
  { value: 'a', label: '第一組', prefixTags: [{ text: '10000001', color: 'White', shape: 'round' }] },
  { value: 'b', label: '第二組', prefixTags: [{ text: '10000002', color: 'White', shape: 'round' }],
    tags: [{ text: '草稿', color: 'LightWhite' }] },
];`,
    },
    {
      label: '撐滿平分，代表全部的那一顆照內容寬、後面畫分隔線',
      code: `<app-tabs ariaLabel="資料分組" appearance="pill" layout="equal" [items]="groups" [value]="activeGroup()"
  (valueChange)="activeGroup.set($event)"></app-tabs>

groups: TabItem[] = [
  { value: 'all', label: '全部', contentWidth: true, dividerAfter: true },
  { value: 'a', label: '第一組' },
  { value: 'b', label: '第二組' },
];`,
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
    'TabItem、小標籤的型別 TabTag、外觀的型別 TabsAppearance、寬度的型別 TabsLayout、狀態標記的型別 StatusMark 都從 @mendesky/ds-angular 匯出。',
    'layout="equal" 平分的是元件本身（app-tabs）的寬度。元件本身跟一般的 block 一樣：外層是 block 或 grid 時自己撐滿，外層的內距、元件的左右外距都照算。放進 flex 外層時，元件多寬由使用端決定，跟放一個 div 一樣：左右排要佔剩下的寬度，給元件 flex: 1 1 0 和 min-width: 0（旁邊有會換行的長文字時，那段文字也要設寬度，不然它會把元件擠窄；不要給它 flex: none，它會變成一行不縮，把元件擠到 0）；上下排、外層的 align-items 不是 stretch（例如 center、flex-start）時，給元件 align-self: stretch。grid 外層設了 justify-items 或 place-items（例如 center、start）時，給元件 justify-self: stretch。外層本身照內容寬的時候（例如 absolute 沒設左右、float、沒設寬的表格儲存格），元件也只有內容寬。元件不會自己伸長高度。',
    {
      type: 'warn',
      content: '膠囊托盤的陰影往下延伸約 26px。外層設了 overflow: hidden 之類會裁切的樣式時，托盤下方要留這麼多空間，不然陰影會被切成一條直線。放不下時浮出的箭頭也有落影，往上約 6px、往下約 10px；底線外觀放在會裁切的外層裡時，上下也要留這麼多。',
    },
    '尾端放什麼：膠囊外觀的尾端動作用 32px 圓形圖示按鈕（app-icon-btn size="16"、propClass="Normal"），跟放不下時浮出的箭頭同一種樣式、大一級；底線外觀用文字按鈕（app-button ghost）。',
    '小標籤的顏色：透明底的 LightWhite、Transparent、GreyOutline 在膠囊選中的深灰底上會自動變白字。要有底色的標籤用 White（白底灰框），選中時也分得出標籤範圍。不要用 Grey80：它跟選中的深灰底同一個顏色，選中時看不出標籤。也不要用 Grey70：白字對比只有 4.12:1。名稱前面的標籤建議用 White：平常、滑過、選中時字對自己的白底都是 5.57:1（停用的頁籤標籤會變淡，停用不受對比下限限制）。',
    '膠囊外觀裡，可以點、沒選中的頁籤，LightWhite 標籤的字從淺灰 #939393 改成跟名稱一樣的 #686868：淺灰字在半透明托盤上不管什麼底色都不到 4.5:1。停用的頁籤維持淺灰再變淡，看得出不能點（停用的元件不受對比下限限制）；選中的頁籤照舊變白。這條只改膠囊外觀，底線外觀的 LightWhite 維持淺灰。停用頁籤的標籤變淡 50%，兩種外觀都一樣。',
    '名稱前面第一個標籤是全圓角時（膠囊外觀），頁籤左內距縮成 3px。有框的標籤（例如 White）在字級 14px 時，標籤離頁籤外緣左、上都是 4px，兩個圓弧同心；沒框的標籤上面多 1px。這時選中頁籤的焦點框改畫在頁籤外面、留 1px 縫，用跟沒選中一樣的 calmblue/70：白框往內畫會貼著標籤。只看第一個標籤的形狀，不看顏色。layout="equal" 時平分寬度的頁籤例外：標籤和名稱一起置中，標籤不貼左緣，左內距照一般 12px；焦點框照樣畫在頁籤外面，不影響平分的寬度。設了 contentWidth 的那顆照內容寬，左內距照舊 3px。放不下、退回內容寬時，平分的頁籤左內距仍是 12px。',
    {
      type: 'warn',
      content: '膠囊頁籤放在不比 #E4E4E4 深的底上。托盤只有 10% 的白，底色會透上來：沒選中的名稱 #686868 在 #E4E4E4 上剛好 4.5:1，再深就不到。#E7E7E7 剛好過（名稱 4.59:1、沒選中的焦點框 3.63:1）。沒選中的焦點框用 calmblue/70 #2980ab，比其他元件的焦點框深一階，要到 #D0D0D0 才降到 3:1。',
    },
    {
      type: 'warn',
      content: '每個頁籤是 span role="tab"，不是原生 button：按鈕裡的字瀏覽器不讓人反白，Safari 連 user-select 都不理。Enter（按下就選）、空白鍵（放開才選、按下不捲頁面）由元件自己處理，並擋掉預設行為；外層的 keydown 處理要略過頁籤時，看 event.defaultPrevented，不要只看是不是 button。用 button[role=tab] 或 HTMLButtonElement 的屬性找頁籤的程式要改。',
    },
    '選中那顆頁籤的字可以反白複製（滑到字上是 I 字形游標）；點它本來就不會切換。沒選中的頁籤不能反白，點一下就是切換，連點兩下、三下也只是切過去、不會選到字：要複製它的字，先點過去再反白。頁籤之間的空隙、頁籤列的內距也不能反白，在空白處點兩下不會選到字；要反白選中那顆的字，從字上開始拖。複製出來不含報讀用的停頓逗號；名稱前面有標籤時，前置標籤和名稱之間、名稱和後面的標籤之間會複製出換行。膠囊外觀選中的頁籤反白時，用 calmblue/20 淺藍底、標題色的字（瀏覽器預設的半透明藍疊在深灰上，白字只有約 2.9:1），頁籤裡的小標籤也一樣；強制色彩模式下改用系統色 Canvas 底、CanvasText 字，跟著使用者的高對比主題走（選中的頁籤設了 forced-color-adjust: none，不另外設的話反白會照樣是寫死的淺藍）。底線外觀用瀏覽器預設的反白顏色。',
    '用滑鼠點頁籤時，Safari 也會把焦點給頁籤（原生按鈕在 Safari 點了不給焦點），三種瀏覽器一致。',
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
