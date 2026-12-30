import type { Meta, StoryObj } from '@storybook/angular';
import { ButtonComponent, IconBtnComponent, IconComponent, TabsComponent } from '../../../../index';
import type { TabItem } from '../../../../index';

const GROUPS: TabItem[] = [
  { value: 'a', label: '第一組' },
  { value: 'b', label: '第二組' },
  { value: 'c', label: '第三組' },
];

const meta: Meta<TabsComponent> = {
  title: '互動元件/Tabs',
  id: 'tabs',
  component: TabsComponent,
  tags: ['autodocs'],
  argTypes: {
    items: { control: 'object', description: '頁籤：{ value, label, disabled?, status?: { label }, tags?: TabTag[], prefixTags?: TabTag[], contentWidth?, dividerAfter? }；TabTag 是 { text, color, shape?: \'default\' | \'round\' }（必填）' },
    value: { control: 'text', description: '選中的頁籤的 value；null＝都沒選中', table: { defaultValue: { summary: 'null' } } },
    ariaLabel: { control: 'text', description: '頁籤列的名稱（必填）' },
    panelId: { control: 'text', description: '內容外框的 id；給了每個頁籤用 aria-controls 指向它', table: { defaultValue: { summary: "''" } } },
    appearance: { control: 'inline-radio', options: ['underline', 'pill'], description: '外觀：underline 底線（預設）、pill 膠囊', table: { defaultValue: { summary: "'underline'" } } },
    layout: { control: 'inline-radio', options: ['content', 'equal'], description: '頁籤寬度：content 照內容寬（預設）、equal 撐滿元件本身的寬度並平分', table: { defaultValue: { summary: "'content'" } } },
    valueChange: { action: 'valueChange' },
  },
};

export default meta;
type Story = StoryObj<TabsComponent>;

/** 範例用：點頁籤或用方向鍵切換時，把新值寫回 value，下方內容跟著換 */
const interactive = (extra = '', tabsAttrs = '') => `
  <div style="max-width:560px">
    <app-tabs #t ariaLabel="資料分組" panelId="story-panel" [items]="items" [value]="value"
      (valueChange)="value = $event; valueChange($event)" ${tabsAttrs}>${extra}</app-tabs>
    <div id="story-panel" role="tabpanel" [attr.aria-labelledby]="t.selectedTabId"
      style="padding:16px 4px;color:var(--text\\/body,#686868)">目前顯示：{{ value }}</div>
  </div>
`;

// ── 一般：左右方向鍵、Home、End 移動並選中 ─────────────────
export const Default: Story = {
  name: '一般',
  args: { items: GROUPS, value: 'a', ariaLabel: '資料分組', panelId: 'story-panel' },
  render: (args) => ({ props: args, template: interactive() }),
};

// ── 狀態標記：有東西要處理的那一組，文字右邊是紅色驚嘆號 ─────
export const WithStatus: Story = {
  name: '狀態標記',
  args: {
    items: [
      { value: 'a', label: '第一組', status: { label: '需處理' } },
      { value: 'b', label: '第二組', status: { label: '需處理' } },
      { value: 'c', label: '第三組' },
    ],
    value: 'a',
    ariaLabel: '資料分組',
  },
  render: (args) => ({ props: args, template: interactive() }),
};

// ── 停用：點了、方向鍵都選不到 ─────────────────────────────
export const Disabled: Story = {
  name: '停用',
  args: {
    items: [
      { value: 'a', label: '第一組' },
      { value: 'b', label: '第二組', disabled: true },
      { value: 'c', label: '第三組' },
    ],
    value: 'a',
    ariaLabel: '資料分組',
  },
  render: (args) => ({ props: args, template: interactive() }),
};

// ── 尾端自訂內容：「新增一組」按鈕在頁籤清單外面 ──────────────
export const WithTrailing: Story = {
  name: '尾端自訂內容',
  args: { items: GROUPS, value: 'a', ariaLabel: '資料分組' },
  render: (args) => ({
    props: args,
    template: interactive(`
      <app-button variant="ghost" color="neutral" size="S" leftIcon="Plus" text="新增一組"></app-button>
    `),
    moduleMetadata: { imports: [ButtonComponent] },
  }),
};

// ── 放不下：頁籤列左右捲動，不換行。還有內容的那一側漸淡、浮出箭頭；滑鼠停在頁籤列或箭頭上，上下滾輪也會左右捲 ──
export const Overflow: Story = {
  name: '放不下時捲動',
  args: {
    items: Array.from({ length: 10 }, (_, i) => ({ value: i, label: `第 ${i + 1} 組` })),
    value: 6,
    ariaLabel: '資料分組',
  },
  render: (args) => ({
    props: args,
    template: `<div style="max-width:600px">${interactive(`
      <app-button variant="ghost" color="neutral" size="S" leftIcon="Plus" text="新增一組"></app-button>
    `).replace('max-width:560px', 'max-width:600px')}</div>`,
    moduleMetadata: { imports: [ButtonComponent] },
  }),
};

// ── 膠囊：頁籤放在圓角托盤裡，選中深灰底白字 ──────────────────
// 外框用平台頁面的底色：托盤是 10% 的白，放在純白底上看不出範圍。下方留 32px 給托盤的陰影（往下約 26px）
const PILL_FRAME = 'max-width:100%;padding:16px 16px 32px;background:var(--surface\\/page,#EEF1F5);border-radius:8px;box-sizing:border-box';

