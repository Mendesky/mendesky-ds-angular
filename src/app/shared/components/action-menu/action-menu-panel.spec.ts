import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActionMenuComponent } from './action-menu.component';
import { ButtonComponent } from '../button/button.component';
import { MenuItemComponent } from '../menu-item/menu-item.component';
import { OPTION_COLORS, emulateStateCascade } from '../../testing/state-cascade';

/**
 * variant：外框內距。menu（預設）5px；panel 是 --spacing/sm（12px），給把選單當面板外框、裡面自己排版的使用端用。
 * 量的是外框內緣（扣掉框線）到第一塊、最後一塊內容的距離，用 getBoundingClientRect 相減，不比對樣式字串。
 * 內容用有框線的方塊：看得到的邊就是元素的邊。
 */
type Content = 'blocks' | 'title-first' | 'group-first' | 'menu-items' | 'ghost' | 'empty' | 'wide';

@Component({
  standalone: true,
  imports: [ActionMenuComponent, ButtonComponent, MenuItemComponent],
  styles: [`
    .blk { display: block; height: 24px; border: 1px solid #888; }
    .blk--group { height: 36px; }
    .blk--wide { width: 250px; }
    .title { display: block; font-size: 11px; line-height: 16px; }
  `],
  template: `
    <div class="anchor-container">
      <app-action-menu [variant]="variant" [loading]="loading" [autoCloseOnAction]="false"
                       [style.width]="width" ariaLabel="範例">
        @if (!loading) {
          @switch (content) {
            @case ('blocks') {
              <div class="blk" data-testid="first"></div>
              <div class="blk" data-testid="last"></div>
            }
            @case ('title-first') {
              <div class="title" data-testid="first">標題</div>
              <div class="blk blk--group" data-testid="last"></div>
            }
            @case ('group-first') {
              <div class="blk blk--group" data-testid="first"></div>
              <div class="blk" data-testid="last"></div>
            }
            @case ('menu-items') {
              <app-menu-item data-testid="first" label="第一項"></app-menu-item>
              <app-menu-item data-testid="last" label="第二項"></app-menu-item>
            }
            @case ('wide') {
              <div class="blk blk--wide" data-testid="first"></div>
              <div class="blk blk--wide" data-testid="last"></div>
            }
            @case ('ghost') {
              <app-button data-testid="first" variant="ghost" size="S" text="選項一"></app-button>
              <app-button data-testid="last" variant="ghost" size="S" text="選項二"></app-button>
            }
          }
        }
      </app-action-menu>
    </div>
  `,
})
class PanelHostComponent {
  variant: 'menu' | 'panel' = 'panel';
  content: Content = 'blocks';
  loading = false;
  width: string | null = null;
}

/** 完全不寫 variant：量的是元件自己的預設值（上面的宿主一律綁 [variant]，量不到預設） */
@Component({
  standalone: true,
  imports: [ActionMenuComponent],
  styles: [`.blk { display: block; height: 24px; border: 1px solid #888; }`],
  template: `
    <div class="anchor-container">
      <app-action-menu ariaLabel="範例">
        <div class="blk" data-testid="first"></div>
        <div class="blk" data-testid="last"></div>
      </app-action-menu>
    </div>
  `,
})
class DefaultVariantHostComponent {}

