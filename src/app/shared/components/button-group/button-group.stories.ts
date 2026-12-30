import type { Meta, StoryObj } from '@storybook/angular';
import { action } from '@storybook/addon-actions';
import { ActionMenuComponent, ButtonGroupComponent, ButtonGroupOption, MenuItemComponent } from '../../../../index';

const GENDER_OPTIONS: ButtonGroupOption[] = [
  { value: 'male', label: '男性' },
  { value: 'female', label: '女性' },
];

const POLICY_OPTIONS: ButtonGroupOption[] = [
  { value: 'new', label: '新契約' },
  { value: 'renew', label: '續保' },
  { value: 'change', label: '異動' },
];

const VIEW_OPTIONS: ButtonGroupOption[] = [
  { value: 'list', label: '清單' },
  { value: 'grid', label: '格狀' },
  { value: 'kanban', label: '看板' },
];

const RANGE_OPTIONS: ButtonGroupOption[] = [
  { value: '7d', label: '近 7 天' },
  { value: '30d', label: '近 30 天' },
  { value: 'all', label: '全部' },
];

const UNIT_OPTIONS: ButtonGroupOption[] = [
  { value: 'one', label: '元' },
  { value: 'thousand', label: '千元' },
  { value: 'ten-thousand', label: '萬元' },
];

const VIEW_ICON_OPTIONS: ButtonGroupOption[] = [
  { value: 'list', label: '清單', icon: 'Table' },
  { value: 'kanban', label: '看板', icon: 'Kanban' },
  { value: 'chart', label: '圖表', icon: 'Dashboard' },
];

const meta: Meta<ButtonGroupComponent> = {
  title: '互動元件/Button Group',
  id: 'button-group',
  component: ButtonGroupComponent,
  tags: ['autodocs'],
  argTypes: {
    type: {
      description: '按鈕群組樣式類型',
      control: { type: 'select' },
      options: ['form', 'round', 'view'],
    },
    color: {
      description: '選中的顏色看用途：progress 綠（填寫進度，form 不設就是這個）、primary 深藍（選了畫面會變）、neutral 深灰（偏好設定）。view 不設或設 progress 都是深灰；round 不吃',
      control: { type: 'select' },
      options: [undefined, 'progress', 'primary', 'neutral'],
    },
    options: {
      description: '選項清單，每項含 value 與 label，可選 disabled、icon。有 icon 時只放圖示，label 當報讀名稱與滑過提示；只放圖示的選項不要停用',
      control: { type: 'object' },
    },
    value: {
      description: '目前選取的值',
      control: { type: 'text' },
    },
    disabled: {
      description: '禁用整組按鈕',
      control: { type: 'boolean' },
    },
    errorMessage: {
      description: '錯誤訊息（僅 form 類型有效）',
      control: { type: 'text' },
    },
    valueChange: {
      description: '選取值變更時觸發',
      action: 'valueChange',
    },
  },
  args: {
    type: 'form',
    options: POLICY_OPTIONS,
    value: 'new',
    disabled: false,
    errorMessage: '',
  },
};

export default meta;
type Story = StoryObj<ButtonGroupComponent>;

export const FormType: Story = {
  name: 'Form 類型',
  args: {
    type: 'form',
    options: POLICY_OPTIONS,
    value: 'new',
  },
};

/** 選了以後畫面顯示的資料會變（篩掉一部分），跟填寫進度無關，選中用深藍 */
export const FormPrimary: Story = {
  name: 'Form 類型：篩選（深藍）',
  args: {
    type: 'form',
    size: 'M',
    color: 'primary',
    options: RANGE_OPTIONS,
    value: '30d',
  },
};

/** 只是偏好的設定（金額單位），跟填寫進度無關、也不改變資料，選中用深灰 */
export const FormNeutral: Story = {
  name: 'Form 類型：偏好設定（深灰）',
  args: {
    type: 'form',
    size: 'M',
    color: 'neutral',
    options: UNIT_OPTIONS,
    value: 'thousand',
  },
};

export const RoundType: Story = {
  name: 'Round 類型',
  args: {
    type: 'round',
    options: GENDER_OPTIONS,
    value: 'male',
  },
};

export const ViewType: Story = {
  name: 'View 類型',
  args: {
    type: 'view',
    options: VIEW_OPTIONS,
    value: 'list',
  },
};

/** 只放圖示：選項名稱當報讀名稱與滑過提示。切換畫面屬於功能操作，選中用深藍（color="primary"） */
export const ViewIconOnly: Story = {
  name: 'View 類型：只放圖示（深藍）',
  args: {
    type: 'view',
    size: 'M',
    color: 'primary',
    options: VIEW_ICON_OPTIONS,
    value: 'list',
  },
};

