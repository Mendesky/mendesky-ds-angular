import type { Meta, StoryObj } from '@storybook/angular';
import { IconBtnComponent, IconComponent, ActionMenuComponent, MenuItemComponent } from '../../../../index';

const meta: Meta<IconBtnComponent> = {
  title: '互動元件/Icon Button',
  id: 'icon-btn',
  component: IconBtnComponent,
  tags: ['autodocs'],
  argTypes: {
    propClass: {
      control: 'select',
      options: [
        'Normal', 'Warning', 'CardBtn', 'CardBtnPdSmall',
        'Modal', 'SectionBtn', 'Drag', 'Block', 'Block-Transparent', 'PrimaryFilled',
      ],
      description: '按鈕外觀類型',
      table: { defaultValue: { summary: 'Normal' } },
    },
    size: {
      control: 'select',
      options: ['12', '16-', '16', '24', '32', '36', '48'],
      description: 'Icon 尺寸',
      table: { defaultValue: { summary: '24' } },
    },
    active: {
      control: 'boolean',
      description: '啟用（綠底）狀態',
      table: { defaultValue: { summary: 'false' } },
    },
    toggle: {
      control: 'boolean',
      description: '切換按鈕模式；啟用後輸出 aria-pressed（隨 active 同步）',
      table: { defaultValue: { summary: 'false' } },
    },
    disabled: {
      control: 'boolean',
      table: { defaultValue: { summary: 'false' } },
    },
    loading: {
      control: 'boolean',
      description: '載入中：轉圈取代圖示，點了不送出；不淡化，焦點留在按鈕上',
      table: { defaultValue: { summary: 'false' } },
    },
    loadingLabel: {
      control: 'text',
      description: '載入中念給報讀軟體聽的話；空字串＝不放 status',
      table: { defaultValue: { summary: "''" } },
    },
    loadingSize: {
      control: 'select',
      options: [null, '12', '16', '24', '36'],
      description: '轉圈大小；null＝跟 size 走',
      table: { defaultValue: { summary: 'null' } },
    },
    tooltip: {
      control: 'text',
      description: 'Tooltip 文字（空字串則不顯示）',
    },
    tooltipPos: {
      control: 'select',
      options: ['Down', 'Top', 'Left', 'Right'],
      description: 'Tooltip 箭頭方向（Down = tooltip 在上方）',
      table: { defaultValue: { summary: 'Down' } },
    },
    ariaLabel: {
      control: 'text',
      description: '無障礙標籤',
    },
    btnClick: { action: 'btnClick' },
  },
};

export default meta;
type Story = StoryObj<IconBtnComponent>;

// ── 預設 ────────────────────────────────────────────
export const Default: Story = {
  args: {
    propClass: 'Normal',
    size: '24',
    active: false,
    disabled: false,
    tooltip: '更多操作',
    tooltipPos: 'Down',
    ariaLabel: '更多操作',
  },
  render: (args) => ({
    props: args,
    template: `
      <app-icon-btn
        [propClass]="propClass"
        [size]="size"
        [active]="active"
        [disabled]="disabled"
        [loading]="loading"
        [loadingLabel]="loadingLabel"
        [tooltip]="tooltip"
        [tooltipPos]="tooltipPos"
        [ariaLabel]="ariaLabel"
        (btnClick)="btnClick($event)">
        <app-icon name="More" [size]="size === '16-' ? '16' : size"></app-icon>
      </app-icon-btn>
    `,
    moduleMetadata: { imports: [IconBtnComponent, IconComponent] },
  }),
};

