import type { Meta, StoryObj } from '@storybook/angular';
import { ButtonComponent, BtnLabelConfig, ICON_REGISTRY, ModalShellComponent } from '../../../../index';

const iconNames = ['', ...Object.keys(ICON_REGISTRY)];

const LABEL_COLOR_OPTIONS = [
  'White', 'Transparent', 'GreyOutline', 'LightWhite',
  'SoftBlue', 'Red', 'Salmon', 'Green',
  'Grey25', 'Blue', 'SeaGreen', 'Grey70',
  'Grey16', 'Error', 'GreenAll', 'Golden',
];

const meta: Meta<ButtonComponent> = {
  title: '互動元件/Button',
  id: 'button',
  component: ButtonComponent,
  tags: ['autodocs'],
  argTypes: {
    variant: {
      control: 'select',
      options: ['filled', 'tonal', 'outlined', 'ghost', 'elevated'],
      description: '按鈕外觀',
      table: { defaultValue: { summary: 'filled' } },
    },
    color: {
      control: 'select',
      options: ['primary', 'success', 'danger', 'neutral'],
      description: '顏色語意（elevated 不需指定）',
      table: { defaultValue: { summary: 'primary' } },
    },
    size: {
      control: 'select',
      options: ['XXS', 'XS', 'S', 'M', 'L'],
      description: '尺寸：XXS=17px / XS=24px / S=28px / M=32px / L=40px',
      table: { defaultValue: { summary: 'M' } },
    },
    text: {
      control: 'text',
      description: '按鈕文字',
    },
    leftIcon: {
      control: 'select',
      options: iconNames,
      description: 'icon registry 名稱（左側），空字串 = 不顯示',
    },
    rightIcon: {
      control: 'select',
      options: iconNames,
      description: 'icon registry 名稱（右側），空字串 = 不顯示',
    },
    leftLabel: {
      control: 'object',
      description: 'leftIcon 之後的 app-label（null = 隱藏）。格式：{ text, color, size? }',
    },
    centerLabel: {
      control: 'object',
      description: 'leftLabel 之後的第二個 app-label（null = 隱藏）',
    },
    rightLabel: {
      control: 'object',
      description: '文字之後的 app-label（null = 隱藏）。格式：{ text, color, size? }',
    },
    shortcut: {
      control: 'text',
      description: '快速鍵提示：每個鍵一個框。有「+」用「+」拆；沒有「+」時 ⌘ ⇧ ⌥ ⌃ 各自一框。只顯示，不綁快速鍵',
    },
    disabled: {
      control: 'boolean',
      table: { defaultValue: { summary: 'false' } },
    },
    fullWidth: {
      control: 'boolean',
      table: { defaultValue: { summary: 'false' } },
    },
    btnClick: { action: 'btnClick' },
  },
};

export default meta;
type Story = StoryObj<ButtonComponent>;

// ── 預設 ────────────────────────────────────────────
export const Default: Story = {
  args: {
    variant: 'filled',
    color: 'primary',
    size: 'M',
    text: '確認',
    disabled: false,
    fullWidth: false,
  },
};

// ── Variants × primary ───────────────────────────────
export const FilledPrimary: Story = {
  args: { variant: 'filled', color: 'primary', size: 'M', text: '實心藍' },
};

export const TonalPrimary: Story = {
  args: { variant: 'tonal', color: 'primary', size: 'M', text: '漸層藍' },
};

export const TonalNeutral: Story = {
  args: { variant: 'tonal', color: 'neutral', size: 'S', text: '同上方地址' },
};

export const OutlinedPrimary: Story = {
  args: { variant: 'outlined', color: 'primary', size: 'M', text: '外框藍' },
};

export const GhostPrimary: Story = {
  args: { variant: 'ghost', color: 'primary', size: 'M', text: '透明藍' },
};

export const Elevated: Story = {
  args: { variant: 'elevated', size: 'M', text: '浮起' },
};

