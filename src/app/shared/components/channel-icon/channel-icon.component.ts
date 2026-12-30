import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { ICON_REGISTRY } from '@mendesky/ds';

/** 聯絡管道 */
export type ChannelKind = 'line' | 'email';

/** 這個管道：有、沒有、未設定 */
export type ChannelState = 'on' | 'off' | 'unset';

/** 色塊寬高（px）。沒有 12：LINE 圖形裡的字會糊掉 */
export type ChannelIconSize = '16' | '20' | '24' | '32' | '36' | '48';

const GLYPH: Record<ChannelKind, string> = { line: 'Line', email: 'Email' };

/**
 * app-channel-icon — 通路圖示
 *
 * 小色塊，表示 LINE、Email 能不能用。「沒有」和「未設定」長得一樣，靠 label 分辨。
 *
 * 用法：
 *   <app-channel-icon channel="line" state="on" label="LINE：有"></app-channel-icon>
 *   <app-channel-icon channel="email" state="unset" label="Email：未設定" [showLabel]="true"></app-channel-icon>
 *
 * 元件不取得焦點，也不能點。
 */
@Component({
  selector: 'app-channel-icon',
  standalone: true,
  templateUrl: './channel-icon.component.html',
  styleUrls: ['./channel-icon.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChannelIconComponent {
  /** 管道，決定圖形 */
  @Input({ required: true })
  set channel(value: ChannelKind) {
    // 內容只來自本體的圖示登錄表，不是使用者輸入
    this.glyph = this.sanitizer.bypassSecurityTrustHtml(ICON_REGISTRY[GLYPH[value]] ?? '');
  }

  /** 狀態，決定顏色 */
  @Input() state: ChannelState = 'unset';

  /** 管道加狀態的文字，一定要給。沒顯示在畫面上時報讀軟體照念 */
  @Input({ required: true }) label!: string;

  /** 色塊寬高：16／20（預設）／24／32／36／48 */
  @Input() size: ChannelIconSize = '20';

  /** 在色塊右邊顯示 label */
  @Input() showLabel = false;

  glyph: SafeHtml = '';

  constructor(private readonly sanitizer: DomSanitizer) {}

  /** 圖形佔色塊的四分之三 */
  get glyphSize(): number { return Number(this.size) * 0.75; }
}
