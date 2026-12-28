import type { ComponentApi } from '../../../../docs/component-doc';

export const tooltipDirectiveDoc: ComponentApi = {
  id: 'tooltip-directive',
  selector: '[appTooltip]',
  summary: '[appTooltip]="text" · appTooltipDirection: top|bottom|left|right · appTooltipStyle: default|warning|grey · appTooltipOnlyWhenTruncated · appTooltipWrap · appTooltipFocusTrigger: any|keyboard · appTooltipShowOnTap · appTooltipExclusive · appTooltipEscapeStops: boolean|\'focus\' · [appTooltipFallbackPlacements] · appTooltipShowWhenTextAppears · [appTooltipIsTruncated] · [appTooltipHoverTarget] · appTooltipFocusWithin · appTooltipHideOnPress',
  props: [
    {
      name: 'appTooltip',
      type: 'string',
      desc: 'tooltip 顯示文字，空字串時不顯示',
    },
    {
      name: 'appTooltipDirection',
      type: "'top' | 'bottom' | 'left' | 'right'",
      default: "'top'",
      desc: '顯示方向（溢出時自動翻轉）',
    },
    {
      name: 'appTooltipStyle',
      type: "'default' | 'warning' | 'grey'",
      default: "'default'",
      desc: '外觀主題',
    },
    {
      name: 'appTooltipOnlyWhenTruncated',
      type: 'boolean',
      default: 'false',
      desc: '只在 host 文字真的被截斷（scrollWidth > clientWidth）時顯示，也只在那時給 host `tabindex=0`。host 自己負責 ellipsis。用 ResizeObserver＋MutationObserver 追蹤寬度與文字變化（2026-10-13）',
    },
    {
      name: 'appTooltipWrap',
      type: 'boolean',
      default: 'false',
      desc: '長文字換行：tooltip 文字最寬 520px，沒有空白的長字串也會斷行。給檔名、使用者自填標題這類可能很長的文字（2026-10-13）',
    },
    {
      name: 'appTooltipFocusTrigger',
      type: "'any' | 'keyboard'",
      default: "'any'",
      desc: '拿到焦點時什麼情況才顯示。any：一律顯示（原本的行為）。keyboard：最後一次操作是鍵盤（Tab、方向鍵）才顯示；滑鼠點開選單後程式把焦點放到第一項、滑鼠點了之後程式移焦點都不顯示，要滑過才出現。不看 :focus-visible（Safari 在滑鼠操作後程式移過去的焦點也算）。滑過照常顯示（2026-12-16）',
    },
    {
      name: 'appTooltipShowOnTap',
      type: 'boolean',
      default: 'false',
      desc: '觸控裝置點一下就顯示。提示框在觸控裝置平常藏起來（沒有滑過）；開了這個，手指或觸控筆點一下 host 立刻顯示（不等 300ms），點到別的地方或 4 秒後關閉，再點一次重新計時。滑鼠點擊不算。開了之後，觸控裝置上用鍵盤、觸控板打開的也看得到（iPad 接鍵盤、觸控板時）。Safari 點一下時原本的焦點被清掉，不會因此關掉。配 appTooltipOnlyWhenTruncated 時，沒被截斷點了也不顯示。給停用原因這類「不看就不知道為什麼」的提示用，一般補充說明不要開（2026-12-16）',
    },
    {
      name: 'appTooltipExclusive',
      type: 'boolean',
      default: 'false',
      desc: '同一時間只留一個：開了這個的提示框打開時，先關掉另一個開了這個的；焦點移到 host 以外的元素時也關。給停用原因用：滑鼠停在一個停用選項、再用方向鍵移到別項，原本那個不會留著（2026-12-16）',
    },
    {
      name: 'appTooltipEscapeStops',
      type: "boolean | 'focus'",
      default: 'false',
      desc: "按 Esc 只關提示框：提示框開著、焦點在 host 上時按 Esc，關掉提示框，這次按鍵不往外傳，外層的對話框、視窗不會跟著關；再按一次 Esc 才往外傳。沒開時 Esc 由定位服務在 document 上關提示框，外層同時收得到（2026-12-16）。'focus'：只攔因為焦點出現的提示，滑過出現的照沒開處理（Esc 關提示，同一下也傳給外層）。給按下去會打開東西的按鈕：滑過出現提示、用滑鼠點開浮層後，焦點留在按鈕上（Chrome、Firefox），攔下的話第一次 Esc 關不了浮層。app-icon-btn 用這個（2026-12-28）",
    },
    {
      name: 'appTooltipFallbackPlacements',
      type: 'readonly Placement[] | null',
      default: 'null',
      desc: "左右（或上下）兩側都放不下時依序改試的方向，例：['bottom', 'top']＝右側 → 左側 → 下方 → 上方，用第一個放得下的，箭頭跟著換。沒給（null）跟原本一樣：留在原本那側、夾回視窗內，可能蓋住 host（2026-12-16，選單的停用原因用）",
    },
    {
      name: 'appTooltipIsTruncated',
      type: '(() => boolean) | null',
      default: 'null',
      desc: '「有沒有被裁」由使用端判斷，配 appTooltipOnlyWhenTruncated 用。有給就在顯示當下呼叫它，不量 host 有沒有溢出；null 照原本量 host。給自己把字裁好才放進畫面的使用端：例如下拉的裁中間，畫面上已經是「開頭…結尾」，host 不會溢出，量 host 會判成沒被裁。有給時 host 能不能用 Tab 停到由使用端管，這裡不掛 tabindex（2026-12-22）',
    },
    {
      name: 'appTooltipHoverTarget',
      type: 'HTMLElement | null',
      default: 'null',
      desc: '滑過哪個元素算「滑過」。null 就是 host。給了之後滑進、滑出只看這個元素；提示照樣對著 host 定位，焦點照樣看 host。給提示對著一小段字、但整塊都該算滑過的使用端：例如下拉的全名提示對著文字，滑過選項整列、選取框整格（含箭頭與留白）都顯示（2026-12-23）。之後換成別的元素也跟著換；滑過顯示中換掉、滑鼠又不在新的元素上，提示關掉',
    },
    {
      name: 'appTooltipFocusWithin',
      type: 'boolean',
      default: 'false',
      desc: 'host 裡面的元素拿到焦點也算拿到焦點。沒開時只看 host 本身：focus、blur 不會冒泡，host 是外框、真正拿焦點的是裡面的按鈕時，用 Tab 移過去提示不會出現。開了之後焦點進到 host 裡面就照拿到焦點處理（appTooltipFocusTrigger、appTooltipShowWhenTextAppears、appTooltipEscapeStops 都照常），焦點在 host 裡面移動不算離開，移到 host 外面才關；滑鼠經過再移開也不關。切到別的視窗、分頁再切回來，瀏覽器把焦點還給 host 時，照切走前的狀態：切走前看得到才再出現（按下收起、Esc 關掉、用滑鼠點的都不出現）。畫面畫出來時決定，之後改不算（聽哪種焦點事件、焦點還在不在都照畫出來時的值）。給提示非掛在外框不可的使用端：app-icon-btn 的提示掛在外框，停用的按鈕收不到滑鼠事件，停用時滑過的提示才顯示得出來（2026-12-28）',
    },
    {
      name: 'appTooltipHideOnPress',
      type: 'boolean',
      default: 'false',
      desc: '按下 host（點擊，含在按鈕上按 Enter、空白鍵）時，收起因為焦點出現的提示，也取消還在等 0.3 秒的。焦點留在原處，要離開再回來才會再因焦點出現；例外是收起後焦點還在、提示的字又變了（列印換成「產生 PDF 中」、複製換成「已複製」），照拿到焦點顯示新的字，用 Esc 關掉之後字再變就不出現。滑過出現的不收：滑鼠還停在上面，移開才收。給按下去會打開東西的按鈕：打開的浮層若沒把焦點搬進去（例如只聽整頁 Esc 的預覽視窗），提示會浮在浮層上，第一次 Esc 也會被提示吃掉。app-icon-btn 有開（2026-12-28）',
    },
    {
      name: 'appTooltipShowWhenTextAppears',
      type: 'boolean',
      default: 'false',
      desc: '字從空的變成有字時，滑鼠或焦點已經在 host 上就接著顯示，不用先移開再回來（例：按鈕按下後變成停用並帶原因、處理中結束）。焦點在 host 上、而且當初是照 appTooltipFocusTrigger 拿到的（keyboard 時要是用鍵盤移來的，之後動了滑鼠、按了別的鍵都不影響），照拿到焦點顯示（滑鼠經過再移開不關，失焦才關）；不然滑鼠停在上面的照滑過。手指或觸控筆點過之後，:hover 會黏在最後點的地方，不算停在上面：不會自己跳出來，再點一下才顯示（要開 appTooltipShowOnTap）。沒開時跟原本一樣：字出現了也要等下一次滑過或拿到焦點才顯示。給停用原因用，一般提示不要開（2026-12-17）',
    },
  ],
  usage: [
    {
      label: '基本用法（app-icon-btn 不用這樣掛，設它自己的 tooltip 屬性，見下方說明）',
      code: `<span
  tabindex="0"
  [appTooltip]="'上次更新：昨天 14:30'"
  appTooltipDirection="top">
  已更新
</span>`,
    },
    {
      label: '警告樣式',
      code: `<span
  [appTooltip]="'此欄位為必填'"
  appTooltipStyle="warning"
  appTooltipDirection="bottom">
  必填欄位
</span>`,
    },
  ],
  usageNotes: [
    'app-icon-btn 已內建 appTooltip：透過它的 tooltip 與 tooltipPos 兩個 input 設定，不要再在 app-icon-btn 上另外掛 [appTooltip]（會出現兩個提示，鍵盤也叫不出外面掛的那個）；disabled 狀態下 tooltip 仍正常顯示，因為 appTooltip 綁在 app-icon-btn 的 wrapper div 上。焦點落在裡面的按鈕，所以它開了 appTooltipFocusWithin：用鍵盤移到按鈕上也會出現（2026-12-28 起；之前 Tab 移過去不會出現）。另外開了 appTooltipHideOnPress（按下就收，字變了照焦點顯示新的字）、appTooltipExclusive（跟別的提示互斥）、appTooltipEscapeStops=\'focus\'（只攔焦點叫出的）；放在 app-action-menu 裡時不開 appTooltipEscapeStops，Esc 照選單直接關（同 app-menu-item）。',
    '本體說的 tooltip「換行選項」在 Angular 是 appTooltipWrap：長字串（檔名、使用者自填標題）在 host 加上 [appTooltipWrap]="true"（2026-10-13 加回，選用、預設 false）。',
    { type: 'info', content: '觸控裝置（手機、平板，沒有滑鼠的裝置）上 tooltip 不會出現，電腦不論視窗多窄都照常顯示。判斷條件是 (hover: none) and (pointer: coarse)，跟 mendesky-web 判斷觸控裝置的條件一樣。只靠 tooltip 傳達的資訊，在觸控裝置上要另外找地方放。例外：開了 appTooltipShowOnTap 的（停用原因），觸控裝置上點一下就出現。' },
    '使用端要自己接 Esc 時看 isShown（唯讀，提示框現在開著、而且看得到沒有；排著要開、還沒開的不算，觸控裝置上被藏起來的也不算，這時 Esc 照常處理，2026-12-23）：例如 app-select 的選取框自己先處理 Esc，全名提示開著時第一次 Esc 只呼叫 onHide() 關提示，焦點留著、不往外傳（2026-12-22）。',
    { type: 'warn', content: 'Karma 跑在有滑鼠的桌機 Chrome，tooltip 會正常出現，量得到尺寸。量尺寸的測試要加「寬度大於 0」的檢查：量到 0 代表 tooltip 被藏起來了，「寬度 ≤ N」這類斷言會恆真。' },
  ],
};