// ── Color Semantics ──────────────────────────────────
export const FilledSuccess: Story = {
  args: { variant: 'filled', color: 'success', size: 'M', text: '成功 / 確認' },
};

export const FilledDanger: Story = {
  args: { variant: 'filled', color: 'danger', size: 'M', text: '危險 / 刪除' },
};

export const FilledNeutral: Story = {
  args: { variant: 'filled', color: 'neutral', size: 'M', text: '次要操作' },
};

// ── Sizes ────────────────────────────────────────────
export const AllSizes: Story = {
  render: () => ({
    template: `
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
        <app-button variant="filled" color="primary" size="XXS" text="XXS 17px"></app-button>
        <app-button variant="filled" color="primary" size="XS"  text="XS 24px"></app-button>
        <app-button variant="filled" color="primary" size="S"   text="S 28px"></app-button>
        <app-button variant="filled" color="primary" size="M"   text="M 32px"></app-button>
        <app-button variant="filled" color="primary" size="L"   text="L 40px"></app-button>
      </div>
    `,
    moduleMetadata: { imports: [ButtonComponent] },
  }),
};

// ── With Icons ───────────────────────────────────────
export const WithLeftIcon: Story = {
  args: {
    variant: 'filled', color: 'primary', size: 'M',
    text: '新增項目', leftIcon: 'Plus',
  },
};

export const WithRightIcon: Story = {
  args: {
    variant: 'outlined', color: 'primary', size: 'M',
    text: '展開', rightIcon: 'DownArrow',
  },
};

export const WithBothIcons: Story = {
  args: {
    variant: 'tonal', color: 'primary', size: 'M',
    text: '篩選', leftIcon: 'Filter', rightIcon: 'DownArrow',
  },
};

// ── With Labels ──────────────────────────────────────
export const WithLeftLabel: Story = {
  args: {
    variant: 'outlined', color: 'primary', size: 'M',
    leftIcon: 'Filter', text: '篩選',
    leftLabel: { text: '3', color: 'SoftBlue' } satisfies BtnLabelConfig,
  },
};

export const WithRightLabel: Story = {
  args: {
    variant: 'tonal', color: 'primary', size: 'M',
    text: '儲存',
    rightLabel: { text: '⌘S', color: 'GreyOutline' } satisfies BtnLabelConfig,
  },
};

export const WithAllLabels: Story = {
  args: {
    variant: 'outlined', color: 'primary', size: 'M',
    leftIcon: 'Briefcase',
    leftLabel:   { text: 'NEW',  color: 'Red'      } satisfies BtnLabelConfig,
    centerLabel: { text: '5',    color: 'SoftBlue'  } satisfies BtnLabelConfig,
    text: '我的項目',
    rightLabel:  { text: '全部', color: 'GreyOutline' } satisfies BtnLabelConfig,
  },
};

// ── 快速鍵提示 ───────────────────────────────────────
// 每個鍵一個框；框只給眼睛看，報讀念原字串。scripts/check-button-colors.mjs 用這三個範例量顏色、對比與報讀名稱。
export const ShortcutKeys: Story = {
  render: () => ({
    template: `
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
        <app-button data-case="mac-2" variant="filled" color="primary" size="M" text="新增" shortcut="⌘K"></app-button>
        <app-button data-case="mac-3" variant="filled" color="primary" size="M" text="開啟指令" shortcut="⌘⇧P"></app-button>
        <app-button data-case="plus-3" variant="filled" color="primary" size="M" text="開啟指令" shortcut="Ctrl+Shift+P"></app-button>
      </div>
    `,
    moduleMetadata: { imports: [ButtonComponent] },
  }),
};

