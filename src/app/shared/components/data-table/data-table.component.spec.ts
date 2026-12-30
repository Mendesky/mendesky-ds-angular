import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SortState } from '../sort-header/sort-header.model';
import { DataTableCellDirective } from './data-table-cell.directive';
import { DataTableComponent } from './data-table.component';
import { DataTableBand, DataTableColumn, DataTableLegendItem, DataTableState } from './data-table.model';

interface Row { id: string; name: string; qty: number; }

@Component({
  standalone: true,
  imports: [DataTableComponent, DataTableCellDirective],
  template: `
    <div [style.width.px]="width" [style.height.px]="height" style="display:flex;flex-direction:column">
      <app-data-table ariaLabel="測試清單" [columns]="columns" [rows]="rows" [rowKey]="rowKey" [state]="state"
        [sort]="sort" [bands]="bands" [legend]="legend" [loadingRows]="3" (sortChange)="onSort($event)">
        @if (custom) { <ng-template appDataTableCell="qty" let-row><b class="custom">{{ row.qty }}</b></ng-template> }
        <button tableEmptyActions type="button">清除條件</button>
      </app-data-table>
    </div>`,
})
class HostComponent {
  width = 800;
  height: number | null = null;
  custom = false;
  state: DataTableState = 'ready';
  sort: SortState | null = null;
  bands: DataTableBand[] = [];
  legend: DataTableLegendItem[] = [];
  sorted: SortState[] = [];
  /** true＝像真的頁面一樣把新的排序傳回去 */
  live = false;
  onSort(next: SortState): void {
    this.sorted.push(next);
    if (this.live) this.sort = next;
  }
  columns: DataTableColumn<Row>[] = [
    { key: 'name', label: '名稱', sortable: true },
    { key: 'qty', label: '預計數量', labelBreaks: ['預計', '數量'], sortable: true, defaultSortDir: 'desc', align: 'end' },
    { key: 'state', label: '狀態', cell: () => ({ status: 'done', ariaLabel: '完成' }) },
  ];
  rows: Row[] = [{ id: 'a', name: '甲', qty: 1 }, { id: 'b', name: '乙', qty: 0 }];
  rowKey = (r: Row): string => r.id;
}

const frame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

