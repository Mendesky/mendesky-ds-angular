import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { KeyPlatform, keyFace, keyName, splitKeys } from './key-name';

/**
 * app-keycap — 按鍵標示
 *
 * 一個鍵一個框，外觀跟 app-button 的快速鍵提示同一組（透明底、框線是文字色的 30%、框高 16）。
 * 框只給眼睛看；報讀軟體念按鍵名稱，不念符號。
 *
 * 用法：
 *   <app-keycap keys="Enter"></app-keycap>
 *   <app-keycap keys="Mod+K"></app-keycap>            ← Mac 是 ⌘ K，其他是 Ctrl K
 *   <app-keycap [keys]="['Shift', '?']"></app-keycap>
 */
@Component({
  selector: 'app-keycap',
  standalone: true,
  templateUrl: './keycap.component.html',
  styleUrls: ['./keycap.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KeycapComponent {
  /** 一個鍵或一組要一起按的鍵。字串用「+」分開（Mod+K），也看得懂 ⌘⇧P；結尾的「+」是「+」鍵（Mod++） */
  @Input({ required: true }) keys!: string | readonly string[];

  /** 照哪一種鍵盤顯示；auto（預設）看使用者的作業系統 */
  @Input() platform: KeyPlatform = 'auto';

  private get list(): readonly string[] {
    return typeof this.keys === 'string' ? splitKeys(this.keys) : this.keys ?? [];
  }

  get faces(): string[] { return this.list.map((k) => keyFace(k, this.platform)); }

  get spoken(): string { return this.list.map((k) => keyName(k, this.platform)).join(' '); }
}
