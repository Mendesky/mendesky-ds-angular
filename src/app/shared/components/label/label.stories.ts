import type { Meta, StoryObj } from '@storybook/angular';
import { LabelComponent, MenuItemComponent } from '../../../../index';

const meta: Meta<LabelComponent> = {
  title: '展示元件/Label',
  id: 'label',
  component: LabelComponent,
  tags: ['autodocs'],
  argTypes: {
    color: {
      control: 'select',
      options: [
        'White', 'Transparent', 'GreyOutline', 'LightWhite',
        'SoftBlue', 'Red', 'Salmon', 'Salmon90', 'Green',
        'Grey25', 'Blue', 'SeaGreen', 'Grey70', 'Grey80',
        'Grey16', 'Error', 'GreenAll', 'Golden',
      ],
      description: '顏色語意',
      table: { defaultValue: { summary: 'LightWhite' } },
    },
    size: {
      control: 'select',
      options: ['S', 'M', 'L'],
      description: '尺寸',
      table: { defaultValue: { summary: 'L' } },
    },
    text: {
      control: 'text',
      description: 'Label 文字',
    },
    shape: {
      control: 'inline-radio',
      options: ['default', 'round'],
      description: '外框形狀：default 圓角 4px、round 全圓角',
      table: { defaultValue: { summary: 'default' } },
    },
    showLeftIcon: {
      control: 'boolean',
      table: { defaultValue: { summary: 'false' } },
    },
    showRightIcon: {
      control: 'boolean',
      table: { defaultValue: { summary: 'false' } },
    },
    showNumberedList: {
      control: 'boolean',
      table: { defaultValue: { summary: 'false' } },
    },
  },
};

export default meta;
type Story = StoryObj<LabelComponent>;

export const Default: Story = {
  args: { color: 'SoftBlue', size: 'L', text: '標籤' },
};

// ── 全色票 ───────────────────────────────────────────
export const AllColors: Story = {
  render: () => ({
    template: `
      <div style="display:flex;flex-wrap:wrap;gap:8px;padding:16px;background:var(--surface\\/card, #ffffff);">
        <app-label color="LightWhite"  size="L" text="LightWhite"></app-label>
        <app-label color="White"       size="L" text="White"></app-label>
        <app-label color="GreyOutline" size="L" text="GreyOutline"></app-label>
        <app-label color="SoftBlue"    size="L" text="SoftBlue"></app-label>
        <app-label color="Blue"        size="L" text="Blue"></app-label>
        <app-label color="SeaGreen"    size="L" text="SeaGreen"></app-label>
        <app-label color="GreenAll"    size="L" text="GreenAll"></app-label>
        <app-label color="Green"       size="L" text="Green"></app-label>
        <app-label color="Golden"      size="L" text="Golden"></app-label>
        <app-label color="Salmon"      size="L" text="Salmon"></app-label>
        <app-label color="Salmon90"    size="L" text="Salmon90"></app-label>
        <app-label color="Grey70"      size="L" text="Grey70"></app-label>
        <app-label color="Grey80"      size="L" text="Grey80"></app-label>
        <app-label color="Grey25"      size="L" text="Grey25"></app-label>
        <app-label color="Grey16"      size="L" text="Grey16"></app-label>
        <app-label color="Red"         size="L" text="Red（回補）"></app-label>
        <app-label color="Error"       size="L" text="Error"></app-label>
        <app-label color="Transparent" size="L" text="Transparent"></app-label>
        <app-label color="GreenOutline" size="L" text="GreenOutline"></app-label>
        <app-label color="Purple"      size="L" text="Purple"></app-label>
      </div>
    `,
    moduleMetadata: { imports: [LabelComponent] },
  }),
};

