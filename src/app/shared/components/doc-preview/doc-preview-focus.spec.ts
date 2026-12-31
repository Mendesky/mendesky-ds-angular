import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { REMOVE_STYLES_ON_COMPONENT_DESTROY } from '@angular/platform-browser';
import { ModalShellComponent } from '../modal-shell/modal-shell.component';
import { DocPreviewComponent, DocPreviewItem } from './doc-preview.component';

const IMG = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"/>');
const files = (...names: string[]): DocPreviewItem[] =>
  names.map((name) => ({ name, url: `${IMG}#${name}`, mimeType: 'image/svg+xml' }));

@Component({
  standalone: true,
  imports: [DocPreviewComponent, ModalShellComponent],
  template: `
    @if (opener()) { <button id="opener">檢視</button> }
    <button id="other">別的按鈕</button>
    @if (docs()) {
      <app-doc-preview [docs]="docs()!" [startIndex]="start()" (closed)="docs.set(null)"></app-doc-preview>
    }
    @if (second()) {
      <app-doc-preview [docs]="second()!" (closed)="second.set(null)"></app-doc-preview>
    }
    @if (above()) {
      <app-modal-shell [isOpen]="true" ariaLabel="上面的視窗"><button id="in-shell">確定</button></app-modal-shell>
    }
  `,
})
class HostComponent {
  readonly opener = signal(true);
  readonly docs = signal<DocPreviewItem[] | null>(null);
  readonly second = signal<DocPreviewItem[] | null>(null);
  readonly start = signal(0);
  readonly above = signal(false);
}

describe('DocPreviewComponent — 鍵盤焦點', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;

  const LIVE = '.doc-preview-overlay:not(.ds-overlay-leaving)';
  const find = (sel: string) => document.querySelector<HTMLElement>(sel)!;
  const button = (label: string) => find(`${LIVE} button[aria-label="${label}"]`) as HTMLButtonElement;
  const update = async () => { fixture.detectChanges(); await Promise.resolve(); await Promise.resolve(); };
  const press = async (key: string) => {
    (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    await update();
  };
  const open = async (docs = files('1', '2', '3'), start = 0) => {
    find('#opener').focus();
    host.start.set(start);
    host.docs.set(docs);
    await update();
  };

  function create(keepStyles = true): void {
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: keepStyles ? [{ provide: REMOVE_STYLES_ON_COMPONENT_DESTROY, useValue: false }] : [],
    });
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
  }

  // 淡出的 0.3 秒內會攔 Esc。用假時鐘走完，才不會攔到下一條測試的 Esc
  beforeEach(() => jasmine.clock().install());

  afterEach(async () => {
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape' }));
    fixture.destroy();
    await Promise.resolve();
    await Promise.resolve();
    jasmine.clock().tick(1000);
    jasmine.clock().uninstall();
    document.querySelectorAll('.doc-preview-overlay').forEach((el) => el.remove());
  });

  it('外框是對話視窗，名稱是目前這一份的檔名；換一份跟著換', async () => {
    create();
    await open(files('合照.png', '收據.png'));
    const dialog = find(LIVE);
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-label')).toBe('合照.png');
    await press('ArrowRight');
    expect(dialog.getAttribute('aria-label')).toBe('收據.png');
  });

  it('打開後焦點移到文件內容', async () => {
    create();
    await open();
    expect(document.activeElement).toBe(find('.doc-preview-viewport'));
  });

  it('走到頭尾的焦點攔截點，會繞回檢視視窗裡的另一端', async () => {
    create();
    await open();
    const anchors = document.querySelectorAll<HTMLElement>('app-doc-preview .cdk-focus-trap-anchor');
    expect(anchors.length).toBe(2);
    anchors[1].focus();
    expect(document.activeElement).withContext('從最後一顆再往後').toBe(find('.doc-preview-viewport'));
    anchors[0].focus();
    expect(document.activeElement).withContext('從第一個再往前').toBe(button('下載文件'));
  });

  for (const keepStyles of [true, false]) {
    it(`按 Esc 關閉：焦點當場回到打開它的按鈕（${keepStyles ? '有' : '沒有'}淡出）`, async () => {
      create(keepStyles);
      await open();
      button('下載文件').focus();
      await press('Escape');
      expect(!!document.querySelector('.ds-overlay-leaving')).withContext('前提：淡出中').toBe(keepStyles);
      expect(document.activeElement).toBe(find('#opener'));
    });
  }

  it('點背景關閉：焦點也回到打開它的按鈕', async () => {
    create();
    await open();
    (document.activeElement as HTMLElement).blur(); // 按在背景上，瀏覽器會把焦點放回 body
    find(LIVE).click();
    await update();
    expect(document.activeElement).toBe(find('#opener'));
  });

  it('打開它的按鈕已經不在頁面上：照常關閉，不報錯', async () => {
    create();
    await open();
    host.opener.set(false);
    await update();
    await press('Escape');
    expect(document.querySelector(LIVE)).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });

  it('關閉時焦點已經在別的地方：不搶回來', async () => {
    create();
    await open();
    find('#other').focus();
    host.docs.set(null);
    await update();
    expect(document.activeElement).toBe(find('#other'));
  });

  it('淡出途中打開另一份：焦點進到新的這一份，關閉後還是回到原本的按鈕', async () => {
    create();
    await open();
    await press('Escape');
    expect(document.querySelector('.ds-overlay-leaving')).withContext('前提：淡出中').not.toBeNull();
    host.docs.set(files('另一份'));
    await update();
    expect(document.activeElement).toBe(find(`${LIVE} .doc-preview-viewport`));
    await press('Escape');
    expect(document.activeElement).toBe(find('#opener'));
  });

  it('同一輪關掉一個、打開另一個：關閉後還是回到原本的按鈕', async () => {
    create();
    await open();
    host.docs.set(null);
    host.second.set(files('另一個'));
    await update();
    expect(document.activeElement).toBe(find(`${LIVE} .doc-preview-viewport`));
    await press('Escape');
    expect(document.activeElement).toBe(find('#opener'));
  });

  it('同一輪上面又打開別的視窗：不把焦點搶進來', async () => {
    create();
    host.above.set(true);
    await open();
    expect(document.activeElement).toBe(find('#opener'));
  });

  for (const [end, key, start, pressed] of [
    ['最後一份', '按「下一份」', 1, '下一份文件'],
    ['第一份', '按「上一份」', 1, '上一份文件'],
  ] as const) {
    it(`${key}到${end}，那顆按鈕停用：焦點移到文件內容，不掉出去`, async () => {
      create();
      await open(files('1', '2', '3'), start);
      button(pressed).focus();
      button(pressed).click();
      await update();
      expect(button(pressed).disabled).toBeTrue();
      expect(document.activeElement).toBe(find('.doc-preview-viewport'));
    });
  }

  it('只有兩份：兩顆按鈕同時互換停用，焦點移到文件內容', async () => {
    create();
    await open(files('1', '2'));
    button('下一份文件').focus();
    button('下一份文件').click();
    await update();
    expect(document.activeElement).toBe(find('.doc-preview-viewport'));
  });

  it('焦點在「下一份」時用方向鍵換到最後一份：焦點也移到文件內容', async () => {
    create();
    await open(files('1', '2', '3'), 1);
    button('下一份文件').focus();
    await press('ArrowRight');
    expect(document.activeElement).toBe(find('.doc-preview-viewport'));
  });

  it('焦點在文件內容時換份：焦點留在原處', async () => {
    create();
    await open();
    await press('ArrowRight');
    expect(document.activeElement).toBe(find('.doc-preview-viewport'));
  });
});
