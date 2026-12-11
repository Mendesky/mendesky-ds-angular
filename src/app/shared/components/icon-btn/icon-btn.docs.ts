import type { ComponentApi } from '../../../../docs/component-doc';

export const iconBtnDoc: ComponentApi = {
  id: 'icon-btn',
  selector: 'app-icon-btn',
  summary: 'size: 12|16-|16|24|32|36|48 · propClass: Normal|Warning|CardBtn|CardBtnPdSmall|Modal|SectionBtn|Drag|Block|Block-Transparent|Icon+Text|PrimaryFilled · label · [active] [toggle] [disabled] [loading] loadingSize loadingLabel tooltip tooltipPos · ariaLabel · ariaHaspopup [ariaExpanded] · (btnClick)',
  props: [
    {
      name: 'size',
      type: 'IconBtnSize',
      desc: "'12' | '16-' | '16' | '24' | '32' | '36' | '48'（對應 icon px）。'12' 是 24×24，給 PrimaryFilled 用",
    },
    {
      name: 'propClass',
      type: 'IconBtnClass',
      default: "'Normal'",
      desc: 'Normal | Warning | CardBtn | CardBtnPdSmall | Modal | SectionBtn | Drag | Block | Block-Transparent | Icon+Text | PrimaryFilled。PrimaryFilled 是深藍底 #1a6489 配白色圖示、圓角方形，給頁面主要的新增入口，搭配 size="12"；滑過底色變淺成 #287ea9、按下變深成 #0f4a67（跟 app-button 的 filled primary 同色），停用 40% 不透明；外觀同全域 .app-action-cta-btn。Normal、CardBtnPdSmall、Icon+Text 滑過變藍 #287ea9、按下 #1a6489、選取中（active）綠 #538227（選取中滑過 #446b20），圖示都是白色；Warning 滑過 #a53b3b、按下 #812e2e；CardBtn 按下 #bebebe 配 #535353 圖示。放在白底頁面上，每種外觀平常、滑過、按下、選取中的圖示對比都至少 3:1。**沒有 Floating**（2026-08-18 撤除）：DS 外部化成 @mendesky/ds-angular 後該 variant 不存在。要「浮在 backdrop 上的白底圓鈕」請用 SectionBtn（size=24 剛好 44×44、透明底），白底圓形與落影由消費端的 wrapper 出（外包一層白底圓形容器並加落影）。',
    },
    {
      name: 'active',
      type: 'boolean',
      desc: '啟用/高亮狀態（Normal / CardBtnPdSmall 轉綠）',
    },
    {
      name: 'toggle',
      type: 'boolean',
      default: 'false',
      desc: '切換按鈕模式；啟用後輸出 aria-pressed（隨 active 同步 true/false）。用於格式化、filter on/off 等可切換開關。',
    },
    {
      name: 'disabled',
      type: 'boolean',
      desc: '禁用狀態（opacity 0.5，cursor not-allowed）。同時設了 loading 時以 disabled 為準',
    },
    {
      name: 'loading',
      type: 'boolean',
      default: 'false',
      desc: '載入中：轉圈取代圖示，點了不送出，click 也不會傳到外層。不加原生 disabled（焦點留在按鈕上），改輸出 aria-busy 與 aria-disabled；不淡化',
    },
    {
      name: 'loadingSize',
      type: "'12' | '16' | '24' | '36' | null",
      default: 'null',
      desc: '轉圈大小；null＝跟 size 走（12→12、16-／16→16、24／32→24、36／48→36）。投影的圖示比 size 小時，指定成圖示的大小',
    },
    {
      name: 'loadingLabel',
      type: 'string',
      default: "''",
      desc: '載入中念給報讀軟體聽的話（例：「產生 PDF 中…」）。設了就在按鈕外面放一個一直存在、看不見的 role="status"，載入中填字、結束清空。只換 tooltip 報讀軟體不會念',
    },
    {
      name: 'label',
      type: 'string',
      desc: '文字標籤（僅 Icon+Text 模式顯示）',
    },
    {
      name: 'ariaLabel',
      type: 'string',
      desc: '無障礙標籤，建議每顆按鈕都設定',
    },
    {
      name: 'ariaHaspopup',
      type: "IconBtnAriaHaspopup | null",
      default: 'null',
      desc: "這顆按鈕會打開選單，套在內層 button 的 aria-haspopup。目前只接受 'menu'，用在打開放了 app-menu-item 的 app-action-menu 的按鈕，例如 More；null 不輸出。Safari 關閉選單後，要同時有它和 ariaExpanded 才認得出觸發鈕、把焦點還給它。",
    },
    {
      name: 'ariaExpanded',
      type: 'boolean | null',
      default: 'null',
      desc: '選單現在開著沒，套在內層 button 的 aria-expanded。綁選單的開關狀態，true／false 照實輸出；null 不輸出。',
    },
    {
      name: 'tooltip',
      type: 'string',
      default: "''",
      desc: 'tooltip 文字，有值才顯示',
    },
    {
      name: 'tooltipPos',
      type: "'Down' | 'Top' | 'Left' | 'Right'",
      default: "'Down'",
      desc: 'tooltip 箭頭方向（Down = tooltip 在上方，Top = 在下方）',
    },
    {
      name: 'shortcutHint',
      type: 'string',
      default: "''",
      desc: '鍵盤快速鍵提示（e.g. "⌘N"），有值時自動 append 到 tooltip，顯示為「tooltip（shortcutHint）」。',
    },
    {
      name: '(btnClick)',
      type: 'EventEmitter<void>',
      desc: '點擊事件（disabled 或 loading 時不觸發）',
      isOutput: true,
    },
  ],
  usage: [
    {
      label: '基本用法',
      code: `<app-icon-btn
  size="16"
  propClass="Normal"
  ariaLabel="編輯"
  (btnClick)="onEdit()">
  <app-icon name="Edit" size="16"></app-icon>
</app-icon-btn>`,
    },
    {
      label: '打開選單的 More 按鈕：設 ariaHaspopup，ariaExpanded 綁選單開關',
      code: `<app-icon-btn
  size="16"
  ariaLabel="更多操作"
  ariaHaspopup="menu"
  [ariaExpanded]="moreOpen()"
  (btnClick)="moreOpen.set(!moreOpen())">
  <app-icon name="More" size="16"></app-icon>
</app-icon-btn>`,
    },
    {
      label: 'Icon+Text 模式',
      code: `<app-icon-btn
  size="32"
  propClass="Icon+Text"
  label="篩選"
  ariaLabel="篩選"
  (btnClick)="onFilter()">
  <app-icon name="Filter" size="32"></app-icon>
</app-icon-btn>`,
    },
    {
      label: '頁面主要的新增入口：PrimaryFilled，ariaLabel 用滑過時提示的同一句話',
      code: `<app-icon-btn
  size="12"
  propClass="PrimaryFilled"
  ariaLabel="新增項目"
  (btnClick)="onAdd()">
  <app-icon name="Plus" size="12"></app-icon>
</app-icon-btn>`,
    },
  ],
};
