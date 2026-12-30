import { Directive, Input, TemplateRef, inject } from '@angular/core';

/** 自訂格子樣板拿得到的資料 */
export interface DataTableCellContext<T = unknown> {
  /** 這一列的資料（let-row） */
  $implicit: T;
}

/**
 * 自訂一欄的格子內容，文字、第二行、狀態點不夠用時才用。
 *
 *   <app-data-table …>
 *     <ng-template appDataTableCell="actions" let-row>…</ng-template>
 *   </app-data-table>
 */
@Directive({ selector: 'ng-template[appDataTableCell]', standalone: true })
export class DataTableCellDirective {
  /** 要自訂哪一欄：欄位設定的 key */
  @Input({ required: true, alias: 'appDataTableCell' }) columnKey!: string;

  readonly template = inject<TemplateRef<DataTableCellContext<any>>>(TemplateRef);
}
