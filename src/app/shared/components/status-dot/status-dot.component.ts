import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/** 一筆作業走到哪一步：完成、部分完成、未完成、需注意、失敗、不適用 */
export type StatusKind = 'done' | 'part' | 'empty' | 'warn' | 'fail' | 'na';

/** 寬高（px），跟 app-icon 的一般尺寸相同（20、28 是 app-checkbox 專用，不放） */
export type StatusDotSize = '12' | '16' | '24' | '32' | '36' | '48';

/** 24 以上跟圖示一樣粗：圖示在 24 格線上線寬 2，換算到這裡的 16 格線 */
const ICON_STROKE = (2 / 24) * 16;

/** viewBox 固定 16。12、16 畫粗一點，細圈縮小後才看得清楚 */
const STROKE: Record<StatusDotSize, number> = {
  '12': 1.75, '16': 1.5, '24': ICON_STROKE, '32': ICON_STROKE, '36': ICON_STROKE, '48': ICON_STROKE,
};

/**
 * app-status-dot — 狀態點
 *
 * 用在表格、清單和圖例，表示一筆作業走到哪一步。六種形狀都不同，不只靠顏色分辨。
 *
 * 用法：
 *   <app-status-dot status="done" label="已完成"></app-status-dot>                     ← 只畫點，報讀念 label
 *   <app-status-dot status="part" label="部分完成" [showLabel]="true"></app-status-dot>
 *
 * 元件不取得焦點，也不能點。
 */
@Component({
  selector: 'app-status-dot',
  standalone: true,
  templateUrl: './status-dot.component.html',
  styleUrls: ['./status-dot.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusDotComponent {
  /** 狀態，決定形狀和顏色 */
  @Input() status: StatusKind = 'empty';

  /** 狀態的文字，一定要給。沒顯示在畫面上時報讀軟體照念 */
  @Input({ required: true }) label!: string;

  /** 寬高：12（預設）／16／24／32／36／48，跟 app-icon 相同 */
  @Input() size: StatusDotSize = '12';

  /** 在點的右邊顯示 label */
  @Input() showLabel = false;

  get stroke(): number { return STROKE[this.size] ?? STROKE['12']; }

  /** 需注意的驚嘆號 24 以上才畫：更小時它會蓋掉黃色，遠看跟失敗的紅不好分 */
  get cautionMark(): boolean { return this.stroke === ICON_STROKE; }

  /** 需注意的外框：24 以上跟圖示一樣粗，更小時細一點，留面積給黃色 */
  get cautionLine(): number { return this.cautionMark ? this.stroke : 1.25; }

  /** 圈的半徑：線的外緣離 viewBox 邊 0.5 */
  get radius(): number { return 7.5 - this.stroke / 2; }

  /** 未完成的虛線圓：6 段，線佔 68%。12px 時加粗到 2，不然一般螢幕上虛線會糊掉、變淡 */
  get dash(): { r: number; width: number; array: string; turn: string } {
    const width = this.stroke === STROKE['12'] ? 2 : this.stroke;
    const r = 7.5 - width / 2;
    const step = (2 * Math.PI * r) / 6;
    return { r, width, array: `${step * 0.68} ${step * 0.32}`, turn: `rotate(${-90 - 30 * 0.68} 8 8)` };
  }

  /** 右半圓 */
  get halfPath(): string {
    const r = this.radius;
    return `M8 ${8 - r}A${r} ${r} 0 0 1 8 ${8 + r}Z`;
  }
}
