import { Component, ElementRef, ViewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalShellComponent } from './modal-shell.component';
import { SelectComponent } from '../select/select.component';
import { PortalPositioningService } from '../../services/portal-positioning.service';

/**
 * 淡出期間攔下卡片裡的鍵盤（2026-12-09）。
 *
 * Bug：關閉後卡片還要淡出 0.45 秒，內容停在關閉當下、焦點也還在卡片裡。退場 class 只有 pointer-events:none，
 * 擋得住滑鼠、擋不住鍵盤：按 Esc 取消後馬上按 Enter，卡片裡的 Enter 處理照樣送出（例如表單的送出），
 * 冒泡到頁面還會觸發頁面的單鍵快速鍵（例如選到清單裡的一項時，Enter 打開那一項的選單）。
 *
 * 修法：淡出期間在外殼 host 的 capture 階段攔下按鍵。焦點不動（不觸發 blur），淡出結束時照 cdkTrapFocus 原本的方式還焦點。
 */
@Component({
  standalone: true,
  imports: [ModalShellComponent, SelectComponent],
  template: `
    <button class="opener" type="button">開窗</button>
    <button class="outside" type="button" (keydown)="outsideKeys.push($event.key)">頁面上的按鈕</button>
    <app-modal-shell [isOpen]="open" ariaLabel="測試視窗" (escapePress)="open = false">
      <input class="field" (keydown)="fieldKeys.push($event.key)" (blur)="blurs = blurs + 1" />
      <button class="inside" type="button" (keyup)="insideKeyups.push($event.key)">裡面的按鈕</button>
      <app-select class="sel" [options]="options"></app-select>
    </app-modal-shell>
  `,
})
class LeaveKeysHostComponent {
  @ViewChild(SelectComponent) select!: SelectComponent;
  open = false;
  fieldKeys: string[] = [];
  outsideKeys: string[] = [];
  insideKeyups: string[] = [];
  blurs = 0;
  options = [{ value: 'a', label: '選項甲' }, { value: 'b', label: '選項乙' }];
}

