import type { ComponentApi } from '../../../../docs/component-doc';

export const checkChipGroupDoc: ComponentApi = {
  id: 'check-chip-group',
  selector: 'app-check-chip-group',
  summary: '包住一組 app-check-chip（可接 app-inline-add）· 整組一個 Tab 停點、方向鍵／Home／End 移動 · 放在 app-field 裡自動念欄位標題 · ariaLabel',
  props: [
    {
      name: 'ariaLabel',
      type: 'string',
      default: "''",
      desc: '群組名稱，輸出成 aria-label。不設時，放在 app-field 裡就用 aria-labelledby 指向欄位標題；不在欄位裡要設。要寫 ariaLabel，不要直接寫 aria-label 或 aria-labelledby：群組會自己決定這兩個屬性，直接寫的會被清掉。',
    },
  ],
  usage: [
    {
      label: '欄位裡的複選標籤，接新增自訂項',
      code: `<app-field label="從哪裡得知這項活動">
  <app-check-chip-group>
    @for (opt of options(); track opt) {
      <app-check-chip [text]="opt" [(ngModel)]="checked[opt]"></app-check-chip>
    }
    <app-inline-add ariaLabel="從哪裡得知這項活動" (add)="addCustom($event)"></app-inline-add>
  </app-check-chip-group>
</app-field>`,
    },
    {
      label: '不在欄位裡',
      code: `<app-check-chip-group ariaLabel="篩選郵件">
  @for (opt of filters; track opt) {
    <app-check-chip [text]="opt" [(ngModel)]="checked[opt]"></app-check-chip>
  }
</app-check-chip-group>`,
    },
  ],
  usageNotes: [
    {
      type: 'warn',
      content: 'app-check-chip 要直接寫在 app-check-chip-group 裡（包在 @for、@if 裡可以）。中間隔一層 div 或自己的包裝元件，那些標籤就不歸群組管，維持各自的 Tab 停點。',
    },
    {
      type: 'info',
      content: '群組本身是排版容器（flex、換行、間距 8px、垂直置中），使用端不用再包一層 div。錯誤提示這類指令（例如 appErrorTooltip）、data-testid 直接掛在 app-check-chip-group 上。',
    },
    {
      type: 'info',
      content: '標籤的停用照舊用 app-check-chip 的 [disabled] 或表單的 disable()，群組會自己換 Tab 停點。',
    },
  ],
};
