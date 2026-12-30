import type { Meta, StoryObj } from '@storybook/angular';
import { IconComponent, ModalCloseBtnComponent } from '../../../../index';

// 範例文字：
// - 預設 ariaLabel「關閉」（多數 modal）
// - 情境特定 ariaLabel「關閉費用設定」（同見本元件 spec）
// - disabled：原生停用（送出中要鎖不用它，設外殼的 busy，見 Modal Shell 的「送出中（busy）」範例）
// - 放在 header 的範例：「封存項目」modal 的標題列
const meta: Meta<ModalCloseBtnComponent> = {
  title: '浮層元件/Modal Close Button',
  id: 'modal-close-btn',
  component: ModalCloseBtnComponent,
  tags: ['autodocs'],
  argTypes: {
    ariaLabel: {
      control: 'text',
      description: '無障礙標籤；情境特定可覆寫（如「關閉費用設定」）',
      table: { defaultValue: { summary: "'關閉'" } },
    },
    disabled: {
      control: 'boolean',
      description: '停用（原生 disabled）。送出中要鎖不用設這個：設外殼 app-modal-shell 的 busy，X 自動跟著鎖、焦點留著（從外層轉放進來的 X 接不上，要自己擋）',
      table: { defaultValue: { summary: 'false' } },
    },
    closeClick: { action: 'closeClick' },
  },
};

export default meta;
type Story = StoryObj<ModalCloseBtnComponent>;

// ── 主範例 ───────────────────────────────────────────
export const Default: Story = {
  name: '基本用法',
  args: {
    ariaLabel: '關閉',
    disabled: false,
  },
};

// ── 停用（原生 disabled；送出中改用外殼的 busy）──────────
export const Disabled: Story = {
  name: '停用',
  args: {
    ariaLabel: '關閉',
    disabled: true,
  },
};

// ── 情境特定的無障礙標籤 ──────────────────────────────
export const CustomAriaLabel: Story = {
  name: '自訂 ariaLabel',
  args: {
    ariaLabel: '關閉費用設定',
    disabled: false,
  },
};

// ── 放在 modal header 右側 ────────────────────────────
export const InHeader: Story = {
  name: '放在 modal header',
  render: (args) => ({
    props: args,
    template: `
      <div style="width:520px;max-width:100%;border:1px solid var(--border\\/primary, #e7e7e7);border-radius:16px;background:var(--surface\\/card, #ffffff);">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:24px;">
          <div style="display:flex;align-items:center;gap:8px;font-size:18px;font-weight:700;color:var(--text\\/title, #1c1c2e);">
            <app-icon name="Archive" size="24"></app-icon>
            <span>封存項目</span>
          </div>
          <app-modal-close-btn [ariaLabel]="ariaLabel" [disabled]="disabled" (closeClick)="closeClick()"></app-modal-close-btn>
        </div>
      </div>
    `,
    moduleMetadata: { imports: [ModalCloseBtnComponent, IconComponent] },
  }),
  args: {
    ariaLabel: '關閉',
    disabled: false,
  },
};
