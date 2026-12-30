import type { Meta, StoryObj } from '@storybook/angular';
import { action } from '@storybook/addon-actions';
import {
  ButtonComponent,
  IconComponent,
  InputComponent,
  ModalCloseBtnComponent,
  ModalShellComponent,
  ModalTitleDirective,
} from '../../../../index';

// 範例內容：
// - 封存項目：width 520px、maxHeight 85vh、frostedGlass；標題「封存項目」（加 appModalTitle 當對話框名稱）、說明文字、取消 / 確認封存按鈕
// - 搜尋：variant="search"、placeholder「請輸入名稱或編號進行查詢」；沒有標題，用 ariaLabel「搜尋」當對話框名稱
// - 版本更新：darkBackdrop、frostedGlass、標題「版本更新」
//
// modal-shell 開啟時會把自己搬到 document.body，並以 position:fixed 蓋滿畫面。
// 說明頁若直接內嵌，開著的 modal 會蓋住整頁，所以這裡讓每個範例在說明頁中以獨立 iframe 呈現。

const ARCHIVE_CONTENT = (close: string) => `
  <div style="display:flex;flex-direction:column;">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:24px 24px 0;">
      <div appModalTitle style="display:flex;align-items:center;gap:8px;font-size:18px;font-weight:700;color:var(--text\\/title, #3e3e3e);">
        <app-icon name="Archive" size="24"></app-icon>
        <span>封存項目</span>
      </div>
      <app-modal-close-btn (closeClick)="${close}"></app-modal-close-btn>
    </div>
    <p style="margin:0;padding:12px 24px 0;font-size:13px;line-height:1.6;color:var(--text\\/secondary, #686868);">
      封存後，項目狀態將更新為 <strong>已封存</strong>，後續可於列表中查閱封存紀錄與原因。
    </p>
    <div style="display:flex;justify-content:space-between;gap:12px;padding:16px 24px 24px;margin-top:16px;border-top:1px solid var(--border\\/primary, #e5e5e5);">
      <app-button variant="elevated" color="neutral" size="M" text="取消" (btnClick)="${close}"></app-button>
      <app-button variant="filled" color="danger" size="M" text="確認封存" (btnClick)="${close}"></app-button>
    </div>
  </div>
`;

const IMPORTS = [ModalShellComponent, ModalTitleDirective, ModalCloseBtnComponent, ButtonComponent, IconComponent];

// X 鈕與 footer 按鈕在範例中只記錄事件（關閉與否由 Controls 的 isOpen 決定）
const onClose = action('closeClick');

const meta: Meta<ModalShellComponent> = {
  title: '浮層元件/Modal Shell',
  id: 'modal-shell',
  component: ModalShellComponent,
  tags: ['autodocs'],
  parameters: {
    docs: { story: { inline: false, iframeHeight: 480 } },
  },
  argTypes: {
    isOpen: {
      control: 'boolean',
      description: '控制顯示 / 隱藏；false 時播放 leave 動畫後移除 DOM',
      table: { defaultValue: { summary: 'false' } },
    },
    width: {
      control: 'text',
      description: '卡片寬度（任何 CSS 長度值）',
      table: { defaultValue: { summary: "'580px'" } },
    },
    maxHeight: {
      control: 'text',
      description: '卡片最大高度',
      table: { defaultValue: { summary: "'88vh'" } },
    },
    variant: {
      control: 'inline-radio',
      options: ['default', 'search', 'floating-right'],
      description: 'default：垂直置中；search：上方對齊 14vh；floating-right：右下角浮層',
      table: { defaultValue: { summary: "'default'" } },
    },
    frostedGlass: {
      control: 'boolean',
      description: '啟用卡片毛玻璃效果（預設不透明）',
      table: { defaultValue: { summary: 'false' } },
    },
    darkBackdrop: {
      control: 'boolean',
      description: '加深 backdrop，用於需高度聚焦的彈窗',
      table: { defaultValue: { summary: 'false' } },
    },
    canDismiss: {
      control: 'boolean',
      description: '點 backdrop 是否可關；false 時 backdrop 完全不回應（ESC 不受影響）',
      table: { defaultValue: { summary: 'true' } },
    },
    busy: {
      control: 'boolean',
      description: '送出中全部鎖住：Esc、點背景都不送事件，卡片裡的 X 跟著鎖（從外層轉放進來的 X 接不上，要自己擋）；使用端要保證一定會設回 false',
      table: { defaultValue: { summary: 'false' } },
    },
    overflowVisible: {
      control: 'boolean',
      description: '讓卡片 overflow: visible（stepper 浮在卡片上方的 wizard 模式）',
      table: { defaultValue: { summary: 'false' } },
    },
    animateContentHeight: {
      control: 'boolean',
      description: '內容高度變化時做動畫過渡',
      table: { defaultValue: { summary: 'false' } },
    },
    ariaLabelledBy: {
      control: 'text',
      description: '卡片 aria-labelledby 要指的元素 id；平常不用設，標題加 appModalTitle 就會自動接上',
      table: { defaultValue: { summary: "''" } },
    },
    ariaLabel: {
      control: 'text',
      description: '對話框的報讀名稱（aria-label）；畫面上沒有標題時才用。有設時卡片不輸出 aria-labelledby',
      table: { defaultValue: { summary: "''" } },
    },
    backdropClick: { action: 'backdropClick' },
    escapePress: { action: 'escapePress' },
    afterLeave: { action: 'afterLeave' },
  },
};

