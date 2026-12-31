import { Component, HostListener, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { REMOVE_STYLES_ON_COMPONENT_DESTROY } from '@angular/platform-browser';
import { ModalStackService } from '../../../core/services/modal-stack.service';
import { ModalShellComponent } from '../modal-shell/modal-shell.component';
import { DocPreviewComponent, DocPreviewItem } from './doc-preview.component';

const TALL = '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="3000" viewBox="0 0 600 3000"/>';
const IMG = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(TALL);
const files = (...names: string[]): DocPreviewItem[] =>
  names.map((name) => ({ name, url: `${IMG}#${name}`, mimeType: 'image/svg+xml' }));

@Component({
  standalone: true,
  imports: [DocPreviewComponent, ModalShellComponent],
  template: `
    <app-modal-shell [isOpen]="true" ariaLabel="底下的視窗" (escapePress)="shellEscapes = shellEscapes + 1">內容</app-modal-shell>
    @if (docs()) {
      <app-doc-preview [docs]="docs()!" (closed)="onClosed()"></app-doc-preview>
    }
    @if (above()) {
      <app-modal-shell [isOpen]="true" ariaLabel="上面的視窗">內容</app-modal-shell>
    }
  `,
})
class HostComponent {
  readonly docs = signal<DocPreviewItem[] | null>(files('1', '2', '3'));
  readonly above = signal(false);
  closed = 0;
  shellEscapes = 0;
  windowEscapes = 0;
  onClosed(): void {
    this.closed++;
    this.docs.set(null);
  }
  /** 使用端自己的視窗會這樣聽：已經被用掉的 Esc 不理 */
  @HostListener('window:keydown', ['$event'])
  onWindowKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape' && !event.defaultPrevented) this.windowEscapes++;
  }
}

