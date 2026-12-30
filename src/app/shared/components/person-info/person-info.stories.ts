import type { Meta, StoryObj } from '@storybook/angular';
import { PersonInfoComponent } from '../../../../index';

const PHOTO =
  'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44"%3E%3Crect width="44" height="44" fill="%23bac6fd"/%3E%3Ccircle cx="22" cy="17" r="8" fill="%23333d66"/%3E%3Cpath d="M6 44a16 16 0 0 1 32 0" fill="%23333d66"/%3E%3C/svg%3E';

const meta: Meta<PersonInfoComponent> = {
  title: '展示元件/Person Info',
  id: 'person-info',
  component: PersonInfoComponent,
  tags: ['autodocs'],
  argTypes: {
    name: { control: 'text', description: '姓名，必填' },
    photo: { control: 'text', description: '照片網址', table: { defaultValue: { summary: "''" } } },
    departments: { control: 'object', description: '單位，從大到小', table: { defaultValue: { summary: '[]' } } },
    jobTitle: { control: 'text', description: '職稱', table: { defaultValue: { summary: "''" } } },
    extension: { control: 'text', description: '分機號碼，只傳號碼', table: { defaultValue: { summary: "''" } } },
    note: { control: 'text', description: '補充說明', table: { defaultValue: { summary: "''" } } },
  },
};

export default meta;
type Story = StoryObj<PersonInfoComponent>;

export const Default: Story = {
  name: '基本用法',
  args: { name: '陳安安', photo: '', departments: ['台北', '一組'], jobTitle: '組長', extension: '123', note: '' },
};

export const Partial: Story = {
  name: '資料不齊全',
  render: () => ({
    props: { photo: PHOTO },
    template: `
      <div style="display:flex;flex-direction:column;align-items:flex-start;gap:16px;">
        <app-person-info name="陳安安" [photo]="photo" [departments]="['台北', '一組']" jobTitle="組長" extension="123" note="代理到 1 月 15 日"></app-person-info>
        <app-person-info name="林小明" jobTitle="組員" extension="124"></app-person-info>
        <app-person-info name="Alex Chen" [departments]="['台中']"></app-person-info>
        <app-person-info name="王大同"></app-person-info>
      </div>
    `,
    moduleMetadata: { imports: [PersonInfoComponent] },
  }),
};

export const List: Story = {
  name: '放在清單裡',
  render: () => ({
    props: {
      people: [
        { name: '陳安安', departments: ['台北', '一組'], jobTitle: '組長', extension: '123' },
        { name: '林小明', departments: ['台北', '一組'], jobTitle: '組員', extension: '124' },
        { name: '王大同', departments: ['台中', '二組'], jobTitle: '組員', extension: '231' },
      ],
    },
    template: `
      <ul role="list" style="display:flex;flex-wrap:wrap;gap:12px 24px;margin:0;padding:0;list-style:none;">
        @for (p of people; track p.name) {
          <li style="min-width:0;"><app-person-info [name]="p.name" [departments]="p.departments" [jobTitle]="p.jobTitle" [extension]="p.extension"></app-person-info></li>
        }
      </ul>
    `,
    moduleMetadata: { imports: [PersonInfoComponent] },
  }),
};

export const LongText: Story = {
  name: '長文字',
  render: () => ({
    template: `
      <div style="width:220px;">
        <app-person-info
          name="歐陽安安安安安安安安安安安安"
          [departments]="['名稱很長很長很長很長很長的單位', '一組']"
          jobTitle="名稱很長的職稱"
          extension="12345"
        ></app-person-info>
      </div>
    `,
    moduleMetadata: { imports: [PersonInfoComponent] },
  }),
};
