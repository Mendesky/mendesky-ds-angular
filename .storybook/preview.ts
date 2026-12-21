import type { Preview } from '@storybook/angular';
import { DsDocsPage } from './ds-docs-page';
import { startStoryHeightReporter } from '../scripts/story-height.mjs';

// 被本體文件網站嵌進框裡的單一範例，回報內容高度，框才能跟著變高、不切掉內容（說明在 scripts/story-height.mjs）
startStoryHeightReporter(window);

const preview: Preview = {
  tags: ['autodocs'],
  parameters: {
    controls: { expanded: true },
    docs: { page: DsDocsPage },
    options: {
      storySort: { order: ['互動元件', '表單元件', '浮層元件', '展示元件', '工具', '基礎', ['色彩與 token', '字型', '動效', '圖示'], '互動原則'] },
    },
  },
};

export default preview;
