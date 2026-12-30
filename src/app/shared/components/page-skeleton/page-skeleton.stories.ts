import type { Meta, StoryObj } from '@storybook/angular';
import { PageSkeletonComponent } from '../../../../index';

const meta: Meta<PageSkeletonComponent> = {
  title: '展示元件/Page Skeleton',
  id: 'page-skeleton',
  component: PageSkeletonComponent,
  tags: ['autodocs'],
  argTypes: {
    variant: { control: 'select', options: ['board', 'table', 'list', 'cards', 'text'], description: '版型', table: { defaultValue: { summary: 'board' } } },
    rows: { control: 'number', description: '畫幾列；board 不看這個值' },
  },
};

export default meta;
type Story = StoryObj<PageSkeletonComponent>;

export const Default: Story = {
  name: 'Default',
  args: {},
};

export const Table: Story = {
  name: '表格',
  args: { variant: 'table' },
};

export const List: Story = {
  name: '清單',
  args: { variant: 'list' },
};

export const Cards: Story = {
  name: '卡片',
  args: { variant: 'cards' },
};

export const Text: Story = {
  name: '文字',
  args: { variant: 'text' },
};
