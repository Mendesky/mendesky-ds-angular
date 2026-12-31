import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DocPreviewComponent, DocPreviewItem } from '../doc-preview/doc-preview.component';
import { ModalShellComponent } from './modal-shell.component';

const DOCS: DocPreviewItem[] = [{ name: '1', url: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg"/%3E', mimeType: 'image/svg+xml' }];

@Component({
  standalone: true,
  imports: [ModalShellComponent, DocPreviewComponent],
  template: `
    <button id="page">頁面上的按鈕</button>
    <button id="other">別的按鈕</button>
    @if (exists()) {
      <app-modal-shell [isOpen]="lower()" ariaLabel="下面"><button id="first">刪除</button><button id="view">檢視</button></app-modal-shell>
    }
    <app-modal-shell [isOpen]="upper()" ariaLabel="上面"><button id="upper">確定</button></app-modal-shell>
    @if (preview()) { <app-doc-preview [docs]="docs" (closed)="preview.set(false)"></app-doc-preview> }
  `,
})
class HostComponent {
  readonly docs = DOCS;
  readonly exists = signal(true);
  readonly lower = signal(false);
  readonly upper = signal(false);
  readonly preview = signal(false);
}

describe('ModalShellComponent — 焦點移進來、還回去', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  const find = (sel: string) => document.querySelector<HTMLElement>(sel)!;
  const update = async () => { fixture.detectChanges(); for (let i = 0; i < 4; i++) await Promise.resolve(); };
  const tick = async (ms: number) => { jasmine.clock().tick(ms); await update(); };
  const viewport = () => find('.doc-preview-overlay:not(.ds-overlay-leaving) .doc-preview-viewport');

  beforeEach(async () => {
    jasmine.clock().install();
    TestBed.configureTestingModule({ imports: [HostComponent] });
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    await update();
    find('#page').focus();
  });

  afterEach(() => {
    fixture.destroy();
    jasmine.clock().tick(1000);
    jasmine.clock().uninstall();
    document.querySelectorAll('.doc-preview-overlay').forEach((el) => el.remove());
  });

  it('進場播完焦點移到卡片第一顆；關閉、退場播完還給打開前的按鈕', async () => {
    host.lower.set(true);
    await update();
    await tick(449);
    expect(document.activeElement).toBe(find('#page'));
    await tick(1);
    expect(document.activeElement).toBe(find('#first'));
    host.lower.set(false);
    await update();
    await tick(450);
    expect(document.activeElement).toBe(find('#page'));
  });

  it('退場途中使用者把焦點移到別的按鈕：不搶回來', async () => {
    host.lower.set(true);
    await update();
    await tick(450);
    host.lower.set(false);
    await update();
    find('#other').focus();
    await tick(450);
    expect(document.activeElement).toBe(find('#other'));
  });

  it('整個外殼直接被拿掉：焦點也還回去', async () => {
    host.lower.set(true);
    await update();
    await tick(450);
    host.exists.set(false);
    await update();
    expect(document.activeElement).toBe(find('#page'));
  });

  it('進場途中就從裡面打開檔案檢視：進場播完不搶焦點，關閉檢視後回到「檢視」', async () => {
    host.lower.set(true);
    await update();
    await tick(200);
    find('#view').focus();
    host.preview.set(true);
    await update();
    expect(document.activeElement).withContext('前提').toBe(viewport());
    await tick(1000);
    expect(document.activeElement).toBe(viewport());
    host.preview.set(false);
    await update();
    expect(document.activeElement).toBe(find('#view'));
    await tick(1000);
    expect(document.activeElement).withContext('之後也不跳到第一顆').toBe(find('#view'));
  });

  it('外殼和檔案檢視同一輪打開：關閉檢視後，焦點移進外殼、不留在頁面上', async () => {
    host.lower.set(true);
    host.preview.set(true);
    await update();
    await tick(1000);
    expect(document.activeElement).toBe(viewport());
    host.preview.set(false);
    await update();
    await tick(450);
    expect(document.activeElement).toBe(find('#first'));
    host.lower.set(false);
    await update();
    await tick(450);
    expect(document.activeElement).toBe(find('#page'));
  });

  it('關閉外殼、同一輪打開檔案檢視：退場播完不把焦點搶回去', async () => {
    host.lower.set(true);
    await update();
    await tick(450);
    host.lower.set(false);
    host.preview.set(true);
    await update();
    expect(document.activeElement).withContext('前提').toBe(viewport());
    await tick(1000);
    expect(document.activeElement).toBe(viewport());
  });

  it('兩層外殼接連打開：焦點在上面那層；依序關閉，焦點一層一層還回去', async () => {
    host.lower.set(true);
    await update();
    await tick(100);
    host.upper.set(true);
    await update();
    await tick(350);
    await tick(100);
    expect(document.activeElement).toBe(find('#upper'));
    host.upper.set(false);
    await update();
    await tick(450);
    expect(document.activeElement).toBe(find('#first'));
    host.lower.set(false);
    await update();
    await tick(450);
    expect(document.activeElement).toBe(find('#page'));
  });
});