// ── 所有外觀類型 ─────────────────────────────────────
export const AllPropClasses: Story = {
  render: () => ({
    template: `
      <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;padding:16px;background:var(--surface\\/card, #ffffff);">
        <div style="text-align:center;">
          <app-icon-btn propClass="Normal" size="24" tooltip="Normal">
            <app-icon name="More" size="24"></app-icon>
          </app-icon-btn>
          <div style="font-size:11px;color:var(--text\\/body, #686868);margin-top:4px;">Normal</div>
        </div>
        <div style="text-align:center;">
          <app-icon-btn propClass="Warning" size="24" tooltip="Warning（危險）">
            <app-icon name="Trash" size="24"></app-icon>
          </app-icon-btn>
          <div style="font-size:11px;color:var(--text\\/body, #686868);margin-top:4px;">Warning</div>
        </div>
        <div style="text-align:center;">
          <app-icon-btn propClass="CardBtn" size="24" tooltip="CardBtn">
            <app-icon name="More" size="24"></app-icon>
          </app-icon-btn>
          <div style="font-size:11px;color:var(--text\\/body, #686868);margin-top:4px;">CardBtn</div>
        </div>
        <div style="text-align:center;">
          <app-icon-btn propClass="SectionBtn" size="24" tooltip="SectionBtn">
            <app-icon name="Plus" size="24"></app-icon>
          </app-icon-btn>
          <div style="font-size:11px;color:var(--text\\/body, #686868);margin-top:4px;">SectionBtn</div>
        </div>
        <div style="text-align:center;background:#1c1c2e;padding:8px;border-radius:6px;">
          <app-icon-btn propClass="Modal" size="24" tooltip="Modal（深色背景）">
            <app-icon name="No-X-Cancel" size="24" style="color:white"></app-icon>
          </app-icon-btn>
          <div style="font-size:11px;color:var(--text\\/body-light, #939393);margin-top:4px;">Modal</div>
        </div>
        <div style="text-align:center;">
          <app-icon-btn propClass="Block" size="24" tooltip="Block">
            <app-icon name="Filter" size="24"></app-icon>
          </app-icon-btn>
          <div style="font-size:11px;color:var(--text\\/body, #686868);margin-top:4px;">Block</div>
        </div>
      </div>
    `,
    moduleMetadata: { imports: [IconBtnComponent, IconComponent] },
  }),
};

// ── Active 狀態 ──────────────────────────────────────
export const ActiveState: Story = {
  render: () => ({
    template: `
      <div style="display:flex;gap:16px;align-items:center;">
        <div style="text-align:center;">
          <app-icon-btn propClass="Normal" size="24" [active]="false">
            <app-icon name="Table" size="24"></app-icon>
          </app-icon-btn>
          <div style="font-size:11px;color:var(--text\\/body, #686868);margin-top:4px;">inactive</div>
        </div>
        <div style="text-align:center;">
          <app-icon-btn propClass="Normal" size="24" [active]="true">
            <app-icon name="Table" size="24"></app-icon>
          </app-icon-btn>
          <div style="font-size:11px;color:var(--text\\/body, #686868);margin-top:4px;">active（綠底）</div>
        </div>
      </div>
    `,
    moduleMetadata: { imports: [IconBtnComponent, IconComponent] },
  }),
};

// ── Toggle 模式（aria-pressed） ──────────────────────
// 切換鈕的外觀用 Normal 或 CardBtnPdSmall（規格寫的；選取中會轉綠），不用 SectionBtn（選取中沒有不同的樣子）。
export const ToggleMode: Story = {
  render: () => ({
    template: `
      <div style="display:flex;gap:16px;align-items:center;padding:16px;">
        <div style="text-align:center;">
          <app-icon-btn propClass="Normal" size="16" [toggle]="true" [active]="false" ariaLabel="粗體" tooltip="粗體">
            <app-icon name="Bold" size="16"></app-icon>
          </app-icon-btn>
          <div style="font-size:11px;color:var(--text\\/body, #686868);margin-top:4px;">off<br/>aria-pressed="false"</div>
        </div>
        <div style="text-align:center;">
          <app-icon-btn propClass="Normal" size="16" [toggle]="true" [active]="true" ariaLabel="粗體" tooltip="粗體">
            <app-icon name="Bold" size="16"></app-icon>
          </app-icon-btn>
          <div style="font-size:11px;color:var(--text\\/body, #686868);margin-top:4px;">on<br/>aria-pressed="true"</div>
        </div>
        <div style="text-align:center;">
          <app-icon-btn propClass="Normal" size="24" [toggle]="false" [active]="false" ariaLabel="更多">
            <app-icon name="More" size="24"></app-icon>
          </app-icon-btn>
          <div style="font-size:11px;color:var(--text\\/body, #686868);margin-top:4px;">非 toggle<br/>無 aria-pressed</div>
        </div>
      </div>
    `,
    moduleMetadata: { imports: [IconBtnComponent, IconComponent] },
  }),
};

