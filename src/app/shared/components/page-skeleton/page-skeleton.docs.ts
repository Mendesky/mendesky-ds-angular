import type { ComponentApi } from '../../../../docs/component-doc';

export const pageSkeletonDoc: ComponentApi = {
  id: 'page-skeleton',
  selector: 'app-page-skeleton',
  summary: 'variant: board|table|list|cards|text · rows',
  props: [
    {
      name: 'variant',
      type: "'board' | 'table' | 'list' | 'cards' | 'text'",
      default: "'board'",
      desc: '版型：看板、表格、清單、卡片、文字',
    },
    {
      name: 'rows',
      type: 'number | null',
      default: 'null',
      desc: '畫幾列；cards 是幾張、text 是幾行。沒給時 table、cards 是 6，list 是 5，text 是 3。board 固定，不看這個值',
    },
  ],
  usage: [
    {
      label: '清單還在載入',
      code: `@if (loading()) {
  <app-page-skeleton variant="list" [rows]="4"></app-page-skeleton>
}`,
    },
  ],
  usageNotes: ['表格用 app-data-table 時不用另外放：把它的 state 設成 loading，表頭會留著，內容換成骨架。'],
};
