import type { Meta, StoryObj } from '@storybook/angular';
import { FormsModule } from '@angular/forms';
import { CheckChipComponent, CheckChipGroupComponent, FieldComponent, InlineAddComponent } from '../../../../index';

const imports = [CheckChipGroupComponent, CheckChipComponent, FieldComponent, InlineAddComponent, FormsModule];

const meta: Meta<CheckChipGroupComponent> = {
  title: '互動元件/Check Chip Group',
  id: 'check-chip-group',
  component: CheckChipGroupComponent,
  tags: ['autodocs'],
  argTypes: {
    ariaLabel: {
      control: 'text',
      description: '群組名稱；不設時用外層欄位的標題',
      table: { defaultValue: { summary: "''" } },
    },
  },
};

export default meta;
type Story = StoryObj<CheckChipGroupComponent>;

// ── 預設：放在欄位裡，整組一個 Tab 停點，組內用方向鍵 ──
export const Default: Story = {
  name: '預設',
  render: () => {
    const options = ['閱讀', '跑步', '烹飪', '攝影', '旅行', '園藝'];
    return {
      props: { options, checked: {} as Record<string, boolean> },
      template: `
        <div style="max-width:560px;">
          <app-field label="興趣" hint="可複選">
            <app-check-chip-group>
              @for (o of options; track o) {
                <app-check-chip [text]="o" [(ngModel)]="checked[o]"></app-check-chip>
              }
            </app-check-chip-group>
          </app-field>
        </div>
      `,
      moduleMetadata: { imports },
    };
  },
};

// ── 後面接新增自訂項：新增鈕維持自己的 Tab 停點，新標籤馬上能用方向鍵到 ──
export const WithInlineAdd: Story = {
  name: '接新增自訂項',
  render: () => {
    const options = ['朋友推薦', '社群媒體', '網路搜尋', '電子報'];
    const checked: Record<string, boolean> = {};
    return {
      props: {
        options,
        checked,
        addCustom: (name: string) => {
          if (!options.includes(name)) options.push(name);
          checked[name] = true;
        },
      },
      template: `
        <div style="max-width:560px;">
          <app-field label="從哪裡得知這項活動" hint="可複選">
            <app-check-chip-group>
              @for (o of options; track o) {
                <app-check-chip [text]="o" [(ngModel)]="checked[o]"></app-check-chip>
              }
              <app-inline-add ariaLabel="從哪裡得知這項活動" placeholder="輸入其他管道後按 Enter" (add)="addCustom($event)"></app-inline-add>
            </app-check-chip-group>
          </app-field>
        </div>
      `,
      moduleMetadata: { imports },
    };
  },
};

// ── 部分停用：方向鍵跳過停用的標籤 ──
export const PartlyDisabled: Story = {
  name: '部分停用',
  render: () => {
    const options = ['早上', '中午', '下午', '晚上'];
    return {
      props: { options, disabled: ['中午'], checked: { 早上: true } as Record<string, boolean> },
      template: `
        <app-field label="方便聯絡的時段">
          <app-check-chip-group>
            @for (o of options; track o) {
              <app-check-chip [text]="o" [disabled]="disabled.includes(o)" [(ngModel)]="checked[o]"></app-check-chip>
            }
          </app-check-chip-group>
        </app-field>
      `,
      moduleMetadata: { imports },
    };
  },
};

// ── 全部停用（唯讀）：Tab 直接跳過這組 ──
export const Disabled: Story = {
  name: '全部停用',
  render: () => {
    const options = ['早上', '中午', '下午', '晚上'];
    return {
      props: { options, checked: { 下午: true } as Record<string, boolean> },
      template: `
        <app-field label="方便聯絡的時段">
          <app-check-chip-group>
            @for (o of options; track o) {
              <app-check-chip [text]="o" [disabled]="true" [(ngModel)]="checked[o]"></app-check-chip>
            }
            <app-inline-add ariaLabel="方便聯絡的時段" [disabled]="true"></app-inline-add>
          </app-check-chip-group>
        </app-field>
      `,
      moduleMetadata: { imports },
    };
  },
};

// ── 不在欄位裡：用 ariaLabel 給群組名稱 ──
export const WithAriaLabel: Story = {
  name: '不在欄位裡',
  render: () => {
    const options = ['未讀', '已標星號', '有附件'];
    return {
      props: { options, checked: {} as Record<string, boolean> },
      template: `
        <app-check-chip-group ariaLabel="篩選郵件">
          @for (o of options; track o) {
            <app-check-chip [text]="o" theme="transparent-grey" size="xs" [(ngModel)]="checked[o]"></app-check-chip>
          }
        </app-check-chip-group>
      `,
      moduleMetadata: { imports },
    };
  },
};
