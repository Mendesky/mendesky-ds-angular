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
    type(text);
  };
  const type = (text: string): void => {
    input()!.value = text;
    input()!.dispatchEvent(new Event('input', { bubbles: true }));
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
      // 可能是換頁，不說會開視窗
      expect(cell(0, 3).hasAttribute('aria-haspopup')).toBeFalse();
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
      type('9');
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

  describe('編輯到一半，資料換掉', () => {
    it('那一列不見了：打好的值照樣送出；回來時沒有殘留的輸入框，改別格不會送錯值', async () => {
      await setup({ reply: undefined });
      await edit(1, '77');
      const all = host.rows;
      host.rows = all.filter((r) => r.id !== 'b');
      await render();
      await render();
      expect(host.commits.map((c) => [c.rowKey, c.value])).toEqual([['b', '77']]);
      host.commits[0].complete();
      host.rows = all;
      await render();
      expect(input()).toBeNull();
      await edit(2, '55');
      expect(el.querySelectorAll('.dt-editor').length).toBe(1);
      await press('Enter');
      expect(host.commits.map((c) => [c.rowKey, c.value])).toEqual([['b', '77'], ['c', '55']]);
    });
    for (const [how, reply] of [['還在存', undefined], ['存好了', null], ['沒存成', '不行']] as const) {
      it(`那一列不見又回來（${how}）：只送一次、送對列，不會自己再送`, async () => {
        await setup({ reply });
        await edit(1, '77');
        const all = host.rows;
        for (let i = 0; i < 2; i++) {
          host.rows = all.filter((r) => r.id !== 'b');
          await render();
          await render();
          host.rows = [...all].reverse();
          await render();
          await render();
        }
        expect(host.commits.map((c) => [c.rowKey, c.columnKey, c.value])).toEqual([['b', 'qty', '77']]);
        expect(input()).toBeNull();
        const back = cell(1, 2);
        expect(back.textContent!.includes('77')).toBe(reply !== null);
        expect(!!back.querySelector('.dt-error')).toBe(!!reply);
        expect(cell(0, 2).textContent).not.toContain('77');
        expect(cell(2, 2).textContent).not.toContain('77');
      });
    }
    it('沒改就不見：不送', async () => {
      await setup();
      await enterCell(1, 2);
      await press('Enter');
      host.rows = host.rows.filter((r) => r.id !== 'b');
      await render();
      expect(host.commits).toEqual([]);
    });
    it('載入中：留著打好的字，回來時接著改，焦點在輸入框', async () => {
      await setup();
      await edit(1, '77');
      host.state = 'loading';
      await render();
      expect(host.commits).toEqual([]);
      host.state = 'ready';
      await render();
      expect(input()!.value).toBe('77');
      expect(document.activeElement).toBe(input());
      await press('Enter');
      expect(host.commits.map((c) => c.value)).toEqual(['77']);
    });
    it('載入中使用者移到別處：回來時送出，不留著沒人用的輸入框', async () => {
      await setup();
      await edit(1, '77');
      host.state = 'loading';
      await render();
      el.querySelector<HTMLElement>('.before')!.focus();
      host.state = 'ready';
      await render();
      await render();
      expect(host.commits.map((c) => c.value)).toEqual(['77']);
      expect(input()).toBeNull();
    });
    it('換成只看：送出，不留輸入框', async () => {
      await setup();
      await edit(1, '77');
      host.interaction = 'none';
      await render();
      await render();
      expect(host.commits.map((c) => c.value)).toEqual(['77']);
      expect(input()).toBeNull();
    });
    it('沒存成的值：格子變成不能改、或整張表變成只看，就顯示頁面給的值', async () => {
      await setup({ reply: '不行' });
      await edit(0, '777');
      el.querySelector<HTMLElement>('.before')!.focus();
      await render();
      expect(host.commits.length).toBe(1);
      expect(cell(0, 2).textContent).toContain('777');
      expect(cell(0, 2).querySelector('.dt-error')).not.toBeNull();
      host.extra = { lockedReason: '已結案' };
      host.rows = [...host.rows];
      await render();
      expect(cell(0, 2).textContent).toContain('1,200');
      expect(cell(0, 2).querySelector('.dt-error')).toBeNull();
      host.extra = {};
      host.rows = [...host.rows];
      await render();
      expect(cell(0, 2).textContent).toContain('1,200');
    });
    it('存檔時頁面把焦點移走（例如跳出視窗）：不搶回來', async () => {
      await setup();
      await edit(1, '77');
      const before = el.querySelector<HTMLElement>('.before')!;
      host.onCommit = (e) => { before.focus(); e.complete(); };
      await press('Enter');
      expect(document.activeElement).toBe(before);
    });
  });

  describe('沒有列可停', () => {
    const none = (): void => { host.columns = host.columns.map((c) => ({ ...c, sortable: false })); };
    it('載入中：停留點和焦點都不在骨架上，方向鍵不會跑進去；回來時回到原本那一格', async () => {
      await setup();
      await enterCell(1, 2);
      host.state = 'loading';
      await render();
      const body = el.querySelector('tbody')!;
      expect(body.contains(document.activeElement)).toBeFalse();
      expect(body.querySelector('[tabindex="0"]')).toBeNull();
      expect(document.activeElement!.closest('th')!.dataset['dtCol']).toBe('name');
      host.state = 'ready';
      await render();
      expect(document.activeElement).toBe(cell(1, 2));
    });
    for (const state of ['empty', 'error'] as const) {
      it(`${state}：跳過停用的全選框，停在能排序的欄名；資料回來時回到原本那一格`, async () => {
        await setup();
        await enterCell(1, 2);
        host.state = state;
        await render();
        expect(stops().map((e) => e.closest<HTMLElement>('th')?.dataset['dtCol'])).toEqual(['name']);
        expect(document.activeElement).toBe(stops()[0]);
        host.state = 'ready';
        await render();
        expect(document.activeElement).toBe(cell(1, 2));
      });
    }
    it('沒有能停的欄名：先停外框，回來時回到原本那一格', async () => {
      await setup();
      none();
      await render();
      await enterCell(1, 2);
      host.state = 'loading';
      await render();
      expect(document.activeElement).toBe(el.querySelector('.dt-scroller'));
      host.state = 'ready';
      await render();
      expect(document.activeElement).toBe(cell(1, 2));
    });
    it('這段時間使用者自己按了欄名：回來時留在欄名', async () => {
      await setup();
      await enterCell(1, 2);
      host.state = 'loading';
      await render();
      const head = document.activeElement;
      await press('Enter');
      host.state = 'ready';
      await render();
      expect(document.activeElement).toBe(head);
    });
    it('停著的欄名被拿掉：停留點回到列上', async () => {
      await setup();
      none();
      host.selectable = false;
      await render();
      el.querySelector<HTMLElement>('th[data-dt-col="more"]')!.focus();
      await render();
      host.columns = host.columns.slice(0, 3);
      await render();
      expect(stops()).toEqual([row(0)]);
    });
  });

  describe('連續選取的起點', () => {
    const down = (): Promise<KeyboardEvent> => press('ArrowDown', { shiftKey: true });
    const picked = (): string[] => [...host.selected].sort();
    it('取消選取之後，從現在這一列重新起算', async () => {
      await setup();
      await focusRow(0);
      await down();
      expect(picked()).toEqual(['a', 'b']);
      Array.from(el.querySelectorAll<HTMLElement>('.dt-batch button')).pop()!.click();
      await render();
      expect(document.activeElement).toBe(row(1));
      await down();
      expect(picked()).toEqual(['b', 'c']);
    });
    it('頁面清掉選取、用滑鼠換到別列、資料重排：都重新起算', async () => {
      await setup();
      await focusRow(0);
      await down();
      host.selected = [];
      await render();
      await down();
      expect(picked()).toEqual(['b', 'c']);

      host.selected = [];
      await render();
      await focusRow(0);
      await down();
      // 接著點最後一列往上選：從那一列起算，不是從第一列
      await focusRow(2);
      await press('ArrowUp', { shiftKey: true });
      expect(picked()).toEqual(['a', 'b', 'c']);

      await focusRow(1);
      host.rows = [host.rows[2], host.rows[1], host.rows[0]];
      await render();
      expect(document.activeElement).toBe(row(1));
      host.selected = [];
      await render();
      await down();
      expect(picked()).toEqual(['a', 'b']);
    });
  });

  it('連續選取時頁面每次都給新的陣列：往回走照樣退掉', async () => {
    await setup();
    await focusRow(0);
    for (const key of ['ArrowDown', 'ArrowDown', 'ArrowUp']) {
      await press(key, { shiftKey: true });
      host.rows = [...host.rows];
      await render();
    }
    expect([...host.selected].sort()).toEqual(['a', 'b']);
  });

  describe('規格的鍵盤表', () => {
    it('F2 打開輸入框；整列按 → 進格子', async () => {
      await setup();
      await focusRow();
      await press('ArrowRight');
      expect(document.activeElement).toBe(cell(0, 1));
      await enterCell(0, 2);
      await press('F2');
      expect(input()!.value).toBe('1200');
    });
    it('Shift+Enter 存好移到上一個能改的，Shift+Tab 移到左邊', async () => {
      await setup();
      await edit(1, '5');
      await press('Enter', { shiftKey: true });
      expect(document.activeElement).toBe(cell(0, 2));
      await edit(1, '6');
      await press('Tab', { shiftKey: true });
      expect(document.activeElement).toBe(cell(1, 1));
      expect(host.commits.map((c) => c.value)).toEqual(['5', '6']);
    });
    for (const [kind, popup] of [['popover', 'dialog'], ['menu', 'menu']] as const) {
      it(`${kind}：Enter 和空白鍵都會開`, async () => {
        await setup({ extra: { kind } });
        expect(cell(0, 2).getAttribute('aria-haspopup')).toBe(popup);
        await enterCell(0, 2);
        await press(' ');
        await press('Enter');
        expect(host.cellActions.map((a) => a.trigger)).toEqual(['space', 'enter']);
      });
    }
    it('文字欄直接打字：打開並選取原本的字，第一個鍵不輸入（注音才接得上）', async () => {
      await setup({ extra: { inputType: 'text', text: '原本' } });
      await enterCell(0, 2);
      expect((await press('j')).defaultPrevented).toBeTrue();
      expect(input()!.value).toBe('原本');
      expect([input()!.selectionStart, input()!.selectionEnd]).toEqual([0, 2]);
    });
  });

  it('點到別的地方才送、頁面當場說失敗：值和原因都留在格子上，焦點不搶回來', async () => {
    await setup({ reply: '不行' });
    await edit(1, '9');
    const before = el.querySelector<HTMLElement>('.before')!;
    before.focus();
    await render();
    expect(document.activeElement).toBe(before);
    expect(cell(1, 2).textContent).toContain('9');
    expect(cell(1, 2).querySelector('.dt-error')).not.toBeNull();
    expect(live()).toBe('乙 數量，儲存失敗：不行');
  });

  describe('頁面在事件裡當場回報失敗', () => {
    const outside = (): HTMLElement => el.querySelector<HTMLElement>('.before')!;
    const failNow = (then: () => void = () => undefined): void => {
      host.onCommit = (e) => { host.commits.push(e); then(); e.complete('不行'); };
    };
    it('頁面同時把焦點移走：只送一次，錯誤留在格子上，不搶焦點', async () => {
      await setup();
      failNow(() => outside().focus());
      await edit(1, '77');
      const enter = press('Enter');
      // 當下就關，不等下一次畫面更新
      expect(input()).toBeNull();
      await enter;
      await render();
      await render();
      expect(host.commits.length).toBe(1);
      expect(input()).toBeNull();
      expect(cell(1, 2).querySelector('.dt-error')).not.toBeNull();
      expect(cell(1, 2).textContent).toContain('77');
      expect(document.activeElement).toBe(outside());
    });
    it('失敗後那一列不見：不再送一次；回來時值和錯誤都在', async () => {
      await setup();
      failNow();
      await edit(1, '77');
      await press('Enter');
      const all = host.rows;
      host.rows = [all[0], all[2]];
      await render();
      await render();
      expect(host.commits.length).toBe(1);
      host.rows = all;
      await render();
      expect(host.commits.length).toBe(1);
      expect(cell(1, 2).textContent).toContain('77');
      expect(cell(1, 2).querySelector('.dt-error')).not.toBeNull();
    });
    it('失敗後沒再改就離開：不再送一次；改了才送', async () => {
      await setup();
      failNow();
      await edit(1, '77');
      await press('Enter');
      outside().focus();
      await render();
      expect(host.commits.length).toBe(1);
      expect(cell(1, 2).querySelector('.dt-error')).not.toBeNull();
      await enterCell(1, 2);
      await press('Enter');
      expect(input()!.value).toBe('77');
      outside().focus();
      await render();
      expect(host.commits.length).toBe(1);
      await edit(1, '78');
      outside().focus();
      await render();
      expect(host.commits.map((c) => c.value)).toEqual(['77', '78']);
    });
    it('編輯中換成只看：不留紅框，顯示頁面的值，焦點不掉到頁面上', async () => {
      await setup();
      failNow();
      await edit(1, '77');
      host.interaction = 'none';
      await render();
      await render();
      expect(host.commits.length).toBe(1);
      expect(el.querySelector('.dt-error')).toBeNull();
      expect(cell(1, 2).textContent!.trim()).toBe('2');
      expect(el.querySelector('app-data-table')!.contains(document.activeElement)).toBeTrue();
    });
    for (const how of ['點別的地方', '按 Enter']) {
      it(`編輯中那一格被鎖住，${how}送出失敗：拿掉沒存成的值`, async () => {
        await setup();
        failNow();
        await edit(0, '77');
        host.extra = { lockedReason: '已結案' };
        host.rows = [...host.rows];
        await render();
        if (how === '按 Enter') await press('Enter');
        else outside().focus();
        await render();
        expect(host.commits.length).toBe(1);
        expect(input()).toBeNull();
        expect(el.querySelector('.dt-error')).toBeNull();
        expect(cell(0, 2).textContent).toContain('1,200');
        expect(live()).toBe('甲 數量，儲存失敗：不行');
      });
    }
  });

  it('換排序後，錯誤提示跟著原本那一列', async () => {
    await setup({ reply: '不行' });
    await edit(1, '9');
    el.querySelector<HTMLElement>('.before')!.focus();
    await render();
    const tip = (): DOMRect => document.querySelector('app-form-error-portal')!.getBoundingClientRect();
    const gap = (): number => Math.round(tip().top - el.querySelector('.dt-error')!.getBoundingClientRect().top);
    const frames = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
    await frames();
    // 等進場動畫和定位服務自己的第一次重算都結束，之後的移動才是表格叫的
    await new Promise((r) => setTimeout(r, 500));
    const [top, was] = [tip().top, gap()];
    host.rows = [host.rows[0], host.rows[2], host.rows[1]];
    await render();
    await frames();
    expect(tip().top).toBeGreaterThan(top + 20);
    // 進場動畫會差幾 px
    expect(Math.abs(gap() - was)).toBeLessThan(6);
  });

  describe('截斷的字', () => {
    const long = '這是一段很長很長很長的名稱';
    const columns: DataTableColumn<Row>[] = [
      { key: 'name', label: '名稱', maxWidth: 4, cell: () => ({ text: long }) },
      { key: 'sub', label: '補充', maxWidth: 4, cell: () => ({ text: '短', subText: `二${long}` }) },
      { key: 'lock', label: '鎖住', maxWidth: 4, cell: () => ({ text: `三${long}`, lockedReason: '已結案' }) },
      { key: 'ok', label: '沒截斷', maxWidth: 30, cell: () => ({ text: '短', lockedReason: '已結案' }) },
    ];
    const frame = (): Promise<void> => new Promise((r) => setTimeout(r, 60));
    it('不多一個 Tab 停留點；從只看換過來也一樣，換回去才有', async () => {
      await setup({ columns, interaction: 'none', selectable: false });
      await frame();
      expect(el.querySelectorAll('.dt-text--clip[tabindex="0"]').length).toBeGreaterThan(0);
      for (const mode of ['cell', 'row'] as const) {
        host.interaction = mode;
        await render();
        await frame();
        expect(stops()).toEqual([row(0)]);
        expect(el.querySelector('.dt-scroller')!.getAttribute('role')).toBeNull();
      }
      host.interaction = 'none';
      await render();
      await frame();
      expect(el.querySelectorAll('.dt-text--clip[tabindex="0"]').length).toBeGreaterThan(0);
    });
    it('整列模式：停到一列時，提示有這一列全部被截斷的字；換列就換', async () => {
      await setup({ columns, interaction: 'row' });
      await focusRow(0);
      expect(row(0).querySelectorAll('.dt-tip').length).toBe(1);
      expect(row(0).querySelector('.dt-sr[id]')!.textContent).toBe(`${long}｜二${long}｜三${long}`);
      await press('ArrowDown');
      expect(row(0).querySelector('.dt-tip')).toBeNull();
      expect(row(1).querySelector('.dt-tip')).not.toBeNull();
    });
    it('滑過別的格子：焦點那格的全文還在；離開再滑回來，全文也在', async () => {
      await setup({ columns });
      await enterCell(0, 0);
      const full = (r: number, c: number): string | undefined => cell(r, c).querySelector('.dt-sr[id]')?.textContent ?? undefined;
      const over = async (r: number, c: number): Promise<void> => {
        cell(r, c).querySelector('.dt-text')!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
        await render();
      };
      expect(full(0, 0)).toBe(long);
      await over(0, 2);
      expect(full(0, 2)).toBe(`三${long}｜已結案`);
      expect(full(0, 0)).toBe(long);
      // 焦點移到別格，滑鼠沒動
      await enterCell(1, 0);
      expect(full(0, 2)).toBe(`三${long}｜已結案`);
      await over(1, 2);
      await over(0, 2);
      expect(full(0, 2)).toBe(`三${long}｜已結案`);
      expect(full(1, 0)).toBe(long);
    });
    it('內容換短了：全文跟著拿掉；換成別的長字就跟著換', async () => {
      const text = { focus: long, hover: long };
      const live = columns.map((c) => c.key === 'name' ? { ...c, cell: () => ({ text: text.focus }) }
        : c.key === 'lock' ? { ...c, cell: () => ({ text: text.hover, lockedReason: '已結案' }) } : c);
      await setup({ columns: live });
      await enterCell(0, 0);
      cell(0, 2).querySelector('.dt-text')!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      await render();
      const tip = (c: number): string | undefined => cell(0, c).querySelector('.dt-sr[id]')?.textContent ?? undefined;
      expect([tip(0), tip(2)]).toEqual([long, `${long}｜已結案`]);
      const change = async (focus: string, hover: string): Promise<void> => {
        Object.assign(text, { focus, hover });
        host.rows = [...host.rows];
        await render();
        await render();
      };
      await change(`新${long}`, `新${long}`);
      expect([tip(0), tip(2)]).toEqual([`新${long}`, `新${long}｜已結案`]);
      await change('短', '短');
      expect([tip(0), tip(2)]).toEqual([undefined, '已結案']);
    });
    it('整列模式：用滑鼠點的不顯示整列的全文', async () => {
      await setup({ columns, interaction: 'row' });
      document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' }));
      await focusRow(0);
      expect(row(0).querySelector('.dt-tip')).toBeNull();
      await press('ArrowDown');
      expect(row(1).querySelector('.dt-tip')).not.toBeNull();
    });
    it('不能改又截斷：只有一個提示，全文和原因都有；沒截斷就只有原因', async () => {
      await setup({ columns });
      cell(0, 2).querySelector('.dt-text')!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      await render();
      expect(cell(0, 2).querySelector('.dt-sr[id]')!.textContent).toBe(`三${long}｜已結案`);
      await enterCell(0, 3);
      expect(cell(0, 3).querySelector('.dt-sr[id]')!.textContent).toBe('已結案');
    });
  });

  it('借放在欄名的焦點：使用者移走又自己點回來，之後不再被拉走', async () => {
    await setup();
    await enterCell(1, 2);
    host.state = 'loading';
    await render();
    const head = el.querySelector<HTMLElement>('th[data-dt-col=name] button')!;
    expect(document.activeElement).toBe(head);
    // 移到外面再回來
    el.querySelector<HTMLElement>('.before')!.focus();
    head.focus();
    host.state = 'ready';
    await render();
    expect(document.activeElement).toBe(head);
    // 沒移走，直接點它
    await enterCell(1, 2);
    host.state = 'loading';
    await render();
    head.click();
    host.state = 'ready';
    await render();
    expect(document.activeElement).toBe(head);
  });

  it('在固定定位的視窗裡選取：後面的頁面不捲', async () => {
    await setup();
    const tail = document.createElement('div');
    tail.style.height = '4000px';
    const modal = document.createElement('div');
    modal.style.cssText = 'position:fixed;inset:0;overflow:hidden';
    document.body.append(tail, modal);
    modal.append(el);
    window.scrollTo(0, 500);
    const y = window.scrollY;
    expect(y).toBeGreaterThan(100);
    row(1).querySelector<HTMLElement>('button')!.click();
    await render();
    expect(el.querySelector<HTMLElement>('.dt-batch')!.offsetHeight).toBeGreaterThan(20);
    expect(window.scrollY).toBe(y);
    tail.remove();
    modal.remove();
    window.scrollTo(0, 0);
  });

  it('批次列出現時，外層捲得動就補回來，那一列不會跑掉', async () => {
    await setup();
    const box = document.createElement('div');
    box.style.cssText = 'height:200px;overflow:auto';
    el.replaceWith(box);
    const tail = document.createElement('div');
    tail.style.height = '1000px';
    box.append(el, tail);
    const top = row(1).getBoundingClientRect().top;
    row(1).querySelector<HTMLElement>('button')!.click();
    await render();
    expect(el.querySelector<HTMLElement>('.dt-batch')!.offsetHeight).toBeGreaterThan(20);
    expect(Math.abs(row(1).getBoundingClientRect().top - top)).toBeLessThan(1.5);
    box.replaceWith(el);
  });

  describe('不是使用者選的，批次列出現也不捲畫面', () => {
    let box: HTMLElement;
    /** 表格上面有 300px 的內容，外層捲得動，停在最上面 */
    const open = async (init: Partial<HostComponent>): Promise<void> => {
      fixture = TestBed.createComponent(HostComponent);
      host = fixture.componentInstance;
      Object.assign(host, init);
      el = fixture.nativeElement;
      box = document.createElement('div');
      box.style.cssText = 'height:200px;overflow:auto';
      const above = document.createElement('div');
      above.style.height = '300px';
      const tail = document.createElement('div');
      tail.style.height = '1000px';
      box.append(above, el, tail);
      document.body.append(box);
      fixture.detectChanges();
      await settle();
    };
    const stays = (): void => {
      expect(el.querySelector<HTMLElement>('.dt-batch')!.offsetHeight).toBeGreaterThan(20);
      expect(box.scrollTop).toBe(0);
    };
    afterEach(() => box.remove());

    it('打開時就有選取', async () => {
      await open({ selected: ['a'] });
      stays();
      await render();
      stays();
    });
    it('只看的表格，打開時就有選取', async () => {
      await open({ interaction: 'none', selected: ['a'] });
      stays();
    });
    it('資料到了才出現', async () => {
      await open({ state: 'loading', selected: ['a'] });
      host.state = 'ready';
      await render();
      stays();
    });
    it('頁面改選取', async () => {
      await open({});
      host.selected = ['a'];
      await render();
      stays();
    });
    it('原本藏著，後來才顯示', async () => {
      await open({ selected: ['a'] });
      el.style.display = 'none';
      await render();
      el.style.display = '';
      await render();
      stays();
    });
    it('表格自己捲的（固定高度、60 列）', async () => {
      await open({ selected: ['r1'], rows: Array.from({ length: 60 }, (_, i) => ({ id: `r${i}`, name: `列${i}`, qty: '1' })) });
      el.querySelector<HTMLElement>('app-data-table')!.style.height = '200px';
      await render();
      host.rows = [...host.rows];
      await render();
      expect(el.querySelector('.dt-scroller')!.scrollTop).toBe(0);
      stays();
    });
    it('批次列因為變窄折成兩行，之後畫面更新', async () => {
      await open({ actions: [{ key: 'a', label: '標記完成', count: 2 }, { key: 'b', label: '改交件日期', count: 2 }], selected: ['a'] });
      const batch = el.querySelector<HTMLElement>('.dt-batch')!;
      const h = batch.offsetHeight;
      box.scrollTop = 250;
      el.style.width = '230px';
      expect(batch.offsetHeight).toBeGreaterThan(h);
      const y = box.scrollTop;
      host.rows = [...host.rows];
      await render();
      expect(box.scrollTop).toBe(y);
    });
    it('後來才打開選取', async () => {
      await open({ selectable: false, selected: ['a'] });
      host.selectable = true;
      await render();
      stays();
    });
  });

  it('只看的表格按「取消選取」：焦點到全選框，不掉到頁面上', async () => {
    await setup({ interaction: 'none', selected: ['a'] });
    // Safari 用滑鼠按按鈕不給焦點
    (document.activeElement as HTMLElement).blur();
    Array.from(el.querySelectorAll<HTMLElement>('.dt-batch button')).pop()!.click();
    await render();
    expect(document.activeElement).toBe(el.querySelector('thead [data-dt-select] button'));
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

  it('輸入框有還原鈕：儲存失敗時按了回到原本的值，焦點在那一格', async () => {
    await setup({ reply: '不行' });
    await edit(0, '9');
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