const SHORTCUT_APPEARANCES: Array<[string, string]> = [
  ['filled', 'primary'], ['filled', 'success'], ['filled', 'danger'], ['filled', 'neutral'],
  ['tonal', 'primary'], ['tonal', 'neutral'], ['tonal', 'danger'],
  ['outlined', 'primary'], ['outlined', 'success'], ['outlined', 'neutral'], ['outlined', 'danger'],
  ['ghost', 'primary'], ['ghost', 'neutral'], ['ghost', 'danger'],
  ['elevated', 'primary'],
];

/** 每種外觀各一顆，再加一排停用：快速鍵提示的字色跟著按鈕文字色，框線是文字色的 30% */
export const ShortcutAppearances: Story = {
  render: () => ({
    props: { rows: SHORTCUT_APPEARANCES },
    template: `
      <div style="display:grid;grid-template-columns:repeat(2,max-content);gap:12px 24px;align-items:center;">
        @for (r of rows; track $index) {
          <app-button [attr.data-case]="r[0] + '-' + r[1]" [variant]="$any(r[0])" [color]="$any(r[1])" size="M" text="新增" shortcut="⌘K"></app-button>
          <app-button [attr.data-case]="r[0] + '-' + r[1] + '-disabled'" [variant]="$any(r[0])" [color]="$any(r[1])" size="M" text="新增" shortcut="⌘K" [disabled]="true"></app-button>
        }
      </div>
    `,
    moduleMetadata: { imports: [ButtonComponent] },
  }),
};

/** 各尺寸 × 內容。XXS 放不下框，直接顯示原字串；最後一欄是固定寬度的長文字，文字變刪節號、提示完整 */
export const ShortcutSizes: Story = {
  render: () => ({
    props: { sizes: ['XXS', 'XS', 'S', 'M', 'L'] },
    template: `
      <div style="display:grid;grid-template-columns:repeat(5,max-content);gap:12px 16px;align-items:center;">
        @for (s of sizes; track s) {
          <app-button [attr.data-case]="s + '-none'" variant="filled" color="primary" [size]="$any(s)" text="新增"></app-button>
          <app-button [attr.data-case]="s + '-mac-2'" variant="filled" color="primary" [size]="$any(s)" text="新增" shortcut="⌘K"></app-button>
          <app-button [attr.data-case]="s + '-mac-3'" variant="filled" color="primary" [size]="$any(s)" text="新增" shortcut="⌘⇧P"></app-button>
          <app-button [attr.data-case]="s + '-plus-3'" variant="filled" color="primary" [size]="$any(s)" text="新增" shortcut="Ctrl+Shift+P"></app-button>
          <div style="width:160px;">
            <app-button [attr.data-case]="s + '-long'" variant="filled" color="primary" [size]="$any(s)" [fullWidth]="true" text="把所有選取的項目移到封存區" shortcut="Ctrl+Shift+P"></app-button>
          </div>
        }
      </div>
    `,
    moduleMetadata: { imports: [ButtonComponent] },
  }),
};

/** 滑過、按下會換成深藍底白字的外觀：filled primary，加上 tonal、outlined、ghost 的 primary、outlined 的 neutral、elevated */
const DARK_BLUE_APPEARANCES: Array<[string, string]> = [
  ['filled', 'primary'], ['tonal', 'primary'], ['outlined', 'primary'], ['ghost', 'primary'], ['outlined', 'neutral'], ['elevated', 'primary'],
];

/**
 * 雙行模式：快速鍵提示排在說明下面一行，框不被壓扁。15 種外觀各一顆：滑過、按下時標題和說明換回按鈕的文字色，每種外觀都套到。
 * 最後一顆是停用但可點：滑過、按下（含鍵盤按住）時，標題和說明都不換色。
 */