/** 沒有任何選中時，兩兩之間都有分隔線；選中後，選中那顆兩側的線消失 */
export const ViewNoneSelected: Story = {
  name: 'View 類型：還沒選',
  args: {
    type: 'view',
    size: 'M',
    options: VIEW_OPTIONS,
    value: null,
  },
};

function menuOptions(hint: string): ButtonGroupOption[] {
  return [
    { value: 'cards', label: '合計' },
    { value: 'dist', label: '分布', menu: { hint } },
    { value: 'trend', label: '走勢', menu: { hint } },
  ];
}

/**
 * 帶選單的選項：「分布」「走勢」再選畫金額或件數。沒選中時按下去是選它；選中後再按一次開選單，箭頭轉向。
 * 選單本身由使用端放，用 menuAnchor() 對齊選中那顆
 */
export const ViewWithMenu: Story = {
  name: 'View 類型：帶選單的選項',
  render: () => ({
    moduleMetadata: { imports: [ButtonGroupComponent, ActionMenuComponent, MenuItemComponent] },
    template: `
      <div style="padding:16px;">
        <app-button-group #group type="view" size="S"
          [options]="optionsByMetric[metric]" [value]="view" (valueChange)="view = $event"
          [menuOpen]="menuOpen" (menuToggle)="menuOpen = $event"></app-button-group>
        @if (menuOpen) {
          <app-action-menu style="width:160px" [anchorEl]="group.menuAnchor()" ariaLabel="畫金額或件數" (closeMenu)="menuOpen = false">
            <app-menu-item label="金額" [selected]="metric === 'amount'" (itemClick)="metric = 'amount'"></app-menu-item>
            <app-menu-item label="件數" [selected]="metric === 'count'" (itemClick)="metric = 'count'"></app-menu-item>
          </app-action-menu>
        }
        <p style="font-size:12px;margin-top:6px;">顯示：{{ view }}・畫：{{ metric === 'amount' ? '金額' : '件數' }}</p>
      </div>
    `,
    props: {
      view: 'dist',
      metric: 'amount',
      menuOpen: false,
      // 選項陣列要固定（不要每次變更偵測都產生新的）：options 換了，可以 Tab 進來的位置會重設回選中那顆，
      // 用方向鍵移到別顆之後，Tab 停的位置跟畫面上的焦點就對不上
      optionsByMetric: {
        amount: menuOptions('金額'),
        count: menuOptions('件數'),
      },
    },
  }),
};

export const WithError: Story = {
  name: '錯誤狀態',
  args: {
    type: 'form',
    options: POLICY_OPTIONS,
    value: null,
    errorMessage: '請選擇一種申請類型',
  },
};

export const Disabled: Story = {
  name: '禁用狀態',
  args: {
    type: 'form',
    options: POLICY_OPTIONS,
    value: 'renew',
    disabled: true,
  },
};

export const Interactive: Story = {
  name: '互動示範',
  render: () => ({
    template: `
      <div style="display:flex; flex-direction:column; gap:24px; padding:16px; max-width:480px;">
        <div>
          <p style="font-size:12px;color:var(--text\\/body,#686868);margin-bottom:6px;">Form 類型 — 申請性質</p>
          <app-button-group
            type="form"
            [options]="policyOptions"
            [value]="policyValue"
            (valueChange)="onPolicyChange($event)"
          ></app-button-group>
          <p style="font-size:12px;margin-top:6px;">已選：{{ policyValue || '（未選）' }}</p>
        </div>
        <div>
          <p style="font-size:12px;color:var(--text\\/body,#686868);margin-bottom:6px;">View 類型 — 顯示模式</p>
          <app-button-group
            type="view"
            [options]="viewOptions"
            [value]="viewValue"
            (valueChange)="onViewChange($event)"
          ></app-button-group>
          <p style="font-size:12px;margin-top:6px;">已選：{{ viewValue || '（未選）' }}</p>
        </div>
      </div>
    `,
    props: {
      policyOptions: POLICY_OPTIONS,
      policyValue: 'new' as string | null,
      viewOptions: VIEW_OPTIONS,
      viewValue: 'list' as string | null,
      onPolicyChange(val: string) {
        (this as any).policyValue = val;
        action('valueChange (policy)')(val);
      },
      onViewChange(val: string) {
        (this as any).viewValue = val;
        action('valueChange (view)')(val);
      },
    },
  }),
};
