import type { ComponentApi } from '../../../../docs/component-doc';

export const personInfoDoc: ComponentApi = {
  id: 'person-info',
  selector: 'app-person-info',
  summary: 'name（必填）· photo · departments: string[] · jobTitle · extension · note',
  props: [
    { name: 'name', type: 'string', desc: '姓名，必填。沒有照片時，頭像用它取字' },
    { name: 'photo', type: 'string', default: "''", desc: '照片網址。沒有、還在載入或載入失敗時，頭像顯示姓名取的字' },
    { name: 'departments', type: 'readonly string[] | null | undefined', default: '[]', desc: '單位，從大到小，一個一枚標籤。空字串略過；傳 null 等於沒有' },
    { name: 'jobTitle', type: 'string', default: "''", desc: '職稱。不叫 title，因為瀏覽器會把 title 當成提示框' },
    { name: 'extension', type: 'string', default: "''", desc: '分機號碼。只傳號碼，「分機」由元件加上' },
    { name: 'note', type: 'string', default: "''", desc: '最下面一行的補充說明' },
  ],
  usage: [
    {
      label: '資料齊全',
      code: `<app-person-info name="陳安安" [departments]="['台北', '一組']" jobTitle="組長" extension="123"></app-person-info>`,
    },
    {
      label: '好幾個人時用清單',
      code: `<ul role="list">
  @for (p of people; track p.id) {
    <li><app-person-info [name]="p.name" [departments]="p.departments" [jobTitle]="p.jobTitle"></app-person-info></li>
  }
</ul>`,
    },
  ],
};