// ── Tooltip 位置 ─────────────────────────────────────
export const TooltipPositions: Story = {
  render: () => ({
    template: `
      <div style="display:flex;gap:48px;align-items:center;padding:40px;">
        <app-icon-btn propClass="Normal" size="24" tooltip="在上方（Down）" tooltipPos="Down">
          <app-icon name="Search" size="24"></app-icon>
        </app-icon-btn>
        <app-icon-btn propClass="Normal" size="24" tooltip="在下方（Top）" tooltipPos="Top">
          <app-icon name="Search" size="24"></app-icon>
        </app-icon-btn>
        <app-icon-btn propClass="Normal" size="24" tooltip="在左方（Right）" tooltipPos="Right">
          <app-icon name="Search" size="24"></app-icon>
        </app-icon-btn>
        <app-icon-btn propClass="Normal" size="24" tooltip="在右方（Left）" tooltipPos="Left">
          <app-icon name="Search" size="24"></app-icon>
        </app-icon-btn>
      </div>
    `,
    moduleMetadata: { imports: [IconBtnComponent, IconComponent] },
  }),
};

// ── 實心主色（頁面主要的新增入口）────────────────────
// 外觀同全域 .app-action-cta-btn：24×24、深藍底、白色圖示、圓角方形；只有圖示，一律設 ariaLabel。
export const PrimaryFilled: Story = {
  name: '實心主色（PrimaryFilled）',
  render: () => ({
    template: `
      <div style="display:flex;gap:24px;align-items:center;padding:16px;">
        <div style="text-align:center;">
          <app-icon-btn data-case="primary-filled" propClass="PrimaryFilled" size="12" ariaLabel="新增">
            <app-icon name="Plus" size="12"></app-icon>
          </app-icon-btn>
          <div style="font-size:11px;color:var(--text\\/body, #686868);margin-top:4px;">一般</div>
        </div>
        <div style="text-align:center;">
          <app-icon-btn data-case="primary-filled-disabled" propClass="PrimaryFilled" size="12" ariaLabel="新增" [disabled]="true">
            <app-icon name="Plus" size="12"></app-icon>
          </app-icon-btn>
          <div style="font-size:11px;color:var(--text\\/body, #686868);margin-top:4px;">停用</div>
        </div>
        <!-- 全域 .app-action-cta-btn（本體 core.scss）：沒有元件可用的地方（例如空狀態裡的 [+]）用它，外觀要跟 PrimaryFilled 一樣 -->
        <div style="text-align:center;">
          <span data-case="cta"><button type="button" class="app-action-cta-btn" aria-label="新增">
            <app-icon name="Plus" size="12" style="color:#fff"></app-icon>
          </button></span>
          <div style="font-size:11px;color:var(--text\\/body, #686868);margin-top:4px;">.app-action-cta-btn</div>
        </div>
        <div style="text-align:center;">
          <span data-case="cta-disabled"><button type="button" class="app-action-cta-btn" aria-label="新增" disabled>
            <app-icon name="Plus" size="12" style="color:#fff"></app-icon>
          </button></span>
          <div style="font-size:11px;color:var(--text\\/body, #686868);margin-top:4px;">.app-action-cta-btn 停用</div>
        </div>
      </div>
    `,
    moduleMetadata: { imports: [IconBtnComponent, IconComponent] },
  }),
};

