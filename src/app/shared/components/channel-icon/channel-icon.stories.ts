import type { Meta, StoryObj } from '@storybook/angular';
import { ChannelIconComponent, type ChannelKind, type ChannelState } from '../../../../index';

const CHANNELS: { channel: ChannelKind; name: string }[] = [
  { channel: 'line', name: 'LINE' },
  { channel: 'email', name: 'Email' },
];
const STATES: { state: ChannelState; name: string }[] = [
  { state: 'on', name: '有' },
  { state: 'off', name: '沒有' },
  { state: 'unset', name: '未設定' },
];
const ALL = STATES.flatMap((s) => CHANNELS.map((c) => ({ channel: c.channel, state: s.state, label: `${c.name}：${s.name}` })));

const meta: Meta<ChannelIconComponent> = {
  title: '展示元件/Channel Icon',
  id: 'channel-icon',
  component: ChannelIconComponent,
  tags: ['autodocs'],
  argTypes: {
    channel: { control: 'select', options: CHANNELS.map((c) => c.channel), description: '管道，必填' },
    state: {
      control: 'select',
      options: STATES.map((s) => s.state),
      description: '有、沒有、未設定',
      table: { defaultValue: { summary: 'unset' } },
    },
    label: { control: 'text', description: '管道加狀態的文字，必填；沒顯示時報讀軟體照念' },
    size: {
      control: 'select',
      options: ['16', '20', '24', '32', '36', '48'],
      description: '色塊的寬高（px）',
      table: { defaultValue: { summary: '20' } },
    },
    showLabel: {
      control: 'boolean',
      description: '在色塊右邊顯示 label',
      table: { defaultValue: { summary: 'false' } },
    },
  },
};

export default meta;
type Story = StoryObj<ChannelIconComponent>;

export const Default: Story = {
  name: '基本用法',
  args: { channel: 'line', state: 'on', label: 'LINE：有', size: '20', showLabel: true },
};

export const States: Story = {
  name: '三種狀態',
  render: () => ({
    props: { all: ALL },
    template: `
      <div style="display:flex;flex-wrap:wrap;gap:8px 16px;font-size:14px;color:var(--text\\/secondary, #535353);">
        @for (x of all; track x.label) {
          <app-channel-icon [channel]="x.channel" [state]="x.state" [label]="x.label" [showLabel]="true"></app-channel-icon>
        }
      </div>
    `,
    moduleMetadata: { imports: [ChannelIconComponent] },
  }),
};

export const List: Story = {
  name: '放在清單裡',
  render: () => ({
    props: {
      rows: [
        { name: '項目一', line: 'on', email: 'on' },
        { name: '項目二', line: 'on', email: 'off' },
        { name: '項目三', line: 'off', email: 'on' },
      ],
      word: { on: '有', off: '沒有' },
    },
    template: `
      <ul style="margin:0;padding:0;list-style:none;font-size:14px;color:var(--text\\/secondary, #535353);">
        @for (r of rows; track r.name) {
          <li style="display:flex;align-items:center;gap:4px;padding:8px 0;border-bottom:1px solid var(--border\\/primary, #e7e7e7);">
            <span style="width:80px;">{{ r.name }}</span>
            <app-channel-icon channel="line" [state]="r.line" [label]="'LINE：' + word[r.line]"></app-channel-icon>
            <app-channel-icon channel="email" [state]="r.email" [label]="'Email：' + word[r.email]"></app-channel-icon>
          </li>
        }
      </ul>
    `,
    moduleMetadata: { imports: [ChannelIconComponent] },
  }),
};

export const Sizes: Story = {
  name: '尺寸',
  render: () => ({
    props: { all: ALL.slice(0, 4), sizes: ['16', '20', '24', '32', '36', '48'] },
    template: `
      <div style="display:flex;flex-direction:column;gap:12px;font-size:12px;color:var(--text\\/body, #686868);">
        @for (s of sizes; track s) {
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;">
            <span style="width:24px;">{{ s }}</span>
            @for (x of all; track x.label) {
              <app-channel-icon [channel]="x.channel" [state]="x.state" [label]="x.label" [size]="s"></app-channel-icon>
            }
          </div>
        }
      </div>
    `,
    moduleMetadata: { imports: [ChannelIconComponent] },
  }),
};
