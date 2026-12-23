import type { ComponentApi } from '../../../../docs/component-doc';

export const modalCloseBtnDoc: ComponentApi = {
  id: 'modal-close-btn',
  selector: 'app-modal-close-btn',
  summary: 'ariaLabel · disabled · (closeClick) — 統一的 modal 關閉 X 鈕（原生 button 包 No-X-Cancel 圖示）',
  props: [
    {
      name: 'ariaLabel',
      type: 'string',
      default: "'關閉'",
      desc: '無障礙標籤；情境特定可覆寫（如「關閉費用設定」）',
    },
    {
      name: 'disabled',
      type: 'boolean',
      default: 'false',
      desc: '停用（原生 disabled）。放在 app-modal-shell 裡、送出中要鎖時不用設這個：設外殼的 busy，X 會自動跟著鎖（改用 aria-disabled，焦點在 X 上時留著；接不上的寫法見下方說明）。同時設了 disabled 時以 disabled 為準（原生停用）',
    },
    {
      name: '(closeClick)',
      type: 'EventEmitter<void>',
      desc: '點擊時觸發；parent 決定 dirty 時直接關還是彈二次確認',
      isOutput: true,
    },
  ],
  usage: [
    {
      label: '基本用法',
      code: '<app-modal-close-btn (closeClick)="requestClose()"></app-modal-close-btn>',
    },
    {
      label: '送出中跟著外殼鎖住',
      code: `<app-modal-shell [isOpen]="open" [busy]="saving()" (escapePress)="requestClose()">
  <app-modal-close-btn (closeClick)="requestClose()"></app-modal-close-btn>
  …
</app-modal-shell>`,
    },
  ],
  usageNotes: [
    {
      type: 'info',
      content: '搭配 app-modal-shell 時寫 [canDismiss]="!isDirty()"（backdrop 受 dirty gate），X 鈕綁 (closeClick)。',
    },
    {
      type: 'info',
      content: '放在 app-modal-shell 裡時，外殼的 busy 為 true 會自動鎖住：aria-disabled="true"，點擊、Enter、Space 都不送 (closeClick)，焦點在 X 上時留著，外觀跟原生停用一樣（只有圖示變淡，焦點框維持原色）。不在外殼裡就不受影響；從外層轉放進來的 X 接不上，見下一則。',
    },
    {
      type: 'warning',
      content: 'X 接的是「寫這顆 X 的那份 template」裡最近的 app-modal-shell，不是畫面上包住它的那一個。直接寫在外殼裡、或寫在放進去的子元件自己的 template 裡都會跟著鎖。有兩種寫法接不上（不會鎖，也沒有警告）：X 寫在外殼外面的 ng-template，再用 ngTemplateOutlet 放進來；或是包了一層元件，用 ng-content 把 X 轉進它自己的 app-modal-shell（外面若還有別的對話框，X 反而跟著外面那個鎖）。這兩種情況自己設 X 的 [disabled]（會是原生停用，焦點會掉）或在 closeClick 處理函式裡擋。另外，外殼忙碌時卡片裡每一顆 app-modal-close-btn 都會鎖，包含不是用來關這個外殼的。',
    },
  ],
};
