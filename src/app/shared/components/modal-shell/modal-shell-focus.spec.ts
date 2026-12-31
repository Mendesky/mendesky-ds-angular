import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgTemplateOutlet } from '@angular/common';
import { DialogComponent } from '../dialog/dialog.component';
import { DocPreviewComponent, DocPreviewItem } from '../doc-preview/doc-preview.component';
import { ModalShellComponent } from './modal-shell.component';

const DOCS: DocPreviewItem[] = [{ name: '1', url: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg"/%3E', mimeType: 'image/svg+xml' }];

@Component({
  standalone: true,
  imports: [ModalShellComponent, DocPreviewComponent],
  template: `
    <button id="page">頁面上的按鈕</button>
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

/**
 * 用真的計時器、每個計時器之間都有變更檢查：兩層的退場計時器誰先跑、中間有沒有重新畫，
 * 會決定焦點最後落在哪裡。假時鐘一次推過去，看不出順序的問題。
 */
@Component({
  standalone: true,
  imports: [ModalShellComponent, DocPreviewComponent, DialogComponent, NgTemplateOutlet],
  template: `
    <button id="page">頁面上的按鈕</button>
    @if (exists()) {
      @if (upperFirst()) { <ng-container [ngTemplateOutlet]="upperShell" /> }
      <app-modal-shell [isOpen]="lower()" ariaLabel="下面" (afterLeave)="outsideClose.set(false)"><button id="first">刪除</button><button id="view">檢視</button></app-modal-shell>
      @if (!upperFirst()) { <ng-container [ngTemplateOutlet]="upperShell" /> }
      @if (outsideClose()) { <button id="outside" (click)="lower.set(false)">卡片外的關閉</button> }
      <app-dialog [isOpen]="dialog()" title="確認" />
      @if (preview()) { <app-doc-preview [docs]="docs" (closed)="preview.set(false)"></app-doc-preview> }
    }
    <ng-template #upperShell>
      <app-modal-shell [isOpen]="upper()" ariaLabel="上面"><button id="upper">確定</button></app-modal-shell>
    </ng-template>
  `,
})
class RealTimeHostComponent {
  readonly docs = DOCS;
  readonly exists = signal(true);
  readonly upperFirst = signal(false);
  readonly outsideClose = signal(false);
  readonly lower = signal(false);
  readonly upper = signal(false);
  readonly dialog = signal(false);
  readonly preview = signal(false);
}

describe('ModalShellComponent — 關閉時焦點不會掉在頁面最上面（真的計時器）', () => {
  let fixture: ComponentFixture<RealTimeHostComponent>;
  let host: RealTimeHostComponent;
  const find = (sel: string) => document.querySelector<HTMLElement>(sel)!;
  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 600));
  /** 同一輪改好幾個狀態，等動畫都播完 */
  const change = async (update: () => void) => { update(); fixture.detectChanges(); await settle(); };

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [RealTimeHostComponent] });
    fixture = TestBed.createComponent(RealTimeHostComponent);
    host = fixture.componentInstance;
    fixture.autoDetectChanges();
    find('#page').focus();
  });

  afterEach(async () => {
    fixture.destroy();
    await settle();
    document.querySelectorAll('.doc-preview-overlay').forEach((el) => el.remove());
  });

  const openLower = async () => {
    await change(() => host.lower.set(true));
    expect(document.activeElement).withContext('前提').toBe(find('#first'));
  };

  it('按卡片外面的關閉按鈕，按鈕跟著消失：還給打開前的按鈕', async () => {
    host.outsideClose.set(true);
    await openLower();
    await change(() => { find('#outside').focus(); find('#outside').click(); });
    expect(find('#outside')).withContext('前提').toBeNull();
    expect(document.activeElement).toBe(find('#page'));
  });

  for (const upperFirst of [false, true]) {
    it(`關 A 同時開另一個外殼 B，再關 B：還給打開 A 的按鈕（B 在 A ${upperFirst ? '前' : '後'}）`, async () => {
      host.upperFirst.set(upperFirst);
      await openLower();
      await change(() => { host.lower.set(false); host.upper.set(true); });
      await change(() => host.upper.set(false));
      expect(document.activeElement).toBe(find('#page'));
    });

    it(`兩層疊著一起關：還給頁面上的按鈕（上層排在${upperFirst ? '前' : '後'}）`, async () => {
      host.upperFirst.set(upperFirst);
      await openLower();
      find('#view').focus();
      await change(() => host.upper.set(true));
      expect(document.activeElement).withContext('前提').toBe(find('#upper'));
      await change(() => { host.lower.set(false); host.upper.set(false); });
      expect(document.activeElement).toBe(find('#page'));
    });

    it(`兩層疊著、同一輪一起拿掉：還給頁面上的按鈕（上層排在${upperFirst ? '前' : '後'}）`, async () => {
      host.upperFirst.set(upperFirst);
      await openLower();
      await change(() => host.upper.set(true));
      await change(() => host.exists.set(false));
      expect(document.activeElement).toBe(find('#page'));
    });
  }

  it('關 A 同時開 app-dialog，再關 app-dialog：還給打開 A 的按鈕', async () => {
    await openLower();
    await change(() => { host.lower.set(false); host.dialog.set(true); });
    await change(() => host.dialog.set(false));
    expect(document.activeElement).toBe(find('#page'));
  });

  it('關 A 同時開檔案檢視，再關檔案檢視：檢視開著時焦點在裡面，關閉後還給打開 A 的按鈕', async () => {
    await openLower();
    await change(() => { host.lower.set(false); host.preview.set(true); });
    expect(document.activeElement).toBe(find('.doc-preview-viewport'));
    await change(() => host.preview.set(false));
    expect(document.activeElement).toBe(find('#page'));
  });

  it('外殼和上面的檔案檢視一起關、或同一輪一起拿掉：還給頁面上的按鈕', async () => {
    for (const close of [() => { host.lower.set(false); host.preview.set(false); }, () => host.exists.set(false)]) {
      await openLower();
      find('#view').focus();
      await change(() => host.preview.set(true));
      await change(close);
      expect(document.activeElement).toBe(find('#page'));
    }
  });
});
