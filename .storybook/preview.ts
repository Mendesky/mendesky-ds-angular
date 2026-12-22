import type { Preview } from '@storybook/angular';
import { DsDocsPage } from './ds-docs-page';
import { startStoryHeightReporter } from '../scripts/story-height.mjs';

// 被本體文件網站嵌進框裡的單一範例，回報內容高度，框才能跟著變高、不切掉內容（說明在 scripts/story-height.mjs）。
// 在 Storybook 管理介面看單一範例時也會啟動，管理介面會忽略這則訊息。
// 開發模式改了檔案會重跑這支檔案：先停掉上一次啟動的回報，免得觀察器一直累加。
const host = window as Window & { __dsStoryHeightStop?: (() => void) | null };
host.__dsStoryHeightStop?.();
host.__dsStoryHeightStop = startStoryHeightReporter(window);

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
