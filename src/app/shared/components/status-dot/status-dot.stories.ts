import type { Meta, StoryObj } from '@storybook/angular';
import { StatusDotComponent, type StatusKind } from '../../../../index';

const KINDS: { status: StatusKind; label: string }[] = [
  { status: 'done', label: '完成' },
  { status: 'part', label: '部分完成' },
  { status: 'empty', label: '未完成' },
  { status: 'warn', label: '需注意' },
  { status: 'fail', label: '失敗' },
  { status: 'na', label: '不適用' },
];

const meta: Meta<StatusDotComponent> = {
  title: '展示元件/Status Dot',
  id: 'status-dot',
  component: StatusDotComponent,
  tags: ['autodocs'],
  argTypes: {
    status: {
      control: 'select',
      options: KINDS.map((k) => k.status),
      description: '狀態，決定形狀和顏色',
      table: { defaultValue: { summary: 'empty' } },
    },
    label: { control: 'text', description: '狀態的文字，必填；沒顯示時報讀軟體照念' },
    size: {
      control: 'select',
      options: ['12', '16', '24', '32', '36', '48'],
      description: '寬高（px）',
      table: { defaultValue: { summary: '12' } },
    },
    showLabel: {
      control: 'boolean',
      description: '在點的右邊顯示 label',
      table: { defaultValue: { summary: 'false' } },
    },
  },
};

export default meta;
type Story = StoryObj<StatusDotComponent>;

export const Default: Story = {
  name: '基本用法',
  args: { status: 'part', label: '部分完成', size: '12', showLabel: true },
};

// ── 圖例：六種狀態都帶文字 ─────────────────────────────
export const Legend: Story = {
  name: '六種狀態（圖例）',
  render: () => ({
    props: { kinds: KINDS },
    template: `
      <div style="display:flex;flex-wrap:wrap;gap:8px 16px;font-size:14px;color:var(--text\\/body, #686868);">
        @for (k of kinds; track k.status) {
          <app-status-dot [status]="k.status" [label]="k.label" [showLabel]="true"></app-status-dot>
        }
      </div>
    `,
    moduleMetadata: { imports: [StatusDotComponent] },
  }),
};

// ── 尺寸 ───────────────────────────────────────────────
export const Sizes: Story = {
  name: '尺寸（跟圖示相同）',
  render: () => ({
    props: { kinds: KINDS, sizes: ['12', '16', '24', '32', '36', '48'] },
    template: `
      <div style="display:flex;flex-direction:column;gap:12px;font-size:12px;color:var(--text\\/body, #686868);">
        @for (s of sizes; track s) {
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;">
            <span style="width:24px;">{{ s }}</span>
            @for (k of kinds; track k.status) {
              <app-status-dot [status]="k.status" [label]="k.label" [size]="s" [showLabel]="true"></app-status-dot>
            }
          </div>
        }
      </div>
    `,
    moduleMetadata: { imports: [StatusDotComponent] },
  }),
};

// ── 放在選取列的淡藍底上 ────────────────────────────────
export const OnSelectedRow: Story = {
  name: '選取列底色上',
  render: () => ({
    props: { kinds: KINDS },
    template: `
      <div style="display:flex;flex-wrap:wrap;gap:8px 16px;padding:12px;background:var(--surface\\/selected, #eef9ff);font-size:14px;color:var(--text\\/secondary, #535353);">
        @for (k of kinds; track k.status) {
          <app-status-dot [status]="k.status" [label]="k.label" [showLabel]="true"></app-status-dot>
        }
      </div>
    `,
    moduleMetadata: { imports: [StatusDotComponent] },
  }),
};
