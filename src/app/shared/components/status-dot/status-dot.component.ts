import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/** 一筆作業走到哪一步：完成、部分完成、未完成、需注意、失敗、不適用 */
export type StatusKind = 'done' | 'part' | 'empty' | 'warn' | 'fail' | 'na';

/** 寬高（px） */
export type StatusDotSize = '10' | '12' | '16';

/** viewBox 固定 16，線寬照尺寸換算：縮到 10px 時畫出來仍有約 1.25px，細圈才看得清楚 */
const STROKE: Record<StatusDotSize, number> = { '10': 2, '12': 1.75, '16': 1.5 };

/**
 * app-status-dot — 狀態點
 *
 * 用在表格、清單和圖例，表示一筆作業走到哪一步。形狀和顏色一起變，不只靠顏色分辨；
 * 只有 warn 和 fail 形狀相同，要靠文字分辨。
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

  /** 寬高：10／12（預設）／16 */
  @Input() size: StatusDotSize = '12';

  /** 在點的右邊顯示 label */
  @Input() showLabel = false;

  get stroke(): number { return STROKE[this.size] ?? STROKE['12']; }

  /** 圈的半徑：線的外緣離 viewBox 邊 0.5 */
  get radius(): number { return 7.5 - this.stroke / 2; }

  /** 右半圓 */
  get halfPath(): string {
    const r = this.radius;
    return `M8 ${8 - r}A${r} ${r} 0 0 1 8 ${8 + r}Z`;
  }
}