describe('ActionMenuComponent — variant：選單與面板的外框內距', () => {
  let fixture: ComponentFixture<unknown>;

  function render(variant: 'menu' | 'panel', content: Content, extra: Partial<PanelHostComponent> = {}) {
    const f = TestBed.createComponent(PanelHostComponent);
    fixture = f;
    document.body.appendChild(f.nativeElement as HTMLElement);
    f.componentInstance.variant = variant;
    f.componentInstance.content = content;
    Object.assign(f.componentInstance, extra);
    return settle();
  }

  function renderDefault() {
    fixture = TestBed.createComponent(DefaultVariantHostComponent);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    return settle();
  }

  function settle() {
    fixture.detectChanges();
    const host = document.querySelector('app-action-menu') as HTMLElement;
    // 打開的動畫從 0.9 倍放大：播完才量，不然量到的是縮小中的尺寸
    host.getAnimations().forEach(a => a.finish());
    return host;
  }

  function inner(host: HTMLElement) {
    const r = host.getBoundingClientRect();
    const s = getComputedStyle(host);
    return {
      top: r.top + parseFloat(s.borderTopWidth),
      bottom: r.bottom - parseFloat(s.borderBottomWidth),
      left: r.left + parseFloat(s.borderLeftWidth),
      right: r.right - parseFloat(s.borderRightWidth),
    };
  }

  /** 外框內緣到第一塊上緣、最後一塊下緣、左右緣 */
  function gaps(host: HTMLElement, first: Element, last: Element) {
    const e = inner(host);
    const f = first.getBoundingClientRect();
    const l = last.getBoundingClientRect();
    return {
      top: Math.round(f.top - e.top),
      bottom: Math.round(e.bottom - l.bottom),
      left: Math.round(f.left - e.left),
      right: Math.round(e.right - f.right),
    };
  }

  const q = (id: string) => document.querySelector(`app-action-menu [data-testid="${id}"]`) as HTMLElement;

  afterEach(() => {
    fixture?.destroy();
    (fixture?.nativeElement as HTMLElement | undefined)?.remove();
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
  });

  it('沒設 variant：外框四邊內距 5px（跟加這個設定之前一樣）', () => {
    const host = renderDefault();
    expect(gaps(host, q('first'), q('last'))).toEqual({ top: 5, bottom: 5, left: 5, right: 5 });
  });

  it('variant="menu"：外框四邊內距 5px', () => {
    const host = render('menu', 'blocks');
    expect(gaps(host, q('first'), q('last'))).toEqual({ top: 5, bottom: 5, left: 5, right: 5 });
  });

  it('variant="panel"：外框四邊內距 12px', () => {
    const host = render('panel', 'blocks');
    expect(gaps(host, q('first'), q('last'))).toEqual({ top: 12, bottom: 12, left: 12, right: 12 });
  });

  it('variant="panel"：第一塊是文字標題，上緣 12px', () => {
    const host = render('panel', 'title-first');
    expect(gaps(host, q('first'), q('last')).top).toBe(12);
  });

  it('variant="panel"：第一塊是一整排按鈕（沒有標題），上緣也是 12px', () => {
    const host = render('panel', 'group-first');
    expect(gaps(host, q('first'), q('last')).top).toBe(12);
  });

  it('variant 不改選單模式：放 app-menu-item 時外框照樣是 role="menu"（說明檔寫明當選單用的不要設 panel）', () => {
    const host = render('panel', 'menu-items');
    fixture.detectChanges();
    expect(host.getAttribute('role')).toBe('menu');
  });

  it('variant="panel"：沒放任何東西時，外框高度是上下內距加框線', () => {
    const host = render('panel', 'empty');
    const s = getComputedStyle(host);
    const border = parseFloat(s.borderTopWidth) + parseFloat(s.borderBottomWidth);
    expect(Math.round(host.getBoundingClientRect().height)).toBe(24 + border);
  });

  it('variant="panel"＋loading：骨架列離外框上緣與左右 12px', () => {
    const host = render('panel', 'blocks', { loading: true });
    const rows = host.querySelectorAll('.am-skeleton-row');
    expect(rows.length).toBeGreaterThan(0);
    expect(gaps(host, rows[0], rows[rows.length - 1])).toEqual({ top: 12, bottom: 12, left: 12, right: 12 });
  });

  it('沒寫寬度、外框跟著內容變寬：panel 比 menu 寬 14px（左右各多 7px）', () => {
    const menuHost = render('menu', 'wide');
    const menuWidth = menuHost.getBoundingClientRect().width;
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
    const panelHost = render('panel', 'wide');
    // 內容 250px：menu 250 + 5×2 + 框線 1×2 = 262；panel 250 + 12×2 + 2 = 276
    expect(menuWidth).toBe(262);
    expect(panelHost.getBoundingClientRect().width).toBe(276);
  });

  it('使用端寫了寬度：menu 與 panel 的外框寬度一樣（內距算在寬度裡）', () => {
    const menuHost = render('menu', 'blocks', { width: '360px' });
    const menuWidth = menuHost.getBoundingClientRect().width;
    fixture.destroy();
    (fixture.nativeElement as HTMLElement).remove();
    document.querySelectorAll('app-action-menu').forEach(el => el.remove());
    const panelHost = render('panel', 'blocks', { width: '360px' });
    expect(menuWidth).toBe(360);
    expect(panelHost.getBoundingClientRect().width).toBe(360);
  });

  it('variant="panel"：直接放的 ghost 按鈕，滑過照樣換成選單項目的顏色', () => {
    const host = render('panel', 'ghost');
    expect(gaps(host, q('first'), q('last')).top).toBe(12);
    const restore = emulateStateCascade('.btn--ghost');
    try {
      const b = q('first').querySelector('button') as HTMLButtonElement;
      b.classList.add('st-hover');
      expect(getComputedStyle(b).backgroundColor).toBe(OPTION_COLORS.hover);
    } finally {
      restore();
    }
  });
});
