import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { AvatarComponent } from '../avatar/avatar.component';
import { LabelComponent } from '../label/label.component';

/**
 * app-person-info — 人員資訊
 *
 * 頭像＋單位標籤＋姓名＋職稱與分機。沒有的資料不傳，那一段就不出現。
 *
 * 用法：
 *   <app-person-info name="陳安安" [departments]="['台北', '一組']" jobTitle="組長" extension="123"></app-person-info>
 *
 * 元件不取得焦點，也不能點。
 */
@Component({
  selector: 'app-person-info',
  standalone: true,
  imports: [AvatarComponent, LabelComponent],
  templateUrl: './person-info.component.html',
  styleUrls: ['./person-info.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PersonInfoComponent {
  /** 姓名 */
  @Input({ required: true }) name!: string;

  /** 照片網址。沒有、還在載入或載入失敗時，頭像顯示姓名取的字 */
  @Input() photo = '';

  /** 單位，從大到小，一個一枚標籤。空字串略過 */
  @Input()
  set departments(value: readonly string[] | null | undefined) {
    this.units = (value ?? []).filter((d) => !!d?.trim());
  }

  /** 職稱。不叫 title：瀏覽器會把 title 當成提示框 */
  @Input() jobTitle = '';

  /** 分機號碼，只傳號碼，「分機」由元件加上 */
  @Input() extension = '';

  /** 最下面一行的補充說明 */
  @Input() note = '';

  units: readonly string[] = [];

  /** 姓名後面那一段：職稱、分機，有的才放。只有空白的當成沒有 */
  get details(): string[] {
    return [this.jobTitle, this.extension?.trim() ? `分機 ${this.extension}` : ''].filter((d) => !!d?.trim());
  }
}
