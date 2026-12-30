import { Component, HostListener, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { REMOVE_STYLES_ON_COMPONENT_DESTROY } from '@angular/platform-browser';
import { COALESCING_PROVIDERS, attachWithAutoDetect, waitFrames } from '../../testing/coalescing';
import { ModalShellComponent } from '../modal-shell/modal-shell.component';
import { DocPreviewComponent, DocPreviewItem } from './doc-preview.component';

const file = (name: string): DocPreviewItem[] =>
  [{ name, url: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"/>'), mimeType: 'image/svg+xml' }];

@Component({
  standalone: true,
  imports: [DocPreviewComponent, ModalShellComponent],
  template: `
    <app-modal-shell [isOpen]="true" ariaLabel="底下的視窗" (escapePress)="shellEscapes = shellEscapes + 1">內容</app-modal-shell>
    <button class="open-other" (click)="docs.set(other)">看另一份</button>
    @if (docs()) {
      <app-doc-preview [docs]="docs()!" (closed)="docs.set(null)"></app-doc-preview>
    }
  `,
})
class HostComponent {
  readonly docs = signal<DocPreviewItem[] | null>(file('第一份'));
  readonly other = file('另一份');
  shellEscapes = 0;
  windowEscapes = 0;
  @HostListener('window:keydown', ['$event'])
  onWindowKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && !event.defaultPrevented) this.windowEscapes++;
  }
}

describe('DocPreviewComponent — 使用端開了合併檢查（eventCoalescing）', () => {
  const LIVE = '.doc-preview-overlay:not(.ds-overlay-leaving)';
  const LEAVING = '.doc-preview-overlay.ds-overlay-leaving';
  const find = (sel: string) => document.querySelector<HTMLElement>(sel);
  const key = (type: 'keydown' | 'keyup', init: KeyboardEventInit = {}) =>
    document.body.dispatchEvent(new KeyboardEvent(type, { key: 'Escape', bubbles: true, cancelable: true, ...init }));
  let host: HostComponent;
  let cleanup: () => void;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [...COALESCING_PROVIDERS, { provide: REMOVE_STYLES_ON_COMPONENT_DESTROY, useValue: false }],
    });
    const real = window.matchMedia.bind(window);
    spyOn(window, 'matchMedia').and.callFake((q: string) =>
      q.includes('prefers-reduced-motion') ? ({ matches: false } as MediaQueryList) : real(q));
    const fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    cleanup = attachWithAutoDetect(fixture);
  });

  afterEach(async () => {
    cleanup();
    // 結束時還開著的那一份也會淡出 0.3 秒，這段時間擋著 Esc。等它過了，不影響下一個測試
    await new Promise((r) => setTimeout(r, 350));
    document.querySelectorAll('.doc-preview-overlay').forEach((el) => el.remove());
  });

  it('按 Esc 關閉後馬上打開另一份：前一份淡出、新的一份留著；同一下 Esc 和連發不會關到底下的視窗', async () => {
    key('keydown');
    key('keydown', { repeat: true }); // 畫面還沒更新的那一幀
    await waitFrames(2);
    expect(find(LIVE)).toBeNull();
    expect(find(LEAVING)).withContext('留著淡出').not.toBeNull();
    key('keydown', { repeat: true });
    key('keyup');
    find('.open-other')!.click();
    await waitFrames(2);
    expect(find(`${LIVE} img`)?.getAttribute('alt')).toBe('另一份');
    await new Promise((r) => setTimeout(r, 500));
    expect(find(LEAVING)).withContext('前一份淡出完').toBeNull();
    expect(find(LIVE)).withContext('新的一份還開著').not.toBeNull();
    expect([host.shellEscapes, host.windowEscapes]).toEqual([0, 0]);
  });
});
