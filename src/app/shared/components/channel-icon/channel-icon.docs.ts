import type { ComponentApi } from '../../../../docs/component-doc';

export const channelIconDoc: ComponentApi = {
  id: 'channel-icon',
  selector: 'app-channel-icon',
  summary: 'channel: line|email（必填）· state: on|off|unset · label（必填）· size: 16|20|24|32|36|48 · [showLabel]',
  props: [
    { name: 'channel', type: "'line' | 'email'", desc: '管道，必填，決定圖形' },
    { name: 'state', type: "'on' | 'off' | 'unset'", default: "'unset'", desc: '有、沒有、未設定。後兩種長得一樣，靠 label 分辨' },
    { name: 'label', type: 'string', desc: '管道加狀態的文字，必填，例如「LINE：有」。沒顯示在畫面上時報讀軟體照念' },
    { name: 'size', type: "'16' | '20' | '24' | '32' | '36' | '48'", default: "'20'", desc: '色塊的寬高（px）' },
    { name: 'showLabel', type: 'boolean', default: 'false', desc: '在色塊右邊顯示 label。文字的字級和顏色跟著外層' },
  ],
  usage: [
    {
      label: '表格格子裡只放色塊（報讀軟體念 label）',
      code: `<app-channel-icon channel="line" state="on" label="LINE：有"></app-channel-icon>
<app-channel-icon channel="email" state="off" label="Email：沒有"></app-channel-icon>`,
    },
    {
      label: '色塊加文字',
      code: `<app-channel-icon channel="email" state="unset" label="Email：未設定" [showLabel]="true"></app-channel-icon>`,
    },
  ],
  usageNotes: [
    '旁邊已經有同樣的文字時，把那段文字交給 label 並設 [showLabel]="true"，不要兩邊各寫一次，報讀軟體會念兩遍。',
  ],
};
