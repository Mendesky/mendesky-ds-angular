import { Component, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalStackService } from '../../../core/services/modal-stack.service';
import { ModalShellComponent } from '../modal-shell/modal-shell.component';
import { DocPreviewComponent, DocPreviewItem } from './doc-preview.component';

const IMG = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"/>');

@Component({
  standalone: true,
  imports: [DocPreviewComponent, ModalShellComponent],
  template: `
    <app-modal-shell [isOpen]="true" ariaLabel="底下的視窗" (escapePress)="shellEscapes = shellEscapes + 1">內容</app-modal-shell>
    @if (open()) {
      <app-doc-preview [docs]="docs" (closed)="onClosed()"></app-doc-preview>
    }
  `,
})
class HostComponent {
  readonly open = signal(true);
  readonly docs: DocPreviewItem[] = [1, 2, 3].map((n) => ({ name: `${n}.svg`, url: `${IMG}#${n}`, mimeType: 'image/svg+xml' }));
  readonly preview = viewChild(DocPreviewComponent);
  /** false：父層收到 closed 也不移除，用來數它一共發了幾次 */
  removeOnClosed = true;
  closed = 0;
  shellEscapes = 0;
  onClosed(): void {
    this.closed++;
    if (this.removeOnClosed) this.open.set(false);
  }
}

describe('DocPreviewComponent — 開啟和關閉的漸變', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;

  const overlay = () => document.querySelector<HTMLElement>('.doc-preview-overlay');
  const part = (name: string) => document.querySelector<HTMLElement>(`.doc-preview-${name}`)!;
  const shownUrl = () => document.querySelector<HTMLImageElement>('.doc-preview-img')!.src;
  const motion = (el: HTMLElement) => {
    const s = getComputedStyle(el);
    return [s.animationName.replace(/^_ngcontent-[^_]*_/, ''), s.animationDuration];
  };
  const press = (key: string, init: KeyboardEventInit = {}): void => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
    fixture.detectChanges();
  };
  const tick = (ms: number): void => {
    jasmine.clock().tick(ms);
    fixture.detectChanges();
  };

  function setReducedMotion(on: boolean): void {
    const real = window.matchMedia.bind(window);
    spyOn(window, 'matchMedia').and.callFake((q: string) =>
      q.includes('prefers-reduced-motion') ? ({ matches: on } as MediaQueryList) : real(q));
  }

  function create(): void {
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(() => {
    jasmine.clock().install();
    TestBed.configureTestingModule({ imports: [HostComponent] });
  });

  afterEach(() => {
    fixture.destroy();
    jasmine.clock().uninstall();
  });

  it('開啟：背景淡入，內容區和導覽列上移，都是 450ms', () => {
    setReducedMotion(false);
    create();
    expect(motion(overlay()!)).toEqual(['overlayFadeIn', '0.45s']);
    for (const name of ['viewport', 'nav']) {
      const [anim, duration] = motion(part(name));
      expect(anim).withContext(name).toContain('doc-preview-rise');
      expect(duration).withContext(name).toBe('0.45s');
    }
  });

  for (const [how, act] of [
    ['按 Esc', () => press('Escape')],
    ['點背景', () => { overlay()!.click(); fixture.detectChanges(); }],
  ] as const) {
    it(`${how}：先淡出 300ms、畫面還在，播完才發出 closed 並移除`, () => {
      setReducedMotion(false);
      create();
      act();
      expect(motion(overlay()!)).toEqual(['overlayFadeOut', '0.3s']);
      expect(motion(part('viewport'))[0]).toContain('doc-preview-sink');
      expect(motion(part('nav'))[1]).toBe('0.3s');
      tick(299);
      expect(host.closed).withContext('淡出途中').toBe(0);
      expect(overlay()).withContext('淡出途中畫面還在').not.toBeNull();
      tick(1);
      expect(host.closed).toBe(1);
      expect(overlay()).toBeNull();
    });
  }

  it('點內容區：不關閉', () => {
    setReducedMotion(false);
    create();
    part('viewport').click();
    tick(1000);
    expect(host.closed).toBe(0);
  });

  it('淡出途中：Esc、點背景、左右鍵、切換、下載都不作用，closed 只發一次', () => {
    setReducedMotion(false);
    create();
    host.removeOnClosed = false;
    press('ArrowRight');
    const url = shownUrl();
    expect(url).withContext('前提：左右鍵平常會切換').toContain('#2');
    const download = spyOn(HTMLAnchorElement.prototype, 'click');
    press('Escape');
    tick(100);
    press('Escape');
    overlay()!.click();
    press('ArrowLeft');
    press('ArrowRight');
    document.querySelectorAll<HTMLButtonElement>('.doc-preview-nav button').forEach((b) => b.click());
    fixture.detectChanges();
    expect(shownUrl()).toBe(url);
    expect(download).not.toHaveBeenCalled();
    tick(200); // 從第一次按算起 300ms：沒有重新計時
    expect(host.closed).toBe(1);
    tick(1000);
    expect(host.closed).toBe(1);
  });

  it('淡出途中再按 Esc：底下的視窗不跟著關；移除後的 Esc 才輪到它', () => {
    setReducedMotion(false);
    create();
    press('Escape');
    tick(100);
    press('Escape');
    expect(host.shellEscapes).toBe(0);
    tick(200);
    expect(TestBed.inject(ModalStackService).stackSize()).withContext('只剩底下的視窗').toBe(1);
    press('Escape');
    expect(host.shellEscapes).toBe(1);
  });

  it('淡出途中被父層移除：不再發出 closed', () => {
    setReducedMotion(false);
    create();
    // 直接訂閱：元件銷毀後，template 上的 (closed) 本來就收不到，看不出計時有沒有清掉
    let emitted = 0;
    host.preview()!.closed.subscribe(() => emitted++);
    press('Escape');
    tick(100);
    host.open.set(false);
    fixture.detectChanges();
    expect(overlay()).toBeNull();
    tick(1000);
    expect(emitted).toBe(0);
  });

  it('系統開了「減少動態」：不等淡出，立刻發出 closed 並移除', () => {
    setReducedMotion(true);
    create();
    press('Escape');
    expect(host.closed).toBe(1);
    expect(overlay()).toBeNull();
  });
});