// ── 圖示與編號（scripts/check-dark-theme.mjs 在這頁量圖示和編號的深色對比）──────
export const IconsAndNumbers: Story = {
  name: '圖示與編號',
  render: () => ({
    template: `
      <div style="display:flex;flex-wrap:wrap;gap:8px;padding:16px;background:var(--surface\\/card, #ffffff);">
        <app-label color="White"        size="L" text="White"        [showLeftIcon]="true" [showNumberedList]="true"></app-label>
        <app-label color="Grey25"       size="L" text="Grey25"       [showLeftIcon]="true" [showNumberedList]="true"></app-label>
        <app-label color="Transparent"  size="L" text="Transparent"  [showLeftIcon]="true" [showNumberedList]="true"></app-label>
        <app-label color="LightWhite"   size="L" text="LightWhite"   [showLeftIcon]="true"></app-label>
        <app-label color="SoftBlue"     size="L" text="SoftBlue"     [showLeftIcon]="true"></app-label>
        <app-label color="Red"          size="L" text="Red"          [showLeftIcon]="true"></app-label>
        <app-label color="GreenOutline" size="L" text="GreenOutline" [showLeftIcon]="true"></app-label>
      </div>
    `,
    moduleMetadata: { imports: [LabelComponent] },
  }),
};

// ── 編號放在有底色的標籤上（scripts/check-dark-theme.mjs 在這頁量數字和圓形）──────
export const NumberOnSolid: Story = {
  name: '編號放在有底色的標籤上',
  render: () => ({
    template: `
      <div style="display:flex;flex-wrap:wrap;gap:8px;padding:16px;background:var(--surface\\/card, #ffffff);">
        <app-label data-color="SoftBlue" color="SoftBlue" size="L" text="SoftBlue" [showNumberedList]="true"></app-label>
        <app-label data-color="Blue" color="Blue" size="L" text="Blue" [showNumberedList]="true"></app-label>
        <app-label data-color="SeaGreen" color="SeaGreen" size="L" text="SeaGreen" [showNumberedList]="true"></app-label>
        <app-label data-color="GreenAll" color="GreenAll" size="L" text="GreenAll" [showNumberedList]="true"></app-label>
        <app-label data-color="Golden" color="Golden" size="L" text="Golden" [showNumberedList]="true"></app-label>
        <app-label data-color="Salmon" color="Salmon" size="L" text="Salmon" [showNumberedList]="true"></app-label>
        <app-label data-color="Salmon90" color="Salmon90" size="L" text="Salmon90" [showNumberedList]="true"></app-label>
        <app-label data-color="Grey70" color="Grey70" size="L" text="Grey70" [showNumberedList]="true"></app-label>
        <app-label data-color="Grey80" color="Grey80" size="L" text="Grey80" [showNumberedList]="true"></app-label>
        <app-label data-color="Error" color="Error" size="L" text="Error" [showNumberedList]="true"></app-label>
        <app-label data-color="Purple" color="Purple" size="L" text="Purple" [showNumberedList]="true"></app-label>
        <app-label data-color="KanbanDealClosed" color="KanbanDealClosed" size="L" text="KanbanDealClosed" [showNumberedList]="true"></app-label>
        <app-label data-color="KanbanArchiving" color="KanbanArchiving" size="L" text="KanbanArchiving" [showNumberedList]="true"></app-label>
        <app-label data-color="KanbanArchived" color="KanbanArchived" size="L" text="KanbanArchived" [showNumberedList]="true"></app-label>
        <app-label data-color="Grey25" color="Grey25" size="L" text="Grey25" [showNumberedList]="true"></app-label>
        <app-label data-color="Grey16" color="Grey16" size="L" text="Grey16" [showNumberedList]="true"></app-label>
        <app-label data-color="KanbanDraft" color="KanbanDraft" size="L" text="KanbanDraft" [showNumberedList]="true"></app-label>
        <app-label data-color="KanbanOpened" color="KanbanOpened" size="L" text="KanbanOpened" [showNumberedList]="true"></app-label>
        <app-label data-color="White" color="White" size="L" text="White" [showNumberedList]="true"></app-label>
        <app-label data-color="Green" color="Green" size="L" text="Green" [showNumberedList]="true"></app-label>
        <app-label data-color="Red" color="Red" size="L" text="Red" [showNumberedList]="true"></app-label>
        <app-label data-color="GreenOutline" color="GreenOutline" size="L" text="GreenOutline" [showNumberedList]="true"></app-label>
      </div>
    `,
    moduleMetadata: { imports: [LabelComponent] },
  }),
};