export default meta;
type Story = StoryObj<ModalShellComponent>;

// ── 主範例：開啟中的封存項目 modal（可在 Controls 調整）──────
export const Default: Story = {
  name: '基本用法',
  args: {
    isOpen: true,
    width: '520px',
    maxHeight: '85vh',
    variant: 'default',
    frostedGlass: true,
    darkBackdrop: false,
    canDismiss: true,
    busy: false,
    overflowVisible: false,
    animateContentHeight: false,
    ariaLabelledBy: '',
    ariaLabel: '',
  },
  render: (args) => ({
    props: { ...args, onClose },
    template: `
      <app-modal-shell
        [isOpen]="isOpen"
        [width]="width"
        [maxHeight]="maxHeight"
        [variant]="variant"
        [frostedGlass]="frostedGlass"
        [darkBackdrop]="darkBackdrop"
        [canDismiss]="canDismiss"
        [busy]="busy"
        [overflowVisible]="overflowVisible"
        [animateContentHeight]="animateContentHeight"
        [ariaLabelledBy]="ariaLabelledBy"
        [ariaLabel]="ariaLabel"
        (backdropClick)="backdropClick()"
        (escapePress)="escapePress()"
        (afterLeave)="afterLeave()">
        ${ARCHIVE_CONTENT('onClose()')}
      </app-modal-shell>
    `,
    moduleMetadata: { imports: IMPORTS },
  }),
};

// ── 搜尋版位（上方對齊）────────────────────────────────
export const Search: Story = {
  name: '搜尋版位（variant="search"）',
  args: {
    isOpen: true,
    variant: 'search',
    width: 'min(880px, calc(100vw - 64px))',
    maxHeight: '64vh',
    ariaLabel: '搜尋',
  },
  render: (args) => ({
    props: args,
    template: `
      <app-modal-shell
        [isOpen]="isOpen"
        [variant]="variant"
        [width]="width"
        [maxHeight]="maxHeight"
        [ariaLabel]="ariaLabel"
        (backdropClick)="backdropClick()"
        (escapePress)="escapePress()">
        <div style="display:flex;align-items:center;gap:12px;padding:16px 24px;">
          <app-icon name="Search" size="24" style="color:var(--text\\/body, #686868);flex-shrink:0;"></app-icon>
          <app-input size="L" placeholder="請輸入名稱或編號進行查詢" style="flex:1;min-width:0;"></app-input>
          <app-button variant="outlined" color="primary" size="M" text="搜尋"></app-button>
        </div>
      </app-modal-shell>
    `,
    moduleMetadata: { imports: [...IMPORTS, InputComponent] },
  }),
};

// ── 加深背景（高度聚焦）────────────────────────────────
export const DarkBackdrop: Story = {
  name: '加深背景（darkBackdrop）',
  args: {
    isOpen: true,
    width: '580px',
    frostedGlass: true,
    darkBackdrop: true,
  },
  render: (args) => ({
    props: args,
    template: `
      <app-modal-shell
        [isOpen]="isOpen"
        [width]="width"
        [frostedGlass]="frostedGlass"
        [darkBackdrop]="darkBackdrop"
        ariaLabelledBy="rn-heading"
        (backdropClick)="backdropClick()"
        (escapePress)="escapePress()">
        <div style="padding:24px;display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;align-items:center;gap:8px;">
            <app-icon name="Sparkle" size="16"></app-icon>
            <h2 id="rn-heading" style="margin:0;font-size:16px;font-weight:500;">版本更新</h2>
          </div>
          <p style="margin:0;font-size:14px;color:var(--text\\/body, #686868);">內容</p>
        </div>
      </app-modal-shell>
    `,
    moduleMetadata: { imports: IMPORTS },
  }),
};

