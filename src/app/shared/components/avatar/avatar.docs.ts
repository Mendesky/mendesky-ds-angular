import type { ComponentApi } from '../../../../docs/component-doc';

export const avatarDoc: ComponentApi = {
  id: 'avatar',
  selector: 'app-avatar',
  summary: "propClass: Text|Thumb|Icon · [size]: 28|36|44|56|64|96|128|240 · src text textMode: 'first'|'lastTwo' iconName [clickable] ariaLabel",
  props: [
    {
      name: 'propClass',
      type: "'Text' | 'Thumb' | 'Icon'",
      desc: '文字（依 textMode 取字）/ 照片 / icon 符號',
    },
    {
      name: 'size',
      type: 'number',
      desc: '28 | 36 | 44 | 56 | 64 | 96 | 128 | 240（px）',
    },
    {
      name: 'text',
      type: 'string',
      desc: '完整名字，依 textMode 取字顯示；用「+」開頭（例如「+3」）整段顯示。Thumb 也可以給：沒有 src、照片還在載入或載入失敗時改顯示文字',
    },
    {
      name: 'textMode',
      type: "'first' | 'lastTwo'",
      default: "'first'",
      desc: "取哪幾個字。'first' 第一個字；'lastTwo' 最後兩個字：先去掉括號和括號裡的字（半形、全形都算），再去掉空白；英文名取第一個詞和最後一個詞的字首、大寫（Alex Chen → AC）",
    },
    {
      name: 'src',
      type: 'string',
      desc: 'Thumb 模式：照片網址。有給 text 時，照片載完前先顯示文字，載入失敗就一直顯示文字',
    },
    {
      name: 'iconName',
      type: 'string',
      desc: 'Icon 模式：icon 名稱',
    },
    {
      name: 'clickable',
      type: 'boolean',
      default: 'false',
      desc: '可點擊：根元素改為 <button>（鍵盤可聚焦、Enter／空白鍵觸發、鍵盤聚焦時顯示主色外框），含 hover／press 效果。點擊綁在外層 (click) 即可（v0.1.8 起）',
    },
    {
      name: 'ariaLabel',
      type: 'string',
      default: "''",
      desc: '給報讀軟體的名稱；未提供時用 text。可點擊時是按鈕的名稱；不可點擊時，lastTwo 的文字頭像和有給 text 的照片頭像用它當頭像的名稱',
    },
    {
      name: 'bgColor',
      type: 'string',
      default: "''",
      desc: '自訂背景色（Text／Icon 模式，以及 Thumb 改顯示文字時）；有值時覆蓋預設底色',
    },
  ],
  usage: [
    {
      label: '各模式用法',
      code: `<app-avatar propClass="Text"  [size]="96" text="陳安安"></app-avatar>
<app-avatar propClass="Thumb" [size]="44" src="..." [clickable]="true" ariaLabel="個人面板" (click)="open()"></app-avatar>
<app-avatar propClass="Icon"  [size]="36" iconName="User"></app-avatar>`,
    },
    {
      label: '取最後兩個字、照片退回文字',
      code: `<app-avatar propClass="Text"  [size]="44" text="陳安安" textMode="lastTwo"></app-avatar>
<app-avatar propClass="Thumb" [size]="44" [src]="photoUrl" text="陳安安" textMode="lastTwo"></app-avatar>`,
    },
  ],
  usageNotes: [
    '可點擊頭像寫 [clickable]="true" 並給 ariaLabel，點擊綁在 <app-avatar> 外層的 (click)，例如 <app-avatar [clickable]="true" ariaLabel="個人面板" (click)="open()">。',
  ],
};
