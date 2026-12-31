import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { normalizeNumber } from './data-table-grid';
import { DataTableComponent } from './data-table.component';
import {
  DataTableBatchAction, DataTableBatchEvent, DataTableCell, DataTableCellAction, DataTableCellCommit, DataTableColumn, DataTableInteraction,
  DataTableState,
} from './data-table.model';

interface Row { id: string; name: string; qty: string; }

@Component({
  standalone: true,
  imports: [DataTableComponent],
  template: `<button class="before">前面</button>
    <app-data-table ariaLabel="清單" [interaction]="interaction" [selectable]="selectable" [columns]="columns" [rows]="rows" [rowKey]="rowKey"
      [rowLabel]="rowLabel" [selectedKeys]="selected" [batchActions]="actions" [state]="state" (selectedKeysChange)="selected = $event"
      (batchAction)="batches.push($event)" (cellAction)="cellActions.push($event)" (cellCommit)="onCommit($event)"
      (escape)="escapes = escapes + 1"></app-data-table>`,
})
class HostComponent {
  interaction: DataTableInteraction = 'cell';
  selectable = true;
  selected: string[] = [];
  state: DataTableState = 'ready';
  actions: DataTableBatchAction[] = [{ key: 'a', label: '標記', count: 2 }, { key: 'b', label: '沒有', count: 0 }];
  batches: DataTableBatchEvent[] = [];
  cellActions: DataTableCellAction[] = [];
  commits: DataTableCellCommit[] = [];
  escapes = 0;
  /** 每次送出時怎麼回：undefined＝先不回 */
  reply: string | null | undefined = null;
  extra: Partial<DataTableCell> = {};
  columns: DataTableColumn<Row>[] = [
    { key: 'name', label: '名稱', sortable: true },
    { key: 'done', label: '完成', cell: () => ({ text: '未完成', kind: 'toggle', todo: true }) },
    { key: 'qty', label: '數量', cell: (r) => ({ text: r.qty, kind: 'edit', inputType: 'number', ...(r.id === 'a' ? this.extra : {}) }) },
    { key: 'more', label: '更多', cell: () => ({ text: '開啟', kind: 'trigger' }) },
  ];
  rows: Row[] = [{ id: 'a', name: '甲', qty: '1,200' }, { id: 'b', name: '乙', qty: '2' }, { id: 'c', name: '丙', qty: '3' }];
  rowKey = (r: Row): string => r.id;
  rowLabel = (r: Row): string => r.name;
  onCommit(e: DataTableCellCommit): void {
    this.commits.push(e);
    if (this.reply !== undefined) e.complete(this.reply);
  }
}

const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