export const ShortcutWithDescription: Story = {
  render: () => ({
    props: { rows: SHORTCUT_APPEARANCES },
    template: `
      @for (r of rows; track $index) {
        <div style="width:240px; margin-bottom:16px;">
          <app-button [attr.data-case]="'desc-' + r[0] + '-' + r[1]" [variant]="$any(r[0])" [color]="$any(r[1])" size="M" [fullWidth]="true"
            text="匯入資料" description="從試算表匯入，覆蓋目前的內容" shortcut="⌘⇧I"></app-button>
        </div>
      }
      <div style="width:240px; margin-bottom:16px;">
        <app-button data-case="desc-aria-disabled" variant="tonal" color="primary" size="M" [fullWidth]="true"
          text="匯入資料" description="從試算表匯入，覆蓋目前的內容" shortcut="⌘⇧I"
          [disabled]="true" [clickableWhenDisabled]="true" disabledMessage="先選一個試算表"></app-button>
      </div>
    `,
    moduleMetadata: { imports: [ButtonComponent] },
  }),
};

/** 圖示和自己放的內容：跟著按鈕文字色，滑過、按下換深藍底時一起變白 */
export const ContentColors: Story = {
  render: () => ({
    props: { rows: DARK_BLUE_APPEARANCES.slice(1) },
    template: `
      <div style="display:grid;grid-template-columns:repeat(2,max-content);gap:12px 24px;align-items:center;">
        @for (r of rows; track $index) {
          <app-button [attr.data-case]="r[0] + '-' + r[1] + '-icon'" [variant]="$any(r[0])" [color]="$any(r[1])" size="M" text="新增" leftIcon="Plus"></app-button>
          <app-button [attr.data-case]="r[0] + '-' + r[1] + '-slot'" [variant]="$any(r[0])" [color]="$any(r[1])" size="M"><strong>匯入</strong></app-button>
        }
      </div>
    `,
    moduleMetadata: { imports: [ButtonComponent] },
  }),
};

// ── States ───────────────────────────────────────────
export const Disabled: Story = {
  args: {
    variant: 'filled', color: 'primary', size: 'M',
    text: '不可操作', disabled: true,
  },
};

export const FullWidth: Story = {
  args: {
    variant: 'filled', color: 'primary', size: 'M',
    text: '撐滿父容器', fullWidth: true,
  },
  decorators: [
    (storyFn) => ({
      ...storyFn(),
      // 外框不寫死寬度：本體文件網站把這個範例嵌在半欄寬的框裡，比 320px 窄
      template: `<div style="max-width:320px;">${(storyFn() as any).template}</div>`,
    }),
  ],
};

// ── 處理中（loading）─────────────────────────────────
/** 15 種外觀 × 處理中。2026-12-11 起處理中不設原生 disabled，外觀由 .btn--loading 自己給；scripts/check-button-loading.mjs 量這裡 */
const LOADING_APPEARANCES: Array<[string, string]> = [
  ['filled', 'primary'], ['filled', 'success'], ['filled', 'danger'], ['filled', 'neutral'],
  ['tonal', 'primary'], ['tonal', 'neutral'], ['tonal', 'danger'],
  ['outlined', 'primary'], ['outlined', 'success'], ['outlined', 'neutral'], ['outlined', 'danger'],
  ['ghost', 'primary'], ['ghost', 'neutral'], ['ghost', 'danger'],
  ['elevated', 'primary'],
];

export const LoadingAppearances: Story = {
  name: '處理中：各外觀',
  render: () => ({
    props: { rows: LOADING_APPEARANCES },
    template: `
      <div style="display:grid;grid-template-columns:repeat(2,max-content);gap:12px 24px;align-items:center;">
        @for (r of rows; track $index) {
          <app-button [attr.data-case]="r[0] + '-' + r[1]" [variant]="$any(r[0])" [color]="$any(r[1])" size="M"
            text="送出" loadingText="處理中…" [loading]="true"></app-button>
          <span style="font-size:11px;color:var(--text\\/body, #686868);">{{ r[0] }} {{ r[1] }}</span>
        }
        <app-button data-case="filled-primary-disabled" variant="filled" color="primary" size="M"
          text="送出" loadingText="處理中…" [loading]="true" [disabled]="true"></app-button>
        <span style="font-size:11px;color:var(--text\\/body, #686868);">filled primary：處理中＋停用</span>
      </div>
    `,
    moduleMetadata: { imports: [ButtonComponent] },
  }),
};