export const Pill: Story = {
  name: '膠囊',
  args: {
    items: [
      { value: 'a', label: '第一組' },
      { value: 'b', label: '第二組', status: { label: '需處理' } },
      { value: 'c', label: '第三組', disabled: true },
      { value: 'd', label: '第四組' },
    ],
    value: 'a',
    ariaLabel: '資料分組',
    appearance: 'pill',
  },
  render: (args) => ({
    props: args,
    template: `<div style="${PILL_FRAME}">${interactive('', '[appearance]="appearance"')}</div>`,
  }),
};

// ── 膠囊＋小標籤：名稱後面接 XXS 的標籤；選中時透明底標籤的字跟著變白 ──
export const PillWithTags: Story = {
  name: '膠囊＋小標籤',
  args: {
    items: [
      { value: 'a', label: '第一組', tags: [{ text: '草稿', color: 'LightWhite' }] },
      { value: 'b', label: '第二組', tags: [{ text: '草稿', color: 'LightWhite' }, { text: '已封存', color: 'White' }] },
      { value: 'c', label: '第三組', tags: [{ text: '已封存', color: 'White' }] },
    ],
    value: 'a',
    ariaLabel: '資料分組',
    appearance: 'pill',
  },
  render: (args) => ({
    props: args,
    template: `<div style="${PILL_FRAME}">${interactive('', '[appearance]="appearance"')}</div>`,
  }),
};

// ── 膠囊＋前置標籤：名稱前面接全圓角白標籤（跟頁籤的圓角同心），後面接淺灰標籤；放在灰底 #E7E7E7 上也過 WCAG。
// 選中那顆的字可以反白複製；可以點、沒選中的頁籤裡淺灰標籤字改深灰，停用的維持淺灰再變淡 ──
const GREY_FRAME = PILL_FRAME.replace('var(--surface\\/page,#EEF1F5)', 'var(--surface\\/strong,#E7E7E7)');

export const PillWithPrefix: Story = {
  name: '膠囊＋前置標籤（灰底）',
  args: {
    items: [
      { value: 'a', label: '第一組', prefixTags: [{ text: '10000001', color: 'White', shape: 'round' }] },
      { value: 'b', label: '第二組', prefixTags: [{ text: '10000002', color: 'White', shape: 'round' }], tags: [{ text: '草稿', color: 'LightWhite' }] },
      { value: 'c', label: '第三組', prefixTags: [{ text: '10000003', color: 'White', shape: 'round' }], tags: [{ text: '已封存', color: 'White', shape: 'round' }] },
      { value: 'd', label: '第四組', disabled: true, prefixTags: [{ text: '10000004', color: 'White', shape: 'round' }], tags: [{ text: '未定', color: 'LightWhite' }] },
    ],
    value: 'a',
    ariaLabel: '資料分組',
    appearance: 'pill',
  },
  render: (args) => ({
    props: args,
    template: `<div style="${GREY_FRAME}">${interactive('', '[appearance]="appearance"').replace('max-width:560px', 'max-width:760px')}</div>`,
  }),
};

// ── 膠囊放不下：托盤最寬到外層寬度，裡面的頁籤左右捲動，兩側漸淡、浮出 24px 箭頭；
// 尾端動作用 32px 圓形圖示按鈕，比箭頭大一級，分得出「捲動」和「動作」 ──
export const PillOverflow: Story = {
  name: '膠囊放不下時捲動',
  args: {
    items: Array.from({ length: 10 }, (_, i) => ({ value: i, label: `第 ${i + 1} 組` })),
    value: 4,
    ariaLabel: '資料分組',
    appearance: 'pill',
  },
  render: (args) => ({
    props: args,
    template: `<div style="${PILL_FRAME};max-width:392px">${interactive(`
      <app-icon-btn size="16" propClass="Normal" ariaLabel="新增一組" tooltip="新增一組"><app-icon name="Plus" size="16"></app-icon></app-icon-btn>
    `, '[appearance]="appearance"')}</div>`,
    moduleMetadata: { imports: [IconBtnComponent, IconComponent] },
  }),
};

// ── 撐滿平分＋分隔線：托盤撐滿元件本身的寬度（範例的外層是一般的 block，元件跟著撐滿），頁籤平分寬度；「全部」照內容寬（contentWidth），後面畫一條線（dividerAfter）。
// 外層變窄時，比文字窄的那顆照內容寬；全部照內容寬還放不下，就左右捲動。scripts/check-tabs-equal.mjs 在這個範例量 ──
const EQUAL_ITEMS: TabItem[] = [
  { value: 'all', label: '全部', contentWidth: true, dividerAfter: true },
  { value: 'n', label: '北區' },
  { value: 'c', label: '中區' },
  { value: 's', label: '南區', status: { label: '需處理' } },
  { value: 'e', label: '東區', disabled: true },
];

export const PillEqual: Story = {
  name: '膠囊撐滿平分＋分隔線',
  args: { items: EQUAL_ITEMS, value: 'n', ariaLabel: '資料分組', appearance: 'pill', layout: 'equal' },
  render: (args) => ({
    props: args,
    template: `<div class="tabs-equal-frame" style="${PILL_FRAME}">${interactive('', '[appearance]="appearance" [layout]="layout"').replace('max-width:560px', 'max-width:100%')}</div>`,
  }),
};

export const UnderlineEqual: Story = {
  name: '底線平分＋分隔線',
  args: { items: EQUAL_ITEMS, value: 'n', ariaLabel: '資料分組', layout: 'equal' },
  render: (args) => ({
    props: args,
    template: `<div class="tabs-equal-frame" style="max-width:100%">${interactive(`
      <app-button variant="ghost" color="neutral" size="S" leftIcon="Plus" text="新增一組"></app-button>
    `, '[layout]="layout"').replace('max-width:560px', 'max-width:100%')}</div>`,
    moduleMetadata: { imports: [ButtonComponent] },
  }),
};