describe('DocPreviewComponent — 開啟和關閉的漸變', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;

  const LIVE = '.doc-preview-overlay:not(.ds-overlay-leaving)';
  const LEAVING = '.doc-preview-overlay.ds-overlay-leaving';
  const find = (sel: string) => document.querySelector<HTMLElement>(sel);
  const motion = (el: HTMLElement) => {
    const s = getComputedStyle(el);
    return [s.animationName, s.animationDuration];
  };
  /** 補狀態、放回頁面都在 microtask */
  const flush = async () => { await Promise.resolve(); await Promise.resolve(); };
  const press = async (key: string, init: KeyboardEventInit = {}): Promise<KeyboardEvent> => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
    document.body.dispatchEvent(event);
    fixture.detectChanges();
    await flush();
    return event;
  };
  const release = (key: string) => document.body.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
  const tick = (ms: number): void => {
    jasmine.clock().tick(ms);
    fixture.detectChanges();
  };

  function create({ reduced = false, keepStyles = true } = {}): void {
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: keepStyles ? [{ provide: REMOVE_STYLES_ON_COMPONENT_DESTROY, useValue: false }] : [],
    });
    const real = window.matchMedia.bind(window);
    spyOn(window, 'matchMedia').and.callFake((q: string) =>
      q.includes('prefers-reduced-motion') ? ({ matches: reduced } as MediaQueryList) : real(q));
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(() => jasmine.clock().install());

  afterEach(async () => {
    fixture.destroy();
    await flush(); // 測試結束時還開著的，銷毀後也會留下淡出的畫面
    jasmine.clock().tick(1000);
    jasmine.clock().uninstall();
    document.querySelectorAll('.doc-preview-overlay').forEach((el) => el.remove());
  });

  it('開啟：背景淡入，內容區和導覽列上移，都是 450ms', () => {
    create();
    expect(motion(find(LIVE)!)).toEqual(['overlayFadeIn', '0.45s']);
    for (const name of ['viewport', 'nav']) {
      const [anim, duration] = motion(find(`.doc-preview-${name}`)!);
      expect(anim).withContext(name).toContain('doc-preview-rise');
      expect(duration).withContext(name).toBe('0.45s');
    }
  });

  for (const [how, act] of [
    ['按 Esc', () => press('Escape')],
    ['點背景', async () => { find(LIVE)!.click(); fixture.detectChanges(); await flush(); }],
    ['父層自己移除', async () => { host.docs.set(null); fixture.detectChanges(); await flush(); }],
  ] as const) {
    it(`${how}：元件當場移除，畫面留著淡出 300ms，播完才消失`, async () => {
      create();
      await act();
      expect(host.closed).toBe(how === '父層自己移除' ? 0 : 1);
      expect(find(LIVE)).toBeNull();
      const leaving = find(LEAVING)!;
      expect(motion(leaving)).toEqual(['overlayFadeOut', '0.3s']);
      expect(getComputedStyle(leaving).pointerEvents).toBe('none');
      for (const name of ['viewport', 'nav']) {
        const [anim, duration] = motion(leaving.querySelector<HTMLElement>(`.doc-preview-${name}`)!);
        expect(anim).withContext(name).toContain('doc-preview-sink');
        expect(duration).withContext(name).toBe('0.3s');
      }
      tick(300);
      expect(leaving.isConnected).withContext('保底時間比動畫長，不會提早移除').toBeTrue();
      leaving.dispatchEvent(new AnimationEvent('animationend'));
      expect(leaving.isConnected).toBeFalse();
    });
  }

  for (const theme of ['light', 'dark']) {
    it(`淡出時遮罩、內容區、導覽列的底色跟關閉前一樣（${theme}）`, async () => {
      document.documentElement.setAttribute('data-theme', theme);
      try {
        create();
        const backgrounds = (overlay: HTMLElement) => [overlay, ...['viewport', 'nav'].map((n) => overlay.querySelector(`.doc-preview-${n}`)!)]
          .map((el) => getComputedStyle(el).backgroundColor);
        const before = backgrounds(find(LIVE)!);
        for (const bg of before) expect(bg).not.toBe('rgba(0, 0, 0, 0)');
        await press('Escape');
        expect(backgrounds(find(LEAVING)!)).toEqual(before);
      } finally {
        document.documentElement.removeAttribute('data-theme');
      }
    });
  }

  it('點內容區：不關閉', () => {
    create();
    find('.doc-preview-viewport')!.click();
    expect(host.closed).toBe(0);
  });

  it('淡出途中打開另一份：照常打開，不會被前一份的關閉帶走；按 Esc 關的是新的這一份', async () => {
    create();
    await press('Escape');
    release('Escape');
    tick(100);
    host.docs.set(files('另一份'));
    fixture.detectChanges();
    expect(find(`${LIVE} img`)!.getAttribute('alt')).toBe('另一份');
    tick(100);
    await press('Escape');
    expect(host.closed).withContext('淡出途中就按 Esc').toBe(2);
    expect(find(LIVE)).toBeNull();
    release('Escape');
    host.docs.set(files('第三份'));
    fixture.detectChanges();
    tick(1000);
    expect(find(LIVE)).withContext('前面的淡出都播完之後還開著').not.toBeNull();
    expect(host.closed).toBe(2);
  });

  it('淡出時停在原來捲到的地方', async () => {
    create();
    const viewport = find('.doc-preview-viewport')!;
    await find(`${LIVE} img`)!.closest('img')!.decode();
    viewport.scrollTop = 200;
    expect(viewport.scrollTop).withContext('前提：內容夠長，捲得動').toBe(200);
    viewport.dispatchEvent(new Event('scroll'));
    await press('Escape');
    expect(find(`${LEAVING} .doc-preview-viewport`)!.scrollTop).toBe(200);
  });

  it('關閉的那一下 Esc、淡出途中再按、按住不放的連發，都不會關到底下的視窗', async () => {
    create();
    const outer = () => [host.shellEscapes, host.windowEscapes];
    expect((await press('Escape')).defaultPrevented).toBeTrue();
    expect(outer()).withContext('關閉的那一下').toEqual([0, 0]);
    release('Escape');
    tick(100);
    await press('Escape');
    expect(outer()).withContext('淡出途中再按').toEqual([0, 0]);
    release('Escape');
    tick(200);
    await press('Escape');
    expect(host.shellEscapes).withContext('淡出播完之後').toBe(1);
  });

  it('按住 Esc 不放：淡出播完之後的連發也擋下，放開再按才輪到底下的視窗', async () => {
    create();
    await press('Escape');
    tick(1000);
    await press('Escape', { repeat: true });
    expect(host.shellEscapes).toBe(0);
    release('Escape');
    await press('Escape');
    expect(host.shellEscapes).toBe(1);
  });

  for (const [how, close] of [
    ['按 Esc', async () => { await press('Escape'); release('Escape'); }],
    ['點背景', async () => { find(LIVE)!.click(); fixture.detectChanges(); await flush(); }],
  ] as const) {
    it(`${how}關閉，淡出途中按下 Esc、按住到淡出播完之後：連發不會關到底下的視窗，放開再按一次才會`, async () => {
      create();
      await close();
      tick(100);
      await press('Escape');
      await press('Escape', { repeat: true });
      tick(1000);
      await press('Escape', { repeat: true });
      expect([host.shellEscapes, host.windowEscapes]).toEqual([0, 0]);
      release('Escape');
      await press('Escape');
      expect(host.shellEscapes).toBe(1);
    });
  }

  it('上面疊了別的視窗、或輸入法選字中：Esc 不關檢視視窗', async () => {
    create();
    await press('Escape', { isComposing: true });
    expect(host.closed).toBe(0);
    host.above.set(true);
    fixture.detectChanges();
    await press('Escape');
    expect(host.closed).toBe(0);
  });

  for (const [why, options] of [
    ['系統開了「減少動態」', { reduced: true }],
    ['使用端沒開關閉動畫的設定', { keepStyles: false }],
  ] as const) {
    it(`${why}：直接關閉、不留畫面；同一下 Esc 和連發不會關到底下的視窗，再按一次才會`, async () => {
      create(options);
      await press('Escape');
      expect(host.closed).toBe(1);
      expect(find('.doc-preview-overlay')).toBeNull();
      await press('Escape', { repeat: true });
      expect([host.shellEscapes, host.windowEscapes]).toEqual([0, 0]);
      release('Escape');
      await press('Escape');
      expect(host.shellEscapes).toBe(1);
      expect(TestBed.inject(ModalStackService).stackSize()).toBe(1);
    });
  }

  it('樣式表：開了「減少動態」時，進場和退場的動畫都關掉', () => {
    create();
    const rules = Array.from(document.styleSheets)
      .flatMap((sheet) => Array.from(sheet.cssRules))
      .filter((rule): rule is CSSMediaRule => rule instanceof CSSMediaRule && rule.conditionText.includes('prefers-reduced-motion'))
      .flatMap((rule) => Array.from(rule.cssRules) as CSSStyleRule[])
      .filter((rule) => rule.style?.animationName === 'none' || rule.style?.animation.includes('none'));
    const overlay = find(LIVE)!;
    for (const el of [overlay, find('.doc-preview-viewport')!, find('.doc-preview-nav')!]) {
      expect(rules.some((rule) => el.matches(rule.selectorText))).withContext(el.className).toBeTrue();
    }
  });
});
