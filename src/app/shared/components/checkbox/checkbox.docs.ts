import type { ComponentApi } from '../../../../docs/component-doc';

export const checkboxDoc: ComponentApi = {
  id: 'checkbox',
  selector: 'app-checkbox',
  summary: '[checked] [indeterminate] · size: s|m|l · tone: success|neutral · label · ariaLabel · [disabled] · [tabIndex] · (checkedChange) · CVA（ngModel）',
  props: [
    {
      name: 'checked',
      type: 'boolean',
      default: 'false',
      desc: '全有',
    },
    {
      name: 'indeterminate',
      type: 'boolean',
      default: 'false',
      desc: '部分；為 true 時優先顯示「部分」，不管 checked 是什麼。只由呼叫端算出來，使用者點不出這個狀態',
    },
    {
      name: 'size',
      type: "'s' | 'm' | 'l'",
      default: "'m'",
      desc: 's（框約 16.7px）／m（框 20px）／l（框約 23.3px）',
    },
    {
      name: 'tone',
      type: "'success' | 'neutral'",
      default: "'success'",
      desc: '打勾和部分的顏色。success（綠）用在表單和「完成」；neutral（中性灰）用在表格、清單裡的「選取」。沒有打勾的框兩種都一樣。兩種都不要放在藍底的列上',
    },
    {
      name: 'label',
      type: 'string',
      default: "''",
      desc: '框右邊的文字；點文字也算點勾選框。可省略',
    },
    {
      name: 'ariaLabel',
      type: 'string',
      default: "''",
      desc: '沒有 label 時一定要給，讀螢幕軟體才唸得出這是什麼（例：「使用者管理 整組檢視」）',
    },
    {
      name: 'disabled',
      type: 'boolean',
      default: 'false',
      desc: '停用。與 ngModel 一起用時也能直接從 template 停用',
    },
    {
      name: 'tabIndex',
      type: 'number | null',
      default: 'null',
      desc: '內層按鈕的 tabindex。放進表格或工具列這類「整組只停一次 Tab」的地方時設 -1，由外層管理焦點；null＝不輸出，照一般按鈕停得到。寫 [tabIndex]="-1"，不要寫成小寫的 tabindex（那會落在外層元素上）',
    },
    {
      name: '(checkedChange)',
      type: 'EventEmitter<boolean>',
      desc: '使用者點擊後的新值。沒有 → true、全有 → false、部分 → true',
      isOutput: true,
    },
  ],
  usage: [
    {
      label: '分類列（部分勾選由呼叫端算）',
      code: `<app-checkbox
  [checked]="allSelected()"
  [indeterminate]="someSelected()"
  label="使用者管理"
  (checkedChange)="toggleGroup($event)"
></app-checkbox>`,
    },
    {
      label: '表格裡選取一列：用中性灰',
      code: `<app-checkbox size="s" tone="neutral" [(ngModel)]="selected" ariaLabel="選取 7 月報表"></app-checkbox>`,
    },
    {
      label: '沒有文字時給 ariaLabel',
      code: `<app-checkbox size="s" [(ngModel)]="selected" ariaLabel="選取這一列"></app-checkbox>`,
    },
  ],
};
