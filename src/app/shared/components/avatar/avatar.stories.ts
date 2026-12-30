import type { Meta, StoryObj } from '@storybook/angular';
import { AvatarComponent, AvatarClass, AvatarSize } from '../../../../index';

/** 範例用的照片：內嵌的圖，不連外部網路 */
const PHOTO =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#c9a27e"/>' +
      '<circle cx="32" cy="25" r="12" fill="#5b4636"/><ellipse cx="32" cy="58" rx="22" ry="16" fill="#5b4636"/></svg>',
  );
/** 載入會失敗的照片：解不開的圖片資料（不發網路請求） */
const BROKEN_PHOTO = 'data:image/png;base64,AAAA';

const meta: Meta<AvatarComponent> = {
  title: '展示元件/Avatar',
  id: 'avatar',
  component: AvatarComponent,
  tags: ['autodocs'],
  argTypes: {
    propClass: {
      description: '顯示類型：Thumb 照片 / Text 文字 / Icon 圖示',
      control: { type: 'select' },
      options: ['Text', 'Icon', 'Thumb'],
    },
    size: {
      description: '尺寸（px）：28 | 36 | 44 | 56 | 64 | 96 | 128 | 240',
      control: { type: 'select' },
      options: [28, 36, 44, 56, 64, 96, 128, 240],
    },
    src: {
      description: 'Thumb 模式用：圖片 URL',
      control: { type: 'text' },
    },
    text: {
      description: '完整名字，依 textMode 取字顯示；Thumb 有給時，照片不在就改顯示文字',
      control: { type: 'text' },
    },
    textMode: {
      description: "取哪幾個字：'first' 第一個字／'lastTwo' 最後兩個字",
      control: { type: 'select' },
      options: ['first', 'lastTwo'],
      table: { defaultValue: { summary: "'first'" } },
    },
    iconName: {
      description: 'Icon 模式用：icon registry 中的 icon 名稱',
      control: { type: 'text' },
    },
    clickable: {
      description: '是否啟用 hover / active 互動效果',
      control: { type: 'boolean' },
    },
  },
  args: {
    propClass: 'Text',
    size: 44,
    src: '',
    text: '張',
    textMode: 'first',
    iconName: 'User',
    clickable: false,
  },
};

export default meta;
type Story = StoryObj<AvatarComponent>;

export const TextVariant: Story = {
  name: '文字頭像',
  args: {
    propClass: 'Text',
    size: 44,
    text: '張',
  },
};

export const IconVariant: Story = {
  name: 'Icon 頭像',
  args: {
    propClass: 'Icon',
    size: 44,
    iconName: 'User',
  },
};

export const ThumbVariant: Story = {
  name: '照片頭像',
  args: {
    propClass: 'Thumb',
    size: 44,
    src: 'https://i.pravatar.cc/240?img=32',
  },
};

export const AllSizes: Story = {
  name: '所有尺寸',
  render: () => ({
    template: `
      <div style="display:flex; align-items:flex-end; gap:24px; padding:24px; flex-wrap:wrap;">
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
          <app-avatar propClass="Text" [size]="28" text="李"></app-avatar>
          <span style="font-size:11px;color:var(--text\\/body, #686868);">28</span>
        </div>
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
          <app-avatar propClass="Text" [size]="36" text="李"></app-avatar>
          <span style="font-size:11px;color:var(--text\\/body, #686868);">36</span>
        </div>
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
          <app-avatar propClass="Text" [size]="44" text="李"></app-avatar>
          <span style="font-size:11px;color:var(--text\\/body, #686868);">44</span>
        </div>
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
          <app-avatar propClass="Text" [size]="56" text="李"></app-avatar>
          <span style="font-size:11px;color:var(--text\\/body, #686868);">56</span>
        </div>
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
          <app-avatar propClass="Text" [size]="64" text="李"></app-avatar>
          <span style="font-size:11px;color:var(--text\\/body, #686868);">64</span>
        </div>
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
          <app-avatar propClass="Text" [size]="96" text="李"></app-avatar>
          <span style="font-size:11px;color:var(--text\\/body, #686868);">96</span>
        </div>
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
          <app-avatar propClass="Text" [size]="128" text="李"></app-avatar>
          <span style="font-size:11px;color:var(--text\\/body, #686868);">128</span>
        </div>
      </div>
    `,
    props: {},
  }),
};

