import type { ComponentApi } from '../../../../docs/component-doc';

export const actionMenuDoc: ComponentApi = {
  id: 'action-menu',
  selector: 'app-action-menu',
  summary: '<ng-content> 直接放 app-menu-item 就是選單（要寫在同一個範本；ariaLabel 取名、選單的鍵盤與焦點規則）；選項還在載入時設 loading，載入中外框也是選單；篩選面板放 app-button、app-check-chip，設 variant="panel" 讓外框內距是 12px。點外面會發 (closeMenu)，由父層關閉',
  props: [
    {
      name: 'autoCloseOnAction',
      type: 'boolean',
      default: 'true',
      description: '點擊選單內部子元素時是否自動 emit closeMenu。簡單操作選單用預設 true；含輸入欄或多選的複雜篩選面板設 false。放了 app-menu-item 時，只有點到可以用的選項才發，點到分隔線、空白處或停用的選項都不發；設了 opensPanel 的選項（點了在旁邊打開面板）、設了 keepMenuOpen 的選項（例如載入失敗時的「重試」）也不發。',
    },
    {
      name: 'align',
      type: "'left' | 'right' | 'center'",
      default: "'left'",
      description: '選單相對觸發元素的水平對齊方向：left 左對齊 trigger、right 右對齊 trigger、center 水平置中 trigger。取代手動 style="right:0; left:auto" 寫法。**用綁定 [align]="\'right\'"，不要寫靜態 align="right"**：靜態屬性會留在 DOM，Chrome 當舊式 HTML 對齊，選單裡的純文字整個靠右（2026-10-02）。',
    },
    {
      name: 'anchorEl',
      type: 'HTMLElement | null',
      default: 'null',
      description: '外部 anchor element；用於 trigger 不是 host.parentElement 的情境（如 contenteditable 內的 inline chip）。傳入後走 element-anchored 模式，PortalPositioningService 自動 track scroll/resize 並即時 reposition。',
    },
    {
      name: 'fixedMode',
      type: 'boolean',
      default: 'false',
      description: '改走座標定位（attachAtPoint）而非 element-anchored。要設成 true，並傳 fixedTop、fixedBottom、fixedLeft、fixedRight 至少一個座標才走此模式；只設 true、沒傳座標時照舊貼著錨點。此模式不追蹤捲動。',
    },
    {
      name: 'fixedTop',
      type: 'number | null',
      default: 'null',
      description: 'fixedMode 的垂直座標，與 fixedBottom 二擇一。',
    },
    {
      name: 'fixedBottom',
      type: 'number | null',
      default: 'null',
      description: 'fixedMode 的垂直座標，與 fixedTop 二擇一。',
    },
    {
      name: 'fixedRight',
      type: 'number | null',
      default: 'null',
      description: 'fixedMode 的水平座標，與 fixedLeft 二擇一。',
    },
    {
      name: 'fixedLeft',
      type: 'number | null',
      default: 'null',
      description: 'fixedMode 的水平座標，與 fixedRight 二擇一。',
    },
    {
      name: 'fixedWidth',
      type: 'number | null',
      default: 'null',
      description: 'fixedMode 下指定選單寬度。',
    },
    {
      name: 'ancestorAnchorEl',
      type: 'HTMLElement | null',
      default: 'null',
      description: '巢狀 flyout 用（fixedMode 加固定座標；沒走座標定位時這個值不生效）：帶入父選單裡打開這個 flyout 的元素（例如設了 opensPanel 的 app-menu-item 的元素）。點此 flyout 內容時 click-outside 的 ancestor-protection 不會誤關父選單；按下那個元素本身也不算點外面，flyout 不會在按下時先關。要再按一次就關掉，那個元素的點擊要切換 flyout 開關（開著就關），不能每次都只打開：只打開的話，再按一次 flyout 不會關，還會重新打開一次。帶了這個值，那一項按右方向鍵時也找得到這個 flyout：flyout 已經開著、焦點還在那一項時，焦點移進 flyout。',
    },
    {
      name: 'autoFocusFirst',
      type: 'boolean',
      default: 'true',
      description: '打開時是否把焦點移到第一個選項。預設 true（More 選單：開了就用鍵盤選）。錨點是輸入框、使用者還要繼續打字時設 false（如搜尋框下方的「最近開啟」），否則游標會被搶進選單、打的字進不了輸入框；設 false 時由呼叫端負責鍵盤進入選單（如 ↓ 鍵聚焦第一項）。放了 app-menu-item 時，焦點停在 selected 為 true 的那一項，沒有選中項才停第一項；設 false 一樣不移。放了 app-menu-item、觸發鈕又是輸入框時，點外面關掉不會把焦點還給輸入框（游標不跳回去，一拿到焦點就打開的下拉也不會被重新打開），按 Esc 照樣還。沒放 app-menu-item 時先到第一顆按鈕，沒有按鈕才到第一個欄位或連結（輸入框、下拉、連結、可編輯區，含 app-select、app-date-picker、app-upload-dropzone 這類用 tabindex 做成的欄位）；tabindex="-1" 的輔助鈕（例如 app-number-input 的增減鈕）、原生停用（disabled）或看不到的元素不算；app-button 的「停用但可點」（clickableWhenDisabled，只輸出 aria-disabled）Tab 停得到，算。內容還在載入（只有骨架、沒有可以操作的東西）時，等內容出來再移，不限時間；在這之前焦點被移到別處就不移。DS v0.1.7 起。',
    },
    {
      name: 'ariaLabel',
      type: 'string',
      default: "''",
      description: '選單的名稱。外框是選單時（放了 app-menu-item，或 loading 為 true）輸出成外框的 aria-label，報讀軟體打開選單會先念它；用畫面上看得到的字，例如「排序」「每頁顯示筆數」。選單一定要設：沒設時載入中退回念「載入中」，內容回來後選單沒有名稱。外框不是選單時不輸出：拿 app-action-menu 當選項旁邊的面板時，外框直接寫 role="dialog" 和 aria-label 屬性取名，不要用 ariaLabel。',
    },
    {
      name: 'loading',
      type: 'boolean',
      default: 'false',
      description: '選項還在載入（例如使用者的權限還沒回來）時設 true：選單照常打開，裡面是 loadingRows 條骨架列。載入中不要放 app-menu-item；設回 false 的同一次畫面更新放進選項，至少一項。載入失敗時只放一項「重試」：description 寫「可用操作載入失敗」（標題下方顯示這行說明），並設 keepMenuOpen，按了不關選單；使用端在 itemClick 裡把 loading 設回 true，選單回到骨架，內容回來時焦點一樣移到第一項。沒設 keepMenuOpen 的話，autoCloseOnAction 預設 true，按了「重試」會發 (closeMenu)，選單就關了。載入中外框就是選單：role="menu"、aria-busy="true"，名稱是「{ariaLabel}，載入中」（沒設 ariaLabel 時是「載入中」），打開時焦點停在外框（報讀軟體念出名稱、Esc 照樣關）；骨架列 aria-hidden 不念；強制色彩模式下骨架畫成系統灰的實心條。使用端自己在外框寫了 role（例如選項旁邊的面板寫 role="dialog"）：載入中保留使用端的 role，只加 aria-busy="true" 和 tabindex="-1"，載入完 tabindex 還原成使用端原本的值（原本沒有就拿掉）；使用端自己寫的 aria-label 也保留，但設了 ariaLabel 時載入中名稱一樣是「{ariaLabel}，載入中」，載入完才還原成使用端原本的值。內容回來後焦點移到第一項（有已選中的單選項時移到那一項；按了「重試」、下一幀之前就又失敗回來也一樣），載入中焦點已經被移到選單外就不搶；高度從骨架補間到內容（300ms、--ease-enter），選項淡入 150ms，減少動態時直接換上；往上開的選單下緣在補間的每一幀都貼著觸發鈕。打開時就在載入中的，上下方向先用骨架的高度決定：內容回來比骨架矮就留在這一側；比骨架高、這一側放不下、另一側放得下，就換到另一側，不會蓋住觸發鈕。上下兩側都放不下時會夾在視窗內、蓋住觸發鈕：減少動態時留在原本這一側；有補間時每一幀都用當下的高度重新判斷，另一側的空間比這一側大的話，高度長到這一側放不下、另一側還放得下時會先換過去，最後停在那一側夾住，補間途中方向會跳一次。DS v0.21.18 起。',
    },
    {
      name: 'loadingRows',
      type: 'number',
      default: '3',
      description: '載入中的骨架列數，至少 1。放這次最多可能出現的項數：一列骨架約等於一個單行選項（32px），帶說明（description）的選項算 2 列，分隔線不用算。算少了通常不會蓋住觸發鈕：內容比骨架高、這一側放不下、另一側放得下時，選單換到另一側，只是內容回來時會換一次方向（上下都放不下時夾在視窗內，會蓋住觸發鈕，跟算多算少無關）；算多了內容回來時高度往回縮。DS v0.21.18 起。',
    },
    {
      name: 'variant',
      type: "'menu' | 'panel'",
      default: "'menu'",
      description: '外框內距。menu（預設）是 5px，給放 app-menu-item 或一排按鈕當選項的選單用。panel 是 --spacing/sm（12px），給把選單當面板外框、裡面自己排版的用，例如篩選面板、通知面板：裡面的標題、按鈕組、輸入框、分隔線不用再自己補內距，第一塊是標題還是按鈕組，離外框都是 12px。只改內距，關閉時機、焦點、角色照其他設定；篩選面板通常也要設 autoCloseOnAction="false"。內距算在寬度裡（border-box）：寫了 width，或內容窄、外框停在最小寬度時，改成 panel 外框寬度不變；沒寫 width、外框跟著內容變寬時，panel 比 menu 寬 14px（左右各多 7px），裡面原本自己補的內距拿掉就扯平。當選單用的（放 app-menu-item，或一排 app-button 當選項）不要用 panel：選項離外框太遠，跟其他選單不一致。',
    },
    {
      name: '(closeMenu)',
      type: 'EventEmitter<void>',
      desc: '應關閉選單時觸發：點選單外面、按 Esc，或 autoCloseOnAction=true 時點選單內部。放了 app-menu-item 時，按 Tab 也會觸發，點內部則只有點到可以用的選項才算，設了 opensPanel 或 keepMenuOpen 的選項不算。',
      isOutput: true,
    },
  ],
  events: [
    {
      name: 'closeMenu',
      type: 'EventEmitter<void>',
      description: '點選單外面（backdrop）、按 Esc，或 autoCloseOnAction=true 時點選單內部，發射此事件；放了 app-menu-item 時按 Tab 也會發。父層用 @if 控制顯示，監聽此事件設為 false 即可關閉。',
    },
  ],
  usage: [
    {
      label: 'More 操作選單：選項用 app-menu-item（autoCloseOnAction 預設 true）',
      code: `<div class="plan-header__more">
  <app-icon-btn size="16" ariaLabel="更多操作" ariaHaspopup="menu" [ariaExpanded]="isPlanMenuOpen()"
    (btnClick)="isPlanMenuOpen.set(!isPlanMenuOpen())">
    <app-icon name="More" size="16"></app-icon>
  </app-icon-btn>

  @if (isPlanMenuOpen()) {
    <app-action-menu ariaLabel="更多操作" (closeMenu)="isPlanMenuOpen.set(false)">
      <app-menu-item label="編輯此規劃" icon="Edit" (itemClick)="editPlan()"></app-menu-item>
      <app-menu-item label="刪除此規劃" icon="Trash-Del" tone="danger" (itemClick)="deletePlan()"></app-menu-item>
    </app-action-menu>
  }
</div>`,
    },
    {
      label: '複雜篩選面板（variant="panel"、autoCloseOnAction="false"）：不放 app-menu-item，不會變成選單',
      code: `<div class="filter-wrap">
  <button (click)="toggleFilter('kanban', $event)">看板</button>

  <app-action-menu *ngIf="activeFilter() === 'kanban'"
    variant="panel"
    style="min-width:220px"
    [autoCloseOnAction]="false"
    (closeMenu)="activeFilter.set(null)">
    <!-- 含勾選、輸入等互動元素 -->
    <app-check-chip *ngFor="let s of columns" ...></app-check-chip>
    <app-button variant="elevated" size="S" text="還原預設"></app-button>
  </app-action-menu>
</div>`,
    },
  ],
  usageNotes: [
    {
      type: 'info',
      content: '打開時面板從觸發鈕那一側放大淡入（150ms），關閉時縮回觸發鈕再消失（100ms）；使用者設了減少動態時只淡入淡出，不縮放。關閉動畫要使用端在 app.config 的 providers 加 { provide: REMOVE_STYLES_ON_COMPONENT_DESTROY, useValue: false }（從 @angular/platform-browser 匯入）：Angular 17 預設在元件銷毀時拿掉它的樣式，沒設的話關閉就直接消失，不播動畫。這是整個應用程式的設定：設成 false 後，每種元件的樣式第一次用到就一直留在頁面上（數量以元件種類為上限）。縮回的 100ms 裡面板還在頁面上，點不到、報讀軟體讀不到，id 與 data-testid 已經拿掉；e2e 用 class 或標籤找面板時，要排除 .ds-overlay-leaving。',
    },
    '直接放在 app-action-menu 裡的 ghost 按鈕（app-button variant="ghost"），滑過、鍵盤焦點、按下的顏色由選單統一換掉，使用端不用改（2026-12-14 提案 C）。「直接放」指按鈕是選單外框的直接子元素；中間隔著 @if、@for、ng-container 也算，這些不產生元素。包在使用端自己的 div 裡的按鈕（例如把 app-action-menu 當面板外框、裡面自己排版的通知面板）算面板內容，顏色跟選單外的按鈕一樣。要讓一排選項照選單的顏色，就不要再包一層 div。藍色款跟 app-menu-item 一樣：滑過、鍵盤焦點中藍底白字（--option/hover），按下深一階（--option/pressed）。紅色款滑過紅底白字（--option/danger-hover），按下深一階（--option/danger-pressed）。灰色款是中性動作，維持灰色：滑過、鍵盤焦點深灰底白字（--button/neutral-darker-hover），按下深一階（--button/neutral-darkest-actived）。有說明的按鈕，說明字平常用 --text/body，有底色時跟標題一起變白。按鈕裡的 app-label：透明底的（LightWhite、Transparent、GreyOutline）有底色時字變白；有自己底色的（White、Grey16 這類）字色不變。停用的按鈕不變。選單外的同款按鈕不受影響。強制色彩模式（Windows 高對比）下三種都改畫系統醒目色內框。焦點跟 app-menu-item 一樣跟著滑鼠：滑鼠移到這些按鈕，焦點就移過去；焦點在浮層裡的欄位時不移（輸入框、多行輸入框、下拉、日期欄位、可編輯區；勾選框和單選鈕不算）；鍵盤焦點的底色和外側焦點框只在最後一次操作是鍵盤時才有，滑鼠點開時第一顆不塗色；滑鼠停在一顆上改按鍵盤時，那顆不算滑過。停用的、包在使用端 div 裡的按鈕、其他款式的按鈕（例如實心的「套用」）焦點不跟過去。',
    '本體說明裡負責 anchor 追蹤與 z-index 遞增的「浮層定位服務」，在 Angular 是 PortalPositioningService；app-action-menu 內部用它做定位與 anchor 追蹤。',
    '父層不需要額外寫 @HostListener 處理 click-outside：PortalPositioningService 在 document 上以 capture-phase pointerdown 偵測外部點擊，點到外部時 app-action-menu emit (closeMenu)。',
    'z-index 的下限是 PortalPositioningService 裡的常數 Z_INDEX_FLOOR（9999），每開一個 portal +1。',
    '「是不是選單」不用另外設定：app-menu-item 透過注入（MENU_CONTEXT）向外層的 app-action-menu 登記，有一個登記就進選單模式；loading 為 true 時還沒有選項，外框也先當選單。哪些 app-menu-item 登記得到，見下一條。',
    {
      type: 'warn',
      content: '只有跟 app-action-menu 寫在同一個範本、包在它標籤裡面的 app-menu-item 才會登記（包在 @if、@for、*ngFor 裡也算）。下面三種不會登記，app-menu-item 會變回選單外的按鈕，外框也不會變成選單：寫在你自己元件的範本裡、再把那個元件放進 app-action-menu；用 ng-template 宣告在 app-action-menu 外面、再用 ngTemplateOutlet 插進去；用 ViewContainerRef.createComponent 或 NgComponentOutlet 動態建立。要做選單時，app-menu-item 直接寫在 app-action-menu 裡。',
    },
    {
      type: 'warn',
      content: '選單的名稱寫成元件設定 ariaLabel。外框不是選單時（沒放 app-menu-item、也不在載入中）ariaLabel 不會輸出，元件也不會幫外框加角色。這種浮層要名稱時（例如選項旁邊的面板），外框直接寫 role="dialog" 和 aria-label 屬性；元件不會拿掉使用端自己寫的這兩個屬性，設了 loading 也一樣：載入中保留使用端的 role，載入完 role、aria-label 都還在（外框同時設了 ariaLabel 時，載入中名稱是「{ariaLabel}，載入中」，載入完還原成使用端寫的 aria-label）。',
    },
    {
      type: 'info',
      content: '放了 app-menu-item 的選單關掉後，焦點要還給觸發鈕。Safari 用滑鼠點按鈕時不會把焦點給它，這時要靠 aria-haspopup 和 aria-expanded 認出觸發鈕，兩個都要設：觸發鈕是 app-button 或 app-icon-btn 就設 ariaHaspopup="menu" 和 [ariaExpanded]（屬性會落在它們裡面那顆 button 上），原生 <button> 直接寫 aria-haspopup="menu" 和 [attr.aria-expanded]，aria-expanded 跟著選單開關變。認的範圍是 app-action-menu 原本的上一層元素；有傳 anchorEl 時改成 anchorEl 本身與它裡面，anchorEl 本身就是 aria-haspopup 為 menu 或 true 的按鈕時直接用它。範圍裡認的是 aria-haspopup 為 menu 或 true、選單開著時標著 aria-expanded="true" 的那顆；打開對話框（dialog）、清單（listbox）的按鈕不算。同時有好幾顆標著時（例如同一個外層裡另一個選單也開著），取打開前有焦點的那顆；打開前的焦點不在其中任何一顆上，就不從裡面挑。只有一顆標著、但打開前的焦點在範圍裡別的地方時，也不認它：例如上一層的浮層一直開著，打開浮層的按鈕（aria-haspopup 是 menu）一直標著，這個選單是從浮層裡的元素打開的。焦點停在包著那顆標著的按鈕的外框上，不算別的地方：只開一個選單時，Safari 點觸發鈕，焦點會停在這種外框上（例如加了 tabindex="-1" 的 role="gridcell" 格子）。這一條要打開前的焦點落在打開選單的元素上才認得出來，也就是用 Chrome 滑鼠點、用鍵盤打開，或點的是 tabindex="0" 這類 Safari 也會給焦點的元素。Safari 用滑鼠點、iPhone 用手指點原生按鈕時，按鈕拿不到焦點，這一條認不出來，焦點可能跳到打開浮層的按鈕。所以打開選單的按鈕一定要照規格設 aria-expanded：設了就有兩顆標著，照前面好幾顆標著的規則挑，不會還到打開浮層的按鈕。認出來的觸發鈕優先於打開前有焦點的元素：Safari 點按鈕時，焦點會落到外面那層點得到焦點的元素（例如 tabindex="-1" 的對話框卡片），打開前有焦點的可能是那一層。認不出來時，才還給打開前有焦點的元素；Safari 用滑鼠點、打開前沒有元素有焦點時，焦點就不還。沒有一顆標著 aria-expanded="true" 就不猜，範圍裡只有一顆選單按鈕也一樣，因為用 fixedMode 放在範本最外層、由鍵盤快捷鍵或右鍵打開的選單，那顆可能跟它無關。用 Chrome 滑鼠點、或用鍵盤打開時，打開前焦點就在觸發鈕上，漏設 aria-expanded 看不出來，要用 Safari 滑鼠點來驗。同一個外層裡放好幾個選單、用同一個狀態切換（打開 B 就關掉 A）時，按 B 的觸發鈕關掉 A 不會把焦點拉回 A 的觸發鈕，B 關掉後焦點回到 B 的觸發鈕。',
    },
  ],
};
