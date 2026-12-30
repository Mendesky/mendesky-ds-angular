import type { ComponentApi } from '../../../../docs/component-doc';

export const menuItemDoc: ComponentApi = {
  id: 'menu-item',
  selector: 'app-menu-item',
  summary: "label（必填）· description · icon · tone: neutral|danger · [disabled] · disabledReason · [selected]: boolean|null（null＝一般動作）· opensPanel: 'dialog'|null · [panelOpen] · [keepMenuOpen]（點了不關選單） · [details]: string[]（補充說明面板） · (itemClick) · 文字後面可投影 app-label",
  props: [
    {
      name: 'label',
      type: 'string',
      desc: '這一項要做什麼，或代表哪一個值。必填。',
    },
    {
      name: 'description',
      type: 'string',
      default: "''",
      desc: '顯示在文字下方的說明。有值時文字變成粗體標題（一般項目是深色，tone 是 danger 時維持紅字），說明用灰色（--text/body，跟一般文字同色；--text/body-light 在白底只有 3.07:1，小字不夠）；一行最寬 16em（約 16 個字），超過就換行。內層按鈕用 aria-describedby 指向它，不算進名稱。停用時用它寫原因。空字串不顯示。',
    },
    {
      name: 'icon',
      type: 'string',
      default: "''",
      desc: '文字左邊的圖示，填 DS 圖示名稱（例如 Trash-Del、Archive）。顏色跟著文字走，報讀軟體不念。空字串不顯示。',
    },
    {
      name: 'tone',
      type: 'MenuItemTone',
      default: "'neutral'",
      desc: "'neutral' | 'danger'。danger 是紅字的危險動作。滑過、鍵盤移到、面板開著時是紅底白字（--option/danger-hover），按下再深一階（--option/danger-pressed）。",
    },
    {
      name: 'disabled',
      type: 'boolean',
      default: 'false',
      desc: '停用。內層按鈕用 aria-disabled="true"，不用原生 disabled，所以在選單裡方向鍵還停得到；點了、按 Enter 都不會發 itemClick，選單也不會關。整項換成灰 50（--color/grey/50，深色模式是 --text/disabled），標題不加粗；原因寫在 description，或不想在選項下方放字時寫在 disabledReason（滑過才顯示）。',
    },
    {
      name: 'disabledReason',
      type: 'string',
      default: "''",
      desc: '停用的原因，用提示框顯示，選項下方不放字。disabled 為 true 而且這裡有字時：滑鼠滑過、用方向鍵移到這一項時，選項右側 8px 出現提示框（右邊放不下換到左側；窄畫面兩側都放不下時放在選項下方，下方也放不下放上方，不蓋住選項自己，會暫時蓋住相鄰的選項；白底 #686868 字，5.57:1，長原因最寬 520px 換行，窄畫面不超過視窗寬）；觸控裝置點一下出現（手指、觸控筆都算，選單不關），點別處或 4 秒後關；iPad 接鍵盤、觸控板時滑過、方向鍵移到也看得到。同一時間只顯示一個停用原因：滑鼠停在一項、再用方向鍵移到別項時，原本那個關掉。變成停用並帶原因時，滑鼠停在這一項上、或用方向鍵移到的焦點還在這一項上，原因會接著出現，不用移開再回來；用手指或觸控筆點了這一項、這一項才變成停用時，不會自己跳出來，再點一下才顯示。用滑鼠點開選單、焦點被放到這一項時不出現，要滑過。報讀軟體念名稱、「停用」，接著從 aria-describedby 念原因（有 description 時說明在前）。這時不顯示補充說明面板（details），兩個浮層會疊在同一側。選單關掉時提示框一起移除。外觀跟一般停用一樣。沒停用時設了也沒作用。選單外（例如篩選面板的排序區）也一樣有作用。',
    },
    {
      name: 'selected',
      type: 'boolean | null',
      default: 'null',
      desc: '不設（null）是一般動作；設成 true／false 就是一組單選裡的一個值，true 是選中（最深藍實心底白字，深色模式是淺藍底深藍字，不加打勾）；選中的項目再滑過、鍵盤移到、按下時底色不變，改畫 2px 內框。在 app-action-menu 裡輸出 role="menuitemradio" 與 aria-checked；在選單外輸出 aria-pressed。',
    },
    {
      name: 'opensPanel',
      type: "MenuItemPanel | null",
      default: 'null',
      desc: "點了會在旁邊打開面板時設 'dialog'（面板裡是按鈕、輸入框這類一般內容）。右邊加 RightArrow 箭頭，內層按鈕輸出 aria-haspopup 與 aria-expanded。在 app-action-menu 裡點了不關選單，焦點留在這一項；焦點在上面時按右方向鍵也會發 itemClick。面板已經開著時按右方向鍵不發，改成把焦點移進面板（面板要用 fixedMode 加固定座標打開、ancestorAnchorEl 指回這一項）。",
    },
    {
      name: 'panelOpen',
      type: 'boolean',
      default: 'false',
      desc: '旁邊的面板開著沒。設了 opensPanel 才有作用：輸出成 aria-expanded，true 時跟滑過一樣是中藍底白字（危險項目是紅底白字）。面板開關由使用端自己管。',
    },
    {
      name: 'keepMenuOpen',
      type: 'boolean',
      default: 'false',
      desc: '放在 app-action-menu 裡時，點了（或按 Enter、空白鍵）不關選單。用在按了之後選單內容會換掉、要留在選單裡的項目，例如載入失敗時的「重試」：使用端在 itemClick 裡把動作選單的 loading 設回 true，選單回到骨架。一般動作不要設，執行完就該關。放在選單外沒有作用。DS v0.21.18 起。',
    },
    {
      name: 'details',
      type: 'readonly string[] | null',
      default: 'null',
      desc: '補充說明，每一個字串是一條，只能是純文字。滑過這一項，或用鍵盤移到這一項時，選單右邊出現一塊面板，標題是 label，下面列出每一條；用滑鼠點開選單時不會自己出現。滑鼠移出選單時面板留著，滑過沒有 details 的項目才收起來，選單關掉就消失。內層按鈕的 aria-describedby 另外指向藏起來的條列文字，接在 description 後面念。只在 app-action-menu 裡有作用；設了 opensPanel 時不生效；停用而且有 disabledReason 時不顯示面板，條列也不念（兩個浮層會疊在同一側）。null 或空陣列不顯示。',
    },
    {
      name: '(itemClick)',
      type: 'EventEmitter<void>',
      desc: '點一下，或焦點在上面時按 Enter、空白鍵就會觸發；停用時不觸發。',
      isOutput: true,
    },
  ],
  usage: [
    {
      label: '從幾個值裡選一個（排序選單）：觸發鈕標 ariaHaspopup、ariaExpanded，選單用 ariaLabel 取名',
      code: `<div class="sort-wrap">
  <app-button variant="ghost" color="neutral" size="S" text="排序"
    ariaHaspopup="menu" [ariaExpanded]="sortOpen()"
    (btnClick)="sortOpen.set(!sortOpen())"></app-button>

  @if (sortOpen()) {
    <app-action-menu ariaLabel="排序" (closeMenu)="sortOpen.set(false)">
      @for (opt of sortOptions; track opt.value) {
        <app-menu-item [label]="opt.label" [selected]="sort() === opt.value"
          (itemClick)="sort.set(opt.value)"></app-menu-item>
      }
      <app-divider role="separator"></app-divider>
      <app-menu-item label="還原預設" (itemClick)="sort.set('newest')"></app-menu-item>
    </app-action-menu>
  }
</div>`,
    },
    {
      label: '執行動作的選單：圖示、停用（原因寫在說明）、危險動作',
      code: `<app-action-menu ariaLabel="更多操作" (closeMenu)="moreOpen.set(false)">
  <app-menu-item label="編輯項目" icon="Edit" (itemClick)="edit()"></app-menu-item>
  <app-menu-item label="封存項目" icon="Archive" [disabled]="!!archiveBlockedReason()"
    [description]="archiveBlockedReason()" (itemClick)="archive()"></app-menu-item>
  <app-menu-item label="刪除項目" icon="Trash-Del" tone="danger" (itemClick)="remove()"></app-menu-item>
</app-action-menu>`,
    },
    {
      label: '停用的原因用提示框顯示、選項下方不放字（disabledReason）：滑過或用方向鍵移到時右側出現',
      code: `<app-action-menu ariaLabel="匯入" (closeMenu)="importOpen.set(false)">
  <app-menu-item label="從檔案匯入" (itemClick)="importFile()"></app-menu-item>
  <app-menu-item label="從來源匯入" [disabled]="!!sourceBlockedReason()"
    [disabledReason]="sourceBlockedReason()" (itemClick)="importSource()"></app-menu-item>
</app-action-menu>`,
    },
    {
      label: '在旁邊打開面板：選項設 opensPanel、panelOpen，點擊切換面板開關；面板是另一個 app-action-menu，標成對話框，ancestorAnchorEl 傳那一項的元素',
      code: `<app-action-menu ariaLabel="更多操作" (closeMenu)="closeAll()">
  <app-menu-item #exportItem label="匯出" icon="Download" opensPanel="dialog"
    [panelOpen]="exportOpen()" (itemClick)="toggleExport()"></app-menu-item>
  <app-menu-item label="編輯項目" icon="Edit" (itemClick)="edit()"></app-menu-item>
</app-action-menu>

@if (exportOpen()) {
  <!-- 打開時焦點移進面板（app-action-menu 預設會移，內容載入中就等內容出來）；
       面板裡按 Esc 只關面板，焦點回到「匯出」；按「匯出」以外的地方照常關面板。
       名稱用原生 aria-label 屬性：面板裡沒放 app-menu-item，ariaLabel 不會輸出 -->
  <app-action-menu role="dialog" aria-label="匯出" [autoCloseOnAction]="false"
    [fixedMode]="true" [fixedTop]="exportTop()" [fixedLeft]="exportLeft()"
    [ancestorAnchorEl]="exportItemEl()?.nativeElement ?? null" (closeMenu)="exportOpen.set(false)">
    <!-- 面板內容：app-button-group、app-button -->
  </app-action-menu>
}`,
    },
    {
      label: '補充說明：名稱很像的幾個選項，用 details 分幾點寫出差異',
      code: `<app-action-menu ariaLabel="匯出" (closeMenu)="exportOpen.set(false)">
  <app-menu-item label="匯出成 CSV" (itemClick)="exportAs('csv')"
    [details]="['只有文字與數字，沒有格式', '適合再匯入其他系統']"></app-menu-item>
  <app-menu-item label="匯出成 PDF" (itemClick)="exportAs('pdf')"
    [details]="['版面固定，不能再編輯', '適合寄出或存檔']"></app-menu-item>
</app-action-menu>`,
    },
    {
      label: '文字後面放標籤（自訂內容）',
      code: `<app-menu-item [label]="item.name" (itemClick)="open(item.id)">
  <app-label color="Grey70" size="XXS" [text]="item.typeLabel"></app-label>
  @if (item.archived) {
    <app-label color="LightWhite" size="XXS" text="已封存"></app-label>
  }
</app-menu-item>`,
    },
    {
      label: '放在選單外的一組單選（篩選視窗的排序區）：外層標成群組並給名稱',
      code: `<div role="group" aria-label="排序">
  @for (opt of sortOptions; track opt.value) {
    <app-menu-item [label]="opt.label" [selected]="sort() === opt.value"
      (itemClick)="sort.set(opt.value)"></app-menu-item>
  }
</div>`,
    },
  ],
  usageNotes: [
    'app-menu-item 透過注入（MENU_CONTEXT）找外層的 app-action-menu 登記：直接寫在 app-action-menu 的內容裡（包在 @if、@for、*ngFor 裡也可以），那個動作選單就變成選單模式；寫在 app-action-menu 外面就是選單外的單選按鈕。只找同一個範本：寫在你自己元件範本裡的 app-menu-item，就算那個元件被放進 app-action-menu，也一樣是選單外的按鈕，不會把外面的浮層變成選單；用 ViewContainerRef.createComponent 或 NgComponentOutlet 動態建立的也一樣。',
    {
      type: 'warn',
      content: '要聽 (itemClick)，不要在 app-menu-item 上聽 (click)。停用的項目沒有用原生 disabled，裡面按鈕的 click 事件照樣會冒到外框，(click) 在停用時也會觸發。',
    },
    '狀態顏色跟 app-select 的下拉選項、app-autocomplete 的選項、app-result-list 的列共用同一組 --option/* token（2026-12-14 提案 C）：滑過、鍵盤移到是中藍底白字（--option/hover），按下深一階（--option/pressed），選中是最深藍底白字（--option/selected；深色模式是淺藍底深藍字，--option/text-on-selected）。鍵盤移到時除了中藍底，外側的焦點框照舊畫；選中的項目再滑過、鍵盤移到、按下時，底色不變，改畫 2px 內框（--option/selected-hover-ring）。強制色彩模式（Windows 高對比）下滑過、鍵盤移到、按下改畫系統醒目色內框，選中用系統選取色實心底，兩者分得出來。',
    '在 app-action-menu 裡，焦點跟著滑鼠，選單裡永遠只有一列有底色（2026-12-14 選定，跟 Windows、Mac 內建選單一樣）。滑鼠移到可用的項目，焦點就移過去，按 Enter 執行的就是看到的那一項；停用的項目不搶焦點，滑鼠移出選單焦點留在原處；焦點不在選單裡時（例如 autoFocusFirst 設 false、焦點留在錨點輸入框）不搶；焦點在選單裡的欄位時也不搶（輸入框、多行輸入框、下拉、日期欄位、可編輯區；勾選框和單選鈕不算）。捲動時滑鼠停著不動不算移動。「鍵盤移到」的底色和外側焦點框只在最後一次操作是鍵盤時才有：用滑鼠點開選單時第一項有焦點但不塗色，Safari 也一樣。滑鼠停在一項上改按方向鍵時，只有鍵盤移到的那一項有底色，滑鼠下那一項不算滑過，滑鼠一動就恢復。報讀軟體會念出滑鼠移到的那一項。選單外的 app-menu-item 照舊：鍵盤焦點的底色看瀏覽器的鍵盤焦點（:focus-visible），焦點不跟著滑鼠。',
    '投影進來的 app-label：透明底的（LightWhite、Transparent、GreyOutline）字直接畫在項目的底色上，字色來自 CSS 變數 --text/body、--text/title、--text/body-light。滑過、鍵盤移到、按下、選中、面板開著時元件把這三個變數改成底色上的字色，標籤字跟著變：白色，深色模式選中時是深藍。標籤的編號也跟著反白，圓形用這個字色（--label-dot-bg）、數字用項目的底色（--label-dot-text）。停用時字改成灰 50，跟標題一樣，編號不變。有自己底色的標籤（White、Grey16、Grey25、Green 這類）字色跟自己的底配，不會跟著變。自訂內容用這三個變數的字也一樣會變；寫死顏色的不會變。',
    'ancestorAnchorEl 要的是元素，不是元件。用 viewChild(\'exportItem\', { read: ElementRef }) 取到 ElementRef，傳它的 nativeElement（app-menu-item 的元素）；不傳的話，點面板裡面會把外面的選單當成點外面關掉，再按一次「匯出」也會先關掉面板、放開時又打開。',
    '補充說明面板由外層的 app-action-menu 畫，搬到 body 底下，所以一個選單同時只有一塊。面板寬 320px，放在選單右邊隔 8px、頂端對齊那一列；右邊放不下改放左邊，下面放不下往上移。左右都放不下 320px 時放在空間大的那邊、縮窄到放得下，不到 200px 就不顯示；面板不蓋住選單，疊放層級跟選單一樣。頁面捲動、選單移動或視窗大小改變時跟著重新對齊。點面板算點在選單裡：選單不關，底下的東西也不會被點到，焦點留在選單的那一項。觸控裝置上不顯示（條件是 (hover: none) and (pointer: coarse)），所以一定要知道的事不要只寫在 details。',
    '文字後面的自訂內容放在內層按鈕裡、沒有 aria-hidden，報讀軟體會把它接在 label 後面一起念進名稱，例如「項目 C 圖片 已封存」。',
  ],
};