describe('ModalShellComponent — 淡出期間攔下卡片裡的鍵盤', () => {
  let fixture: ComponentFixture<LeaveKeysHostComponent>;
  let host: LeaveKeysHostComponent;
  /** 頁面層級的快速鍵（掛在 document、冒泡階段） */
  let documentKeys: string[];
  const onDocumentKey = (e: KeyboardEvent) => documentKeys.push(e.key);

  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;
  const card = () => document.querySelector('.modal-card') as HTMLElement | null;

  /** 對目前有焦點的元素按一個鍵（跟真的鍵盤一樣，送到 document.activeElement），回傳事件 */
  function press(key: string, init: KeyboardEventInit = {}, type: 'keydown' | 'keyup' = 'keydown'): KeyboardEvent {
    const e = new KeyboardEvent(type, { key, bubbles: true, cancelable: true, ...init });
    ((document.activeElement ?? document.body) as HTMLElement).dispatchEvent(e);
    return e;
  }

  function setOpen(open: boolean): void {
    host.open = open;
    fixture.detectChanges();
  }

  /** 焦點在開窗鈕上打開，等滿 0.45 秒（cdkTrapFocus 記下開窗鈕），再把焦點放進輸入框 */
  async function openFully(): Promise<void> {
    $('.opener').focus();
    setOpen(true);
    await wait(500);
    fixture.detectChanges();
    $<HTMLInputElement>('.field').focus();
    expect(document.activeElement).withContext('前提：焦點在卡片裡的輸入框').toBe($('.field'));
  }

  /** 關閉，並確認卡片還在、帶退場 class（不然後面在比對空畫面） */
  function closeAndExpectLeaving(): void {
    setOpen(false);
    expect(card()).withContext('淡出期間卡片要還在').not.toBeNull();
    expect(card()!.classList).toContain('modal-card--leaving');
  }

  beforeEach(async () => {
    documentKeys = [];
    document.addEventListener('keydown', onDocumentKey);
    await TestBed.configureTestingModule({ imports: [LeaveKeysHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(LeaveKeysHostComponent);
    host = fixture.componentInstance;
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  });

  afterEach(() => {
    document.removeEventListener('keydown', onDocumentKey);
    fixture.destroy();
    fixture.nativeElement.remove();
  });

  it('前提：開著時，輸入框和頁面都收得到按鍵', async () => {
    await openFully();
    const e = press('Enter');
    expect(host.fieldKeys).toEqual(['Enter']);
    expect(documentKeys).toEqual(['Enter']);
    expect(e.defaultPrevented).toBeFalse();
  });

  it('淡出中：Enter、空白、Tab、字元、方向鍵、Esc、Backspace 都到不了輸入框和頁面，也不生效', async () => {
    await openFully();
    closeAndExpectLeaving();
    for (const [key, init] of [
      ['Enter', {}], [' ', {}], ['Tab', {}], ['Tab', { shiftKey: true }], ['a', {}],
      ['ArrowDown', {}], ['Escape', {}], ['Backspace', {}], ['Delete', {}],
    ] as const) {
      const e = press(key, init);
      expect(e.defaultPrevented).withContext(`${key} 不生效`).toBeTrue();
    }
    expect(host.fieldKeys).withContext('輸入框收不到').toEqual([]);
    expect(documentKeys).withContext('頁面的快速鍵收不到').toEqual([]);
  });

  it('淡出中：焦點留在原位，不觸發欄位的 blur', async () => {
    await openFully();
    closeAndExpectLeaving();
    press('Tab');
    await wait(100);
    expect(document.activeElement).toBe($('.field'));
    expect(host.blurs).toBe(0);
  });

  it('淡出中：Ctrl／Cmd 組合鍵頁面收不到；會改內容的擋下，其他留給瀏覽器', async () => {
    await openFully();
    closeAndExpectLeaving();
    for (const [key, init] of [
      ['v', { metaKey: true }], ['x', { ctrlKey: true }], ['z', { metaKey: true }],
      ['Z', { metaKey: true, shiftKey: true }], ['y', { ctrlKey: true }],
      ['Backspace', { metaKey: true }], ['Delete', { ctrlKey: true }],
      [' ', { ctrlKey: true }], [' ', { metaKey: true }], ['Enter', { ctrlKey: true }], ['Enter', { metaKey: true }],
    ] as const) {
      expect(press(key, init).defaultPrevented).withContext(`${key} 改內容或按到按鈕，要擋`).toBeTrue();
    }
    for (const [key, init] of [['c', { metaKey: true }], ['r', { ctrlKey: true }], ['k', { metaKey: true }]] as const) {
      expect(press(key, init).defaultPrevented).withContext(`${key} 留給瀏覽器`).toBeFalse();
    }
    expect(host.fieldKeys).toEqual([]);
    expect(documentKeys).toEqual([]);
  });

  it('淡出中：Ctrl＋空白在卡片裡的按鈕上 keyup 也擋下（Chromium、WebKit 會按到原生按鈕）', async () => {
    await openFully();
    $('.inside').focus();
    closeAndExpectLeaving();
    expect(press(' ', { ctrlKey: true }).defaultPrevented).toBeTrue();
    const up = press(' ', { ctrlKey: true }, 'keyup');
    expect(up.defaultPrevented).toBeTrue();
    expect(host.insideKeyups).toEqual([]);
  });

  it('淡出中：macOS 的 Ctrl＋H、D、K、T、O 會改輸入框內容，擋下；其他系統是瀏覽器快速鍵，放行', async () => {
    const platform = spyOnProperty(navigator, 'platform', 'get').and.returnValue('MacIntel');
    await openFully();
    closeAndExpectLeaving();
    for (const key of ['h', 'd', 'k', 't', 'o']) {
      expect(press(key, { ctrlKey: true }).defaultPrevented).withContext(`macOS Ctrl+${key} 要擋`).toBeTrue();
    }
    expect(press('h', { metaKey: true }).defaultPrevented).withContext('Cmd+H 是系統快速鍵，放行').toBeFalse();
    platform.and.returnValue('Win32');
    for (const key of ['h', 'd', 'k', 't', 'o']) {
      expect(press(key, { ctrlKey: true }).defaultPrevented).withContext(`Windows Ctrl+${key} 放行`).toBeFalse();
    }
    expect(host.fieldKeys).toEqual([]);
    expect(documentKeys).toEqual([]);
  });

  it('淡出中：卡片裡的按鈕收不到 keyup（原生按鈕的空白鍵在 keyup 才按下去）', async () => {
    await openFully();
    $('.inside').focus();
    closeAndExpectLeaving();
    const up = press(' ', {}, 'keyup');
    expect(up.defaultPrevented).toBeTrue();
    expect(host.insideKeyups).toEqual([]);
  });

  it('淡出結束：焦點回到開窗鈕，按鍵恢復正常', async () => {
    await openFully();
    setOpen(false);
    await wait(500);
    fixture.detectChanges();
    expect(card()).withContext('淡出結束要移除').toBeNull();
    expect(document.activeElement).withContext('cdkTrapFocus 還給開窗鈕').toBe($('.opener'));
    const e = press('Enter');
    expect(e.defaultPrevented).toBeFalse();
    expect(documentKeys).toEqual(['Enter']);
  });

  it('淡出結束：外殼上的監聽拿掉了，直接對外殼送鍵不會被攔', async () => {
    await openFully();
    const shellEl = document.querySelector('app-modal-shell') as HTMLElement;
    setOpen(false);
    const during = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    shellEl.dispatchEvent(during);
    expect(during.defaultPrevented).withContext('前提：淡出中對外殼送鍵會被攔').toBeTrue();
    await wait(500);
    fixture.detectChanges();
    expect(card()).toBeNull();
    const after = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    shellEl.dispatchEvent(after);
    expect(after.defaultPrevented).withContext('淡出結束後不攔').toBeFalse();
  });

  it('淡出中元件被銷毀：外殼上不留監聽', async () => {
    await openFully();
    const shellEl = document.querySelector('app-modal-shell') as HTMLElement;
    setOpen(false);
    const during = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    shellEl.dispatchEvent(during);
    expect(during.defaultPrevented).withContext('前提：淡出中對外殼送鍵會被攔').toBeTrue();
    fixture.destroy();
    const after = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    shellEl.dispatchEvent(after);
    expect(after.defaultPrevented).withContext('銷毀後不攔').toBeFalse();
  });

  it('關閉時，錨在卡片裡的浮層連同它的子層、孫層一起關，順序是父、子、孫', async () => {
    await openFully();
    const portals = TestBed.inject(PortalPositioningService);
    const made: HTMLElement[] = [];
    const panel = (name: string) => {
      const el = document.createElement('div');
      el.className = `test-panel-${name}`;
      const trigger = document.createElement('button');
      el.appendChild(trigger);
      document.body.appendChild(el);
      made.push(el);
      return { el, trigger };
    };
    const order: string[] = [];
    const parent = panel('parent');
    const child = panel('child');
    const grandchild = panel('grandchild');
    // 倒著建立：子層、孫層的錨點要等上一層確定要關，才認得出來
    portals.attach(new ElementRef(child.trigger), new ElementRef(grandchild.el), { onClose: (r) => order.push(`孫:${r}`) });
    portals.attach(new ElementRef(parent.trigger), new ElementRef(child.el), { onClose: (r) => order.push(`子:${r}`) });
    portals.attach(new ElementRef($('.inside')), new ElementRef(parent.el), { onClose: (r) => order.push(`父:${r}`) });
    try {
      closeAndExpectLeaving();
      expect(order).toEqual(['父:trigger-removed', '子:trigger-removed', '孫:trigger-removed']);
    } finally {
      made.forEach((el) => el.remove());
    }
  });

  it('開不到 0.45 秒就關：淡出結束後焦點在 body', async () => {
    $('.opener').focus();
    setOpen(true);
    await wait(100);
    $<HTMLInputElement>('.field').focus();
    setOpen(false);
    await wait(500);
    fixture.detectChanges();
    expect(card()).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });

  it('開不到 0.45 秒就關、焦點還停在開窗鈕：焦點不動', async () => {
    $('.opener').focus();
    setOpen(true);
    await wait(100);
    setOpen(false);
    await wait(500);
    fixture.detectChanges();
    expect(card()).toBeNull();
    expect(document.activeElement).toBe($('.opener'));
  });

  it('關閉前焦點已在頁面上：頁面上的元素照常收到按鍵', async () => {
    await openFully();
    $('.outside').focus();
    closeAndExpectLeaving();
    const e = press('Enter');
    expect(e.defaultPrevented).toBeFalse();
    expect(host.outsideKeys).toEqual(['Enter']);
    expect(documentKeys).toEqual(['Enter']);
  });

  it('淡出中又打開：輸入框又收得到按鍵', async () => {
    await openFully();
    setOpen(false);
    await wait(100);
    setOpen(true);
    $<HTMLInputElement>('.field').focus();
    const e = press('Enter');
    expect(e.defaultPrevented).toBeFalse();
    expect(host.fieldKeys).toEqual(['Enter']);
    await wait(600);
    fixture.detectChanges();
    expect(card()).withContext('重開後過了舊的 0.45 秒，卡片還在').not.toBeNull();
    press('a');
    expect(host.fieldKeys).toEqual(['Enter', 'a']);
  });

  it('卡片裡的下拉開著時關閉：關閉當下下拉就關掉，淡出結束後也不留在畫面上', async () => {
    await openFully();
    host.select.open();
    fixture.detectChanges();
    await wait(50);
    expect(document.querySelector('.panel-option')).withContext('前提：下拉打開了').not.toBeNull();
    setOpen(false);
    await wait(50);
    fixture.detectChanges();
    expect(card()).withContext('還在淡出').not.toBeNull();
    expect(document.querySelector('.panel-option')).withContext('關閉當下就關掉').toBeNull();
    await wait(650);
    fixture.detectChanges();
    expect(card()).toBeNull();
    expect(document.querySelector('.panel-option')).withContext('淡出結束後下拉不留在畫面上').toBeNull();
  });
});

@Component({
  standalone: true,
  imports: [ModalShellComponent],
  template: `
    <app-modal-shell [isOpen]="outer" ariaLabel="外層視窗" (escapePress)="outer = false">
      <button class="inner-opener" type="button">開內層</button>
      <input class="outer-field" (keydown)="outerKeys.push($event.key)" />
    </app-modal-shell>
    <app-modal-shell [isOpen]="inner" ariaLabel="內層視窗" (escapePress)="inner = false">
      <input class="inner-field" (blur)="innerBlurs = innerBlurs + 1" />
    </app-modal-shell>
  `,
})
class NestedHostComponent {
  outer = false;
  inner = false;
  outerKeys: string[] = [];
  innerBlurs = 0;
}

describe('ModalShellComponent — 巢狀視窗：內層淡出', () => {
  let fixture: ComponentFixture<NestedHostComponent>;
  let host: NestedHostComponent;
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [NestedHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(NestedHostComponent);
    host = fixture.componentInstance;
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    fixture.nativeElement.remove();
  });

  it('內層關閉：淡出中焦點留在內層、不 blur、Esc 不會順便關掉外層；淡出結束焦點回到外層的開窗鈕', async () => {
    host.outer = true;
    fixture.detectChanges();
    await wait(500);
    $('.inner-opener').focus();
    host.inner = true;
    fixture.detectChanges();
    await wait(500);
    fixture.detectChanges();
    $<HTMLInputElement>('.inner-field').focus();

    host.inner = false;
    fixture.detectChanges();
    expect(document.activeElement).withContext('淡出中焦點留在內層').toBe($('.inner-field'));
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(host.outer).withContext('內層淡出中的 Esc 攔在內層，外層還開著').toBeTrue();
    expect(host.innerBlurs).toBe(0);

    await wait(500);
    fixture.detectChanges();
    expect(document.activeElement).withContext('焦點回到外層卡片裡的開窗鈕').toBe($('.inner-opener'));
    $<HTMLInputElement>('.outer-field').focus();
    const k = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
    $('.outer-field').dispatchEvent(k);
    expect(host.outerKeys).withContext('外層照常收到按鍵').toEqual(['a']);
    expect(k.defaultPrevented).toBeFalse();
  });
});