/**
 * 按下送出後進入處理中，焦點留在按鈕上；處理中再按（滑鼠、Enter、Space）都不送出。
 * 這個範例要手動結束處理中：按「結束處理中」。檢查腳本改用 release 事件結束（不移動焦點）。
 */
export const LoadingKeepsFocus: Story = {
  name: '處理中：焦點留在按鈕上',
  render: () => ({
    props: {
      loading: false, submits: 0, hostClicks: 0, outerKeys: 0,
      submit(this: { loading: boolean; submits: number }) { this.submits++; this.loading = true; },
      outerKey(this: { outerKeys: number }, e: KeyboardEvent) { if (e.key === 'Enter' || e.key === ' ') this.outerKeys++; },
    },
    template: `
      <div data-demo (release)="loading = false" (keydown)="outerKey($event)" style="display:flex;flex-direction:column;gap:12px;align-items:flex-start;">
        <input data-before aria-label="備註" placeholder="備註">
        <app-button data-submit variant="filled" color="primary" size="M" text="完成" loadingText="處理中…"
          loadingLabel="送出中" [loading]="loading" (btnClick)="submit()" (click)="hostClicks = hostClicks + 1"></app-button>
        <button data-after type="button">下一個</button>
        <span data-count style="font-size:12px;color:var(--text\\/body, #686868);">送出 {{ submits }} 次</span>
        <span data-host-clicks hidden>{{ hostClicks }}</span>
        <span data-outer-keys hidden>{{ outerKeys }}</span>
        <button type="button" (click)="loading = false" style="font-size:12px;">結束處理中</button>
      </div>
    `,
    moduleMetadata: { imports: [ButtonComponent] },
  }),
};

export const LoadingInModal: Story = {
  name: '處理中：在對話框裡',
  render: () => ({
    props: { loading: false },
    template: `
      <app-modal-shell [isOpen]="true" ariaLabel="確認視窗">
        <div data-modal-body (release)="loading = false" style="padding:24px;display:flex;gap:12px;align-items:center;">
          <input data-modal-input aria-label="備註" placeholder="備註">
          <app-button data-modal-submit variant="filled" color="primary" size="M" text="確認" loadingText="處理中…"
            [loading]="loading" (btnClick)="loading = true"></app-button>
          <button data-modal-cancel type="button">取消</button>
        </div>
      </app-modal-shell>
    `,
    moduleMetadata: { imports: [ButtonComponent, ModalShellComponent] },
  }),
};

