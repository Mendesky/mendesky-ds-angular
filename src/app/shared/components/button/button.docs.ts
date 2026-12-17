import type { ComponentApi } from '../../../../docs/component-doc';

export const buttonDoc: ComponentApi = {
  id: 'button',
  selector: 'app-button',
  summary: 'variant: filled|tonal|outlined|ghost|elevated · color: primary|success|danger|neutral · size: XXS|XS|S|M|L · leftIcon/rightIcon · [disabled] [fullWidth] [loading] loadingText loadingLabel · [clickableWhenDisabled] [disabledMessage] · disabledReason · ariaLabel [ariaPressed] [ariaCurrent] · ariaHaspopup [ariaExpanded] · (btnClick) (disabledClick)',
  props: [
    {
      name: 'variant',
      type: 'ButtonVariant',
      default: "'filled'",
      desc: 'filled | tonal | outlined | ghost | elevated',
    },
    {
      name: 'color',
      type: 'ButtonColor',
      default: "'primary'",
      desc: 'primary | success | danger | neutral（elevated 不需指定）',
    },
    {
      name: 'size',
      type: 'ButtonSize',
      default: "'M'",
      desc: 'XXS(17px) | XS(24px) | S(32px) | M(36px) | L(40px)',
    },
    {
      name: 'text',
      type: 'string',
      default: "''",
      desc: '按鈕文字',
    },
    {
      name: 'leftIcon',
      type: 'string',
      desc: '左側 icon 名稱（icon registry）',
    },
    {
      name: 'rightIcon',
      type: 'string',
      desc: '右側 icon 名稱',
    },
    {
      name: 'disabled',
      type: 'boolean',
      default: 'false',
      desc: '禁用狀態',
    },
    {
      name: 'fullWidth',
      type: 'boolean',
      default: 'false',
      desc: '撐滿父容器寬度',
    },
    {
      name: 'loading',
      type: 'boolean',
      default: 'false',
      desc: '處理中狀態；按鈕換成灰底 #e7e7e7、#686868 字（字與轉圈另疊 85% 透明度，畫面上約 #7b7b7b、對比 3.42:1；處理中算暫時不能用，WCAG 1.4.3 不要求 4.5:1），app-spinner 取代 icon（XXS、XS、S 12px；M 16px；L 24px）。點擊、Enter、Space 都不送 btnClick；點擊不冒泡（寫在 app-button 上的 (click) 與 document 層的「點外面就關」都收不到），Enter、Space 的 keydown 也不往外層傳；處理中按下、處理結束時還按著的 Enter 連發與 Space 放開也不送；滑過、按下不換色。焦點留在按鈕上（不設原生 disabled，改用 aria-disabled="true"、aria-busy="true"），用鍵盤送出的人處理結束後還在原處（Safari 用滑鼠點按鈕時本來就不會把焦點放到按鈕上）。處理中不要另外把 disabled 綁成同一個條件（例如 [disabled]="saving" [loading]="saving"），那樣會以 disabled 為準、焦點照舊掉走。沒設 loadingText 時，按鈕裡的字（文字、投影內容、標籤、說明、快捷鍵）都收成看不見、報讀照念，按鈕名稱跟處理前一樣。強制色彩下字、框線、轉圈是系統的停用色（GrayText），跟原生停用一樣。同時設了 disabled、沒設 disabledReason 時以 disabled 為準：原生停用（焦點照舊會掉走，loadingLabel 不念），設了 clickableWhenDisabled 也一樣；同時設了 disabled 與 disabledReason 時照處理中（焦點留著、aria-busy、念 loadingLabel），不顯示原因，處理結束後回到停用並帶原因；外觀是同一個灰底；名稱跟沒停用時一樣：沒設 loadingText 時保留原名稱，設了就是 loadingText。要讓報讀軟體念出在等什麼，設 loadingLabel',
    },
    {
      name: 'loadingText',
      type: 'string',
      default: "''",
      desc: 'loading=true 時顯示的替換文字（選填）。它換掉按鈕上的字，等於換按鈕名稱，報讀軟體不會主動念；要念出來用 loadingLabel',
    },
    {
      name: 'loadingLabel',
      type: 'string',
      default: "''",
      desc: '處理中念給報讀軟體聽的話（例：「送出中」）。設了就在按鈕外面放一個一直存在、看不見的 role="status"，處理中填字、結束清空；同時設了 disabled、沒設 disabledReason 時不填（設了原因時照處理中填字）。沒設就不放，處理中不會主動念任何話。loadingLabel 一開始就設好、不要跟著 loading 一起切換：報讀軟體只念已經在畫面上的區域裡新出現的字，按鈕一出現就是處理中、或 loadingLabel 跟 loading 同時設時，第一次常常不會念',
    },
    {
      name: 'description',
      type: 'string',
      default: "''",
      desc: '雙行模式：名稱下方的說明文字。有值時 height:auto、文字靠左。選單裡的選項改用 app-menu-item 的 description',
    },
    {
      name: 'shortcut',
      type: 'string',
      default: "''",
      desc: '鍵盤快速鍵提示（e.g. "⌘K"、"Ctrl+Shift+P"），顯示在按鈕右側，每個鍵一個框。有「+」用「+」拆，拆出空的一段時整段一框（"Ctrl++" 是一框）；沒有「+」時 ⌘ ⇧ ⌥ ⌃ 各自一框，其餘合成一框；其他字串整段一框。XXS 放不下框，直接顯示原字串。框只給眼睛看，報讀念原字串。只顯示提示，不綁定快速鍵行為；不傳或傳空字串就不顯示。選單裡的選項要用 app-menu-item，它沒有這個設定。',
    },
    {
      name: 'clickableWhenDisabled',
      type: 'boolean',
      default: 'false',
      desc: 'true 時改用 aria-disabled 取代原生 disabled，讓點擊事件仍可穿透。適用於「需顯示 disabled 原因」的主動作按鈕。處理中（loading）時例外：還是原生停用，點擊收不到、(disabledClick) 不觸發，焦點也會掉走。同時設了 disabledReason 時以 disabledReason 為準（見該列）。',
    },
    {
      name: 'disabledMessage',
      type: 'string | string[]',
      default: '[]',
      desc: 'clickableWhenDisabled=true 且 disabled=true 時，點擊按鈕上方顯示的 tooltip 訊息。單條傳 string，多條傳 string[]（以 bullet list 呈現）。',
    },
    {
      name: 'disabledReason',
      type: 'string',
      default: "''",
      desc: '停用的原因。disabled 為 true 而且這裡有字時：內層按鈕改用 aria-disabled（不用原生 disabled），Tab 停得到；滑鼠滑過、用鍵盤移到時，按鈕上方 8px 出現提示框（上方放不下換到下方；白底 #686868 字，5.57:1，長原因最寬 520px 換行，窄畫面不超過視窗寬）；變成停用並帶原因時，滑鼠停在按鈕上、或用鍵盤移到的焦點還在按鈕上，也會接著出現（處理中結束時一樣）；用手指或觸控筆點了按鈕、按鈕才變成停用時，不會自己跳出來，再點一下才顯示。觸控裝置點一下出現（手指、觸控筆都算），點別處或 4 秒後關；iPad 接鍵盤、觸控板時滑過、鍵盤移到也看得到。滑鼠操作後程式把焦點放上來不出現。鍵盤焦點還在時滑鼠移開不關。同一時間只顯示一個停用原因（另一個打開時、焦點移到別處時關）。按 Esc 只關提示框、焦點不動，這次按鍵不往外傳（在對話框裡不會連對話框一起關），再按一次 Esc 才往外傳。報讀軟體念名稱、「停用」，接著從 aria-describedby 念原因。點擊、Enter、Space（含按住的連發）都沒反應：不送 btnClick、disabledClick，點擊不冒泡（寫在 app-button 上的 (click) 與 document 層的「點外面就關」都收不到），Enter、Space 的 keydown 也不往外層傳（放開的 keyup 照常往外傳）。外觀跟原生停用一樣（灰底 #e7e7e7、字 #d3d3d3、游標 not-allowed，滑過、按下不變色，elevated 滑過也沒有陰影），強制色彩下字與框線是 GrayText。處理中（loading）時不顯示原因，照處理中（焦點留著、aria-busy、念 loadingLabel），處理結束時，滑鼠停在按鈕上、或用鍵盤移到的焦點還在按鈕上，就接著顯示原因；用手指或觸控筆點過的不會自己跳出來，再點一下才顯示。同時設了 clickableWhenDisabled 時以這裡為準（點了不跳 disabledMessage），開發模式在 console 警告。沒停用時設了也沒作用；只設 disabled 不設原因時照舊原生停用（Tab 跳過）。',
    },
    {
      name: 'ariaLabel',
      type: 'string',
      default: "''",
      desc: '報讀軟體念的名稱，套在內層 button 的 aria-label。只有圖示、沒有文字時必填；沒填時開發模式會在 console 警告。',
    },
    {
      name: 'ariaPressed',
      type: 'boolean | null',
      default: 'null',
      desc: '切換鈕的按下／未按下狀態，套在內層 button 的 aria-pressed。null 表示不是切換鈕，不輸出。',
    },
    {
      name: 'ariaCurrent',
      type: 'ButtonAriaCurrent | null',
      default: 'null',
      desc: "清單或導覽中的「目前這一項」，套在內層 button 的 aria-current。值為 'page' | 'step' | 'location' | 'date' | 'time' | 'true' | 'false'；null 不輸出。",
    },
    {
      name: 'ariaHaspopup',
      type: "ButtonAriaHaspopup | null",
      default: 'null',
      desc: "這顆按鈕會打開選單，套在內層 button 的 aria-haspopup。目前只接受 'menu'，用在打開放了 app-menu-item 的 app-action-menu 的按鈕；null 不輸出。Safari 關閉選單後，要同時有它和 ariaExpanded 才認得出觸發鈕、把焦點還給它。",
    },
    {
      name: 'ariaExpanded',
      type: 'boolean | null',
      default: 'null',
      desc: '選單現在開著沒，套在內層 button 的 aria-expanded。綁選單的開關狀態，true／false 照實輸出；null 不輸出。',
    },
    {
      name: '(btnClick)',
      type: 'EventEmitter',
      desc: '正常點擊事件輸出',
      isOutput: true,
    },
    {
      name: '(disabledClick)',
      type: 'EventEmitter',
      desc: 'clickableWhenDisabled=true 且 disabled=true 時，點擊觸發。父層監聽後可執行 scroll 到第一個欄位錯誤等操作。處理中（loading）時不觸發：那時按鈕是原生停用。',
      isOutput: true,
    },
    {
      name: 'leftLabel',
      type: 'BtnLabelConfig | null',
      default: 'null',
      desc: 'leftIcon 之後、文字之前的 app-label；null 為不顯示。格式 { text, color, size? }',
    },
    {
      name: 'centerLabel',
      type: 'BtnLabelConfig | null',
      default: 'null',
      desc: 'leftLabel 之後、文字之前的第二個 app-label；null 為不顯示',
    },
    {
      name: 'rightLabel',
      type: 'BtnLabelConfig | null',
      default: 'null',
      desc: '文字之後、rightIcon 之前的 app-label；null 為不顯示',
    },
  ],
  usage: [
    {
      label: '基本用法',
      code: `<app-button
  variant="filled"
  color="primary"
  size="M"
  text="確認"
  leftIcon="Done-OK"
  [disabled]="false"
  [fullWidth]="false"
  (btnClick)="onConfirm()"
></app-button>`,
    },
    {
      label: '只有圖示時給名稱',
      code: `<app-button
  variant="outlined"
  color="neutral"
  size="XS"
  leftIcon="LeftArrow"
  ariaLabel="上一頁"
  (btnClick)="goToPrevPage()"
></app-button>`,
    },
    {
      label: '清單中標示目前這一項',
      code: `<app-button
  [text]="item.label"
  [ariaCurrent]="item.id === currentId ? 'true' : null"
  (btnClick)="select(item.id)"
></app-button>`,
    },
    {
      label: '打開選單的按鈕（例：每頁筆數）',
      code: `<div class="page-size-wrap">
  <app-button
    variant="outlined"
    color="neutral"
    size="XS"
    [text]="'' + pageSize()"
    [ariaLabel]="'每頁顯示筆數 ' + pageSize()"
    ariaHaspopup="menu"
    [ariaExpanded]="pageSizeMenuOpen()"
    (btnClick)="pageSizeMenuOpen.set(!pageSizeMenuOpen())"
  ></app-button>
  @if (pageSizeMenuOpen()) {
    <app-action-menu ariaLabel="每頁顯示筆數" (closeMenu)="pageSizeMenuOpen.set(false)">
      @for (n of pageSizeOptions; track n) {
        <app-menu-item [label]="'' + n" [selected]="pageSize() === n" (itemClick)="pageSize.set(n)"></app-menu-item>
      }
    </app-action-menu>
  }
</div>`,
    },
    {
      label: '停用的原因用提示框顯示（disabledReason）：滑過、用鍵盤移到時上方出現，按鈕本身不放說明文字',
      code: `<app-button text="匯入" [disabled]="!!importBlockedReason()" [disabledReason]="importBlockedReason()"
  (btnClick)="startImport()"></app-button>`,
    },
  ],
  usageNotes: [
    {
      type: 'warn',
      content: 'ariaLabel 要寫成元件的設定（ariaLabel="…" 或 [ariaLabel]="…"）。直接寫 aria-label 或 [attr.aria-label] 會留在外層 app-button 上，到不了內層 button，報讀軟體讀不到。',
    },
    {
      type: 'info',
      content: 'app-button 用 Angular 預設的樣式封裝（Emulated），內部的 .btn 等 class 帶有元件專屬的屬性選擇器；使用端要覆寫按鈕內部樣式，寫在使用端元件自己的樣式裡碰不到這些 class；要寫在全域樣式表並讓權重高於元件內的規則，或在元件樣式裡用 ::ng-deep。',
    },
  ],
};