// ── 各外觀的狀態顏色 ─────────────────────────────────
// 每種外觀一顆一般、一顆停用。scripts/check-icon-btn-colors.mjs 在這頁用真的滑鼠、鍵盤量平常、焦點、滑過、按下、停用、強制色彩，
// 圖示對它自己的底色要有 3:1（WCAG 1.4.11）。Modal 放在深色底上，圖示由使用端設成白色。
export const StateColors: Story = {
  name: '各外觀的狀態顏色',
  render: () => ({
    template: `
      <div style="display:flex;flex-direction:column;gap:8px;padding:16px;">
        <div style="display:flex;gap:12px;align-items:center;padding:8px;border-radius:6px;">
          <app-icon-btn data-case="normal" propClass="Normal" size="16" ariaLabel="Normal">
            <app-icon name="Plus" size="16"></app-icon>
          </app-icon-btn>
          <app-icon-btn data-case="normal-disabled" propClass="Normal" size="16" ariaLabel="Normal 停用" [disabled]="true">
            <app-icon name="Plus" size="16"></app-icon>
          </app-icon-btn>
          <span style="font-size:11px;color:var(--text\\/body, #686868);">Normal：一般、停用</span>
        </div>
        <div style="display:flex;gap:12px;align-items:center;padding:8px;border-radius:6px;">
          <app-icon-btn data-case="normal-selected" propClass="Normal" size="16" ariaLabel="Normal 選取中" [active]="true">
            <app-icon name="Filter" size="16"></app-icon>
          </app-icon-btn>
          <app-icon-btn data-case="normal-selected-disabled" propClass="Normal" size="16" ariaLabel="Normal 選取中 停用" [active]="true" [disabled]="true">
            <app-icon name="Filter" size="16"></app-icon>
          </app-icon-btn>
          <span style="font-size:11px;color:var(--text\\/body, #686868);">Normal（選取中）：一般、停用</span>
        </div>
        <div style="display:flex;gap:12px;align-items:center;padding:8px;border-radius:6px;">
          <app-icon-btn data-case="warning" propClass="Warning" size="16" ariaLabel="Warning">
            <app-icon name="Trash-Del" size="16"></app-icon>
          </app-icon-btn>
          <app-icon-btn data-case="warning-disabled" propClass="Warning" size="16" ariaLabel="Warning 停用" [disabled]="true">
            <app-icon name="Trash-Del" size="16"></app-icon>
          </app-icon-btn>
          <span style="font-size:11px;color:var(--text\\/body, #686868);">Warning：一般、停用</span>
        </div>
        <div style="display:flex;gap:12px;align-items:center;padding:8px;border-radius:6px;">
          <app-icon-btn data-case="card-btn" propClass="CardBtn" size="16" ariaLabel="CardBtn">
            <app-icon name="Plus" size="16"></app-icon>
          </app-icon-btn>
          <app-icon-btn data-case="card-btn-disabled" propClass="CardBtn" size="16" ariaLabel="CardBtn 停用" [disabled]="true">
            <app-icon name="Plus" size="16"></app-icon>
          </app-icon-btn>
          <span style="font-size:11px;color:var(--text\\/body, #686868);">CardBtn：一般、停用</span>
        </div>
        <div style="display:flex;gap:12px;align-items:center;padding:8px;border-radius:6px;">
          <app-icon-btn data-case="card-btn-pd-small" propClass="CardBtnPdSmall" size="16" ariaLabel="CardBtnPdSmall">
            <app-icon name="Plus" size="16"></app-icon>
          </app-icon-btn>
          <app-icon-btn data-case="card-btn-pd-small-disabled" propClass="CardBtnPdSmall" size="16" ariaLabel="CardBtnPdSmall 停用" [disabled]="true">
            <app-icon name="Plus" size="16"></app-icon>
          </app-icon-btn>
          <span style="font-size:11px;color:var(--text\\/body, #686868);">CardBtnPdSmall：一般、停用</span>
        </div>
        <div style="display:flex;gap:12px;align-items:center;padding:8px;border-radius:6px;">
          <app-icon-btn data-case="card-btn-pd-small-selected" propClass="CardBtnPdSmall" size="16" ariaLabel="CardBtnPdSmall 選取中" [active]="true">
            <app-icon name="Filter" size="16"></app-icon>
          </app-icon-btn>
          <app-icon-btn data-case="card-btn-pd-small-selected-disabled" propClass="CardBtnPdSmall" size="16" ariaLabel="CardBtnPdSmall 選取中 停用" [active]="true" [disabled]="true">
            <app-icon name="Filter" size="16"></app-icon>
          </app-icon-btn>
          <span style="font-size:11px;color:var(--text\\/body, #686868);">CardBtnPdSmall（選取中）：一般、停用</span>
        </div>
        <div style="display:flex;gap:12px;align-items:center;padding:8px;border-radius:6px;background:#1c1c2e;">
          <app-icon-btn data-case="modal" propClass="Modal" size="16" ariaLabel="Modal">
            <app-icon name="No-X-Cancel" size="16" style="color:#fff"></app-icon>
          </app-icon-btn>
          <app-icon-btn data-case="modal-disabled" propClass="Modal" size="16" ariaLabel="Modal 停用" [disabled]="true">
            <app-icon name="No-X-Cancel" size="16" style="color:#fff"></app-icon>
          </app-icon-btn>
          <span style="font-size:11px;color:#d3d3d3;">Modal：一般、停用</span>
        </div>
        <div style="display:flex;gap:12px;align-items:center;padding:8px;border-radius:6px;">
          <app-icon-btn data-case="section-btn" propClass="SectionBtn" size="16" ariaLabel="SectionBtn">
            <app-icon name="Plus" size="16"></app-icon>
          </app-icon-btn>
          <app-icon-btn data-case="section-btn-disabled" propClass="SectionBtn" size="16" ariaLabel="SectionBtn 停用" [disabled]="true">
            <app-icon name="Plus" size="16"></app-icon>
          </app-icon-btn>
          <span style="font-size:11px;color:var(--text\\/body, #686868);">SectionBtn：一般、停用</span>
        </div>
        <div style="display:flex;gap:12px;align-items:center;padding:8px;border-radius:6px;">
          <app-icon-btn data-case="drag" propClass="Drag" size="16" ariaLabel="Drag">
            <app-icon name="Plus" size="16"></app-icon>
          </app-icon-btn>
          <app-icon-btn data-case="drag-disabled" propClass="Drag" size="16" ariaLabel="Drag 停用" [disabled]="true">
            <app-icon name="Plus" size="16"></app-icon>
          </app-icon-btn>
          <span style="font-size:11px;color:var(--text\\/body, #686868);">Drag：一般、停用</span>
        </div>
        <div style="display:flex;gap:12px;align-items:center;padding:8px;border-radius:6px;">
          <app-icon-btn data-case="block" propClass="Block" size="16" ariaLabel="Block">
            <app-icon name="Plus" size="16"></app-icon>
          </app-icon-btn>
          <app-icon-btn data-case="block-disabled" propClass="Block" size="16" ariaLabel="Block 停用" [disabled]="true">
            <app-icon name="Plus" size="16"></app-icon>
          </app-icon-btn>
          <span style="font-size:11px;color:var(--text\\/body, #686868);">Block：一般、停用</span>
        </div>
        <div style="display:flex;gap:12px;align-items:center;padding:8px;border-radius:6px;">
          <app-icon-btn data-case="block-transparent" propClass="Block-Transparent" size="16" ariaLabel="Block-Transparent">
            <app-icon name="Plus" size="16"></app-icon>
          </app-icon-btn>
          <app-icon-btn data-case="block-transparent-disabled" propClass="Block-Transparent" size="16" ariaLabel="Block-Transparent 停用" [disabled]="true">
            <app-icon name="Plus" size="16"></app-icon>
          </app-icon-btn>
          <span style="font-size:11px;color:var(--text\\/body, #686868);">Block-Transparent：一般、停用</span>
        </div>
      </div>
    `,
    moduleMetadata: { imports: [IconBtnComponent, IconComponent] },
  }),
};