// ── 停用而且有原因（disabledReason，2026-12-16）─────────────────
//    停用的外觀不變；滑過、用 Tab 移到時上方出現原因，觸控點一下出現。Enter、Space、點擊都沒反應，也不往外傳。
//    scripts/check-disabled-reason.mjs 在這裡用真的滑鼠、鍵盤量（Chromium、WebKit）
export const DisabledReason: Story = {
  name: '停用：滑過顯示原因',
  render: () => ({
    props: {
      disabled: true, clicks: 0, outerKeys: 0, outerClicks: 0, delayed: false,
      // 按了 2 秒後才變成停用＋原因：看「按下去之後才變停用」時原因怎麼出現（用手指或觸控筆點的不會自己跳出來，再點一下才顯示）
      disableLater(this: { delayed: boolean }) {
        setTimeout(() => { this.delayed = true; }, 2000);
      },
    },
    template: `
      <div data-dr-outer style="padding:56px 16px 16px;display:flex;flex-wrap:wrap;gap:12px;align-items:center;"
        (keydown)="outerKeys = outerKeys + 1" (click)="outerClicks = outerClicks + 1">
        <button data-dr-before type="button">前一個</button>
        <app-button data-dr-target variant="filled" color="primary" size="M" text="匯入"
          [disabled]="disabled" disabledReason="請先選擇來源" (btnClick)="clicks = clicks + 1"></app-button>
        <app-button data-dr-native variant="filled" color="primary" size="M" text="原生停用" [disabled]="true"></app-button>
        <button data-dr-after type="button">後一個</button>
        <button data-dr-toggle type="button" (click)="disabled = !disabled">切換停用</button>
      </div>
      <div style="padding:40px 16px 16px;display:flex;flex-wrap:wrap;gap:12px;align-items:center;">
        <app-button data-dr-delayed variant="filled" color="primary" size="M" text="送出"
          [disabled]="delayed" disabledReason="已經送出，處理完才能再送一次" (btnClick)="disableLater()"></app-button>
        <span style="font-size:12px;color:var(--text\\/body, #686868);">按了 2 秒後變成停用</span>
        <button data-dr-delayed-reset type="button" (click)="delayed = false">重設</button>
      </div>
      <p style="font-size:12px;color:var(--text\\/body, #686868);margin:0 16px;">
        匯入送出 <span data-dr-clicks>{{ clicks }}</span> 次；外層收到按鍵 <span data-dr-outer-keys>{{ outerKeys }}</span> 次、點擊 <span data-dr-outer-clicks>{{ outerClicks }}</span> 次
      </p>
    `,
    moduleMetadata: { imports: [ButtonComponent] },
  }),
};

/** 15 種外觀、5 種尺寸、各種內容 × 停用而且有原因：外觀都跟原生停用一樣。scripts/check-disabled-reason.mjs 量這裡 */
export const DisabledReasonAppearances: Story = {
  name: '停用：滑過顯示原因（各種外觀）',
  render: () => ({
    props: { appearances: LOADING_APPEARANCES, sizes: ['XXS', 'XS', 'S', 'M', 'L'] },
    template: `
      <div style="padding:48px 16px 16px;display:flex;flex-direction:column;gap:20px;align-items:flex-start;">
        <div style="display:flex;flex-wrap:wrap;gap:16px 12px;">
          @for (a of appearances; track a[0] + a[1]) {
            <app-button [attr.data-dr-appearance]="a[0] + '-' + a[1]" [variant]="$any(a[0])" [color]="$any(a[1])" size="M"
              [text]="a[0] + ' ' + a[1]" [disabled]="true" disabledReason="請先選擇來源"></app-button>
          }
        </div>
        <div style="display:flex;gap:12px;align-items:center;">
          @for (s of sizes; track s) {
            <app-button [attr.data-dr-size]="s" [size]="$any(s)" [text]="'尺寸 ' + s" [disabled]="true" disabledReason="請先選擇來源"></app-button>
          }
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:12px;align-items:center;">
          <app-button data-dr-content="icon" leftIcon="Plus" text="有圖示" [disabled]="true" disabledReason="請先選擇來源"></app-button>
          <app-button data-dr-content="label" text="有標籤" [rightLabel]="{ text: '3', color: 'Blue' }" [disabled]="true" disabledReason="請先選擇來源"></app-button>
          <app-button data-dr-content="desc" text="雙行" description="下方的說明文字" [disabled]="true" disabledReason="請先選擇來源"></app-button>
          <app-button data-dr-content="shortcut" text="快捷鍵" shortcut="⌘K" [disabled]="true" disabledReason="請先選擇來源"></app-button>
          <app-button data-dr-content="long" text="原因很長" [disabled]="true"
            disabledReason="請先選擇來源，選好之後再回來按這個按鈕，就可以繼續下一步"></app-button>
        </div>
        <div style="width:320px;">
          <app-button data-dr-content="full" text="撐滿" [fullWidth]="true" [disabled]="true" disabledReason="請先選擇來源"></app-button>
        </div>
      </div>
    `,
    moduleMetadata: { imports: [ButtonComponent] },
  }),
};