// ── 不可點背景關閉（表單已修改）──────────────────────────
export const CannotDismiss: Story = {
  name: '背景不可關閉（canDismiss=false）',
  args: {
    isOpen: true,
    width: '520px',
    maxHeight: '85vh',
    frostedGlass: true,
    canDismiss: false,
  },
  render: (args) => ({
    props: { ...args, onClose },
    template: `
      <app-modal-shell
        [isOpen]="isOpen"
        [width]="width"
        [maxHeight]="maxHeight"
        [frostedGlass]="frostedGlass"
        [canDismiss]="canDismiss"
        (backdropClick)="backdropClick()"
        (escapePress)="escapePress()">
        ${ARCHIVE_CONTENT('onClose()')}
      </app-modal-shell>
    `,
    moduleMetadata: { imports: IMPORTS },
  }),
};

// ── 送出中（busy）：Esc、背景、X 全鎖 ─────────────────────
const BUSY_CONTENT = `
  <div style="display:flex;flex-direction:column;">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:24px 24px 0;">
      <div appModalTitle style="display:flex;align-items:center;gap:8px;font-size:18px;font-weight:700;color:var(--text\\/title, #3e3e3e);">
        <app-icon name="Archive" size="24"></app-icon>
        <span>封存項目</span>
      </div>
      <app-modal-close-btn (closeClick)="onClose()"></app-modal-close-btn>
    </div>
    <p style="margin:0;padding:12px 24px 0;font-size:13px;line-height:1.6;color:var(--text\\/secondary, #686868);">
      按「確認封存」後送出 2 秒。送出中按 Esc、點背景、按右上角 X 都不會關。
    </p>
    <div style="display:flex;justify-content:space-between;gap:12px;padding:16px 24px 24px;margin-top:16px;border-top:1px solid var(--border\\/primary, #e5e5e5);">
      <app-button variant="elevated" color="neutral" size="M" text="取消" [disabled]="busy" [disabledReason]="busy ? '處理中，完成後才能關閉' : ''" (btnClick)="onClose()"></app-button>
      <app-button variant="filled" color="danger" size="M" text="確認封存" [loading]="busy" loadingLabel="處理中" (btnClick)="submit()"></app-button>
    </div>
  </div>
`;

export const Busy: Story = {
  name: '送出中（busy）',
  render: () => ({
    props: {
      busy: false,
      onClose,
      submit(this: { busy: boolean }) {
        this.busy = true;
        setTimeout(() => (this.busy = false), 2000);
      },
    },
    template: `
      <app-modal-shell
        [isOpen]="true"
        width="520px"
        maxHeight="85vh"
        [frostedGlass]="true"
        [busy]="busy"
        (backdropClick)="onClose()"
        (escapePress)="onClose()">
        ${BUSY_CONTENT}
      </app-modal-shell>
    `,
    moduleMetadata: { imports: IMPORTS },
  }),
};

// ── 互動：按按鈕開啟，backdrop / ESC / X 鈕關閉 ─────────────
export const Interactive: Story = {
  name: '互動測試（按按鈕開啟）',
  render: () => ({
    template: `
      <div style="padding:24px;">
        <app-button variant="filled" color="primary" size="M" text="開啟 Modal" (btnClick)="open = true"></app-button>
        <p style="font-size:12px;color:var(--text\\/body, #686868);margin-top:12px;">點背景、按 ESC 或右上角 X 皆可關閉。</p>
      </div>
      <app-modal-shell
        [isOpen]="open"
        width="520px"
        maxHeight="85vh"
        [frostedGlass]="true"
        (backdropClick)="open = false"
        (escapePress)="open = false">
        ${ARCHIVE_CONTENT('open = false')}
      </app-modal-shell>
    `,
    props: { open: false },
    moduleMetadata: { imports: IMPORTS },
  }),
};