// ── 載入中（loading）─────────────────────────────────
// 轉圈取代圖示；不淡化、滑過不變色、點了不送出。焦點留在按鈕上（不加原生 disabled）。
// tooltip 照常顯示，可以改成「處理中…」這類說明。
export const Loading: Story = {
  name: '載入中（loading）',
  render: () => ({
    template: `
      <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;padding:16px;background:var(--surface\\/card, #ffffff);">
        <div style="text-align:center;">
          <app-icon-btn propClass="Normal" size="24" ariaLabel="處理" tooltip="處理中…" [loading]="true">
            <app-icon name="More" size="24"></app-icon>
          </app-icon-btn>
          <div style="font-size:11px;color:var(--text\\/body, #686868);margin-top:4px;">Normal</div>
        </div>
        <div style="text-align:center;">
          <app-icon-btn propClass="Warning" size="24" ariaLabel="刪除" tooltip="刪除中…" [loading]="true">
            <app-icon name="Trash" size="24"></app-icon>
          </app-icon-btn>
          <div style="font-size:11px;color:var(--text\\/body, #686868);margin-top:4px;">Warning</div>
        </div>
        <div style="text-align:center;">
          <app-icon-btn propClass="CardBtn" size="24" ariaLabel="處理" tooltip="處理中…" [loading]="true">
            <app-icon name="More" size="24"></app-icon>
          </app-icon-btn>
          <div style="font-size:11px;color:var(--text\\/body, #686868);margin-top:4px;">CardBtn</div>
        </div>
        <div style="text-align:center;">
          <app-icon-btn propClass="SectionBtn" size="24" ariaLabel="新增" tooltip="新增中…" [loading]="true">
            <app-icon name="Plus" size="24"></app-icon>
          </app-icon-btn>
          <div style="font-size:11px;color:var(--text\\/body, #686868);margin-top:4px;">SectionBtn</div>
        </div>
        <div style="text-align:center;background:#1c1c2e;padding:8px;border-radius:6px;color:#ffffff;">
          <app-icon-btn propClass="Modal" size="24" ariaLabel="關閉" tooltip="關閉中…" [loading]="true">
            <app-icon name="No-X-Cancel" size="24"></app-icon>
          </app-icon-btn>
          <div style="font-size:11px;color:var(--text\\/body-light, #939393);margin-top:4px;">Modal</div>
        </div>
        <div style="text-align:center;">
          <app-icon-btn propClass="Block" size="24" ariaLabel="篩選" tooltip="篩選中…" [loading]="true">
            <app-icon name="Filter" size="24"></app-icon>
          </app-icon-btn>
          <div style="font-size:11px;color:var(--text\\/body, #686868);margin-top:4px;">Block</div>
        </div>
        <div style="text-align:center;">
          <app-icon-btn propClass="PrimaryFilled" size="12" ariaLabel="新增" tooltip="新增中…" [loading]="true">
            <app-icon name="Plus" size="12"></app-icon>
          </app-icon-btn>
          <div style="font-size:11px;color:var(--text\\/body, #686868);margin-top:4px;">PrimaryFilled</div>
        </div>
        <div style="text-align:center;">
          <app-icon-btn propClass="Normal" size="24" loadingSize="16" ariaLabel="列印" tooltip="產生 PDF 中…" loadingLabel="產生 PDF 中…" [loading]="true">
            <app-icon name="Print-Fax" size="16"></app-icon>
          </app-icon-btn>
          <div style="font-size:11px;color:var(--text\\/body, #686868);margin-top:4px;">loadingSize 16</div>
        </div>
      </div>
    `,
    moduleMetadata: { imports: [IconBtnComponent, IconComponent] },
  }),
};

