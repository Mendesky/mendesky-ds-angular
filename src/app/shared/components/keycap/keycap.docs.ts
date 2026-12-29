import type { ComponentApi } from '../../../../docs/component-doc';

export const keycapDoc: ComponentApi = {
  id: 'keycap',
  selector: 'app-keycap',
  summary: 'keys（必填）: string | string[] · platform: auto|mac|other',
  props: [
    {
      name: 'keys',
      type: 'string | readonly string[]',
      desc: '一個鍵或一組要一起按的鍵，必填。字串用「+」分開（Mod+K），也看得懂 ⌘⇧P；要放「+」鍵本身時用陣列',
    },
    {
      name: 'platform',
      type: "'auto' | 'mac' | 'other'",
      default: "'auto'",
      desc: '照哪一種鍵盤顯示。auto 看使用者的作業系統；mac、other 給範例和說明文件固定用',
    },
  ],
  usage: [
    {
      label: '依作業系統換鍵名：Mac 是 ⌘ K，其他是 Ctrl K',
      code: `<app-keycap keys="Mod+K"></app-keycap>`,
    },
    {
      label: '按鍵加說明',
      code: `<span class="hint"><app-keycap keys="Enter"></app-keycap> 開啟</span>`,
    },
    {
      label: '用陣列',
      code: `<app-keycap [keys]="['Shift', '?']"></app-keycap>`,
    },
  ],
  usageNotes: [
    '只要換鍵名、不要框時，用 `keyFace(key)` 取畫面上的字、`keyName(key)` 取報讀的名稱，兩個都從 @mendesky/ds-angular 匯出。',
    '元件只顯示按鍵，不綁快速鍵。',
  ],
};