export const Clickable: Story = {
  name: '可點擊狀態',
  render: () => ({
    template: `
      <div style="display:flex; align-items:center; gap:24px; padding:24px;">
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
          <app-avatar propClass="Text" [size]="44" text="張" [clickable]="false"></app-avatar>
          <span style="font-size:11px;color:var(--text\\/body, #686868);">不可點擊</span>
        </div>
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
          <app-avatar propClass="Text" [size]="44" text="張" [clickable]="true"></app-avatar>
          <span style="font-size:11px;color:var(--text\\/body, #686868);">可點擊（hover 試試）</span>
        </div>
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
          <app-avatar propClass="Icon" [size]="44" iconName="User" [clickable]="true"></app-avatar>
          <span style="font-size:11px;color:var(--text\\/body, #686868);">Icon 可點擊</span>
        </div>
      </div>
    `,
    props: {},
  }),
};

const cell = (avatar: string, caption: string) => `
        <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
          ${avatar}
          <span style="font-size:11px;color:var(--text\\/body, #686868);">${caption}</span>
        </div>`;

export const LastTwo: Story = {
  name: '取最後兩個字',
  args: {
    propClass: 'Text',
    size: 44,
    text: '陳安安',
    textMode: 'lastTwo',
  },
};

export const LastTwoNames: Story = {
  name: '取最後兩個字：各種名字',
  render: () => ({
    template: `
      <div style="display:flex; align-items:flex-end; gap:24px; padding:24px; flex-wrap:wrap;">
        ${[
          ['林', '一個字'],
          ['林一', '兩個字'],
          ['王小明', '三個字'],
          ['Alex Chen', '英文名'],
          ['Alex', '一個詞的英文名'],
          ['嘉威 Annie Chen', '中英混合'],
          ['Annie 陳', '英文名在前'],
          ['單位 陳安安(部門)', '有括號'],
          ['陳安安【台北】', '方頭括號'],
          ['(外部)', '只有括號'],
          ['+3', '溢出計數'],
        ]
          .map(([name, caption]) => cell(`<app-avatar propClass="Text" [size]="44" text="${name}" textMode="lastTwo"></app-avatar>`, `${caption}：${name}`))
          .join('')}
      </div>
    `,
    props: {},
  }),
};

export const LastTwoSizes: Story = {
  name: '取最後兩個字：所有尺寸',
  render: () => ({
    template: `
      <div style="display:flex; flex-direction:column; gap:16px; padding:24px;">
        ${['陳安安', 'Will Moore']
          .map(
            (name) => `
        <div style="display:flex; align-items:flex-end; gap:24px; flex-wrap:wrap;">
          ${[28, 36, 44, 56, 64, 96, 128, 240]
            .map((size) => cell(`<app-avatar propClass="Text" [size]="${size}" text="${name}" textMode="lastTwo"></app-avatar>`, `${size}`))
            .join('')}
        </div>`,
          )
          .join('')}
      </div>
    `,
    props: {},
  }),
};

export const ThumbFallback: Story = {
  name: '照片退回文字',
  render: () => ({
    template: `
      <div style="display:flex; align-items:flex-end; gap:24px; padding:24px;">
        ${cell(`<app-avatar data-case="thumb-photo" propClass="Thumb" [size]="44" [src]="photo" text="陳安安" textMode="lastTwo"></app-avatar>`, '照片正常')}
        ${cell(`<app-avatar data-case="thumb-nosrc" propClass="Thumb" [size]="44" src="" text="陳安安" textMode="lastTwo"></app-avatar>`, '沒有照片')}
        ${cell(`<app-avatar data-case="thumb-failed" propClass="Thumb" [size]="44" [src]="broken" text="陳安安" textMode="lastTwo"></app-avatar>`, '照片載入失敗')}
      </div>
    `,
    props: { photo: PHOTO, broken: BROKEN_PHOTO },
  }),
};

