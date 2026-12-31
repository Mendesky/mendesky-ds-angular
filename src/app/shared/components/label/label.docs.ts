import type { ComponentApi } from '../../../../docs/component-doc';

export const labelDoc: ComponentApi = {
  id: 'label',
  selector: 'app-label',
  summary: 'color: White|GreyOutline|Grey70|Grey80|SoftBlue|Salmon|Golden|SeaGreen|Red|Purple|GreenOutline|Kanban×5 等（完整值域見 props）· size: XXS|XS|S|M|L · shape: default|round（全圓角） · text · [showLeftIcon] leftIconName（指定左側 app-icon，覆蓋內建打勾）· [wrap] 長文字折行 / [truncate] 單行省略',
  props: [
    {
      name: 'color',
      type: 'LabelColor',
      default: "'LightWhite'",
      desc: 'White | Transparent | GreyOutline | LightWhite | SoftBlue | Red | Salmon | Salmon90 (#794234 實心白字，深一階的 Salmon) | Green | Grey25 | Blue | SeaGreen | Grey70 | Grey80 (#686868 實心白字，白字 5.57:1，深一階的 Grey70) | Grey16 | Error | GreenAll | Golden | Purple (#8b5c91 實心白字) | GreenOutline (白底 #5a8c2c 框與字、字重 600) | KanbanDraft (#d3d3d3) | KanbanOpened (#bac6fd) | KanbanDealClosed (#8293da) | KanbanArchiving (#5866a0) | KanbanArchived (#333d66)。放在選單項目、結果清單的列、選單裡的 ghost 按鈕上，那一項滑過或選中變成實心底時：透明底的 LightWhite、Transparent、GreyOutline 字跟著變白；放在灰底按鈕（app-button 的 filled neutral）裡時是白字，按鈕停用時維持灰字；其他有自己底色的顏色字色不變（標籤在自己身上把 --text/body、--text/title、--text/body-light 還原成預設值），所以在外層改寫這三個變數，對有底色的標籤也不生效。',
    },
    {
      name: 'size',
      type: 'LabelSize',
      default: "'L'",
      desc: 'XXS（12px/500，欄位 badge 用）| XS | S | M | L',
    },
    {
      name: 'shape',
      type: "'default' | 'round'",
      default: "'default'",
      desc: '外框形狀。default 是圓角 4px。round 是全圓角（膠囊形），左右內距至少 8px，字不會貼到圓弧：XS、XXS 從 4px 加到 8px，S、M 本來就是 8px，L 維持 12px；上下內距不變。有框的顏色（White、GreyOutline 等）框也跟著變全圓角。全圓角給一行的短標籤用：開 wrap 折成三行以上時，第一行和最後一行的字會壓到圓弧，會折行的標籤用 default。',
    },
    {
      name: 'text',
      type: 'string',
      default: "'Label'",
      desc: '顯示文字',
    },
    {
      name: 'showLeftIcon',
      type: 'boolean',
      default: 'false',
      desc: '顯示內建左側打勾 icon（Done-OK 樣式）',
    },
    {
      name: 'leftIconName',
      type: 'string',
      default: "''",
      desc: '指定左側 icon（icon.registry key，如 Alert-Info）；設定時以 app-icon 渲染、覆蓋內建打勾',
    },
    {
      name: 'showRightIcon',
      type: 'boolean',
      default: 'false',
      desc: '顯示右側 More（三點）icon',
    },
    {
      name: 'showNumberedList',
      type: 'boolean',
      default: 'false',
      desc: '顯示左側編號圓形 badge（01）。一般是深灰圓白字；Salmon90、Grey80、Error、Purple、KanbanArchiving、KanbanArchived 反白，圓形用標籤的字色、數字用標籤的底色。Grey16、Grey25 深色時圓形是標籤的淺色字、數字是深色。透明底的標籤（LightWhite、Transparent、GreyOutline）放在有底色的列上時，外層用 CSS 變數 --label-dot-bg（圓形）、--label-dot-text（數字）換色，app-menu-item、app-result-list、app-action-menu、app-button 的 filled neutral（停用時除外）已經設好；自己做有底色的列時要一起設。SoftBlue、Blue、SeaGreen、GreenAll、Golden、Salmon、Grey70、KanbanDealClosed 維持深灰圓白字，數字清楚，但圓形跟底色對比多半不到 3:1，不明顯',
    },
    {
      name: 'wrap',
      type: 'boolean',
      default: 'false',
      desc: '長文字折行（white-space: normal + max-width: 100% + word-break: break-word），取代預設 nowrap。**text 來自使用者自由輸入時必須開啟**（或改用 truncate）',
    },
    {
      name: 'truncate',
      type: 'boolean',
      default: 'false',
      desc: '單行截斷（max-width: 100% + overflow hidden + ellipsis）。在無 flex-wrap 的 flex row 內需另給 chip min-width: 0 才生效；建議搭配 appTooltip 讓使用者看得到全文',
    },
  ],
  usage: [
    {
      label: '基本用法',
      code: `<app-label
  color="SoftBlue"
  size="M"
  text="已發布"
></app-label>`,
    },
    {
      label: '全圓角',
      code: `<app-label color="White" size="XXS" shape="round" text="10000001"></app-label>`,
    },
  ],
};
