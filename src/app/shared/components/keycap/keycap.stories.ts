import type { Meta, StoryObj } from '@storybook/angular';
import { KeycapComponent } from '../../../../index';

const meta: Meta<KeycapComponent> = {
  title: '展示元件/Keycap',
  id: 'keycap',
  component: KeycapComponent,
  tags: ['autodocs'],
  argTypes: {
    keys: { control: 'text', description: '一個鍵或一組要一起按的鍵，用「+」分開或給陣列' },
    platform: {
      control: 'select',
      options: ['auto', 'mac', 'other'],
      description: '照哪一種鍵盤顯示；auto 看使用者的作業系統',
      table: { defaultValue: { summary: 'auto' } },
    },
  },
};

export default meta;
type Story = StoryObj<KeycapComponent>;

export const Default: Story = {
  name: '基本用法',
  args: { keys: 'Mod+K', platform: 'auto' },
};

// ── 同一組鍵在兩種鍵盤上 ────────────────────────────────
export const Platforms: Story = {
  name: 'Mac 與其他鍵盤',
  render: () => ({
    props: { combos: ['Mod+Enter', 'Alt+P', 'Esc'] },
    template: `
      <div style="display:grid;grid-template-columns:repeat(3,auto);justify-content:start;gap:12px;font-size:12px;color:var(--text\\/body, #686868);">
        <span></span><span>Mac</span><span>其他</span>
        @for (c of combos; track c) {
          <span>{{ c }}</span>
          <app-keycap [keys]="c" platform="mac"></app-keycap>
          <app-keycap [keys]="c" platform="other"></app-keycap>
        }
      </div>
    `,
    moduleMetadata: { imports: [KeycapComponent] },
  }),
};

// ── 按鍵加說明 ──────────────────────────────────────────
export const WithText: Story = {
  name: '按鍵加說明',
  render: () => ({
    template: `
      <div style="display:flex;flex-wrap:wrap;gap:8px 16px;font-size:12px;color:var(--text\\/body, #686868);">
        <span style="display:inline-flex;align-items:center;gap:4px;"><app-keycap [keys]="['↑']"></app-keycap><app-keycap [keys]="['↓']"></app-keycap>換列</span>
        <span style="display:inline-flex;align-items:center;gap:4px;"><app-keycap keys="Enter"></app-keycap>開啟</span>
        <span style="display:inline-flex;align-items:center;gap:4px;"><app-keycap keys="Esc"></app-keycap>關閉</span>
      </div>
    `,
    moduleMetadata: { imports: [KeycapComponent] },
  }),
};

// ── 深色底：字和框線跟著外層文字色 ───────────────────────
export const OnDark: Story = {
  name: '深色底',
  render: () => ({
    template: `
      <div style="display:inline-flex;align-items:center;gap:8px;padding:8px 12px;border-radius:4px;background:#535353;color:#ffffff;font-size:12px;">
        搜尋 <app-keycap keys="Mod+K"></app-keycap>
      </div>
    `,
    moduleMetadata: { imports: [KeycapComponent] },
  }),
};
