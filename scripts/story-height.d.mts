// story-height.mjs 的型別（範例網站的 .storybook/preview.ts 用）
export declare const STORY_HEIGHT_MESSAGE: 'mendesky-ds:story-height';
export declare const STORY_HEIGHT_REQUEST: 'mendesky-ds:story-height-request';
export declare const REPORT_FALLBACK_MS: number;
export declare function measureStoryHeight(doc: Document): number;
export declare function startStoryHeightReporter(win: Window): (() => void) | null;