describe('DataTableComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let el: HTMLElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    el = fixture.nativeElement;
  });

  const q = <E extends HTMLElement = HTMLElement>(s: string): E => el.querySelector<E>(s)!;
  const texts = (s: string): string[] => Array.from(el.querySelectorAll(s), (e) => e.textContent!.trim());

  it('原生表格：有名稱，欄名是 th scope=col，第一欄是 th scope=row', () => {
    fixture.detectChanges();
    expect(q('table').getAttribute('aria-label')).toBe('測試清單');
    expect(el.querySelectorAll('thead th[scope="col"]').length).toBe(3);
    expect(texts('tbody th[scope="row"]')).toEqual(['甲', '乙']);
  });

  it('沒給 cell 就讀同名欄位，數字 0 照樣顯示', () => {
    fixture.detectChanges();
    expect(texts('tbody td:nth-child(2)')).toEqual(['1', '0']);
  });

  it('只有狀態點的格子，報讀軟體念得到 ariaLabel', () => {
    fixture.detectChanges();
    expect(texts('tbody td:nth-child(3)')).toEqual(['完成', '完成']);
  });

  it('排序：aria-sort 只在可排序的欄；點欄名送出下一個排序，不自己排資料', () => {
    host.sort = { key: 'name', dir: 'asc' };
    fixture.detectChanges();
    expect(Array.from(el.querySelectorAll('thead th'), (t) => t.getAttribute('aria-sort'))).toEqual(['ascending', 'none', null]);
    const buttons = el.querySelectorAll<HTMLButtonElement>('thead button');
    buttons[0].click();
    buttons[1].click();
    expect(host.sorted).toEqual([{ key: 'name', dir: 'desc' }, { key: 'qty', dir: 'desc' }]);
    expect(texts('tbody th')).toEqual(['甲', '乙']);
  });

  it('排序狀態傳回來之後，每點一次只反轉一次', () => {
    host.live = true;
    fixture.detectChanges();
    const button = q<HTMLButtonElement>('thead button');
    const seen = [1, 2, 3].map(() => {
      button.click();
      fixture.detectChanges();
      return q('thead th').getAttribute('aria-sort');
    });
    expect(seen).toEqual(['ascending', 'descending', 'ascending']);
    expect(host.sorted.length).toBe(3);
  });

  it('排序方向由 th 表達，按鈕的名稱不重複寫', () => {
    host.sort = { key: 'name', dir: 'asc' };
    fixture.detectChanges();
    expect(q('thead button').textContent!.trim()).toBe('名稱');
  });

  it('labelBreaks 只在段與段之間換行；接起來跟欄名不一樣時當作沒給', () => {
    fixture.detectChanges();
    expect(texts('.ds-sort-header__part')).toEqual(['預計', '數量']);
    host.columns = [host.columns[0], { ...host.columns[1], labelBreaks: ['預計', '別的'] }];
    fixture.detectChanges();
    expect(el.querySelectorAll('.ds-sort-header__part').length).toBe(0);
    expect(texts('thead .ds-sort-header__label')).toEqual(['名稱', '預計數量']);
  });

  it('群組表頭：同組的欄合併，不屬於群組的欄跨兩列', () => {
    host.bands = [{ key: 'g', label: '群組' }];
    host.columns = host.columns.map((c, i) => (i ? { ...c, band: 'g' } : c));
    fixture.detectChanges();
    const band = q('th[scope="colgroup"]') as HTMLTableCellElement;
    expect([band.textContent!.trim(), band.colSpan]).toEqual(['群組', 2]);
    expect((q('thead th') as HTMLTableCellElement).rowSpan).toBe(2);
    expect(el.querySelectorAll('thead tr:nth-child(2) th').length).toBe(2);
  });

  it('群組只剩空的或不認得的 key，欄照一般表頭畫，不會不見', () => {
    host.columns = host.columns.map((c) => ({ ...c, band: '沒有這組' }));
    fixture.detectChanges();
    expect(el.querySelectorAll('thead tr').length).toBe(1);
    expect(el.querySelectorAll('thead th').length).toBe(3);
  });

  it('自訂格子：之後才出現的樣板也換得上', () => {
    fixture.detectChanges();
    expect(q('.custom')).toBeNull();
    host.custom = true;
    fixture.detectChanges();
    fixture.detectChanges();
    expect(texts('.custom')).toEqual(['1', '0']);
  });

  describe('狀態', () => {
    it('載入中：表頭還在、骨架不給報讀軟體念、aria-busy', () => {
      host.state = 'loading';
      fixture.detectChanges();
      expect(el.querySelectorAll('thead th').length).toBe(3);
      expect(el.querySelectorAll('tbody tr').length).toBe(3);
      expect(q('tbody').getAttribute('aria-hidden')).toBe('true');
      expect(q('table').getAttribute('aria-busy')).toBe('true');
      expect(q('.dt-sr').textContent).toBe('載入中');
    });

    it('載入完念筆數；之後換資料不重念', () => {
      host.state = 'loading';
      fixture.detectChanges();
      host.state = 'ready';
      fixture.detectChanges();
      expect(q('.dt-sr').textContent).toBe('已載入 2 筆');
      host.rows = [...host.rows].reverse();
      fixture.detectChanges();
      expect(q('.dt-sr').textContent).toBe('');
    });

    it('篩選到 0 筆時念說明文字；條件清掉後念筆數', () => {
      fixture.detectChanges();
      const all = host.rows;
      host.rows = [];
      fixture.detectChanges();
      expect(q('.dt-sr[role=status]').textContent).toBe('目前無資料');
      host.rows = [];
      fixture.detectChanges();
      expect(q('.dt-sr[role=status]').textContent).withContext('還是 0 筆').toBe('目前無資料');
      host.rows = all;
      fixture.detectChanges();
      expect(q('.dt-sr[role=status]').textContent).toBe('共 2 筆');
    });

    it('一開始就有資料時不念', () => {
      fixture.detectChanges();
      expect(q('.dt-sr').textContent).toBe('');
    });

    it('ready 但沒有資料：跟 empty 一樣，看得到放進去的按鈕', () => {
      host.rows = [];
      fixture.detectChanges();
      expect(q('.es-message').textContent).toBe('目前無資料');
      expect(q('app-empty-state button').textContent).toBe('清除條件');
      expect(q('tbody')).toBeNull();
    });

    it('失敗：沒接 retry 就沒有重試鈕，表頭還在', () => {
      host.state = 'error';
      fixture.detectChanges();
      expect(q('.es-title').textContent).toBe('載入失敗');
      expect(q('app-empty-state button')).toBeNull();
      expect(el.querySelectorAll('thead th').length).toBe(3);
    });
  });

  describe('捲動', () => {
    it('不用捲動時外框停不到 Tab', async () => {
      fixture.detectChanges();
      await frame();
      expect(q('.dt-scroller').hasAttribute('tabindex')).toBeFalse();
    });

    it('欄太多時只有表格捲，外框停得到 Tab、有名稱；捲到底時漸淡消失', async () => {
      host.width = 300;
      host.columns = host.columns.map((c) => ({ ...c, minWidth: 8 }));
      fixture.detectChanges();
      await frame();
      const s = q('.dt-scroller');
      expect(s.scrollWidth).toBeGreaterThan(s.clientWidth);
      expect(q('app-data-table').offsetWidth).toBe(300);
      expect([s.getAttribute('tabindex'), s.getAttribute('aria-label')]).toEqual(['0', '測試清單，可捲動']);
      expect(q('.dt-frame').classList).toContain('dt-frame--more');
      s.scrollLeft = 9999;
      await frame();
      expect(q('.dt-frame').classList).not.toContain('dt-frame--more');
      const left = Math.round(q('tbody th').getBoundingClientRect().left - s.getBoundingClientRect().left);
      expect(left).withContext('第一欄還固定在左邊').toBe(0);
    });

    it('第一欄佔掉一半以上時不固定', async () => {
      host.width = 200;
      host.columns = host.columns.map((c) => ({ ...c, minWidth: 8 }));
      fixture.detectChanges();
      await frame();
      expect(q('.dt-frame').classList).not.toContain('dt-frame--pin');
    });

    it('外層高度不夠時表格自己捲，表頭留在上方', async () => {
      host.height = 300;
      host.rows = Array.from({ length: 40 }, (_, i) => ({ id: `${i}`, name: `列${i}`, qty: i }));
      fixture.detectChanges();
      await frame();
      const s = q('.dt-scroller');
      expect(q('app-data-table').offsetHeight).toBeLessThanOrEqual(300);
      s.scrollTop = 500;
      await frame();
      expect(Math.round(q('thead').getBoundingClientRect().top - s.getBoundingClientRect().top)).toBe(0);
    });
  });

  it('第一行、第二行被截斷時都停得到 Tab，看得到全文；沒截斷的停不到', async () => {
    const long = '很長的文字'.repeat(20);
    host.columns = [{ key: 'name', label: '名稱', maxWidth: 8, cell: (r) => (r.id === 'a' ? { text: long, subText: `第二行${long}` } : { text: '短', subText: '短' }) }];
    fixture.detectChanges();
    await frame();
    const clips = Array.from(el.querySelectorAll<HTMLElement>('.dt-text--clip'));
    expect(clips.length).toBe(4);
    expect(clips.map((c) => c.tabIndex)).toEqual([0, 0, -1, -1]);
    for (const c of clips.slice(0, 2)) {
      c.dispatchEvent(new MouseEvent('mouseenter'));
      await new Promise((r) => setTimeout(r, 700));
      expect(document.body.textContent!.split(c.textContent!).length - 1).withContext('格子加提示框各一份').toBeGreaterThanOrEqual(2);
      c.dispatchEvent(new MouseEvent('mouseleave'));
      await new Promise((r) => setTimeout(r, 400));
    }
  });

  it('圖例只列給的狀態', () => {
    host.legend = [{ status: 'done', label: '完成' }, { status: 'na', label: '不適用' }];
    fixture.detectChanges();
    expect(texts('.dt-legend app-status-dot')).toEqual(['完成', '不適用']);
  });
});