/**
 * 用鍵盤移到時的提示（2026-12-28）：Tab 移到圖示按鈕，0.3 秒後出現提示；滑鼠點了不會因為焦點出現。
 * 停用的 Tab 跳過（滑過照常出現），載入中的停得到。「更多選項」打開選單，用 Esc 關掉、焦點回到按鈕時會出現提示。
 * 按下按鈕（Enter、空白鍵）提示收起；「複製」按下後字變成「已複製」，照焦點顯示新的字。「文字顏色」打開的浮層裡放的也是圖示按鈕：在選單裡按 Esc 直接關浮層，不先只關提示。
 * scripts/check-icon-btn-tooltip.mjs 用這一頁在真的 Chromium、WebKit、Firefox 上量（看 data-ib 標記）
 */
export const KeyboardTooltip: Story = {
  name: '用鍵盤移到時的提示',
  render: () => ({
    template: `
      <div style="display:flex;gap:16px;align-items:center;padding:72px 24px 200px;">
        <button type="button" data-ib-before>前一個</button>
        <app-icon-btn data-ib="plain" propClass="Normal" size="24" ariaLabel="新增" tooltip="新增" shortcutHint="N">
          <app-icon name="Plus" size="24"></app-icon>
        </app-icon-btn>
        <app-icon-btn data-ib="disabled" propClass="Normal" size="24" ariaLabel="刪除" tooltip="刪除" [disabled]="true">
          <app-icon name="Trash" size="24"></app-icon>
        </app-icon-btn>
        <app-icon-btn data-ib="loading" propClass="Normal" size="24" ariaLabel="列印" tooltip="產生 PDF 中…" [loading]="true">
          <app-icon name="Print-Fax" size="24"></app-icon>
        </app-icon-btn>
        <div style="position:relative;display:inline-block;">
          <app-icon-btn data-ib="menu" propClass="Normal" size="24" ariaLabel="更多選項" tooltip="更多選項"
            ariaHaspopup="menu" [ariaExpanded]="open" (btnClick)="open = !open">
            <app-icon name="More" size="24"></app-icon>
          </app-icon-btn>
          @if (open) {
            <app-action-menu ariaLabel="更多選項" (closeMenu)="open = false">
              <app-menu-item data-ib-item label="複製" (itemClick)="open = false"></app-menu-item>
              <app-menu-item label="重新命名" (itemClick)="open = false"></app-menu-item>
            </app-action-menu>
          }
        </div>
        <div style="position:relative;display:inline-block;">
          <app-icon-btn data-ib="color" propClass="Normal" size="24" ariaLabel="文字顏色" tooltip="文字顏色"
            [ariaExpanded]="colorOpen" (btnClick)="colorOpen = !colorOpen">
            <app-icon name="TextColor" size="24"></app-icon>
          </app-icon-btn>
          @if (colorOpen) {
            <app-action-menu ariaLabel="文字顏色" (closeMenu)="colorOpen = false">
              <div style="display:flex;gap:4px;padding:4px;">
                <app-icon-btn data-ib-swatch propClass="SectionBtn" size="16" tooltip="紅色" ariaLabel="紅色 文字顏色" (btnClick)="colorOpen = false">
                  <app-icon name="TextColor" size="16"></app-icon>
                </app-icon-btn>
                <app-icon-btn propClass="SectionBtn" size="16" tooltip="藍色" ariaLabel="藍色 文字顏色" (btnClick)="colorOpen = false">
                  <app-icon name="TextColor" size="16"></app-icon>
                </app-icon-btn>
              </div>
            </app-action-menu>
          }
        </div>
        <app-icon-btn data-ib="copy" propClass="Normal" size="24" ariaLabel="複製" [tooltip]="copied ? '已複製' : '複製'" (btnClick)="copied = true">
          <app-icon name="Copy" size="24"></app-icon>
        </app-icon-btn>
        <button type="button" data-ib-after>後一個</button>
      </div>
    `,
    props: { open: false, colorOpen: false, copied: false },
    moduleMetadata: { imports: [IconBtnComponent, IconComponent, ActionMenuComponent, MenuItemComponent] },
  }),
};
