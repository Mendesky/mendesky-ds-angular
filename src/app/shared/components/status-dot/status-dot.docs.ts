import type { ComponentApi } from '../../../../docs/component-doc';

export const statusDotDoc: ComponentApi = {
  id: 'status-dot',
  selector: 'app-status-dot',
  summary: 'status: done|part|empty|warn|fail|na · label（必填）· size: 12|16|24|32|36|48 · [showLabel]',
  props: [
    {
      name: 'status',
      type: "'done' | 'part' | 'empty' | 'warn' | 'fail' | 'na'",
      default: "'empty'",
      desc: '狀態，決定形狀和顏色：完成、部分完成、未完成、需注意、失敗、不適用',
    },
    {
      name: 'label',
      type: 'string',
      desc: '狀態的文字，必填。沒顯示在畫面上時報讀軟體照念',
    },
    {
      name: 'size',
      type: "'12' | '16' | '24' | '32' | '36' | '48'",
      default: "'12'",
      desc: '寬高（px），選項跟 app-icon 一樣，但預設是 12，不是 24',
    },
    {
      name: 'showLabel',
      type: 'boolean',
      default: 'false',
      desc: '在點的右邊顯示 label，warn 和 fail 要開。文字的字級和顏色跟著外層',
    },
  ],
  usage: [
    {
      label: '表格格子裡只放點（報讀軟體念 label）',
      code: `<app-status-dot status="done" label="已完成"></app-status-dot>`,
    },
    {
      label: '圖例：點加文字',
      code: `<app-status-dot status="part" label="部分完成" [showLabel]="true"></app-status-dot>`,
    },
  ],
  usageNotes: [
    { type: 'warn', content: '`warn` 和 `fail` 形狀相同，只有顏色不同。用這兩種時設 `[showLabel]="true"`，或在旁邊寫出文字；只放點，分不出顏色的人看不出差別。' },
    '旁邊已經有同樣的文字時，把那段文字交給 label 並設 [showLabel]="true"，不要兩邊各寫一次，報讀軟體會念兩遍。',
  ],
};