describe('DataTableComponent 可以操作的表格', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let el: HTMLElement;

  const setup = async (init: Partial<HostComponent> = {}): Promise<void> => {
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    Object.assign(host, init);
    el = fixture.nativeElement;
    document.body.appendChild(el);
    fixture.detectChanges();
    await settle();
  };
  const render = async (): Promise<void> => { fixture.detectChanges(); await settle(); };
  const row = (i: number): HTMLTableRowElement => el.querySelectorAll<HTMLTableRowElement>('tbody tr')[i];
  /** 第 c 欄（不算勾選欄） */
  const cell = (r: number, c: number): HTMLElement => row(r).cells[c + (host.selectable ? 1 : 0)];
  const press = async (key: string, init: KeyboardEventInit = {}): Promise<KeyboardEvent> => {
    const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
    document.activeElement!.dispatchEvent(e);
    await render();
    return e;
  };
  const focusRow = async (i = 0): Promise<void> => { row(i).focus(); await render(); };
  const enterCell = async (r: number, c: number): Promise<void> => { cell(r, c).focus(); await render(); };
  const input = (): HTMLInputElement | null => el.querySelector('.dt-editor');
  const live = (): string => el.querySelector('app-data-table > [role=status].dt-sr:last-of-type')!.textContent!.trim();
  const stops = (): HTMLElement[] => Array.from(el.querySelectorAll<HTMLElement>('table [tabindex="0"], table button:not([tabindex]), .dt-scroller[tabindex="0"]'));
  const edit = async (r: number, text: string): Promise<void> => {
    await enterCell(r, 2);
    await press('Enter');
    input()!.value = text;
  };

  beforeEach(() => TestBed.configureTestingModule({ imports: [HostComponent] }));
  afterEach(() => el?.remove());

  describe('語意與停留點', () => {
    it('none：沒有 grid 的語意，列和格子都不能停', async () => {
      await setup({ interaction: 'none', selectable: false });
      expect(el.querySelector('table')!.hasAttribute('role')).toBeFalse();
      expect(el.querySelector('tbody [tabindex]')).toBeNull();
      expect(row(0).hasAttribute('aria-selected')).toBeFalse();
    });
    it('整張表只有一個 Tab 停留點，移動後還是一個', async () => {
      await setup();
      expect(el.querySelector('table')!.getAttribute('role')).toBe('grid');
      expect(stops()).toEqual([row(0)]);
      await focusRow();
      await press('ArrowDown');
      expect(stops()).toEqual([row(1)]);
      await press('Enter');
      expect(stops().length).toBe(1);
    });
    it('列有名稱和選取狀態；格子說得出不能改、會開什麼', async () => {
      await setup({ extra: { lockedReason: '已結案' } });
      expect(row(0).getAttribute('aria-label')).toBe('甲');
      expect(row(0).getAttribute('aria-selected')).toBe('false');
      expect(cell(0, 0).getAttribute('aria-readonly')).toBe('true');
      expect(cell(1, 2).hasAttribute('aria-readonly')).toBeFalse();
      expect(cell(0, 2).getAttribute('aria-readonly')).toBe('true');
      expect(document.getElementById(cell(0, 2).getAttribute('aria-describedby')!)!.textContent).toBe('已結案');
      expect(cell(0, 3).getAttribute('aria-haspopup')).toBe('dialog');
    });
  });

  describe('移動', () => {
    it('上下換列、Home、End；到底不繞回', async () => {
      await setup();
      await focusRow();
      await press('End');
      expect(document.activeElement).toBe(row(2));
      await press('ArrowDown');
      expect(document.activeElement).toBe(row(2));
      await press('Home');
      expect(document.activeElement).toBe(row(0));
    });
    it('第一列往上到表頭，左右換欄，往下回到列', async () => {
      await setup();
      await focusRow();
      await press('ArrowUp');
      expect(document.activeElement!.closest('thead')).not.toBeNull();
      await press('ArrowRight');
      expect(document.activeElement!.closest('thead')).not.toBeNull();
      await press('ArrowDown');
      expect(document.activeElement).toBe(row(0));
    });
    it('Enter 進格子先停在該做的那格；Esc 回到列', async () => {
      await setup();
      await focusRow(1);
      await press('Enter');
      expect(document.activeElement).toBe(cell(1, 1));
      await press('ArrowRight');
      expect(document.activeElement).toBe(cell(1, 2));
      await press('ArrowDown');
      expect(document.activeElement).toBe(cell(2, 2));
      await press('Escape');
      expect(document.activeElement).toBe(row(2));
      expect(host.escapes).toBe(0);
    });
    it('row：Enter 不進格子', async () => {
      await setup({ interaction: 'row' });
      await focusRow();
      await press('Enter');
      expect(document.activeElement).toBe(row(0));
    });
    it('輸入法選字中的按鍵不處理', async () => {
      await setup();
      await focusRow();
      await press('ArrowDown', { isComposing: true });
      expect(document.activeElement).toBe(row(0));
    });
  });

  describe('選取', () => {
    it('空白鍵選取這一列，念出筆數；Esc 先清選取，再按才送 escape', async () => {
      await setup();
      await focusRow(1);
      await press(' ');
      expect(host.selected).toEqual(['b']);
      expect(live()).toBe('已選 1 筆');
      expect(row(1).getAttribute('aria-selected')).toBe('true');
      await press('Escape');
      expect(host.selected).toEqual([]);
      expect(host.escapes).toBe(0);
      await press('Escape');
      expect(host.escapes).toBe(1);
    });
    it('Shift 連續選取，往回走會退掉多選的，原本選的留著', async () => {
      await setup({ selected: ['c'] });
      await focusRow(0);
      await press('Shift');
      await press('ArrowDown', { shiftKey: true });
      expect([...host.selected].sort()).toEqual(['a', 'b', 'c']);
      await press('Shift');
      await press('ArrowUp', { shiftKey: true });
      expect([...host.selected].sort()).toEqual(['a', 'c']);
    });
    it('Ctrl+A 全選，再按取消', async () => {
      await setup();
      await focusRow();
      await press('a', { ctrlKey: true });
      expect(host.selected.length).toBe(3);
      await press('a', { metaKey: true });
      expect(host.selected).toEqual([]);
    });
    it('批次只算看得到的列，數量 0 的按鈕不出現；取消選取後焦點留在表格', async () => {
      await setup({ selected: ['a', 'b', '不在了'] });
      const bar = el.querySelector<HTMLElement>('.dt-batch')!;
      expect(bar.hidden).toBeFalse();
      expect(bar.textContent).toContain('已選 2 筆');
      expect(bar.textContent).not.toContain('沒有');
      const [mark, clear] = Array.from(bar.querySelectorAll('button'));
      mark.click();
      expect(host.batches).toEqual([{ key: 'a', rowKeys: ['a', 'b'] }]);
      clear.focus();
      clear.click();
      await render();
      expect(host.selected).toEqual([]);
      expect(bar.hidden).toBeTrue();
      expect(document.activeElement).toBe(row(0));
    });
    it('點勾選框旁邊的空白也算，焦點放在那一列', async () => {
      await setup();
      row(1).cells[0].click();
      await render();
      expect(host.selected).toEqual(['b']);
      const box = row(2).querySelector<HTMLElement>('button')!;
      box.focus();
      box.click();
      await render();
      expect(host.selected).toEqual(['b', 'c']);
      expect(document.activeElement).toBe(row(2));
    });
    it('只看的表格也能選取，勾選框自己是停留點', async () => {
      await setup({ interaction: 'none' });
      const box = row(0).querySelector('button')!;
      expect(box.getAttribute('tabindex')).not.toBe('-1');
      expect(box.getAttribute('aria-label') ?? box.textContent).toContain('甲');
      box.click();
      await render();
      expect(host.selected).toEqual(['a']);
      expect(row(0).hasAttribute('aria-selected')).toBeFalse();
    });
  });

  describe('啟動格子', () => {
    it('toggle：空白鍵、Enter、點一下都送事件；選了好幾列時一起送', async () => {
      await setup({ selected: ['a', 'b'] });
      await enterCell(0, 1);
      await press(' ');
      await press('Enter');
      cell(2, 1).click();
      expect(host.cellActions.map((a) => [a.trigger, a.rowKey, a.rowKeys.join()])).toEqual([['space', 'a', 'a,b'], ['enter', 'a', 'a,b'], ['click', 'c', 'c']]);
      expect(host.cellActions[0].anchor).toBe(cell(0, 1));
    });
    it('按住 Enter 不會連續送', async () => {
      await setup();
      await enterCell(0, 1);
      await press('Enter', { repeat: true });
      expect(host.cellActions).toEqual([]);
    });
    it('trigger：空白鍵不開，提示按 Enter；離開後提示收掉', async () => {
      await setup();
      await enterCell(0, 3);
      await press(' ');
      expect(host.cellActions).toEqual([]);
      expect(live()).toBe('按 Enter 開啟');
      expect(cell(0, 3).querySelector('.dt-tip')).not.toBeNull();
      await press('ArrowLeft');
      expect(cell(0, 3).querySelector('.dt-tip')).toBeNull();
      await press('ArrowRight');
      await press('Enter');
      expect(host.cellActions.length).toBe(1);
    });
    it('不能改、存檔中：不動作，念出原因', async () => {
      await setup({ extra: { lockedReason: '已結案' } });
      await enterCell(0, 2);
      await press('Enter');
      expect(input()).toBeNull();
      expect(live()).toBe('已結案');
      host.extra = { pending: true };
      host.rows = [...host.rows];
      await render();
      expect(cell(0, 2).getAttribute('aria-busy')).toBe('true');
      await press('Enter');
      expect(input()).toBeNull();
      expect(live()).toBe('存檔中');
    });
  });

  describe('編輯', () => {
    it('Enter 打開並帶入原值，格子大小不變；Esc 還原，不送', async () => {
      await setup();
      await enterCell(0, 2);
      const before = cell(0, 2).getBoundingClientRect();
      await press('Enter');
      expect(input()!.value).toBe('1200');
      expect(document.activeElement).toBe(input());
      const after = cell(0, 2).getBoundingClientRect();
      expect([after.width, after.height]).toEqual([before.width, before.height]);
      input()!.value = '9';
      await press('Escape');
      expect(input()).toBeNull();
      expect(document.activeElement).toBe(cell(0, 2));
      expect(host.commits).toEqual([]);
    });
    it('直接打數字會取代原值；數字欄不收文字', async () => {
      await setup();
      await enterCell(0, 2);
      await press('x');
      expect(input()).toBeNull();
      await press('7');
      expect(input()!.value).toBe('7');
    });
    it('Enter 存好，移到下一個能改的格子（跨列），不自動打開', async () => {
      await setup();
      await edit(0, '１,５００');
      await press('Enter');
      expect(host.commits.map((c) => [c.rowKey, c.columnKey, c.value])).toEqual([['a', 'qty', '1500']]);
      expect(document.activeElement).toBe(cell(1, 2));
      expect(input()).toBeNull();
    });
    it('Tab 存好，移到右邊一格；沒改就不送', async () => {
      await setup();
      await edit(0, '1200');
      await press('Tab');
      expect(host.commits).toEqual([]);
      expect(document.activeElement).toBe(cell(0, 3));
    });
    it('焦點移到別的地方也會存，不把焦點搶回來', async () => {
      await setup();
      await edit(0, '5');
      const before = el.querySelector<HTMLElement>('.before')!;
      // 測試視窗不一定在前面；元件靠 hasFocus 分辨「切走視窗」
      spyOn(document, 'hasFocus').and.returnValue(true);
      before.focus();
      await render();
      expect(host.commits.map((c) => c.value)).toEqual(['5']);
      expect(document.activeElement).toBe(before);
    });
    it('切到別的視窗不算離開', async () => {
      await setup();
      await edit(0, '5');
      spyOn(document, 'hasFocus').and.returnValue(false);
      input()!.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      await render();
      expect(host.commits).toEqual([]);
      expect(input()).not.toBeNull();
    });
  });

  describe('儲存失敗', () => {
    it('當場失敗：留在輸入框，紅框和原因都在，原因連到輸入框；同一個值可以再送', async () => {
      await setup({ reply: '不能是負數' });
      await edit(0, '-1');
      await press('Enter');
      expect(document.activeElement).toBe(input());
      expect(input()!.value).toBe('-1');
      expect(input()!.getAttribute('aria-invalid')).toBe('true');
      expect(document.getElementById(input()!.getAttribute('aria-describedby')!)!.textContent).toContain('不能是負數');
      expect(cell(0, 2).querySelector('.dt-error')).not.toBeNull();
      expect(live()).toBe('甲 數量，儲存失敗：不能是負數');
      host.reply = null;
      await press('Enter');
      expect(host.commits.length).toBe(2);
      expect(input()).toBeNull();
      expect(el.querySelector('.dt-error')).toBeNull();
    });
    it('之後才失敗：不搶焦點，留住輸入的值；重新打開帶入剛才打的；Esc 還原', async () => {
      await setup({ reply: undefined });
      await edit(0, '9000');
      await press('Enter');
      expect(cell(0, 2).getAttribute('aria-busy')).toBe('true');
      expect(cell(0, 2).textContent).toContain('9,000');
      host.commits[0].complete('連線中斷');
      await render();
      expect(document.activeElement).toBe(cell(1, 2));
      expect(cell(0, 2).getAttribute('aria-invalid')).toBe('true');
      expect(cell(0, 2).textContent).toContain('9,000');
      expect(live()).toBe('甲 數量，儲存失敗：連線中斷');
      await enterCell(0, 2);
      await press('Enter');
      expect(input()!.value).toBe('9000');
      await press('Escape');
      expect(cell(0, 2).textContent).toContain('1,200');
      expect(cell(0, 2).hasAttribute('aria-invalid')).toBeFalse();
    });
    it('存檔中不換成新值前的字，存好才拿掉', async () => {
      await setup({ reply: undefined });
      await edit(0, '9000');
      await press('Enter');
      host.rows = host.rows.map((r) => (r.id === 'a' ? { ...r, qty: '9,000' } : r));
      host.commits[0].complete();
      await render();
      expect(cell(0, 2).hasAttribute('aria-busy')).toBeFalse();
      expect(cell(0, 2).textContent).toContain('9,000');
    });
  });

  describe('資料換掉時的焦點', () => {
    it('重新排序：焦點跟著原本那一格', async () => {
      await setup();
      await enterCell(0, 2);
      host.rows = [...host.rows].reverse();
      await render();
      expect(document.activeElement).toBe(cell(2, 2));
    });
    it('那一列不見了：停第一列；載入中先停外框，回來再停列', async () => {
      await setup();
      await focusRow(1);
      host.rows = host.rows.filter((r) => r.id !== 'b');
      await render();
      expect(document.activeElement).toBe(row(0));
      host.state = 'loading';
      await render();
      expect(el.querySelector('app-data-table')!.contains(document.activeElement)).toBeTrue();
      host.state = 'ready';
      await render();
      expect(document.activeElement).toBe(row(0));
    });
    it('焦點在表格外面：換資料不搶', async () => {
      await setup();
      const before = el.querySelector<HTMLElement>('.before')!;
      before.focus();
      host.rows = [...host.rows].reverse();
      await render();
      expect(document.activeElement).toBe(before);
    });
    it('換資料的同時頁面自己把焦點移走（例如打開視窗）：不搶回來', async () => {
      await setup();
      await focusRow(1);
      host.rows = [...host.rows].reverse();
      fixture.detectChanges();
      const before = el.querySelector<HTMLElement>('.before')!;
      before.focus();
      await settle();
      expect(document.activeElement).toBe(before);
    });
  });

  it('按鍵很快：上一格排著的捲動不會把畫面捲回去', async () => {
    await setup({ columns: ['a', 'b', 'c', 'd'].map((key) => ({ key, label: key, minWidth: 20, cell: () => ({ text: key }) })) });
    el.style.width = '700px';
    // 只有鍵盤移到的才會捲（:focus-visible），測試環境不一定成立
    const matches = Element.prototype.matches;
    spyOn(Element.prototype, 'matches').and.callFake(function (this: Element, q: string) { return q === ':focus-visible' || matches.call(this, q); });
    await enterCell(0, 0);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const s = el.querySelector('.dt-scroller')!;
    const key = (k: string): void => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); };
    key('End');
    key('ArrowLeft');
    key('ArrowLeft');
    key('End');
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    expect(document.activeElement).toBe(cell(0, 3));
    expect(s.scrollLeft).toBeGreaterThan(0);
    expect(cell(0, 3).getBoundingClientRect().right).toBeLessThanOrEqual(s.getBoundingClientRect().right + 1);
  });

  it('全選那一格：點到勾選框旁邊的空白也算', async () => {
    await setup();
    el.querySelector<HTMLElement>('thead [data-dt-select]')!.click();
    await render();
    expect(host.selected.length).toBe(3);
  });

  it('被截斷的字：停到格子時提示有全文，第二行也有；離開就收掉', async () => {
    await setup({
      columns: [
        { key: 'name', label: '名稱', maxWidth: 4, cell: () => ({ text: '這是一段很長很長很長的名稱', subText: '第二行也是很長很長很長的字' }) },
        { key: 'qty', label: '數量' },
      ],
    });
    expect(cell(0, 0).querySelector('.dt-tip')).toBeNull();
    await enterCell(0, 0);
    expect(cell(0, 0).querySelector('.dt-tip')).not.toBeNull();
    await new Promise((r) => setTimeout(r, 400));
    expect(Array.from(document.body.children).filter((e) => !e.contains(el)).map((e) => e.textContent).join()).toContain('這是一段很長很長很長的名稱｜第二行也是很長很長很長的字');
    await press('ArrowRight');
    expect(cell(0, 0).querySelector('.dt-tip')).toBeNull();
  });

  it('儲存失敗時有還原鈕，按了回到原本的值，焦點在那一格；平常沒有', async () => {
    await setup({ reply: '不行' });
    await edit(0, '9');
    expect(el.querySelector('.dt-undo')).toBeNull();
    await press('Enter');
    const undo = el.querySelector<HTMLButtonElement>('.dt-undo')!;
    expect(undo.getAttribute('aria-label')).toBe('還原成原本的值');
    expect(undo.tabIndex).toBe(-1);
    // 按下去不能先讓輸入框失焦，不然會再存一次
    expect(undo.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }))).toBeFalse();
    undo.click();
    await render();
    expect(input()).toBeNull();
    expect(host.commits.length).toBe(1);
    expect(cell(0, 2).textContent).toContain('1,200');
    expect(document.activeElement).toBe(cell(0, 2));
  });

  it('normalizeNumber：全形、千分位、空白', () => {
    expect(normalizeNumber(' １,２３４.5 ')).toBe('1234.5');
    expect(normalizeNumber('-3')).toBe('-3');
    expect(normalizeNumber('')).toBe('');
  });
});