/** 底色：沒傳 bgColor 的預設色、8 色色盤、沒有對應色時的灰。可點擊，平常、滑過、按下、鍵盤焦點的白字都要過 4.5:1（scripts/check-avatar.mjs 量） */
export const Palette: Story = {
  name: '底色',
  parameters: {
    docs: {
      description: {
        story: '沒傳 `bgColor` 時是預設的藍綠 `--color-avatar-text-default`。依人選色時用本體的 `getAvatarColorByUserId(userId)`（`@mendesky/ds`），同一個人每次拿到同一色（`--color-avatar-1`～`8`），沒有 id 時拿到 `AVATAR_COLOR_FALLBACK`（`--color-avatar-fallback`）。每一色配白字都過 4.5:1；滑過時只有底色變暗，字維持白色。',
      },
    },
  },
  render: () => ({
    template: `
      <div style="display:flex; flex-wrap:wrap; align-items:flex-end; gap:24px; padding:24px;">
        ${cell(`<app-avatar data-case="palette-default" propClass="Text" [size]="44" text="王小明" [clickable]="true"></app-avatar>`, '預設')}
        ${[1, 2, 3, 4, 5, 6, 7, 8]
          .map((n) => cell(`<app-avatar data-case="palette-${n}" propClass="Text" [size]="44" text="王小明" bgColor="var(--color-avatar-${n})" [clickable]="true"></app-avatar>`, `色 ${n}`))
          .join('')}
        ${cell(`<app-avatar data-case="palette-fallback" propClass="Text" [size]="44" text="王小明" bgColor="var(--color-avatar-fallback)" [clickable]="true"></app-avatar>`, '沒有對應色')}
      </div>
    `,
  }),
};

/** 使用端在頭像上疊一個沒設 z-index 的元素（徽章、浮層）：要蓋得住頭像的字和圖示（scripts/check-avatar.mjs 量） */
export const Overlap: Story = {
  name: '疊在頭像上的元素',
  parameters: {
    docs: {
      description: {
        story: '使用端把徽章、浮層疊在頭像上，而且沒有設 `z-index` 時，徽章要蓋在字和圖示上面。頭像的字、圖示在自己那一層裡畫在滑過的黑色層上面，不會跑到外面的元素上。',
      },
    },
  },
  render: () => ({
    template: `
      <div style="display:flex; gap:32px; padding:24px;">
        ${['text', 'icon']
          .map(
            (k) => `
          <div data-case="overlap-${k}" style="position:relative; display:inline-block;">
            ${k === 'text'
              ? '<app-avatar propClass="Text" [size]="44" text="王小明"></app-avatar>'
              : '<app-avatar propClass="Icon" [size]="44" iconName="User"></app-avatar>'}
            <span data-overlap style="position:absolute; left:12px; top:12px; width:20px; height:20px; background:#7a3e9d;"></span>
          </div>`,
          )
          .join('')}
      </div>
    `,
  }),
};

/** 可點擊的每一種頭像：滑過、按下、鍵盤焦點、強制色彩、減少動態都在這裡量（scripts/check-avatar.mjs） */
export const ClickableKinds: Story = {
  name: '可點擊：各種頭像',
  render: () => ({
    template: `
      <div style="display:flex; align-items:flex-end; gap:24px; padding:24px;">
        ${cell(`<app-avatar data-case="text-first" propClass="Text" [size]="44" text="陳安安" [clickable]="true"></app-avatar>`, '文字・第一個字')}
        ${cell(`<app-avatar data-case="text-lasttwo" propClass="Text" [size]="44" text="陳安安" textMode="lastTwo" [clickable]="true"></app-avatar>`, '文字・最後兩個字')}
        ${cell(`<app-avatar data-case="thumb-photo" propClass="Thumb" [size]="44" [src]="photo" text="陳安安" textMode="lastTwo" [clickable]="true"></app-avatar>`, '照片')}
        ${cell(`<app-avatar data-case="thumb-nosrc" propClass="Thumb" [size]="44" src="" text="陳安安" textMode="lastTwo" [clickable]="true"></app-avatar>`, '沒有照片')}
        ${cell(`<app-avatar data-case="thumb-failed" propClass="Thumb" [size]="44" [src]="broken" text="陳安安" textMode="lastTwo" [clickable]="true"></app-avatar>`, '照片載入失敗')}
        ${cell(`<app-avatar data-case="icon" propClass="Icon" [size]="44" iconName="User" ariaLabel="個人面板" [clickable]="true"></app-avatar>`, '圖示')}
      </div>
    `,
    props: { photo: PHOTO, broken: BROKEN_PHOTO },
  }),
};
