import { Component, ChangeDetectionStrategy, Input } from '@angular/core';

/** 骨架的版型：看板、表格、清單、卡片、文字 */
export type PageSkeletonVariant = 'board' | 'table' | 'list' | 'cards' | 'text';

/** 沒給 rows 時各版型畫幾列（board 固定，不看 rows） */
const DEFAULT_ROWS: Record<PageSkeletonVariant, number> = { board: 0, table: 6, list: 5, cards: 6, text: 3 };

@Component({
  selector: 'app-page-skeleton',
  standalone: true,
  imports: [],
  templateUrl: './page-skeleton.component.html',
  styleUrls: ['./page-skeleton.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-busy': 'true', '[class.pgsk-host--inline]': "variant !== 'board'" },
})
export class PageSkeletonComponent {
  /** 版型；跟載入完的畫面選同一種，內容出現時版面才不會跳 */
  @Input() variant: PageSkeletonVariant = 'board';

  /** 畫幾列（cards 是幾張、text 是幾行）；board 不看這個值。沒給就用各版型的預設 */
  @Input() rows: number | null = null;

  readonly cols = [1, 2, 3, 4, 5];
  readonly cards = [1, 2];

  get rowList(): number[] {
    const n = Math.floor(Number(this.rows)) || DEFAULT_ROWS[this.variant] || 1;
    return Array.from({ length: Math.max(1, n) }, (_, i) => i);
  }
}