// ── 編號放在選單項目上（scripts/check-dark-theme.mjs 用真的滑鼠量滑過、按下、選中）──────
// 透明底的標籤反白：圓形用那一列的字色，數字用那一列的底色。有自己底色的標籤不變
export const NumberOnRows: Story = {
  name: '編號放在選單項目上',
  render: () => ({
    template: `
      <div style="display:flex;flex-direction:column;align-items:flex-start;gap:8px;padding:16px;background:var(--surface\\/card, #ffffff);">
        <app-menu-item data-row="一般" label="一般"><app-label color="Transparent" size="S" text="透明" [showNumberedList]="true"></app-label></app-menu-item>
        <app-menu-item data-row="選中" label="選中" [selected]="true"><app-label color="Transparent" size="S" text="透明" [showNumberedList]="true"></app-label></app-menu-item>
        <app-menu-item data-row="危險" label="危險" tone="danger"><app-label color="Transparent" size="S" text="透明" [showNumberedList]="true"></app-label></app-menu-item>
        <app-menu-item data-row="灰底標籤" label="灰底標籤" [selected]="true"><app-label color="Grey25" size="S" text="灰底" [showNumberedList]="true"></app-label></app-menu-item>
      </div>
    `,
    moduleMetadata: { imports: [LabelComponent, MenuItemComponent] },
  }),
};

// ── 類別標籤（實際使用場景）────────────────────────────
export const CaseTypeTags: Story = {
  render: () => ({
    template: `
      <div style="display:flex;gap:6px;flex-wrap:wrap;padding:12px;">
        <app-label color="Grey70"    size="L" text="一般"></app-label>
        <app-label color="SoftBlue"  size="L" text="群組 (3)"></app-label>
        <app-label color="SeaGreen"  size="L" text="新成員"></app-label>
        <app-label color="Golden"    size="L" text="VIP"></app-label>
        <app-label color="Red"       size="L" text="優先"></app-label>
      </div>
    `,
    moduleMetadata: { imports: [LabelComponent] },
  }),
};

// ── 三種尺寸 ─────────────────────────────────────────
export const AllSizes: Story = {
  render: () => ({
    template: `
      <div style="display:flex;gap:8px;align-items:center;padding:12px;">
        <app-label color="SoftBlue" size="S" text="S size"></app-label>
        <app-label color="SoftBlue" size="M" text="M size"></app-label>
        <app-label color="SoftBlue" size="L" text="L size"></app-label>
      </div>
    `,
    moduleMetadata: { imports: [LabelComponent] },
  }),
};

// ── 全圓角：shape="round"，左右內距至少 8px ─────────────────
export const Round: Story = {
  name: '全圓角',
  render: () => ({
    template: `
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:12px;background:var(--surface\\/card, #ffffff);">
        <app-label color="White"       size="XXS" shape="round" text="10000001"></app-label>
        <app-label color="GreyOutline" size="XXS" shape="round" text="GreyOutline"></app-label>
        <app-label color="LightWhite"  size="XXS" shape="round" text="LightWhite"></app-label>
        <app-label color="SoftBlue"    size="S"   shape="round" text="S size"></app-label>
        <app-label color="SoftBlue"    size="M"   shape="round" text="M size"></app-label>
        <app-label color="SoftBlue"    size="L"   shape="round" text="L size"></app-label>
        <app-label color="White"       size="XXS" text="方角對照"></app-label>
      </div>
    `,
    moduleMetadata: { imports: [LabelComponent] },
  }),
};
